/** The rows the office reads, as the screens use them. What a reader may not see is empty here, never an error. */
import type { Place } from '../../../order/way.ts';
import { stageOf, type Stage } from '../../../shared/stages.ts';
import type { DataRow } from '../../shared/host.ts';
import { lawIn, type Law } from '../../../shared/days.ts';
import { leftAtOf, noProofOf, type LeftAt, type NoProof } from '../../../shared/doorstep.ts';
import { LATE_WHY, saysTakenBack } from '../../../shared/late.ts';
import { inOrder as actsInOrder, lastOf } from '../../../shared/order-of-acts.ts';
import { momentOf } from './time.ts';
import { NO_CLOCK, type MailClock } from '../../shared/mail-clock.ts';

const text = (value: unknown): string => (value === null || value === undefined ? '' : String(value));
const count = (value: unknown): number => Number(value ?? 0) || 0;
const some = (value: unknown): number | null => (value === null || value === undefined || value === '' || Number.isNaN(Number(value)) ? null : Number(value));
export const yes = (value: unknown): boolean => value === true || value === 1 || value === '1' || value === 'true';
const idOf = (value: unknown): string | null => (value === null || value === undefined || value === '' ? null : String(value));
const dayOf = (value: unknown): string | null => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null);

export function placeOf(value: unknown): Place | null {
  let held: unknown = value;
  if (typeof held === 'string') {
    try {
      held = JSON.parse(held);
    } catch {
      return null;
    }
  }
  if (typeof held !== 'object' || held === null) return null;
  const { lat, lng, by } = held as { lat?: unknown; lng?: unknown; by?: unknown };
  const at = [Number(lat), Number(lng)] as const;
  if (lat === null || lng === null || lat === undefined || lng === undefined || Number.isNaN(at[0]) || Number.isNaN(at[1])) return null;
  return { lat: at[0], lng: at[1], by: by === 'town' ? 'town' : 'exact' };
}

export type StopState = 'waiting' | 'planned' | 'on_way' | 'in_doubt' | 'delivered' | 'failed' | 'withdrawn' | 'cancelled';
export type RunState = 'planning' | 'ready' | 'out' | 'done' | 'closed' | 'dropped';

export interface Stop {
  id: string;
  name: string;
  phone: string;
  email: string;
  line1: string;
  line2: string;
  postcode: string;
  town: string;
  country: string;
  language: string;
  place: Place | null;
  /** The address in short: two stops with the same one are one door. */
  door: string;
  reference: string;
  note: string;
  open: string | null;
  currency: string;
  parcels: number | null;
  wantedDay: string | null;
  againOn: string | null;
  from: number | null;
  to: number | null;
  /** Came off its round and has no new day: `from` and `to` are what it had, and its customer reads none. */
  noWindow: boolean;
  sourceTable: string | null;
  sourceRow: string | null;
  changedAt: number | null;
  recalled: boolean;
  needsLook: boolean;
  runId: string | null;
  /** The round that went on or ended without it. */
  leftRunId: string | null;
  position: number | null;
  /** When the van should be there, worked out as its order went on the next round by itself. */
  comesAt: number | null;
  runState: RunState | null;
  runDay: string | null;
  releasedAt: number | null;
  /** Its customer was told a day. */
  toldAt: number | null;
  /** They were told since that nobody comes on it. */
  toldOff: boolean;
  loadedAt: number | null;
  onWayAt: number | null;
  onWaySaidAt: number | null;
  state: StopState;
  stage: Stage | null;
  endedAt: number | null;
  outcome: string;
  /** How it was handed over, whatever `outcome` says of how much. */
  endedHow: string;
  /** Of so many things so many were handed over; empty where it was all of them. */
  part: { in: number; all: number } | null;
  /** What lacked at the door is not settled yet. */
  restOpen: boolean;
  tries: number;
  pinWrong: boolean;
  pinNote: string;
  /** Which copy of a round it was typed again for, and from which stop. */
  copied: string | null;
  /** A person's details were removed from it. */
  emptied: boolean;
  createdAt: number | null;
  /** Who put it on its round, and when, where Adminium keeps that. */
  placedBy: string;
  placedAt: number | null;
}

