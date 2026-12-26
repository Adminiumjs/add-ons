/** THE ROWS THE LEDGER WAS HANDED, read once into the shapes the rest works with. What cannot be read is left out, never guessed. */
import type { PostingInput } from '@adminium/add-on-contracts';

import { dayAt, dayIn, MINUTE, momentOf, offsetAt, saysZone, type WeekStart } from '../shared/time.ts';

export type Id = string | number;
export type Raw = Readonly<Record<string, unknown>>;

export interface Member {
  id: Id;
  placeId: Id;
  personId: Id;
  zone: string;
  weekStarts: WeekStart;
  active: boolean;
  /** Their last day at work, once it is said. */
  leftOn: string | null;
  clockState: string;
  since: number | null;
  weekOf: string | null;
  weekMinutes: number;
  changedDay: string | null;
}
export interface Shift {
  id: Id;
  memberId: Id;
  day: string;
  starts: number;
  ends: number;
}
export interface Sheet {
  id: Id;
  memberId: Id;
  from: string;
  to: string;
  state: string;
  minutes: number;
}
/** A stay as it is stored. */
export interface Stint {
  id: Id;
  memberId: Id;
  personId: Id;
  sheetId: Id;
  shiftId: Id | null;
  tapId: Id | null;
  day: string;
  inAt: number | null;
  outAt: number | null;
  breakMinutes: number;
  breakSince: number | null;
  minutes: number;
  state: string;
  version: number;
  corrected: boolean;
  tapSince: boolean;
  beganOn: string | null;
  noBreakSeen: boolean;
  question: string | null;
  askAt: number | null;
  unsure: boolean;
}
export type Kind = 'in' | 'break' | 'back' | 'out';
export interface Tap {
  id: Id;
  memberId: Id;
  kind: Kind;
  /** The moment that counts. */
  at: number;
  /** The day of that moment at the place. */
  day: string;
  breakSaid: boolean;
  /** Something about its time does not fit: it counts, and somebody looks at it. */
  unsure: boolean;
}

export const same = (a: unknown, b: unknown): boolean => a !== null && a !== undefined && b !== null && b !== undefined && String(a) === String(b);
export const yes = (value: unknown): boolean => value === true || value === 1 || value === '1' || value === 'true' || value === 't';
const id = (value: unknown): Id | null => (typeof value === 'number' || (typeof value === 'string' && value !== '') ? value : null);
const whole = (value: unknown): number => {
  const read = Number(value ?? 0);
  return Number.isFinite(read) ? Math.round(read) : 0;
};
const all = <T>(rows: readonly Raw[] | undefined, read: (row: Raw) => T | null): T[] => (rows ?? []).map(read).filter((row): row is T => row !== null) as T[];

/**
 * MOMENTS AS THE ROWS HOLD THEM. PostgreSQL and MySQL hand over instants.
 * SQLite hands over the hands of the server's own clock and does not say in
 * which zone, and nothing here can ask. But the row this is about was stamped
 * in this very save, and `input.now` is an instant: the two side by side say
 * how far that clock is from UTC now. When the place's zone is as far, it is
 * taken for the server's, so that a moment before the clocks changed is read
 * right too; else the clock is taken as one that never changes.
 *
 * A row that waited to be worked out was stamped long ago and says nothing:
 * then the answer is null, and nobody's hours are worked out from a guess.
 */
export type Moment = (value: unknown) => number | null;
const QUARTER = 15 * MINUTE;
export function momentsOf(input: PostingInput): Moment | null {
  const own = [...(input.reads['taps'] ?? []).map((row) => [row, row['received_at']] as const), ...(input.reads['corrections'] ?? []).map((row) => [row, row['decided_at']] as const)].find(([row]) => same(row['id'], input.source.row))?.[1];
  if (typeof own !== 'string' || saysZone(own)) return momentOf;
  const [stamp, now] = [momentOf(own), momentOf(input.now)];
  if (stamp === null || now === null) return null;
  const ahead = Math.round((stamp - now) / QUARTER) * QUARTER;
  // A person's own save is never one that waited; one the system makes may be, so it has to fit to the seconds.
  const near = (input.origin === 'staff' ? 60 : 3) * 1000;
  if (Math.abs(ahead) > 14 * 60 * MINUTE || Math.abs(stamp - now - ahead) > near) return null;
  const zone = (offsetAt(input.zone, now) ?? NaN) * MINUTE === ahead ? input.zone : null;
  return (value) => {
    const at = momentOf(value);
    if (at === null || typeof value !== 'string' || saysZone(value)) return at;
    if (zone === null) return at - ahead;
    const guess = at - offsetAt(zone, at - ahead)! * MINUTE;
    return at - offsetAt(zone, guess)! * MINUTE;
  };
}

