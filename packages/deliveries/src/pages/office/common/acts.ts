/**
 * WHAT THE OFFICE DOES, as saves. Every one goes through the ports, so the
 * tests on a real server make the same saves the screens make, in the same
 * order. A stop goes on a round and comes off it only through
 * `shared/on-a-round.ts`.
 */
import { comesOff, moveTo, putOn, takeOff, type Save } from '../../../shared/on-a-round.ts';
import type { DataError } from '../../shared/host.ts';
import { Refusal, refusalOf, type Changed, type Ports, type Values } from './ports.ts';
import { dayFor, handoverIn, inOrder, itemIn, lackOf, lastSaid, lateIn, placeOf, rides, roundIn, stopIn, takesBack, tryIn, type Item, type LateAct, type Round, type Said, type Shop, type Stop, type Van } from './rows.ts';
import { ownNumber } from '../../../shared/forget.ts';
import { inWindow, offOn, windowFor } from '../../../shared/days.ts';
import type { Line } from './way.ts';
import type { LeftAt, NoProof } from '../../../shared/doorstep.ts';
import { ceilTo, dayAt, HOUR, iso, momentIn, onDay, timeAt } from './time.ts';

/** Somebody else was there first: the row is no longer as this screen saw it. */
export class Meanwhile extends Error {
  readonly what: 'round' | 'stop';
  constructor(what: 'round' | 'stop') {
    super('changed meanwhile');
    this.what = what;
    this.name = 'Meanwhile';
  }
}
const MOVED = new Set(['STATE_MOVE_REFUSED', 'ROW_CHANGED', 'WRITE_CONFLICT', 'NOT_FOUND', 'CONFLICT']);
export const movedOn = (error: DataError | undefined): boolean => error !== undefined && MOVED.has(error.code);

const TURNS = 4;
/** One change of one row, made only while the row is in the state it was seen in. Two saves that only stood in each other's way wrote nothing: they are made again, or a stop two people wanted would end up with neither. */
async function change(ports: Ports, table: 'stops' | 'runs' | 'late_acts', id: string, values: Values, from: string): Promise<void> {
  for (let turn = 1; ; turn += 1) {
    const [done] = await ports.changeEach(table, [id], values, from);
    if (done?.ok === true) return;
    if (done?.error === undefined) throw new Refusal({ code: 'RATE_LIMITED', message: '' });
    if (done.error.code !== 'WRITE_CONFLICT' || turn === TURNS) throw new Refusal(done.error);
    await new Promise((go) => setTimeout(go, turn * (40 + Math.random() * 80)));
  }
}

/** Many at once, a few beside each other. */
export async function each<In, Out>(rows: readonly In[], act: (row: In, at: number) => Promise<Out>, beside = 4): Promise<Out[]> {
  const out: Out[] = new Array<Out>(rows.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(beside, rows.length) }, async () => {
      while (next < rows.length) {
        const at = next++;
        out[at] = await act(rows[at]!, at);
      }
    }),
  );
  return out;
}

export interface When {
  zone: string;
  now: number;
}

/** A stop on another day keeps its time of day: nobody is told "Friday, from Thursday 14:00". */
export function windowOn(stop: Pick<Stop, 'from' | 'to' | 'noWindow'>, day: string, zone: string): Values {
  if (stop.from === null || stop.to === null) return {};
  const from = onDay(zone, stop.from, day);
  return from === stop.from && !stop.noWindow ? {} : { window_from: iso(from), window_to: iso(from + (stop.to - stop.from)) };
}

/** What goes with a stop onto a round of that day. */
const withDay = (stop: Stop, day: string, zone: string): Values => ({ ...windowOn(stop, day, zone), ...((stop.againOn === null ? stop.leftRunId !== null : stop.againOn !== day) ? { again_on: day } : {}) });

/** The saves one after another. The state a row is in is the condition of each. */
async function through(ports: Ports, stop: Stop, saves: readonly Save[], first: Values = {}): Promise<void> {
  let state: string = stop.state;
  for (const [at, save] of saves.entries()) {
    await change(ports, 'stops', stop.id, at === 0 ? { ...save, ...first } : save, state);
    if (typeof save['state'] === 'string') state = save['state'];
  }
}

export interface PutResult {
  on: readonly Stop[];
  /** Not put on, and why: somebody was faster, or Adminium said no. */
  missed: readonly { stop: Stop; error: DataError }[];
}
const nextPlace = (there: readonly Stop[]): number => there.reduce((most, one) => Math.max(most, one.position ?? 0), 0) + 1;