export const stopIn = (row: DataRow): Stop => ({
  id: text(row['id']),
  name: text(row['name']),
  phone: text(row['phone']),
  email: text(row['email']),
  line1: text(row['line1']),
  line2: text(row['line2']),
  postcode: text(row['postcode']),
  town: text(row['town']),
  country: text(row['country']),
  language: text(row['language']),
  place: placeOf(row['place']),
  door: text(row['address_key']),
  reference: text(row['reference']),
  note: text(row['note']),
  open: some(row['amount_open']) === null ? null : text(row['amount_open']),
  currency: text(row['currency']),
  parcels: some(row['package_count']),
  wantedDay: dayOf(row['wanted_day']),
  againOn: dayOf(row['again_on']),
  from: momentOf(row['window_from']) ?? momentOf(row['kept_from']),
  to: momentOf(row['window_to']) ?? momentOf(row['kept_to']),
  noWindow: momentOf(row['window_from']) === null && momentOf(row['kept_from']) !== null,
  sourceTable: idOf(row['source_table']),
  copied: text(row['import_key']).startsWith('copy-') ? text(row['import_key']) : null,
  sourceRow: idOf(row['source_row']),
  changedAt: momentOf(row['changed_at']),
  recalled: yes(row['recalled']),
  needsLook: yes(row['needs_look']),
  runId: idOf(row['run_id']),
  leftRunId: idOf(row['left_run_id']),
  position: some(row['position']),
  comesAt: momentOf(row['comes_at']),
  runState: idOf(row['run_state']) as RunState | null,
  runDay: dayOf(row['run_day']),
  releasedAt: momentOf(row['released_at']),
  toldAt: momentOf(row['told_at']),
  toldOff: row['told_off'] === 'said',
  loadedAt: momentOf(row['loaded_at']),
  onWayAt: momentOf(row['on_way_at']),
  onWaySaidAt: momentOf(row['on_way_said_at']),
  state: text(row['state']) as StopState,
  stage: stageOf(row['stage']),
  endedAt: momentOf(row['ended_at']),
  outcome: text(row['outcome']),
  endedHow: text(row['ended_how']),
  part: some(row['part_in']) === null || some(row['part_all']) === null ? null : { in: count(row['part_in']), all: count(row['part_all']) },
  restOpen: yes(row['rest_open']),
  tries: count(row['tries_count']),
  pinWrong: yes(row['pin_wrong']),
  pinNote: text(row['pin_note']),
  emptied: yes(row['emptied']),
  createdAt: momentOf(row['created_at']),
  placedBy: text(row['placed_name']),
  placedAt: momentOf(row['placed_at']),
});

/** How many minutes after its window an order that went on the next round by itself will be there; 0 where it is in time, over, or was put there by hand. */
export const minutesLate = (stop: Stop): number =>
  stop.comesAt === null || stop.to === null || stop.runId === null || !['planned', 'on_way'].includes(stop.state) ? 0 : Math.max(0, Math.ceil((stop.comesAt - stop.to) / 60_000));

export interface Round {
  id: string;
  day: string;
  /** Empty until somebody gives it one: `roundName` says what it is called. */
  name: string;
  number: number | null;
  vanId: string | null;
  /** Whoever drives it now, as they sign in; empty once it is closed. */
  driverId: string | null;
  droveId: string | null;
  depotId: string | null;
  startsAt: number;
  endsAt: number;
  state: RunState;
  note: string;
  releasedAt: number | null;
  leftAt: number | null;
  backAt: number | null;
  backSaidAt: number | null;
  /** Every stop it had, those it left behind among them. */
  all: number;
  open: number;
  done: number;
  failed: number;
  endReason: string;
  /** Which round it is a copy of, for which day; and whether that copy is not finished. */
  copyKey: string | null;
  copying: boolean;
}