export const membersOf = (input: PostingInput, moment: Moment): Member[] =>
  all(input.reads['members'], (row) => {
    const [key, placeId, personId] = [id(row['id']), id(row['place_id']), id(row['person_id'])];
    if (key === null || placeId === null || personId === null) return null;
    const zone = typeof row['time_zone'] === 'string' && offsetAt(row['time_zone'], 0) !== null ? row['time_zone'] : offsetAt(input.zone, 0) !== null ? input.zone : 'UTC';
    const weekStarts = row['week_starts'] === 'sat' || row['week_starts'] === 'sun' ? row['week_starts'] : 'mon';
    return { id: key, placeId, personId, zone, weekStarts, active: yes(row['active']), leftOn: dayIn(row['left_on']), clockState: String(row['clock_state'] ?? 'out'), since: moment(row['since']), weekOf: dayIn(row['week_of']), weekMinutes: whole(row['week_minutes']), changedDay: dayIn(row['changed_day']) };
  });

/** Since which day people clock at a place, and when they last did, to the week. */
export interface Clocked {
  id: Id;
  since: string | null;
  last: number | null;
}
export const placesOf = (input: PostingInput, moment: Moment): Clocked[] =>
  all(input.reads['places'], (row) => {
    const key = id(row['id']);
    return key === null ? null : { id: key, since: dayIn(row['clocks_since']), last: moment(row['clocked_on']) };
  });

export const shiftsOf = (input: PostingInput, moment: Moment): Shift[] =>
  all(input.reads['shifts'], (row) => {
    const [key, memberId, day, starts, ends] = [id(row['id']), id(row['member_id']), dayIn(row['day']), moment(row['starts_at']), moment(row['ends_at'])];
    return key === null || memberId === null || day === null || starts === null || ends === null ? null : { id: key, memberId, day, starts, ends };
  });

export const sheetsOf = (input: PostingInput): Sheet[] =>
  all(input.reads['sheets'], (row) => {
    const [key, memberId, from, to] = [id(row['id']), id(row['member_id']), dayIn(row['from_day']), dayIn(row['to_day'])];
    return key === null || memberId === null || from === null || to === null ? null : { id: key, memberId, from, to, state: String(row['state'] ?? 'open'), minutes: whole(row['minutes']) };
  });

export const stintsOf = (input: PostingInput, moment: Moment): Stint[] =>
  all(input.reads['stints'], (row) => {
    const [key, memberId, personId, sheetId, day] = [id(row['id']), id(row['member_id']), id(row['person_id']), id(row['sheet_id']), dayIn(row['day'])];
    if (key === null || memberId === null || personId === null || sheetId === null || day === null) return null;
    return {
      id: key,
      memberId,
      personId,
      sheetId,
      shiftId: id(row['shift_id']),
      tapId: id(row['tap_id']),
      day,
      inAt: moment(row['in_at']),
      outAt: moment(row['out_at']),
      breakMinutes: whole(row['break_minutes']),
      breakSince: moment(row['break_since']),
      minutes: whole(row['minutes']),
      state: String(row['state'] ?? 'running'),
      version: whole(row['version']),
      corrected: yes(row['corrected']),
      tapSince: yes(row['tap_since']),
      beganOn: dayIn(row['began_on']),
      noBreakSeen: yes(row['no_break_seen']),
      question: typeof row['question'] === 'string' && row['question'] !== '' ? row['question'] : null,
      askAt: moment(row['ask_at']),
      unsure: yes(row['unsure']),
    };
  });

/** A clock may be this far off before anybody minds. */
const OFF = 5 * MINUTE;

/**
 * Which moment of a tap counts. A tablet says itself when its time does not
 * fit. A phone that is online counts by the server's clock when its own is
 * off; one that sends later counts by its own, unless that says it is later
 * than it is.
 */
export function counted(row: Raw, moment: Moment): { at: number; unsure: boolean } | null {
  const said = moment(row['said_at']);
  if (said === null) return null;
  if (row['doubt'] !== null && row['doubt'] !== undefined && row['doubt'] !== '') return { at: said, unsure: true };
  const received = moment(row['received_at']);
  if (row['via'] !== 'phone' || received === null) return { at: said, unsure: false };
  if (said - received > OFF) return { at: received, unsure: true };
  if (!yes(row['late']) && received - said > OFF) return { at: received, unsure: false };
  return { at: said, unsure: false };
}

const KINDS: readonly string[] = ['in', 'break', 'back', 'out'];

/** The person's taps in the order they were made, whenever they arrived. */
export function tapsOf(input: PostingInput, members: readonly Member[], moment: Moment): Tap[] {
  return all(input.reads['taps'], (row): Tap | null => {
    const [key, memberId] = [id(row['id']), id(row['member_id'])];
    const time = counted(row, moment);
    const member = members.find((one) => same(one.id, memberId));
    if (key === null || memberId === null || time === null || member === undefined || !KINDS.includes(String(row['kind']))) return null;
    const day = dayAt(member.zone, time.at)!;
    const said = moment(row['said_at'])!;
    return { id: key, memberId, kind: row['kind'] as Kind, at: time.at, day, breakSaid: yes(row['break_said']), unsure: time.unsure || dayAt(member.zone, said) !== dayIn(row['said_on']) };
  }).sort((a, b) => a.at - b.at || Number(a.id) - Number(b.id));
}