/** Puts waiting stops at the end of a round. What another planner took meanwhile stays where they put it. */
export async function putStops(ports: Ports, round: Round, there: readonly Stop[], stops: readonly Stop[], { zone, now }: When): Promise<PutResult> {
  const place = nextPlace(there);
  const missed: { stop: Stop; error: DataError }[] = [];
  const on: Stop[] = [];
  await each(stops, async (stop, at) => {
    try {
      const waits = stop.state === 'waiting';
      const day = withDay(waits ? stop : { ...stop, noWindow: true }, round.day, zone);
      const saves = waits ? putOn(round, place + at, iso(now)) : moveTo(stop, round, place + at, iso(now), day);
      // A new day is written for the customer's page too, which reads the day of the round from now on.
      await through(ports, stop, 'again_on' in day ? [...saves, { again_said: null }] : saves, waits ? day : {});
      on.push(stop);
    } catch (caught) {
      const error = refusalOf(caught);
      // Off the one round and not on the other is a stop that waits: it is in the list again.
      missed.push({ stop, error });
    }
  });
  return { on: stops.filter((one) => on.includes(one)), missed: stops.flatMap((one) => missed.filter((miss) => miss.stop === one)) };
}

/** Off the round, back among those that wait. */
export async function takeStopsOff(ports: Ports, stops: readonly Stop[], more: (stop: Stop) => Values = () => ({})): Promise<PutResult> {
  const missed: { stop: Stop; error: DataError }[] = [];
  await each(stops, async (stop) => {
    try {
      await through(ports, stop, takeOff(stop, more(stop)));
    } catch (caught) {
      missed.push({ stop, error: refusalOf(caught) });
    }
  });
  return { on: stops.filter((one) => !missed.some((miss) => miss.stop === one)), missed };
}
export const mayComeOff = (stop: Stop, round: Pick<Round, 'state'> | null): boolean => stop.state !== 'waiting' && comesOff(stop.state, round?.state ?? stop.runState);

/** Another day for stops that wait, or whose van did not get there. A customer who was told a day is told the new one; else it is only the day they are wanted on. */
export async function giveDay(ports: Ports, stops: readonly Stop[], day: string, zone: string): Promise<PutResult> {
  const missed: { stop: Stop; error: DataError }[] = [];
  await each(stops, async (stop) => {
    const waits = stop.state === 'waiting';
    // The day is written for its customer too: the same one once more is no change that Adminium would write there by itself.
    const next: Values = { ...windowOn(waits ? stop : { ...stop, noWindow: true }, day, zone), ...(stop.tries > 0 || stop.againOn !== null || stop.leftRunId !== null || stop.toldAt !== null || stop.releasedAt !== null ? { again_on: day, again_said: day } : { wanted_day: day }) };
    try {
      if (waits) await change(ports, 'stops', stop.id, next, 'waiting');
      else await through(ports, stop, takeOff(stop, next));
    } catch (caught) {
      missed.push({ stop, error: refusalOf(caught) });
    }
  });
  return { on: stops.filter((one) => !missed.some((miss) => miss.stop === one)), missed };
}

/** Places for this order: the ones these stops hold already, so nothing beside them moves; 1, 2, 3 … where they hold none. */
export function placesFor(stops: readonly Stop[], ids: readonly string[]): number[] {
  const held = ids.flatMap((id) => stops.find((one) => one.id === id)?.position ?? []).sort((a, b) => a - b);
  if (held.length === ids.length && new Set(held).size === held.length) return held;
  const after = stops.filter((one) => !ids.includes(one.id)).reduce((most, one) => Math.max(most, one.position ?? 0), 0);
  return ids.map((_, at) => after + at + 1);
}
/** Puts stops in this order. Only what stands elsewhere is saved. */
export async function setOrder(ports: Ports, stops: readonly Stop[], ids: readonly string[], places: readonly number[] = placesFor(stops, ids)): Promise<void> {
  let lost = false;
  await each(ids, async (id, at) => {
    const stop = stops.find((one) => one.id === id);
    if (stop === undefined || stop.position === places[at]) return;
    try {
      // How many come before it is counted anew at the next door.
      await change(ports, 'stops', stop.id, { position: places[at]!, ...(stop.runState === 'out' ? { before: null } : {}) }, stop.state);
    } catch (caught) {
      if (!movedOn(refusalOf(caught))) throw caught;
      lost = true;
    }
  });
  if (lost) throw new Meanwhile('stop');
}