export const roundIn = (row: DataRow): Round => ({
  id: text(row['id']),
  day: dayOf(row['day']) ?? '',
  name: text(row['name']),
  number: some(row['number']),
  vanId: idOf(row['vehicle_id']),
  driverId: idOf(row['driver_id']),
  droveId: idOf(row['drove_id']),
  depotId: idOf(row['depot_id']),
  startsAt: momentOf(row['starts_at']) ?? 0,
  endsAt: momentOf(row['ends_at']) ?? 0,
  state: text(row['state']) as RunState,
  note: text(row['note']),
  releasedAt: momentOf(row['released_at']),
  leftAt: momentOf(row['left_said_at']) ?? momentOf(row['left_at']),
  backAt: momentOf(row['back_at']),
  backSaidAt: momentOf(row['back_said_at']),
  all: count(row['stops_all']) + count(row['stops_left']) + count(row['stops_late']),
  open: count(row['stops_open']),
  done: count(row['stops_done']) + count(row['stops_late']),
  failed: count(row['stops_failed']) + count(row['stops_left']),
  endReason: text(row['end_reason']),
  copyKey: idOf(row['copy_key']),
  copying: yes(row['copying']),
});

export interface Van {
  id: string;
  name: string;
  maxStops: number | null;
  depotId: string | null;
  active: boolean;
  barred: boolean;
  fault: { text: string; since: number | null } | null;
}
export interface Driver {
  userId: string;
  name: string;
  active: boolean;
  /** The days they usually drive, 1 for Monday; empty for any. */
  days: string;
  awayFrom: string | null;
  awayTo: string | null;
}
export interface Depot {
  id: string;
  name: string;
  place: Place | null;
  active: boolean;
}
export interface Reason {
  id: string;
  code: string;
  name: string;
  names: Readonly<Record<string, string>>;
  again: boolean;
  active: boolean;
}
export interface Settings {
  businessName: string;
  windowMinutes: number;
  proofDoor: string;
  amountShown: boolean;
  tellPlanned: boolean;
  tellLeft: boolean;
  /** The time zone somebody looked at and found right, for an Adminium that does not say which one its mails use. */
  clockSaid: string;
  /** Somebody went through the set-up to its end. */
  setUp: boolean;
}

export interface Item {
  id: string;
  stopId: string;
  name: string;
  quantity: string;
  unit: string;
  gone: boolean;
  short: number;
  damaged: number;
  /** Of what is short: it was there, and its customer did not want it. It is on the van. */
  notWanted: boolean;
  note: string;
}
export const itemIn = (row: DataRow): Item => ({ id: text(row['id']), stopId: text(row['stop_id']), name: text(row['name']), quantity: text(row['quantity']), unit: text(row['unit']), gone: yes(row['gone']), short: count(row['short']), damaged: count(row['damaged']), notWanted: yes(row['not_wanted']), note: text(row['item_note']) });

export interface Said {
  id: string;
  what: 'handover' | 'try';
  stopId: string;
  runId: string | null;
  kind: string;
  byCustomer: boolean;
  toName: string;
  leftAt: LeftAt | null;
  leftWhere: string;
  reasonId: string | null;
  note: string;
  noProof: NoProof | null;
  shortPaid: boolean;
  byOffice: boolean;
  replaces: string | null;
  saidAt: number;
  receivedAt: number;
  byId: string | null;
  byName: string;
}
const saidIn = (what: Said['what'], row: DataRow): Said => ({
  id: text(row['id']),
  what,
  stopId: text(row['stop_id']),
  runId: idOf(row['run_id']),
  kind: text(row['kind']),
  byCustomer: yes(row['by_customer']),
  toName: text(row['to_name']),
  leftAt: leftAtOf(row['left_at']),
  leftWhere: text(row['left_where']),
  reasonId: idOf(row['reason_id']),
  note: text(row['note']),
  noProof: noProofOf(row['no_proof']),
  shortPaid: yes(row['short_paid']),
  byOffice: yes(row['by_office']),
  replaces: idOf(row['replaces_id']),
  saidAt: momentOf(row['said_at']) ?? 0,
  receivedAt: momentOf(row['received_at']) ?? momentOf(row['said_at']) ?? 0,
  byId: idOf(row['by_id']),
  byName: text(row['by_name']),
});
export const handoverIn = (row: DataRow): Said => saidIn('handover', row);
export const tryIn = (row: DataRow): Said => saidIn('try', row);

const heard = (one: Said) => ({ receivedAt: one.receivedAt, saidAt: one.saidAt, beside: false, id: Number(one.id) });
/** The last of these words, by the order the phone and the ledger go by too. */
export const lastSaid = (said: readonly Said[]): Said | null => lastOf(said, heard);
/** Said before the other. */
export const saidBefore = (a: Said, b: Said): boolean => actsInOrder(heard(a), heard(b)) < 0;

