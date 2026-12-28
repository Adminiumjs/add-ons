/**
 * THE FACTS AS ROWS, in Adminium's own format for a sample.
 *
 * NOW. One round is on the road and one has just come back, whenever the
 * sample is added: their times count from that moment, not from the clock on
 * the wall. What is still to come is rounded to the half hour, as a shop says
 * it. What is over cannot be, so the stops that ended today have no window.
 *
 * TOMORROW is the next day but a Sunday, on which the add-on is set not to
 * deliver: added on a Saturday, it is the Monday.
 *
 * WHAT A PRESS WOULD HAVE WRITTEN is written here: a sample's rows are taken
 * as history, no ledger runs on them and nobody is told. A test hands the same
 * presses to the ledger and compares.
 */
import { keyOf } from '../src/shared/address.ts';
import { HAS_GONE, MANY_AHEAD } from '../src/shared/stages.ts';
import { accountOf, DEPOT, DRIVERS, FAULTS, GOODS, NAMES, NEXT, NORTH, NORTH_LEFT, OFFICE, PAST, pinOf, SAID, SHOP, SOUTH, SOUTH_BACK, SOUTH_LEFT, TOWNS, VANS, WAITING, type Driver, type OldRound, type Stop, type Van, type Words } from './facts.ts';
import { PICTURES } from './pictures.ts';

export type Row = Record<string, unknown>;
export interface Bundle {
  format: string;
  app: string;
  weekAnchor: string;
  assets: Record<string, { file: string; sha256: string }>;
  tables: readonly { ref: string; rows: readonly Row[]; onlyIfEmpty?: true }[];
}

const ref = (label: string): Row => ({ '@ref': label });
const say = (words: Words): Row => ({ '@t': words });
const ago = (minutes: number): Row => ({ '@ago': minutes % 60 === 0 ? `PT${String(minutes / 60)}H` : `PT${String(minutes)}M` });
const ahead = (minutes: number): Row => ({ '@in': `PT${String(minutes)}M`, '@grid': 30 });
const two = (value: number): string => String(value).padStart(2, '0');
/** A time on a day; minutes past midnight go on into the next one. */
const clock = (day: Row, minutes: number): Row => {
  const over = Math.floor(minutes / 1440);
  const rest = minutes - over * 1440;
  return { ...day, '@day': Number(day['@day']) + over, '@time': `${two(Math.floor(rest / 60))}:${two(rest % 60)}` };
};
/** The anchor is the Thursday: the one nearest to any day lies in the same week, Monday to Sunday. */
const inWeek = (week: number, weekday: number): Row => ({ '@day': week * 7 + weekday - 3, '@week': true });
/** What is written for the next day out: with another day in it on a Saturday. */
const nextOut = (make: (day: Row) => Row): Row => ({ '@byStay': { from: { ...inWeek(0, 5), '@time': '00:00' }, to: { ...inWeek(0, 6), '@time': '00:00' }, before: make({ '@day': 1 }), during: make({ '@day': 2 }), after: make({ '@day': 1 }) } });

const plain = (name: string): string => name.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').normalize('NFD').replace(/[^a-z ]/g, '').trim().replace(/ +/g, '.');
let told = 9;
const phoneOf = (): string => `0171 39200 ${String((told = told === 99 ? 10 : told + 1))}`;

const stops: Row[] = [];
const items: Row[] = [];
const handovers: Row[] = [];
const tries: Row[] = [];
const proofs: Row[] = [];
const lateActs: Row[] = [];

