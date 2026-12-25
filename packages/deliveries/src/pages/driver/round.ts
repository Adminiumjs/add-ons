/**
 * A DRIVER'S ROUND, PUT TOGETHER FROM TWO SIDES: the rows Adminium gave, and
 * what this phone has done since and not all of which Adminium has heard.
 *
 * What became of a stop is read from what was SAID about it, never from its
 * state alone. The acts of the rows and the acts of the waiting list are one
 * row of facts in the order they happened, and the last one counts. So a stop
 * handed over in a stairwell is done at once, stays done while it is sent, and
 * does not jump back for the blink between two answers.
 */
import type { DataRow } from '../shared/host.ts';
import { isHeld, type QueueLine } from './kept/offline.ts';
import { momentOf } from './clock.ts';

export type HandKind = 'door' | 'neighbour' | 'left' | 'counter';
/** The words that mark a line of goods the customer did not take; the office reads them as they are. */
export const NOT_TAKEN = 'Not taken by the customer';
/**
 * Two late messages that are the driver's own and answer no refusal. Only the
 * office takes a hand-over back, so a driver who pressed it by mistake says so
 * beside it, and what came of the stop after that the same way.
 */
export const BY_MISTAKE = 'Pressed by mistake';
export const NOT_AFTER_ALL = 'Not handed over after all';

export interface Round {
  id: string;
  name: string;
  day: string;
  state: 'ready' | 'out' | 'done';
  vanId: string | null;
  startsAt: number | null;
  leftAt: number | null;
  backAt: number | null;
  note: string;
  /** As Adminium counts them: all there is once the stops are gone from the phone. */
  delivered: number;
  failed: number;
  /** Over for Adminium too, and not only on this phone. */
  over: boolean;
}

export interface Goods {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  /** Taken out of the order. */
  gone: boolean;
  short: number;
  damaged: number;
  notTaken: boolean;
}

/** One thing said about a stop. */
export interface Act {
  type: 'handover' | 'try' | 'mistake';
  /** The row it is, once Adminium has it. */
  rowId: string | null;
  /** The line of the waiting list it is, while this phone keeps one. */
  lineId: string | null;
  at: number;
  kind: HandKind | null;
  byCustomer: boolean;
  who: string;
  where: string;
  note: string;
  reasonId: string | null;
  byName: string;
  heard: boolean;
  /** Said to the office beside the stop, not on it. */
  late: boolean;
}

export interface Stop {
  id: string;
  runId: string;
  /** The number on the parcel, the list and the map. */
  n: number;
  name: string;
  phone: string;
  line1: string;
  line2: string;
  postcode: string;
  town: string;
  country: string;
  place: { lat: number; lng: number } | null;
  reference: string;
  note: string;
  open: string | null;
  currency: string | null;
  from: number | null;
  to: number | null;
  recalled: boolean;
  /** When the shop last changed something here while the round was out. */
  changedAt: number | null;
  hasMail: boolean;
  pinWrong: boolean;
  onWayAt: number | null;
  goods: Goods[];
  acts: Act[];
  now: 'open' | 'way' | 'delivered' | 'failed';
  /** The act that made it so. */
  last: Act | null;
}

export interface Rows {
  runs: readonly DataRow[];
  stops: readonly DataRow[];
  items: readonly DataRow[];
  handovers: readonly DataRow[];
  tries: readonly DataRow[];
  lateActs: readonly DataRow[];
}

export const text = (value: unknown): string => (value === null || value === undefined ? '' : String(value));
export const idOf = (value: unknown): string | null => (value === null || value === undefined || value === '' ? null : String(value));
export const yes = (value: unknown): boolean => value === true || value === 1 || value === '1' || value === 'true';
const count = (value: unknown): number => {
  const found = Number(value ?? 0);
  return Number.isFinite(found) ? found : 0;
};

export function placeOf(value: unknown): { lat: number; lng: number } | null {
  let held: unknown = value;
  if (typeof held === 'string') {
    try {
      held = JSON.parse(held);
    } catch {
      return null;
    }
  }
  if (held === null || typeof held !== 'object') return null;
  const { lat, lng } = held as { lat?: unknown; lng?: unknown };
  if (lat === null || lat === undefined || lng === null || lng === undefined || lat === '' || lng === '') return null;
  const [a, b] = [Number(lat), Number(lng)];
  return Number.isFinite(a) && Number.isFinite(b) ? { lat: a, lng: b } : null;
}