/** Why a phone's word stands beside the stop. */
export type Why = keyof typeof LATE_WHY;
export interface LateAct {
  id: string;
  stopId: string | null;
  runId: string | null;
  kind: 'handover' | 'try' | 'start' | 'finish';
  saidAt: number;
  receivedAt: number;
  /** What the driver wrote beside it. */
  words: string;
  why: Why;
  how: Said['kind'];
  byCustomer: boolean;
  toName: string;
  leftAt: LeftAt | null;
  leftWhere: string;
  noProof: NoProof | null;
  shortPaid: boolean;
  reasonId: string | null;
  open: boolean;
  byId: string | null;
  byName: string;
  settledBy: string;
}
export const lateIn = (row: DataRow): LateAct => ({
  id: text(row['id']),
  stopId: idOf(row['stop_ref']),
  runId: idOf(row['run_ref']),
  kind: text(row['kind']) as LateAct['kind'],
  saidAt: momentOf(row['said_at']) ?? 0,
  receivedAt: momentOf(row['received_at']) ?? 0,
  words: text(row['words']),
  why: (text(row['why']) || 'other') as Why,
  how: text(row['how']) || 'door',
  byCustomer: yes(row['by_customer']),
  toName: text(row['to_name']),
  leftAt: leftAtOf(row['left_at']),
  leftWhere: text(row['left_where']),
  noProof: noProofOf(row['no_proof']),
  shortPaid: yes(row['short_paid']),
  reasonId: idOf(row['reason_ref']),
  open: text(row['state']) !== 'settled',
  byId: idOf(row['by_id']),
  byName: text(row['by_name']),
  settledBy: text(row['settled_name']),
});

/** The driver took their own hand-over back. */
export const takesBack = (act: Pick<LateAct, 'why'>): boolean => saysTakenBack(act.why);

export interface Message {
  id: string;
  kind: string;
  status: string;
  to: string;
  at: number;
  why: string;
}
export const messageIn = (row: DataRow): Message => ({ id: text(row['id']), kind: text(row['kind']), status: text(row['status']), to: text(row['to_email']) || text(row['to_phone']), at: momentOf(row['sent_at']) ?? momentOf(row['created_at']) ?? 0, why: text(row['error']) || text(row['skip_reason']) });

export interface Proof {
  id: string;
  of: string;
  kind: string;
  file: string;
  saidAt: number;
  receivedAt: number;
}
export const proofIn = (row: DataRow): Proof => ({ id: text(row['id']), of: idOf(row['handover_id']) === null ? `try ${text(row['try_id'])}` : `handover ${text(row['handover_id'])}`, kind: text(row['kind']), file: text(row['file']), saidAt: momentOf(row['said_at']) ?? 0, receivedAt: momentOf(row['received_at']) ?? 0 });

/** Still to be brought of a line: what lacked or was broken. What its customer did not want is not. */
export const lackOf = (item: Pick<Item, 'gone' | 'short' | 'damaged' | 'notWanted'>): number => (item.gone ? 0 : (item.notWanted ? 0 : item.short) + item.damaged);
/** The round it is on, or the last one it was on. */
export const roundIdOf = (stop: Pick<Stop, 'runId' | 'leftRunId'>): string | null => stop.runId ?? stop.leftRunId;

/** The day a stop that waits is for: the new one it was given, or the one it was wished for. */
export const dayFor = (stop: Stop): string | null => stop.againOn ?? stop.wantedDay;
/** By their place in the round; one that has none stands after the others. */
export const inOrder = (a: Stop, b: Stop): number => (a.position ?? 1e9) - (b.position ?? 1e9) || Number(a.id) - Number(b.id);
/** The number each stop is called by. Once a round is let out it is the number the driver's phone shows, so that both ends of a call mean the same door; before that they are counted through. */
export function numbersOf(round: Pick<Round, 'state'>, line: readonly Stop[]): ReadonlyMap<string, number> {
  const places = line.map((one) => one.position ?? 0);
  const kept = round.state !== 'planning' && places.every((one) => one > 0) && new Set(places).size === places.length;
  return new Map(line.map((one, at) => [one.id, kept ? one.position! : at + 1] as const));
}
export const isOver = (stop: Pick<Stop, 'state'>): boolean => stop.state === 'delivered' || stop.state === 'failed';
/** Handed over, and taken back by its driver: nobody knows until somebody says what became of it. It is neither done nor still to be driven to. */
export const inDoubt = (stop: Pick<Stop, 'state'>): boolean => stop.state === 'in_doubt';
/** Counts for its round: one taken back or cancelled does not. */
export const rides = (stop: Stop): boolean => ['planned', 'on_way', 'in_doubt', 'delivered', 'failed'].includes(stop.state);