/** Everything of a stop that is there before anybody drives. */
function base(one: Stop, created: Row): Row {
  const middle = TOWNS[one.postcode]!;
  return {
    name: one.name,
    ...(one.phone === false ? {} : { phone: phoneOf() }),
    ...(one.mail === false ? {} : { email: `${plain(one.name)}@example.com` }),
    line1: one.line1,
    postcode: one.postcode,
    address_key: keyOf(one),
    town: middle.town,
    country: 'DE',
    ...(one.pin === 'none' ? {} : { place: one.pin === 'town' ? { placeId: middle.id } : pinOf(one.line1, one.postcode) }),
    reference: one.ref,
    ...(one.note === undefined ? {} : { note: say(one.note) }),
    ...(one.open === undefined ? {} : { amount_open: one.open, currency: 'EUR' }),
    package_count: one.things.length,
    created_at: created,
  };
}
const lacksOf = ({ end }: Stop): { good: string; amount: number } | undefined => (end !== undefined && 'lacks' in end ? end.lacks : undefined);
function add(label: string, one: Stop, created: Row, more: Row): void {
  stops.push({ '@label': label, ...base(one, created), ...more });
  const lacks = lacksOf(one);
  for (const [quantity, good] of one.things) items.push({ stop_id: ref(label), name: say(GOODS[good]), quantity, ...(lacks?.good === good ? { short: lacks.amount } : {}), created_at: created });
}

/** On a round that is out or was: `at` says when something happened, in the minutes the facts count in. */
interface Trip {
  key: string;
  driver: Driver;
  day: Row;
  /** When it was put together and let out. */
  placed: Row;
  released: Row;
  left: Row;
  at: (minutes: number) => Row;
  /** Minutes later than another moment, in the way the facts count. */
  later: (minutes: number, by: number) => number;
  isBefore: (a: number, b: number) => boolean;
  window: (hours: readonly [number, number]) => { window_from: Row; window_to: Row };
  created: Row;
  /** When the office called one back, where it did; and when the van was home again. */
  called: number;
  back: Row | null;
  stops: readonly Stop[];
}
function ride(trip: Trip, one: Stop, position: number, before: number | null): void {
  const label = `stop-${trip.key}-${String(position)}`;
  const { end } = one;
  const window = one.window === undefined ? null : trip.window(one.window);
  const { name } = DRIVERS[trip.driver];
  const by = { by_id: accountOf(trip.driver), by_name: name };
  const byOffice = { by_name: OFFICE, by_office: true };
  const mail = one.mail !== false;
  const row: Row = {
    wanted_day: trip.day,
    ...window,
    run_id: ref(`run-${trip.key}`),
    position,
    placed_name: OFFICE,
    placed_at: trip.placed,
    released_at: trip.released,
    loaded_at: trip.left,
    left_news_at: trip.left,
    // As if the mail with the day had gone: nobody waits to be told anything.
    day_mail: HAS_GONE,
    told_at: trip.released,
    told_day: trip.day,
    ...(window === null ? {} : { told_from: window.window_from, told_to: window.window_to }),
  };
  /** Its customer reads the shop's number. */
  const open = { settings_id: ref('settings') };
  const onWay = (at: number): Row => ({ on_way_said_at: trip.at(trip.later(at, -7)), on_way_at: trip.at(trip.later(at, -7)) });

  /** What came of so many things, where it was not all of them. */
  const all = one.things.reduce((sum, [quantity]) => sum + quantity, 0);
  const lacks = lacksOf(one)?.amount ?? 0;
  if (one.called === true) {
    const at = trip.called;
    // It counts those before it as they stood when it was called back, and no further: nobody waits for it any more.
    const still = trip.stops.slice(0, position - 1).filter((other) => other.end === undefined || trip.isBefore(at, other.end.at)).length;
    add(label, one, trip.created, { ...row, ...open, ...(trip.back === null ? { state: 'planned' } : { state: 'withdrawn', closes_at: trip.back }), recalled: true, told_off: 'said', changed_at: trip.at(at), before: Math.min(still, MANY_AHEAD) });
    return;
  }
  if (end === undefined) {
    add(label, one, trip.created, { ...row, ...open, state: one.onWay === true ? 'on_way' : 'planned', ...(one.onWay === true ? { on_way_said_at: ago(6), on_way_at: ago(6) } : {}), before });
    return;
  }

  const shown = { ...row, before: 0, ...onWay(end.at) };
  const at = trip.at(end.at);
  const pressed = `act-${trip.key}-${String(position)}`;
  if (end.how === 'failed') {
    const missed = { outcome: end.reason, ended_how: end.reason, ended_at: at, ended_heard_at: at };
    if (end.then === undefined) add(label, one, trip.created, { ...shown, ...open, state: 'failed', ...missed });
    else if (end.then === 'cancelled') add(label, one, trip.created, { ...shown, ...open, state: 'cancelled', told_off: 'said', ...missed, closes_at: trip.at(trip.later(end.at, 1440)) });
    else {
      const got = trip.at(end.then.at);
      add(label, one, trip.created, { ...shown, ...open, state: 'delivered', outcome: end.then.how, ended_how: end.then.how, ended_at: got, ended_heard_at: got, closes_at: got, told_delivered: mail });
      handovers.push({ stop_id: ref(label), kind: end.then.how, by_customer: true, said_at: got, received_at: got, ...(end.then.how === 'counter' ? byOffice : by), kept_from: got, created_at: got });
    }
    // Handed over later: the driver had told the office, and it was the office that wrote down why it did not go the first time.
    const said = typeof end.then === 'object' ? byOffice : by;
    tries.push({ '@label': pressed, stop_id: ref(label), reason_id: ref(`reason-${end.reason}`), ...(end.note === undefined ? {} : { note: say(end.note) }), said_at: at, received_at: at, ...said, kept_from: at, created_at: at });
    return;
  }

  const heard = trip.at('heard' in end && end.heard !== undefined ? end.heard : end.at);
  const act: Row = { '@label': pressed, stop_id: ref(label), kind: end.how === 'doubt' ? 'door' : end.how, said_at: at, received_at: heard, ...by, kept_from: heard, created_at: heard };
  if (end.how === 'doubt') {
    add(label, one, trip.created, { ...shown, ...open, state: 'in_doubt', ended_heard_at: heard, closes_at: heard });
    handovers.push({ ...act, by_customer: true });
    const back = trip.at(end.back);
    lateActs.push({ stop_ref: ref(label), stop_id: ref(label), run_ref: ref(`run-${trip.key}`), kind: 'handover', why: 'mistake', how: 'door', by_customer: true, said_at: back, received_at: back, words: say(end.words), ...by });
    return;
  }
  const left = end.how === 'left' ? { left_at: end.place, left_where: end.where } : {};
  add(label, one, trip.created, {
    ...shown,
    ...open,
    state: 'delivered',
    outcome: lacks === 0 ? end.how : `${String(all - lacks)}/${String(all)}`,
    ended_how: end.how === 'left' && end.place !== undefined ? `left_${end.place}` : end.how,
    ...(end.how === 'left' && end.where !== undefined ? { left_note: say(end.where) } : {}),
    ended_at: at,
    ended_heard_at: heard,
    closes_at: heard,
    told_delivered: mail,
  });
  const to = 'to' in end ? end.to : undefined;
  handovers.push({ ...act, ...(end.how === 'door' && to === undefined ? { by_customer: true } : {}), ...(to === undefined ? {} : { to_name: to }), ...(left.left_at === undefined ? {} : { left_at: left.left_at }), ...(left.left_where === undefined ? {} : { left_where: say(left.left_where) }) });
  if (end.how === 'left') proofs.push({ handover_id: ref(pressed), kind: 'photo', file: { '@asset': end.place ?? 'bench' }, said_at: at, received_at: heard });
}