/** What a line of the waiting list carries for the screens; never an address. */
export interface Meta {
  run: string;
  stop?: string;
  n?: number;
  who?: string;
  /** What was said, in the driver's own words: what the lists show, and what the office reads if it is refused. */
  words?: string;
  /** The reason of a stop not delivered. */
  reason?: string;
  /** Written once a line is refused: why, and who was there first. */
  why?: Why;
  by?: string;
  at?: string;
  /** On a message to the office about a refused line: that line. */
  of?: string;
  /** For a picture: how large it is, and the line of its act. */
  bytes?: number;
  act?: string;
}
/** Why something said on the phone was not taken. */
export type Why = 'already' | 'moved' | 'over' | 'other';
export const metaOf = (line: QueueLine): Meta => line.meta as unknown as Meta;
const valuesOf = (line: QueueLine): Record<string, unknown> => line.op.values ?? {};
/** A line that says something of the round; what the list wrote by itself after a refusal does not. */
const counts = (line: QueueLine): boolean => line.state !== 'refused' && line.kind !== 'late';

type Told = Pick<Act, 'rowId' | 'lineId' | 'heard' | 'late'>;
const handoverOf = (row: Record<string, unknown>, more: Told): Act => ({
  type: 'handover', at: momentOf(row['said_at']) ?? 0, kind: (idOf(row['kind']) as HandKind | null) ?? null, byCustomer: yes(row['by_customer']), who: text(row['to_name']), where: text(row['left_where']), note: text(row['note']), reasonId: null, byName: text(row['by_name']), ...more,
});
const tryOf = (row: Record<string, unknown>, more: Told): Act => ({
  type: 'try', at: momentOf(row['said_at']) ?? 0, kind: null, byCustomer: false, who: '', where: '', note: text(row['note']), reasonId: idOf(row['reason_id']), byName: text(row['by_name']), ...more,
});
const mistakeOf = (row: Record<string, unknown>, more: Told): Act => ({
  type: 'mistake', at: momentOf(row['said_at']) ?? 0, kind: null, byCustomer: false, who: '', where: '', note: '', reasonId: null, byName: '', ...more,
});

/**
 * The order things reached Adminium in. MySQL keeps whole seconds, and a phone
 * sends what it kept several to the second: within one they go by the time of
 * the press, and what puts a hand-over right comes after it. Numbers tell only
 * two rows of one table apart.
 */
const byHeard = (a: DataRow, b: DataRow): number =>
  (momentOf(a['received_at']) ?? 0) - (momentOf(b['received_at']) ?? 0) || (momentOf(a['said_at']) ?? 0) - (momentOf(b['said_at']) ?? 0) || Number('stop_ref' in a) - Number('stop_ref' in b) || count(a['id']) - count(b['id']);

const ACT_KINDS = new Set(['handover', 'try', 'mistake']);

/** Everything said about the stops of a round, by stop: first what Adminium has, then what only this phone has. */
function actsOf(runId: string, rows: Rows, lines: readonly QueueLine[]): Map<string, Act[]> {
  const out = new Map<string, Act[]>();
  const add = (stopId: string | null, act: Act): void => {
    if (stopId !== null) out.set(stopId, [...(out.get(stopId) ?? []), act]);
  };
  const mine = (row: DataRow, column = 'run_id'): boolean => idOf(row[column]) === runId;
  const heard: [DataRow, Act['type']][] = [
    ...rows.handovers.filter((row) => mine(row)).map((row): [DataRow, Act['type']] => [row, 'handover']),
    ...rows.tries.filter((row) => mine(row)).map((row): [DataRow, Act['type']] => [row, 'try']),
    ...rows.lateActs.filter((row) => mine(row, 'run_ref') && row['why'] === BY_MISTAKE).map((row): [DataRow, Act['type']] => [row, 'mistake']),
    ...rows.lateActs.filter((row) => mine(row, 'run_ref') && row['why'] === NOT_AFTER_ALL).map((row): [DataRow, Act['type']] => [row, 'try']),
  ];
  const there = new Set(heard.map(([row, type]) => `${'stop_ref' in row ? 'late' : type}:${text(row['id'])}`));
  const make = { handover: handoverOf, try: tryOf, mistake: mistakeOf };
  for (const [row, type] of heard.sort(([a], [b]) => byHeard(a, b))) {
    // A late message is no row a correction could name.
    const late = 'stop_ref' in row;
    add(idOf(late ? row['stop_ref'] : row['stop_id']), make[type](row, { rowId: late ? null : idOf(row['id']), lineId: null, heard: true, late }));
  }
  for (const line of lines) {
    const type = line.kind as Act['type'];
    if (!ACT_KINDS.has(line.kind) || !counts(line) || metaOf(line).run !== runId) continue;
    const rowId = idOf(line.row?.['id']);
    const late = line.op.type === 'create' && line.op.table === 'late_acts';
    if (rowId !== null && there.has(`${late ? 'late' : type}:${rowId}`)) continue;
    const act = make[type](valuesOf(line), { rowId: late ? null : rowId, lineId: line.id, heard: line.state === 'sent', late });
    add(metaOf(line).stop ?? null, late ? { ...act, reasonId: metaOf(line).reason ?? null } : act);
  }
  return out;
}