/** How long a new round keeps its van and its driver, until somebody says otherwise. */
export const ROUND_HOURS = 8;
const USES_VAN = new Set(['planning', 'ready', 'out']);
export const meets = (round: Round, from: number, to: number): boolean => USES_VAN.has(round.state) && round.startsAt < to && round.endsAt > from;
/** The first van that may drive and stands in the yard for all of that time. */
export const idleVan = (shop: Shop, rounds: readonly Round[], from: number, to: number): Van | null => shop.vans.find((van) => van.active && !van.barred && !rounds.some((round) => round.vanId === van.id && meets(round, from, to))) ?? null;

export function startOf(day: string, today: string, { zone, now }: When): number {
  const eight = momentIn(zone, day, '08:00');
  return day === today && now > eight ? ceilTo(now, 15) : eight;
}

/** The next number of a day. A round is called by it until somebody gives it a name. */
export const nextNumber = (rounds: readonly Pick<Round, 'id' | 'day' | 'number'>[], day: string): number => {
  // The rounds of a day and those of today are the same ones on the board of today: each counts once.
  const there = [...new Map(rounds.filter((one) => one.day === day).map((one) => [one.id, one])).values()];
  return Math.max(there.length, ...there.map((one) => one.number ?? 0)) + 1;
};
/** `name` is what somebody typed; empty where nobody did. */
export async function newRound(ports: Ports, shop: Shop, rounds: readonly Round[], day: string, name: string, startsAt: number, wanted: { vanId?: string | null; driverId?: string | null; endsAt?: number; note?: string } = {}): Promise<Round> {
  const endsAt = wanted.endsAt ?? startsAt + ROUND_HOURS * HOUR;
  const values = { day, name: orNull(name.slice(0, 80)), number: nextNumber(rounds, day), starts_at: iso(startsAt), ends_at: iso(endsAt), ...(wanted.note === undefined || wanted.note === '' ? {} : { note: wanted.note }) };
  const vanId = wanted.vanId === undefined ? (idleVan(shop, rounds, startsAt, endsAt)?.id ?? null) : wanted.vanId;
  const driverId = wanted.driverId ?? null;
  try {
    return roundIn(await ports.create('runs', { ...values, vehicle_id: vanId, driver_id: driverId }));
  } catch (caught) {
    // The van or the driver was given to another round a moment ago: the round is made without them, and says so by itself.
    if (vanId === null && driverId === null) throw caught;
    return roundIn(await ports.create('runs', { ...values, vehicle_id: null, driver_id: null }));
  }
}

export type RoundChange = { name?: string | null; note?: string | null; vehicle_id?: string | null; driver_id?: string | null; starts_at?: string; ends_at?: string };
export const changeRound = (ports: Ports, round: Round, values: RoundChange): Promise<void> => change(ports, 'runs', round.id, values, round.state);
/** Another start moves the end along: the van is away for as long as before. */
export const startAt = (ports: Ports, round: Round, at: number): Promise<void> => changeRound(ports, round, { starts_at: iso(at), ends_at: iso(at + (round.endsAt - round.startsAt)) });

export interface Window {
  id: string;
  from: number;
  to: number;
}
/** A window round the time the driver is there, for a stop nobody gave one. It begins at a full or half hour, and not before the van leaves. */
export function windowAround(at: number, minutes: number, leaves = Number.NEGATIVE_INFINITY): { from: number; to: number } {
  const half = 30 * 60_000;
  const from = Math.max(Math.floor((at - (minutes / 2) * 60_000) / half) * half, Math.min(Math.floor(leaves / half) * half, Math.floor(at / half) * half));
  return { from, to: from + minutes * 60_000 };
}

/** The shop's fixed window a van's time falls into, or the nearest one; round the time where the shop has none. `off`: the van comes outside of it. */
export function windowAt(shop: Pick<Shop, 'law' | 'settings'>, at: number, zone: string, leaves?: number): { from: number; to: number; off: boolean } {
  const [day, time] = [dayAt(zone, at), timeAt(zone, at)];
  const fixed = windowFor(shop.law, time);
  if (fixed === null) return { ...windowAround(at, shop.settings.windowMinutes, leaves), off: false };
  return { from: momentIn(zone, day, fixed.from), to: momentIn(zone, day, fixed.to), off: !inWindow(fixed, time) };
}