/* ── today ───────────────────────────────────────────────────────────── */

const TODAY: Row = { '@day': 0 };
const LAST_NIGHT = { placed: { '@day': -1, '@time': '16:40' }, released: { '@day': -1, '@time': '17:10' }, created: { '@day': -3, '@time': '10:30' } };
const runs: Row[] = [];
/** Told its driver already: the mail to them is no news. */
const known = (driver: Driver, van: Van, starts: Row): Row => ({ driver_mail: HAS_GONE, told_driver: accountOf(driver), told_vehicle: ref(`van-${van}`), told_start: starts });

for (const round of PAST) {
  const day: Row = 'week' in round.when ? inWeek(round.when.week, round.when.weekday) : { '@day': { yesterday: -1, weekBeforeNext: -6, weekBefore: -7 }[round.when.before] };
  old(round, day, round.key === 'last' ? 13 * 60 : 8 * 60);
}
function old(round: OldRound, day: Row, starts: number): void {
  const left = starts + 4;
  const eve: Row = { ...day, '@day': Number(day['@day']) - 1 };
  const [began, back] = [clock(day, starts), clock(day, left + 335)];
  runs.push({
    '@label': `run-${round.key}`, day, name: say(NAMES[round.name]), number: 1, vehicle_id: ref(`van-${round.van}`), drove_id: accountOf(round.driver), depot_id: ref('depot'),
    starts_at: began, ends_at: clock(day, starts + 360), state: 'closed', released_at: clock(eve, 17 * 60 + 5), left_at: clock(day, left), left_said_at: clock(day, left), back_at: back, back_said_at: back,
    ...known(round.driver, round.van, began), created_at: clock(eve, 15 * 60 + 50),
  });
  const trip: Trip = {
    key: round.key, driver: round.driver, day, placed: clock(eve, 16 * 60 + 20), released: clock(eve, 17 * 60 + 5), left: clock(day, left), created: clock(eve, 9 * 60 + 15), called: 65, back, stops: round.stops,
    at: (minutes) => clock(day, left + minutes),
    later: (minutes, by) => minutes + by,
    isBefore: (a, b) => a < b,
    window: ([from, to]) => ({ window_from: clock(day, from * 60), window_to: clock(day, to * 60) }),
  };
  round.stops.forEach((one, at) => ride(trip, one, at + 1, 0));
}