export interface Shop {
  settings: Settings;
  vans: readonly Van[];
  drivers: readonly Driver[];
  /** On the list by name alone: nobody signs in as them yet, so no round can be theirs. */
  unsigned: readonly { id: string; name: string }[];
  depots: readonly Depot[];
  reasons: readonly Reason[];
  /** The days, windows and areas the shop keeps to. */
  law: Law;
  /** The clock customers read. */
  clock: MailClock;
}

export function shopIn(rows: { clock?: MailClock;  settings: DataRow | null; vehicles: readonly DataRow[]; faults: readonly DataRow[]; drivers: readonly DataRow[]; depots: readonly DataRow[]; reasons: readonly DataRow[]; windows?: readonly DataRow[]; closed?: readonly DataRow[]; areas?: readonly DataRow[] }): Shop {
  const set = rows.settings ?? {};
  const flag = (column: string): boolean => (set[column] === undefined || set[column] === null ? true : yes(set[column]));
  return {
    settings: { businessName: text(set['business_name']), windowMinutes: count(set['window_minutes']) || 120, proofDoor: text(set['proof_door']) || 'name', amountShown: flag('amount_shown'), tellPlanned: flag('tell_planned'), tellLeft: flag('tell_left'), clockSaid: text(set['clock_said']), setUp: yes(set['setup_done']) },
    clock: rows.clock ?? NO_CLOCK,
    law: lawIn(set['open_days'], { windows: rows.windows ?? [], closed: rows.closed ?? [], areas: rows.areas ?? [] }),
    vans: rows.vehicles.map((row) => {
      const fault = rows.faults.find((one) => String(one['vehicle_id']) === String(row['id']) && yes(one['stops_use']) && one['state'] === 'open');
      return { id: text(row['id']), name: text(row['name']), maxStops: some(row['max_stops']), depotId: idOf(row['depot_id']), active: yes(row['active']), barred: yes(row['has_bar']), fault: fault === undefined ? null : { text: text(fault['text']), since: momentOf(fault['created_at']) } };
    }),
    drivers: rows.drivers.filter((row) => idOf(row['user_id']) !== null).map((row) => ({ userId: text(row['user_id']), name: text(row['name']), active: yes(row['active']), days: text(row['days']), awayFrom: dayOf(row['away_from']), awayTo: dayOf(row['away_to']) })),
    unsigned: rows.drivers.filter((row) => idOf(row['user_id']) === null && yes(row['active'])).map((row) => ({ id: text(row['id']), name: text(row['name']) })),
    depots: rows.depots.map((row) => ({ id: text(row['id']), name: text(row['name']), place: placeOf(row['place']), active: yes(row['active']) })),
    reasons: rows.reasons.map((row) => {
      let names: unknown = row['names'];
      if (typeof names === 'string') {
        try {
          names = JSON.parse(names);
        } catch {
          names = {};
        }
      }
      return { id: text(row['id']), code: text(row['code']), name: text(row['name']), names: (typeof names === 'object' && names !== null ? names : {}) as Record<string, string>, again: yes(row['again']), active: yes(row['active']) };
    }),
  };
}

/** Where a round starts and ends: its own depot, its van's, or the first in use. */
export function depotOf(shop: Shop, round: Round): Depot | null {
  const van = shop.vans.find((one) => one.id === round.vanId);
  const wanted = round.depotId ?? van?.depotId ?? null;
  return shop.depots.find((one) => one.id === wanted) ?? shop.depots.find((one) => one.active) ?? null;
}