export const withoutWindow = (line: Line): readonly Stop[] => line.open.filter((one) => one.from === null || one.to === null);
/** A window for each stop that has none and a time: the shop's fixed one, or one laid round that time. */
export const windowsFor = (shop: Shop, line: Line, zone: string): (Window & { off: boolean })[] =>
  withoutWindow(line).flatMap((stop) => {
    const at = line.way.stops.find((one) => one.id === stop.id)?.at ?? null;
    return at === null ? [] : [{ id: stop.id, ...windowAt(shop, at, zone, line.leaves) }];
  });

/** Lets a round out: the places are numbered through, stops without a window get theirs, then the round is ready. */
export async function release(ports: Ports, round: Round, stops: readonly Stop[], windows: readonly Window[] = []): Promise<void> {
  const line = stops.filter((one) => one.state === 'planned').sort(inOrder);
  await setOrder(ports, line, line.map((one) => one.id), line.map((_, at) => at + 1));
  await each(windows, async (one) => {
    const stop = line.find((held) => held.id === one.id);
    if (stop !== undefined) await change(ports, 'stops', stop.id, { window_from: iso(one.from), window_to: iso(one.to) }, stop.state);
  });
  try {
    await change(ports, 'runs', round.id, { state: 'ready' }, 'planning');
  } catch (caught) {
    // Another planner let it out a moment ago: that is what was wanted.
    const now = await ports.get('runs', round.id);
    if (now === null || roundIn(now).state !== 'ready') throw caught;
  }
}
export const backToPlanning = (ports: Ports, round: Round): Promise<void> => change(ports, 'runs', round.id, { state: 'planning' }, 'ready');
export const dropRound = (ports: Ports, round: Round): Promise<void> => change(ports, 'runs', round.id, { state: 'dropped' }, 'planning');
/** The office ends a round for a driver who cannot. With stops still open it says why. */
export const endRound = (ports: Ports, round: Round, reason: string): Promise<void> => change(ports, 'runs', round.id, { state: 'done', ...(reason === '' ? {} : { end_reason: reason.slice(0, 300) }) }, 'out');
/** Off the driver's phone at once: the round closes only as its driver is taken out. */
export const closeRound = (ports: Ports, round: Round): Promise<void> => change(ports, 'runs', round.id, { state: 'closed', driver_id: null }, round.state);

/** Marks stops on a van that is out: the driver sees "Do not deliver". */
export const callBack = (ports: Ports, stops: readonly Stop[], now: number): Promise<void[]> => each(stops, (stop) => change(ports, 'stops', stop.id, { recalled: true, changed_at: iso(now) }, stop.state));

export interface Typed {
  name: string;
  line1: string;
  line2: string;
  postcode: string;
  town: string;
  phone: string;
  email: string;
  reference: string;
  note: string;
  open: string;
  parcels: string;
  day: string;
  from: string;
  to: string;
}
export const NOTHING_TYPED: Typed = { name: '', line1: '', line2: '', postcode: '', town: '', phone: '', email: '', reference: '', note: '', open: '', parcels: '', day: '', from: '', to: '' };

/** What stands where a number belongs until the stop has one of its own. Never a name: who may read where a stop is may not read whose. */
const NO_NUMBER = '?';
const orNull = (value: string): string | null => (value.trim() === '' ? null : value.trim());
export function typedValues(typed: Typed, zone: string, currency: string | null): Values {
  const windowed = typed.day !== '' && typed.from !== '' && typed.to !== '';
  return {
    name: orNull(typed.name),
    line1: orNull(typed.line1),
    line2: orNull(typed.line2),
    postcode: orNull(typed.postcode),
    town: orNull(typed.town),
    phone: orNull(typed.phone),
    email: orNull(typed.email),
    reference: orNull(typed.reference) ?? NO_NUMBER,
    note: orNull(typed.note),
    amount_open: orNull(typed.open),
    ...(typed.open.trim() === '' || currency === null ? {} : { currency }),
    package_count: orNull(typed.parcels) === null ? null : Number(typed.parcels),
    wanted_day: orNull(typed.day),
    ...(windowed ? { window_from: iso(momentIn(zone, typed.day, typed.from)), window_to: iso(momentIn(zone, typed.day, typed.to)) } : {}),
  };
}

/** A stop just typed, with the place its address is known by. */
export async function knownPlace(ports: Ports, stop: Stop): Promise<Stop> {
  if ((await findPlaces(ports, [stop])) === 0) return stop;
  const now = await ports.get('stops', stop.id);
  return now === null ? stop : stopIn(now);
}
export const typeStop = async (ports: Ports, typed: Typed, zone: string, currency: string | null): Promise<Stop> => {
  const made = await ports.create('stops', typedValues(typed, zone, currency));
  return knownPlace(ports, stopIn(typed.reference.trim() === '' ? await ports.update('stops', String(made['id']), { reference: ownNumber(made['id']) }) : made));
};

