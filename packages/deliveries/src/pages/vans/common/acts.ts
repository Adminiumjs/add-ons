/** WHAT IS DONE WITH A VAN: each act the saves it takes, made as whoever is signed in. */
import type { DataValue } from '../../shared/host.ts';
import type { Ports, Values } from './ports.ts';
import { depotIn, faultIn, roundIn, vanIn, type Depot, type Fault, type Round, type Van } from './rows.ts';

/** The rounds that still need their van or their driver. */
const AHEAD = ['planning', 'ready', 'out'];
const byDay = (a: Round, b: Round): number => a.day.localeCompare(b.day) || Number(a.id) - Number(b.id);
export const roundsWithVan = async (ports: Ports, vanId: string): Promise<Round[]> => (await ports.list('runs', [{ column: 'vehicle_id', op: 'eq', value: vanId }, { column: 'state', op: 'in', value: AHEAD }])).map(roundIn).sort(byDay);
export const roundsWithDriver = async (ports: Ports, userId: string): Promise<Round[]> => (await ports.list('runs', [{ column: 'driver_id', op: 'eq', value: userId }, { column: 'state', op: 'in', value: AHEAD }])).map(roundIn).sort(byDay);

export interface Vans {
  vans: Van[];
  /** The open ones, the longest standing first. */
  faults: Fault[];
  depots: Depot[];
}
export async function loadVans(ports: Ports): Promise<Vans> {
  const [vans, faults, depots] = await Promise.all([ports.list('vehicles'), ports.list('vehicle_faults', [{ column: 'state', op: 'eq', value: 'open' }]), ports.list('depots')]);
  return { vans: vans.map(vanIn), faults: faults.map(faultIn).sort((a, b) => (a.since ?? 0) - (b.since ?? 0)), depots: depots.map(depotIn) };
}
export interface OneVan extends Vans {
  van: Van;
  fixed: Fault[];
  rounds: Round[];
}
export async function loadVan(ports: Ports, id: string): Promise<OneVan | null> {
  const row = await ports.get('vehicles', id);
  if (row === null) return null;
  const [all, faults, rounds] = await Promise.all([loadVans(ports), ports.list('vehicle_faults', [{ column: 'vehicle_id', op: 'eq', value: id }]), roundsWithVan(ports, id)]);
  const own = faults.map(faultIn);
  return { ...all, van: vanIn(row), faults: own.filter((one) => one.open).sort((a, b) => (b.since ?? 0) - (a.since ?? 0)), fixed: own.filter((one) => !one.open).sort((a, b) => (b.fixedAt ?? 0) - (a.fixedAt ?? 0)), rounds };
}

export interface TypedVan {
  name: string;
  plate: string;
  heavy: boolean;
  maxStops: string;
  depotId: string;
}
export const NEW_VAN: TypedVan = { name: '', plate: '', heavy: false, maxStops: '', depotId: '' };
export const typedVan = (van: Van): TypedVan => ({ name: van.name, plate: van.plate, heavy: van.heavy, maxStops: van.maxStops === null ? '' : String(van.maxStops), depotId: van.depotId ?? '' });
export async function saveVan(ports: Ports, id: string | null, typed: TypedVan): Promise<Van> {
  const count = Number(typed.maxStops);
  const values: Values = {
    name: typed.name.trim(),
    plate: typed.plate.trim() === '' ? null : typed.plate.trim(),
    over_2_8t: typed.heavy,
    max_stops: typed.maxStops.trim() === '' || !Number.isFinite(count) ? null : Math.min(500, Math.max(1, Math.round(count))),
    depot_id: typed.depotId === '' ? null : typed.depotId,
  };
  return vanIn(id === null ? await ports.create('vehicles', values) : await ports.update('vehicles', id, values));
}
export type Due = 'inspection' | 'service';
export const setDue = async (ports: Ports, id: string, which: Due, day: string | null): Promise<Van> => vanIn(await ports.update('vehicles', id, { [`${which}_due`]: day } as Record<string, DataValue>));
/** Sold, given back: it is kept for the rounds it drove and can be put on no new one. */
export const setInUse = async (ports: Ports, id: string, active: boolean): Promise<Van> => vanIn(await ports.update('vehicles', id, { active }));

/** `stops`: it must not leave until the fault is fixed. Adminium itself holds the round back. */
export const reportFault = async (ports: Ports, vanId: string, text: string, stops: boolean): Promise<Fault> => faultIn(await ports.create('vehicle_faults', { vehicle_id: vanId, text: text.trim(), stops_use: stops }));
export const letDrive = async (ports: Ports, id: string, may: boolean): Promise<Fault> => faultIn(await ports.update('vehicle_faults', id, { stops_use: !may }));
export const fixFault = async (ports: Ports, id: string, note: string): Promise<Fault> => faultIn(await ports.update('vehicle_faults', id, { state: 'fixed', fixed_note: note.trim() === '' ? null : note.trim() }));
export const openAgain = async (ports: Ports, id: string): Promise<Fault> => faultIn(await ports.update('vehicle_faults', id, { state: 'open' }));

/** Another van for a round. Adminium refuses one that is out at that time. */
export const giveVan = async (ports: Ports, roundId: string, vanId: string): Promise<Round> => roundIn(await ports.update('runs', roundId, { vehicle_id: vanId }));

/** What is due on the vans in use, the nearest first; `within` days from today, whatever is over included. */
export function dueSoon(vans: readonly Van[], today: string, within = 30): { van: Van; which: Due; day: string; days: number }[] {
  const days = (day: string): number => Math.round((Date.parse(day) - Date.parse(today)) / 86_400_000);
  return vans
    .filter((van) => van.active)
    .flatMap((van) => (['inspection', 'service'] as const).flatMap((which) => (van[which] === null ? [] : [{ van, which, day: van[which], days: days(van[which]) }])))
    .filter((one) => one.days <= within)
    .sort((a, b) => a.days - b.days || (a.which === b.which ? 0 : a.which === 'inspection' ? -1 : 1));
}