const goodsOf = (row: DataRow, line: QueueLine | undefined): Goods => {
  const said = { ...row, ...(line === undefined ? {} : valuesOf(line)) };
  return { id: text(row['id']), name: text(row['name']), quantity: count(row['quantity']), unit: text(row['unit']), gone: yes(row['gone']), short: count(said['short']), damaged: count(said['damaged']), notTaken: said['item_note'] === NOT_TAKEN };
};

export function roundsOf(rows: Rows, lines: readonly QueueLine[]): Round[] {
  return rows.runs
    .filter((row) => ['ready', 'out', 'done'].includes(text(row['state'])))
    .map((row): Round => {
      const id = text(row['id']);
      const said = (kind: string): QueueLine | undefined => lines.find((line) => line.kind === kind && counts(line) && metaOf(line).run === id);
      const [start, finish] = [said('start'), said('finish')];
      const state = finish !== undefined || row['state'] === 'done' ? 'done' : start !== undefined || row['state'] === 'out' ? 'out' : 'ready';
      return {
        id, name: text(row['name']), day: text(row['day']).slice(0, 10), state,
        vanId: idOf(row['vehicle_id']), startsAt: momentOf(row['starts_at']), note: text(row['note']),
        leftAt: momentOf(row['left_said_at']) ?? momentOf(row['left_at']) ?? momentOf(start === undefined ? null : valuesOf(start)['left_said_at']),
        backAt: momentOf(row['back_said_at']) ?? momentOf(row['back_at']) ?? momentOf(finish === undefined ? null : valuesOf(finish)['back_said_at']),
        delivered: count(row['stops_done']), failed: count(row['stops_failed']),
        over: row['state'] === 'done',
      };
    })
    .sort((a, b) => ({ out: 0, ready: 1, done: 2 })[a.state] - ({ out: 0, ready: 1, done: 2 })[b.state] || (a.startsAt ?? 0) - (b.startsAt ?? 0));
}

export function stopsOf(runId: string, rows: Rows, lines: readonly QueueLine[]): Stop[] {
  const acts = actsOf(runId, rows, lines);
  const mine = rows.stops.filter((row) => idOf(row['run_id']) === runId);
  const order = [...mine].sort((a, b) => (a['position'] === null ? 1e9 : count(a['position'])) - (b['position'] === null ? 1e9 : count(b['position'])) || count(a['id']) - count(b['id']));
  // The office's own numbers where they are whole and each there once, so that both ends of a phone call mean the same stop.
  const places = order.map((row) => count(row['position']));
  const numbered = places.every((place) => place >= 1) && new Set(places).size === places.length;
  const latest = (kind: string, is: (line: QueueLine) => boolean): QueueLine | undefined => [...lines].reverse().find((line) => line.kind === kind && counts(line) && is(line));
  return order.map((row, at): Stop => {
    const id = text(row['id']);
    const about = acts.get(id) ?? [];
    const last = about.at(-1) ?? null;
    const drive = latest('drive', (line) => metaOf(line).stop === id && metaOf(line).run === runId);
    const pin = latest('pin', (line) => metaOf(line).stop === id && metaOf(line).run === runId);
    const state = text(row['state']);
    const onWayAt = momentOf(row['on_way_said_at']) ?? momentOf(row['on_way_at']) ?? momentOf(drive === undefined ? null : valuesOf(drive)['on_way_said_at']);
    const now = last === null
      ? state === 'delivered' || state === 'failed' ? state : state === 'on_way' || drive !== undefined ? 'way' : 'open'
      : last.type === 'handover' ? 'delivered' : last.type === 'try' ? 'failed' : 'open';
    return {
      id, runId, n: numbered ? places[at]! : at + 1,
      name: text(row['name']), phone: text(row['phone']), line1: text(row['line1']), line2: text(row['line2']), postcode: text(row['postcode']), town: text(row['town']), country: text(row['country']),
      place: placeOf(row['place']), reference: text(row['reference']), note: text(row['note']),
      open: count(row['amount_open']) > 0 ? text(row['amount_open']) : null, currency: idOf(row['currency']),
      from: momentOf(row['window_from']), to: momentOf(row['window_to']),
      recalled: yes(row['recalled']), changedAt: momentOf(row['changed_at']), hasMail: yes(row['has_mail']), pinWrong: yes(row['pin_wrong']) || pin !== undefined, onWayAt,
      goods: rows.items.filter((item) => idOf(item['stop_id']) === id).map((item) => goodsOf(item, latest('goods', (line) => line.op.type === 'update' && String(line.op.id) === text(item['id'])))),
      acts: about, now, last,
    };
  });
}