/**
 * A place for stops that came without one: the pin their door was given
 * before, else the middle of their town. Only for stops no customer and no
 * driver has been told of. How many got one.
 */
export async function findPlaces(ports: Ports, stops: readonly Stop[]): Promise<number> {
  const bare = stops.filter((one) => one.place === null);
  if (bare.length === 0) return 0;
  const doors = [...new Set(bare.map((one) => one.door).filter((door) => door !== ''))];
  const book = new Map<string, unknown>();
  for (let from = 0; from < doors.length; from += 50) for (const row of await ports.list('addresses', [{ column: 'address_key', op: 'in', value: doors.slice(from, from + 50) }])) if (placeOf(row['place']) !== null) book.set(String(row['address_key']), row['place']);
  const towns = new Map<string, { town: string; country: string | null }>();
  const townOf = (one: Stop): string => `${one.town.toLowerCase()}|${one.country}`;
  for (const one of bare) if (!book.has(one.door) && one.town !== '' && towns.size < 200) towns.set(townOf(one), { town: one.town, country: one.country === '' ? null : one.country });
  const found = towns.size === 0 ? [] : await ports.towns([...towns.values()]);
  const ids = new Map([...towns.keys()].map((key, i) => [key, found[i] ?? null] as const));
  // Those that get the same place are saved together.
  const groups = new Map<string, { place: unknown; state: string; keys: string[] }>();
  for (const one of bare) {
    const town = ids.get(townOf(one)) ?? null;
    const place = book.get(one.door) ?? (town === null ? null : { placeId: town });
    if (place === null) continue;
    const key = `${one.state}|${typeof place === 'string' ? place : JSON.stringify(place)}`;
    const group = groups.get(key) ?? { place, state: one.state, keys: [] };
    group.keys.push(one.id);
    groups.set(key, group);
  }
  let placed = 0;
  for (const group of groups.values()) placed += (await ports.changeEach('stops', group.keys, { place: group.place as never }, group.state)).filter((one) => one.ok).length;
  return placed;
}

/** Puts the pin of an address: on this stop, on every other open stop at the same door, and in the address book, so that it is set once. `where` is a point, or a map link or two numbers as text. */
export async function setPin(ports: Ports, stop: Stop, where: { lat: number; lng: number } | string): Promise<Stop> {
  const place = (typeof where === 'string' ? where.trim() : { lat: where.lat, lng: where.lng }) as never;
  const saved = stopIn(await ports.update('stops', stop.id, { place, ...(stop.pinWrong ? { pin_wrong: false } : {}) }));
  if (saved.door === '' || saved.place === null) return saved;
  const pin = { lat: saved.place.lat, lng: saved.place.lng } as never;
  const [known] = await ports.list('addresses', [{ column: 'address_key', op: 'eq', value: saved.door }]);
  if (known === undefined) await ports.create('addresses', { address_key: saved.door, place: pin });
  else await ports.update('addresses', String(known['id']), { place: pin });
  const same = (await ports.list('stops', [{ column: 'address_key', op: 'eq', value: saved.door }, { column: 'state', op: 'in', value: ['waiting', 'planned'] }])).map(stopIn);
  await each(same.filter((one) => one.id !== saved.id && (one.place === null || one.place.by === 'town')), (one) => ports.update('stops', one.id, { place: pin }));
  return saved;
}

/** Another address for a stop that was typed. The pin of the old one goes; a driver who has the round sees that it changed. */
export async function changeAddress(ports: Ports, stop: Stop, next: Pick<Typed, 'name' | 'line1' | 'line2' | 'postcode' | 'town' | 'phone' | 'email' | 'note'>, now: number): Promise<Stop> {
  const moved = next.line1.trim() !== stop.line1 || next.postcode.trim() !== stop.postcode || next.town.trim() !== stop.town;
  const told = stop.runState === 'ready' || stop.runState === 'out';
  const saved = stopIn(
    await ports.update('stops', stop.id, {
      name: orNull(next.name),
      line1: orNull(next.line1),
      line2: orNull(next.line2),
      postcode: orNull(next.postcode),
      town: orNull(next.town),
      phone: orNull(next.phone),
      email: orNull(next.email),
      note: orNull(next.note),
      ...(moved ? { place: null } : {}),
      ...(told ? { changed_at: iso(now) } : {}),
    }),
  );
  return moved ? knownPlace(ports, saved) : saved;
}
/** Another window. A customer who was told the old one is told again: the stop's round is already let out. */
export const changeWindow = (ports: Ports, stop: Stop, from: number | null, to: number | null, now: number): Promise<unknown> =>
  ports.update('stops', stop.id, { window_from: from === null ? null : iso(from), window_to: to === null ? null : iso(to), kept_from: null, kept_to: null, ...(stop.releasedAt === null ? {} : { released_at: iso(now), changed_at: iso(now) }) });