const live = (key: string, driver: Driver, left: number, called: number, back: Row | null, all: readonly Stop[]): Trip => ({ key, driver, day: TODAY, ...LAST_NIGHT, left: ago(left), at: ago, later: (minutes, by) => minutes - by, isBefore: (a, b) => a > b, called, back, stops: all, window: ([from, to]) => ({ window_from: ahead(from * 60), window_to: ahead(to * 60) }) });
runs.push({
  '@label': 'run-south', day: TODAY, name: say(NAMES.south), number: 2, vehicle_id: ref('van-white'), driver_id: accountOf('ruth'), drove_id: accountOf('ruth'), depot_id: ref('depot'),
  starts_at: ago(SOUTH_LEFT + 7), ends_at: ago(SOUTH_BACK - 20), state: 'done', released_at: LAST_NIGHT.released, left_at: ago(SOUTH_LEFT), left_said_at: ago(SOUTH_LEFT), back_at: ago(SOUTH_BACK), back_said_at: ago(SOUTH_BACK),
  ...known('ruth', 'white', ago(SOUTH_LEFT + 7)), created_at: LAST_NIGHT.placed,
});
const south = live('south', 'ruth', SOUTH_LEFT, 175, ago(SOUTH_BACK), SOUTH);
SOUTH.forEach((one, at) => ride(south, one, at + 1, 0));

runs.push({
  '@label': 'run-north', day: TODAY, name: say(NAMES.north), number: 1, vehicle_id: ref('van-green'), driver_id: accountOf('emre'), drove_id: accountOf('emre'), depot_id: ref('depot'),
  starts_at: ago(NORTH_LEFT + 5), ends_at: ahead(240), state: 'out', released_at: LAST_NIGHT.released, left_at: ago(NORTH_LEFT), left_said_at: ago(NORTH_LEFT),
  ...known('emre', 'green', ago(NORTH_LEFT + 5)), created_at: LAST_NIGHT.placed,
});
const north = live('north', 'emre', NORTH_LEFT, 41, null, NORTH);
const stillOpen = NORTH.filter((one) => one.end === undefined && one.called !== true);
NORTH.forEach((one, at) => ride(north, one, at + 1, stillOpen.includes(one) ? Math.min(stillOpen.indexOf(one), MANY_AHEAD) : null));

/* ── tomorrow, and what waits ────────────────────────────────────────── */