/** What the next one of a kind has to say it corrects: a second word on a stop in the same round is only heard so. */
export const correctsOf = (stop: Stop, type: 'handover' | 'try'): Act | null => [...stop.acts].reverse().find((act) => act.type === type && !act.late) ?? null;
/** Adminium has this stop as handed over, or will: from there only the office takes it back. */
export const isHandedOver = (stop: Stop): boolean => correctsOf(stop, 'handover') !== null;

export const isEnded = (stop: Stop): boolean => stop.now === 'delivered' || stop.now === 'failed';
/** Still to be driven to: not ended, and not called back by the shop. */
export const isOpen = (stop: Stop): boolean => !isEnded(stop) && !stop.recalled;
export const nextOf = (stops: readonly Stop[]): Stop | null => stops.find((stop) => stop.now === 'way' && !stop.recalled) ?? stops.find(isOpen) ?? null;
export const lastNumber = (stops: readonly Stop[]): number => Math.max(stops.length, ...stops.map((stop) => stop.n));

/** What is to be handed over at a stop: a line taken out of the order is not. */
export const toHand = (stop: Stop): Goods[] => stop.goods.filter((goods) => !goods.gone);

export interface ComesBack {
  stop: Stop;
  goods: { name: string; quantity: number; unit: string }[];
  because: 'failed' | 'recalled' | 'damaged' | 'notTaken';
}
/** What must still be in the van when the round is over. */
export function comesBack(stops: readonly Stop[]): ComesBack[] {
  return stops.flatMap((stop): ComesBack[] => {
    const of = (goods: Goods, quantity: number) => ({ name: goods.name, quantity, unit: goods.unit });
    const goods = toHand(stop);
    if (stop.now === 'failed') return [{ stop, goods: goods.map((one) => of(one, Math.max(one.quantity - (one.notTaken ? 0 : one.short), 0))).filter((one) => one.quantity > 0), because: 'failed' }];
    if (stop.now !== 'delivered') return stop.recalled ? [{ stop, goods: stop.goods.map((one) => of(one, one.quantity)), because: 'recalled' }] : [];
    const refused = goods.filter((one) => one.notTaken && one.short > 0).map((one) => of(one, one.short));
    const broken = goods.filter((one) => one.damaged > 0).map((one) => of(one, one.damaged));
    return [
      ...(refused.length === 0 ? [] : [{ stop, goods: refused, because: 'notTaken' as const }]),
      ...(broken.length === 0 ? [] : [{ stop, goods: broken, because: 'damaged' as const }]),
    ];
  });
}

/** A round's sums as this phone knows them. */
export function sums(stops: readonly Stop[]): { delivered: number; failed: number; recalled: number; open: number; ended: number } {
  const [delivered, failed] = [stops.filter((stop) => stop.now === 'delivered').length, stops.filter((stop) => stop.now === 'failed').length];
  return { delivered, failed, recalled: stops.filter((stop) => stop.recalled && !isEnded(stop)).length, open: stops.filter(isOpen).length, ended: delivered + failed };
}

export const namesPicture = (line: QueueLine): boolean => Object.values(valuesOf(line)).some(isHeld);