/** The mail with the day and the link goes out once more. */
export const tellAgain = (ports: Ports, stop: Stop, now: number): Promise<unknown> => ports.update('stops', stop.id, { asked_at: iso(now) });
export const cancelStop = (ports: Ports, stop: Stop): Promise<void> => change(ports, 'stops', stop.id, { state: 'cancelled' }, stop.state);

export interface Answer {
  kind: 'door' | 'neighbour' | 'left' | 'counter' | 'failed';
  byCustomer: boolean;
  toName: string;
  leftAt?: LeftAt | null;
  leftWhere: string;
  reasonId: string | null;
  note: string;
  noProof?: NoProof | null;
  shortPaid?: boolean;
}
/** The last word on a stop in the round it is on, of one kind: what a new one corrects. */
const lastOf = (said: readonly Said[], what: Said['what'], runId: string | null): Said | null => lastSaid(said.filter((one) => one.what === what && one.runId === runId));

/** What became of a stop, entered by the office. An earlier word on it stays and is named as the one it corrects. */
export async function answer(ports: Ports, stop: Stop, said: readonly Said[], given: Answer, at: number): Promise<void> {
  const common = { stop_id: Number(stop.id), by_office: true, said_at: iso(at), note: orNull(given.note), no_proof: given.noProof ?? null };
  if (given.kind === 'failed') {
    const before = lastOf(said, 'try', stop.runId);
    await ports.create('tries', { ...common, reason_id: Number(given.reasonId), ...(before === null ? {} : { replaces_id: Number(before.id) }) });
    return;
  }
  const before = lastOf(said, 'handover', stop.runId);
  await ports.create('handovers', {
    ...common,
    kind: given.kind,
    by_customer: given.kind === 'door' && given.byCustomer,
    to_name: (given.kind === 'door' && !given.byCustomer) || given.kind === 'neighbour' ? orNull(given.toName) : null,
    left_at: given.kind === 'left' ? (given.leftAt ?? null) : null,
    left_where: given.kind === 'left' ? orNull(given.leftWhere) : null,
    short_paid: given.shortPaid === true,
    ...(before === null ? {} : { replaces_id: Number(before.id) }),
  });
}

const settle = (ports: Ports, act: LateAct): Promise<void> => change(ports, 'late_acts', act.id, { state: 'settled' }, 'open');
export const reopen = (ports: Ports, act: LateAct): Promise<void> => change(ports, 'late_acts', act.id, { state: 'open' }, 'settled');
/** Read, and nothing to be done about it. */
export const seen = settle;
/** The reason a driver named, where the shop still has it. */
export const reasonIn = (shop: Shop, act: LateAct): string | null => shop.reasons.find((one) => one.id === act.reasonId)?.id ?? null;

const wordsOn = async (ports: Ports, stop: Stop): Promise<Said[]> => {
  const of = [{ column: 'stop_id', op: 'eq' as const, value: Number(stop.id) }];
  return [...(await ports.list('handovers', of)).map(handoverIn), ...(await ports.list('tries', of)).map(tryIn)];
};

/**
 * The office answers a stop whose driver took "handed over" back. Only a word
 * of its own ends the doubt: settling the driver's message alone would leave
 * the stop between two states for good. So the word comes first.
 */
export async function answerDoubt(ports: Ports, stop: Stop, given: Answer, at: number): Promise<void> {
  await answer(ports, stop, await wordsOn(ports, stop), given, at);
  const open = (await ports.list('late_acts', [{ column: 'stop_ref', op: 'eq', value: Number(stop.id) }, { column: 'state', op: 'eq', value: 'open' }])).map(lateIn);
  await each(open.filter(takesBack), (act) => settle(ports, act));
}
/** It was handed over after all, as the driver had said it first. */
export async function wasDelivered(ports: Ports, stop: Stop): Promise<void> {
  const said = lastOf(await wordsOn(ports, stop), 'handover', stop.runId);
  if (said === null) throw new Meanwhile('stop');
  await answerDoubt(ports, stop, { kind: said.kind as Answer['kind'], byCustomer: said.byCustomer, toName: said.toName, leftAt: said.leftAt, leftWhere: said.leftWhere, reasonId: null, note: said.note, noProof: said.noProof, shortPaid: said.shortPaid }, said.saidAt);
}