// It has its driver already: Adminium lets nobody be chosen who has no account here, and the sample's drivers have none.
runs.push({ '@label': 'run-next', name: say(NAMES.extra), number: 1, vehicle_id: ref('van-white'), driver_id: accountOf('ruth'), depot_id: ref('depot'), state: 'planning', created_at: ago(95), ...nextOut((day) => ({ day, starts_at: clock(day, 8 * 60), ends_at: clock(day, 14 * 60) })) });
const wished = (one: Stop, day: Row): Row => ({ wanted_day: day, ...(one.window === undefined ? {} : { window_from: clock(day, one.window[0] * 60), window_to: clock(day, one.window[1] * 60) }) });
NEXT.forEach((one, at) => add(`stop-next-${String(at + 1)}`, one, { '@day': -1, '@time': '11:20' }, { settings_id: ref('settings'), state: 'planned', run_id: ref('run-next'), position: at + 1, placed_name: OFFICE, placed_at: ago(92), ...nextOut((day) => wished(one, day)) }));
WAITING.forEach((one, at) => add(`stop-waits-${String(at + 1)}`, one, ago(205 + at * 47), { settings_id: ref('settings'), state: 'waiting', ...(one.day === 'next' ? nextOut((day) => wished(one, day)) : wished(one, { '@day': 5 })) }));

/* ── the firm ────────────────────────────────────────────────────────── */

const settings: Row[] = [{ '@label': 'settings', '@onlyIfEmpty': true, '@fillEmpty': true, business_name: SHOP.name, phone: SHOP.phone, reply_to: SHOP.mail }];
const longAgo = { created_at: { '@month': -14, '@dom': 3, '@time': '09:00' } };
const depots: Row[] = [{ '@label': 'depot', name: DEPOT.name, line1: DEPOT.line1, postcode: DEPOT.postcode, town: DEPOT.town, country: DEPOT.country, place: { lat: DEPOT.lat, lng: DEPOT.lng }, ...longAgo }];
const vehicles = Object.entries(VANS).map(([key, van]): Row => ({ '@label': `van-${key}`, name: say(van.name), plate: van.plate, over_2_8t: van.heavy, max_stops: van.most, inspection_due: { '@day': van.inspection }, service_due: { '@day': van.service }, depot_id: ref('depot'), ...longAgo }));
const faults: Row[] = [
  { vehicle_id: ref('van-green'), text: say(FAULTS.light), state: 'fixed', raised_by: accountOf('emre'), raised_name: DRIVERS.emre.name, fixed_at: { '@day': -16, '@time': '16:30' }, fixed_name: OFFICE, fixed_note: say(FAULTS.lightFixed), created_at: { '@day': -17, '@time': '14:05' } },
  { vehicle_id: ref('van-white'), text: say(FAULTS.door), state: 'open', raised_by: accountOf('ruth'), raised_name: DRIVERS.ruth.name, created_at: ago(SOUTH_BACK - 4) },
];
const drivers = (Object.keys(DRIVERS) as Driver[]).map((who): Row => ({ user_id: accountOf(who), name: DRIVERS[who].name, phone: DRIVERS[who].phone, ...(who === 'piet' ? { presence: 'away', away_from: { '@day': -1 }, away_to: { '@day': 3 } } : {}), ...longAgo }));
/** What the shop has learned of a door, for whoever types a stop there again. */
const addresses = NORTH.filter((one) => one.note === SAID.bell || one.note === SAID.garage).map((one): Row => ({ address_key: keyOf(one), place: pinOf(one.line1, one.postcode), note: say(one.note!), set_by: OFFICE, last_used_at: LAST_NIGHT.placed }));

/** Parents first: a row only names one that stands above it. */
export function buildSample(): Bundle {
  return {
    format: 'adminium.sample/1',
    app: 'deliveries',
    weekAnchor: 'thu',
    assets: PICTURES,
    tables: [
      { ref: 'settings', rows: settings },
      { ref: 'depots', rows: depots },
      { ref: 'vehicles', rows: vehicles },
      { ref: 'vehicle_faults', rows: faults },
      { ref: 'drivers', rows: drivers },
      { ref: 'runs', rows: runs },
      { ref: 'stops', rows: stops },
      { ref: 'stop_items', rows: items },
      { ref: 'handovers', rows: handovers },
      { ref: 'tries', rows: tries },
      { ref: 'proofs', rows: proofs },
      { ref: 'late_acts', rows: lateActs },
      { ref: 'addresses', rows: addresses },
    ],
  };
}
