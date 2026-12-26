/**
 * THE SHARED TABLET, AS A LEAD LOOKS AFTER IT: its tablets, the start codes,
 * and whether this Adminium has such a door at all. Adminium draws the page
 * on the tablet itself and keeps the PINs; nobody here ever reads one.
 *
 * An answer of 404 is "nothing here for you to look after": there is no door,
 * or no place of it is this person's.
 */
import { momentOf } from '../../shared/time.ts';
import { api, asDataError, type DataError } from './host.ts';

const http = api as { get: (path: string) => Promise<unknown>; post: (path: string, payload: unknown) => Promise<unknown>; delete: (path: string) => Promise<unknown> };
export const DOOR = { addOn: 'staff-rota', door: 'clock' } as const;
export const doorQuery = (more: Readonly<Record<string, string>> = {}): string => new URLSearchParams({ ...DOOR, ...more }).toString();
/** Where a tablet is opened to be connected. */
export const DOOR_PATH = '/x/pin';

/** `waiting`: its six digits were not typed yet. `alike`: after many wrong PINs it tells nobody any more whether one was right. */
export type TabletState = 'waiting' | 'on' | 'alike';
export interface Tablet {
  id: string;
  label: string;
  placeId: string;
  state: TabletState;
  pairedAt: number | null;
  heardAt: number | null;
  /** Since when it answers alike. */
  since: number | null;
}
export interface Tablets {
  places: readonly { id: string; name: string }[];
  tablets: readonly Tablet[];
}
export type PinState = 'none' | 'code' | 'set' | 'locked' | 'stopped';
export interface PinOf {
  memberId: string;
  name: string;
  placeId: string;
  state: PinState;
  codeUntil: number | null;
  lockedUntil: number | null;
  /** Who made the start code this PIN goes back to, and when. */
  lastCode: { at: number; by: string | null } | null;
}
/** Six digits, shown once. */
export interface Code {
  code: string;
  until: number;
}

type Loose = Record<string, unknown>;
const row = (value: unknown): Loose => (typeof value === 'object' && value !== null ? (value as Loose) : {});
const rows = (value: unknown): Loose[] => (Array.isArray(value) ? value.map(row) : []);
const text = (value: unknown): string => (value === null || value === undefined ? '' : String(value));
const one = <T extends string>(value: unknown, of: readonly T[], otherwise: T): T => of.find((each) => each === value) ?? otherwise;
const dataOf = (reply: unknown): unknown => row(reply)['data'];

export async function tabletsHere(): Promise<Tablets> {
  const data = row(dataOf(await http.get(`/api/v1/pin-devices?${doorQuery()}`)));
  return {
    places: rows(data['places']).map((place) => ({ id: text(place['key']), name: text(place['name']) })),
    tablets: rows(data['devices']).map((device) => ({ id: text(device['id']), label: text(device['label']), placeId: text(device['place']), state: one(device['state'], ['waiting', 'on', 'alike'], 'on'), pairedAt: momentOf(device['pairedAt']), heardAt: momentOf(device['lastSeenAt']), since: momentOf(device['alikeAt']) })),
  };
}
/** Whether a shared tablet can be used here. False where Adminium has no such door; a failure of another kind is thrown on. */
export async function hasTablets(): Promise<boolean> {
  try {
    await tabletsHere();
    return true;
  } catch (caught) {
    if (isNoDoor(asDataError(caught))) return false;
    throw caught;
  }
}
export const isNoDoor = (error: DataError): boolean => error.code === 'NOT_FOUND';

const codeIn = (value: unknown): Code => ({ code: text(row(value)['code']), until: momentOf(row(value)['until']) ?? 0 });

export async function offerTablet(placeId: string, label: string): Promise<Code & { id: string }> {
  const data = row(dataOf(await http.post('/api/v1/pin-devices', { ...DOOR, label, place: placeId })));
  return { id: text(data['id']), ...codeIn(data) };
}
export const endTablet = async (id: string): Promise<void> => void (await http.delete(`/api/v1/pin-devices/${encodeURIComponent(id)}`));
/** "It is fine again": what it held is judged now. How many taps count, and how many still wait. */
export async function fineAgain(id: string): Promise<{ counted: number; left: number }> {
  const data = row(dataOf(await http.post(`/api/v1/pin-devices/${encodeURIComponent(id)}/fine`, {})));
  return { counted: Number(data['counted'] ?? 0), left: Number(data['left'] ?? 0) };
}

export async function pinsAt(placeId: string): Promise<readonly PinOf[]> {
  return rows(dataOf(await http.get(`/api/v1/pin-codes?${doorQuery({ place: placeId })}`))).map((each) => {
    const last = each['lastCode'] === null || each['lastCode'] === undefined ? null : row(each['lastCode']);
    return {
      memberId: text(each['person']),
      name: text(each['name']),
      placeId: text(each['place']),
      state: one(each['state'], ['none', 'code', 'set', 'locked', 'stopped'], 'none'),
      codeUntil: momentOf(each['codeUntil']),
      lockedUntil: momentOf(each['lockedUntil']),
      lastCode: last === null ? null : { at: momentOf(last['at']) ?? 0, by: last['by'] === null ? null : text(last['by']) },
    };
  });
}
/** A new start code. The old PIN is dead from now on; `told`: a mail went to the person, else the tablet says it. */
export async function startCode(memberId: string): Promise<Code & { told: boolean }> {
  const data = row(dataOf(await http.post(`/api/v1/pin-codes/${encodeURIComponent(memberId)}/reset`, { ...DOOR })));
  return { ...codeIn(data), told: data['told'] === true };
}

/** How many presses of a tablet wait for a yes, and whether one waited with the right PIN is nobody's to know: only the number is asked. */
export async function waitingAt(placeId: string): Promise<{ of: ReadonlyMap<string, number>; more: boolean }> {
  const reply = row(await http.get(`/api/v1/pin-noted?${doorQuery({ place: placeId })}`));
  const of = new Map<string, number>();
  for (const press of rows(reply['data'])) {
    const id = text(row(press['device'])['id']);
    of.set(id, (of.get(id) ?? 0) + 1);
  }
  return { of, more: reply['more'] === true };
}

/** Six digits as they are read out: in two threes. */
export const threes = (code: string): string => code.replace(/^(\d{3})(\d{3})$/, '$1 $2');