/** What a driver's phone said too late is taken as true: the stop comes off the round it was given since, and is delivered, or not. `instead`: it counts in place of what was said before it. */
export async function believe(ports: Ports, shop: Shop, act: LateAct, stop: Stop, instead = false): Promise<void> {
  let now = stop;
  const said = await wordsOn(ports, stop);
  // Another round has it by now, and still stands in the yard: no van drives there twice.
  if (stop.runId !== null && stop.runId !== act.runId && mayComeOff(stop, null) && stop.state !== 'failed') {
    await through(ports, stop, takeOff(stop));
    now = stopIn((await ports.get('stops', stop.id))!);
  }
  const too = { note: act.words, noProof: act.noProof };
  const given: Answer = act.kind === 'try' ? { kind: 'failed', byCustomer: false, toName: '', leftWhere: '', reasonId: reasonIn(shop, act), ...too } : { kind: act.how as Answer['kind'], byCustomer: act.byCustomer, toName: act.toName, leftAt: act.leftAt, leftWhere: act.leftWhere, reasonId: null, shortPaid: act.shortPaid, ...too };
  if (now.state !== 'delivered' || instead) await answer(ports, now, said, given, act.saidAt);
  await settle(ports, act);
}
/** It was not so: the stop stays as it is. One its round left behind waits for a new day already. */
export const dismiss = settle;

/**
 * What says who the customer is goes: the pictures and the mails one by one,
 * all the rest of the stop in the one save that says somebody removed it. The
 * line of the address book goes too, unless another open stop is at that door:
 * then it keeps its pin and loses its note. The delivery itself stays countable.
 */
export async function forget(ports: Ports, stop: Stop, { proofs, messages }: { proofs: readonly { id: string }[]; messages: readonly { id: string }[] }): Promise<void> {
  await each(proofs, (one) => ports.remove('proofs', one.id));
  await each(messages, (one) => ports.remove('messages', one.id));
  const [known] = stop.door === '' ? [] : await ports.list('addresses', [{ column: 'address_key', op: 'eq', value: stop.door }]);
  if (known !== undefined) {
    const others = await ports.list('stops', [{ column: 'address_key', op: 'eq', value: stop.door }, { column: 'state', op: 'in', value: ['waiting', 'planned', 'on_way', 'in_doubt', 'failed'] }]);
    if (others.some((one) => String(one['id']) !== stop.id)) await ports.update('addresses', String(known['id']), { note: null });
    else await ports.remove('addresses', String(known['id']));
  }
  await ports.create('removals', { stop_id: Number(stop.id) });
}

/** What lacked at the door on a stop of its own: it waits, and its customer is told its day as they were the first. Two presses, or two planners, make one. */
export async function bringRest(ports: Ports, stop: Stop, items: readonly Item[]): Promise<Stop> {
  const once = `rest-${stop.id}`;
  const lacking = items.filter((one) => lackOf(one) > 0);
  const find = async (): Promise<Stop | null> => (await ports.list('stops', [{ column: 'import_key', op: 'eq', value: once }])).map(stopIn)[0] ?? null;
  let made = await find();
  if (made === null) {
    try {
      made = stopIn(await ports.create('stops', { ...sameDoor(stop), import_key: once }));
    } catch (caught) {
      if (refusalOf(caught).code !== 'UNIQUE_VIOLATION') throw caught;
      made = await find();
      if (made === null) throw caught;
    }
  }
  // Somebody stopped half way: only the things that are not there yet.
  const there = new Set((await ports.list('stop_items', [{ column: 'stop_id', op: 'eq', value: Number(made.id) }])).map((row) => String(row['import_key'] ?? '')));
  for (const item of lacking) {
    const key = `${made.id}|${item.id}`;
    if (!there.has(key)) await ports.create('stop_items', { stop_id: Number(made.id), import_key: key, name: item.name, quantity: String(lackOf(item)), unit: orNull(item.unit) });
  }
  await settleRest(ports, stop);
  return made;
}
/** Nothing more is brought. */
export const settleRest = (ports: Ports, stop: Stop): Promise<unknown> => ports.update('stops', stop.id, { rest_settled: true });

