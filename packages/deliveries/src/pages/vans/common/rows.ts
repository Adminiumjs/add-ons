/** Rows as these pages read them, whichever database they come from. */
import type { DataRow } from '../../shared/host.ts';
import { momentOf } from '../../../import/time.ts';

const text = (value: unknown): string => (value === null || value === undefined ? '' : String(value));
const yes = (value: unknown): boolean => value === true || value === 1 || value === '1' || value === 'true' || value === 't';
const number = (value: unknown): number | null => (value === null || value === undefined || value === '' ? null : Number(value));
const day = (value: unknown): string | null => (value === null || value === undefined || value === '' ? null : text(value).slice(0, 10));

export interface Van {
  id: string;
  name: string;
  plate: string;
  heavy: boolean;
  maxStops: number | null;
  inspection: string | null;
  service: string | null;
  depotId: string | null;
  active: boolean;
  /** An open fault it must not drive with. */
  barred: boolean;
}
export const vanIn = (row: DataRow): Van => ({
  id: text(row['id']),
  name: text(row['name']),
  plate: text(row['plate']),
  heavy: yes(row['over_2_8t']),
  maxStops: number(row['max_stops']),
  inspection: day(row['inspection_due']),
  service: day(row['service_due']),
  depotId: row['depot_id'] === null || row['depot_id'] === undefined ? null : text(row['depot_id']),
  active: row['active'] === undefined || yes(row['active']),
  barred: yes(row['has_bar']),
});

export interface Fault {
  id: string;
  vanId: string;
  text: string;
  photo: string | null;
  stops: boolean;
  open: boolean;
  by: string;
  since: number | null;
  fixedAt: number | null;
  fixedBy: string;
  answer: string;
}
export const faultIn = (row: DataRow): Fault => ({
  id: text(row['id']),
  vanId: text(row['vehicle_id']),
  text: text(row['text']),
  photo: text(row['photo']) === '' ? null : text(row['photo']),
  stops: yes(row['stops_use']),
  open: text(row['state']) !== 'fixed',
  by: text(row['raised_name']),
  since: momentOf(row['created_at']),
  fixedAt: momentOf(row['fixed_at']),
  fixedBy: text(row['fixed_name']),
  answer: text(row['fixed_note']),
});

export type RunState = 'planning' | 'ready' | 'out' | 'done' | 'closed' | 'dropped';
export interface Round {
  id: string;
  /** Empty until somebody gives it one: `roundName` says what it is called. */
  name: string;
  number: number | null;
  day: string;
  state: RunState;
  vanId: string | null;
  driverId: string | null;
  stops: number;
}
export const roundIn = (row: DataRow): Round => ({
  id: text(row['id']),
  name: text(row['name']),
  number: number(row['number']),
  day: day(row['day']) ?? '',
  state: text(row['state']) as RunState,
  vanId: row['vehicle_id'] === null || row['vehicle_id'] === undefined ? null : text(row['vehicle_id']),
  driverId: text(row['driver_id']) === '' ? null : text(row['driver_id']),
  stops: number(row['stops_all']) ?? 0,
});

export interface Driver {
  id: string;
  name: string;
  phone: string;
  userId: string | null;
  active: boolean;
  /** The days they usually drive, 1 for Monday; empty where nobody said. */
  days: string;
  awayFrom: string | null;
  awayTo: string | null;
}
export const driverIn = (row: DataRow): Driver => ({
  id: text(row['id']),
  name: text(row['name']),
  phone: text(row['phone']),
  userId: text(row['user_id']) === '' ? null : text(row['user_id']),
  active: row['active'] === undefined || yes(row['active']),
  days: text(row['days']),
  awayFrom: day(row['away_from']),
  awayTo: day(row['away_to']),
});