export interface Copied {
  rounds: readonly Round[];
  /** Orders that wait and go to a door of last week's round. */
  matched: number;
  /** Typed stops made again for this day. */
  made: number;
}
/**
 * Last week's rounds again: their names, vans, drivers and times. A stop that
 * was typed is made again with its things; an order comes from its shop, so
 * one that waits for the same door is put where that door was.
 */
export async function copyRounds(ports: Ports, shop: Shop, last: readonly Round[], lastStops: readonly Stop[], waiting: readonly Stop[], today: readonly Round[], day: string, { zone, now }: When): Promise<Copied> {
  let left = [...waiting];
  let [matched, made] = [0, 0];
  const rounds: Round[] = [];
  for (const round of last) {
    const startsAt = onDay(zone, round.startsAt, day);
    const endsAt = startsAt + (round.endsAt - round.startsAt);
    const taken = [...today, ...rounds];
    const van = shop.vans.find((one) => one.id === round.vanId);
    const driverId = round.driverId ?? round.droveId;
    const vanId = van !== undefined && van.active && !van.barred && !taken.some((one) => one.vanId === van.id && meets(one, startsAt, endsAt)) ? van.id : null;
    // Whoever is ill that day is not put on a round by a copy.
    const driver = shop.drivers.find((one) => one.userId === driverId && !['away', 'notNow'].includes(offOn(one, day) ?? ''));
    const drives = driver !== undefined && !taken.some((one) => one.driverId === driver.userId && meets(one, startsAt, endsAt)) ? driver.userId : null;
    const copy = await newRound(ports, shop, taken, day, round.name, startsAt, { vanId, driverId: drives, endsAt, note: round.note });
    const line: Stop[] = [];
    for (const old of lastStops.filter((one) => one.runId === round.id && rides(one)).sort(inOrder)) {
      const same = old.door === '' ? [] : left.filter((one) => one.door === old.door && (dayFor(one) === null || dayFor(one)! <= day));
      if (same.length > 0) {
        line.push(...same);
        matched += same.length;
        left = left.filter((one) => !same.includes(one));
      } else if (old.sourceTable === null && !old.emptied) {
        line.push(await again(ports, old, day, zone));
        made += 1;
      }
    }
    await putStops(ports, copy, [], line, { zone, now });
    rounds.push(copy);
  }
  return { rounds, matched, made };
}

/** Who, where and under which number: what a second stop at the same door has from the first. */
const sameDoor = (old: Stop): Values => ({
  name: orNull(old.name),
  line1: orNull(old.line1),
  line2: orNull(old.line2),
  postcode: orNull(old.postcode),
  town: orNull(old.town),
  country: orNull(old.country),
  phone: orNull(old.phone),
  email: orNull(old.email),
  language: orNull(old.language),
  reference: old.reference,
  note: orNull(old.note),
  place: (old.place === null || old.place.by === 'town' ? null : { lat: old.place.lat, lng: old.place.lng }) as never,
});

/** A typed stop once more, for another day, with what is handed over there. */
async function again(ports: Ports, old: Stop, day: string, zone: string): Promise<Stop> {
  const from = old.from === null || old.to === null ? null : onDay(zone, old.from, day);
  const made = stopIn(
    await ports.create('stops', {
      ...sameDoor(old),
      package_count: old.parcels,
      wanted_day: day,
      ...(from === null ? {} : { window_from: iso(from), window_to: iso(from + (old.to! - old.from!)) }),
    }),
  );
  const items = (await ports.list('stop_items', [{ column: 'stop_id', op: 'eq', value: Number(old.id) }])).map(itemIn).filter((one) => !one.gone);
  for (const item of items) await ports.create('stop_items', { stop_id: Number(made.id), name: item.name, quantity: item.quantity, unit: orNull(item.unit) });
  return made;
}

export type { Changed };

/** Takes a press back: the stops wait again, with the day and the window they had. */
export const undoPut = (ports: Ports, stops: readonly Stop[]): Promise<PutResult> =>
  takeStopsOff(
    ports,
    stops.map((one) => ({ ...one, state: 'planned' as const })),
    (one) => ({ again_on: one.againOn, again_said: one.againOn, ...(one.noWindow || one.from === null || one.to === null ? {} : { window_from: iso(one.from), window_to: iso(one.to) }) }),
  );