export interface Pin {
  lat: number;
  lng: number;
  /** Only the middle of the town is known. */
  town: boolean;
}
export function pinIn(value: unknown): Pin | null {
  let read: unknown = value;
  if (typeof value === 'string') {
    try {
      read = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (typeof read !== 'object' || read === null) return null;
  const { lat, lng, by } = read as { lat?: unknown; lng?: unknown; by?: unknown };
  return lat === undefined || lng === undefined || lat === null || lng === null ? null : { lat: Number(lat), lng: Number(lng), town: by === 'town' };
}
export interface Depot {
  id: string;
  name: string;
  line1: string;
  postcode: string;
  town: string;
  country: string;
  pin: Pin | null;
  active: boolean;
  /** Adminium keeps the postcode from this person: there may be one, and it must not be saved away. */
  hidden: boolean;
}
export const depotIn = (row: DataRow): Depot => ({
  id: text(row['id']),
  name: text(row['name']),
  line1: text(row['line1']),
  postcode: text(row['postcode']),
  town: text(row['town']),
  country: text(row['country']),
  pin: pinIn(row['place']),
  hidden: Array.isArray(row['_masked']) && (row['_masked'] as unknown[]).includes('postcode'),
  active: row['active'] === undefined || yes(row['active']),
});

export interface Reason {
  id: string;
  code: string;
  name: string;
  names: Readonly<Record<string, string>>;
  again: boolean;
  photo: boolean;
  position: number;
  active: boolean;
}
export function reasonIn(row: DataRow): Reason {
  const given: unknown = typeof row['names'] === 'string' && row['names'].startsWith('{') ? JSON.parse(row['names']) : row['names'];
  return {
    id: text(row['id']),
    code: text(row['code']),
    name: text(row['name']),
    names: typeof given === 'object' && given !== null ? (given as Record<string, string>) : {},
    again: yes(row['again']),
    photo: yes(row['needs_photo']),
    position: number(row['position']) ?? 100,
    active: row['active'] === undefined || yes(row['active']),
  };
}
export const reasonName = (reason: Reason, locale: string): string => reason.names[locale] ?? Object.entries(reason.names).find(([tag]) => tag.split('-')[0] === locale.split('-')[0])?.[1] ?? reason.name;

export type Tell = 'planned' | 'left' | 'next' | 'done' | 'missed';
export const TELLS: readonly Tell[] = ['planned', 'left', 'next', 'done', 'missed'];
export interface Settings {
  id: string;
  business: string;
  phone: string;
  replyTo: string;
  door: 'name' | 'signature' | 'none';
  left: 'photo' | 'note';
  windowMinutes: number;
  nextMinutes: number;
  tell: Readonly<Record<Tell, boolean>>;
  ahead: boolean;
  amount: boolean;
  takeLater: boolean;
  /** An order that asks for it goes on the next round by itself; null on a version that does not know it. */
  nextRound: boolean | null;
  /** How many minutes late such a round may be there, and what each stop before it takes; null on a version that does not know them. */
  nextGrace: number | null;
  roundMinutes: number | null;
  /** How many days an order's name and address stay, where its app lets them go early; null on a version that does not know it. */
  detailsDays: number | null;
  /** The time zone somebody looked at and found right; empty until then. */
  clockSaid: string;
  /** Null until somebody answered. */
  ownPhones: boolean | null;
  done: boolean;
  /** The step somebody stopped at; null on a version that does not keep it. */
  step: number | null;
  /** Days it goes out on, 1 for Monday; null on a version that does not keep it. */
  openDays: string | null;
}
export const settingsIn = (row: DataRow): Settings => ({
  id: text(row['id']),
  business: text(row['business_name']),
  phone: text(row['phone']),
  replyTo: text(row['reply_to']),
  door: (text(row['proof_door']) || 'name') as Settings['door'],
  left: (text(row['proof_left']) || 'photo') as Settings['left'],
  windowMinutes: number(row['window_minutes']) ?? 120,
  nextMinutes: number(row['next_minutes']) ?? 15,
  tell: Object.fromEntries(TELLS.map((one) => [one, row[`tell_${one}`] === undefined || yes(row[`tell_${one}`])])) as Record<Tell, boolean>,
  ahead: row['show_ahead'] === undefined || yes(row['show_ahead']),
  amount: row['amount_shown'] === undefined || yes(row['amount_shown']),
  takeLater: row['take_later'] === undefined || yes(row['take_later']),
  nextRound: row['next_round'] === undefined ? null : yes(row['next_round']),
  nextGrace: row['next_grace'] === undefined ? null : Number(row['next_grace'] ?? 15),
  roundMinutes: row['round_minutes'] === undefined ? null : Number(row['round_minutes'] ?? 8),
  detailsDays: row['details_days'] === undefined ? null : Number(row['details_days'] ?? 30),
  clockSaid: text(row['clock_said']),
  ownPhones: row['own_phone_note'] === null || row['own_phone_note'] === undefined ? null : yes(row['own_phone_note']),
  done: yes(row['setup_done']),
  step: 'setup_step' in row ? (number(row['setup_step']) ?? 1) : null,
  openDays: 'open_days' in row ? text(row['open_days']) || '1234567' : null,
});
