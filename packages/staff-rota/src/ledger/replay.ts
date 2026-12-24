/**
 * TAPS BECOME STAYS. A few days of one person's taps, in the order they were
 * made, played from the first to the last. The same taps give the same stays,
 * whatever order they arrived in: so a late one is simply put in its place.
 */
import { breakCounted, breakWanted, clockNumbers, workNumbers, type Values } from '../shared/numbers.ts';
import { dayAt, HOUR, MINUTE, minutesBetween } from '../shared/time.ts';
import { same, type Id, type Member, type Shift, type Tap } from './read.ts';

export type Question = 'no-out' | 'no-in' | 'time';
export type StayState = 'running' | 'done' | 'asks';

export interface Stay {
  /** The tap it began with: what it is known by. */
  key: Id;
  /** Every tap that was taken for this stay. */
  taps: Id[];
  memberId: Id;
  began: number;
  beganOn: string;
  day: string;
  shiftId: Id | null;
  inAt: number | null;
  outAt: number | null;
  /** The breaks taken, in minutes, one by one. */
  pieces: number[];
  breakSince: number | null;
  breakMinutes: number;
  minutes: number;
  noBreakSeen: boolean;
  state: StayState;
  question: Question | null;
  askAt: number | null;
  unsure: boolean;
  last: number;
}

export interface Setting {
  members: readonly Member[];
  shifts: readonly Shift[];
  settings: Values;
  /** Whether the person is under 18 on a day. */
  under18: (day: string) => boolean;
  now: number;
}

/** Two taps this close are one press, or a press taken back. */
const JOINED = 2 * MINUTE;
/** A shift that begins this near is the one somebody came for. */
const NEAR = 3 * HOUR;

export function shiftFor(shifts: readonly Shift[], memberId: Id, at: number): Shift | null {
  let found: Shift | null = null;
  for (const shift of shifts) {
    if (!same(shift.memberId, memberId) || Math.abs(shift.starts - at) > NEAR) continue;
    if (found === null || Math.abs(shift.starts - at) < Math.abs(found.starts - at)) found = shift;
  }
  return found;
}

/** The break of a stay and what is left as work. `had`: the person said they had the break the rule wants. */
export function lengthOf(inAt: number, outAt: number, pieces: readonly number[], had: boolean, settings: Values, under18: boolean): { minutes: number; breakMinutes: number; noBreakSeen: boolean } {
  const numbers = workNumbers(settings, under18);
  const taken = pieces.reduce((sum, piece) => sum + piece, 0);
  const worked = Math.max(0, minutesBetween(inAt, outAt) - taken);
  const seen = breakCounted(pieces, numbers);
  const more = had ? Math.min(worked, Math.max(0, breakWanted(worked, numbers) - seen)) : 0;
  return { minutes: worked - more, breakMinutes: taken + more, noBreakSeen: !had && seen < breakWanted(worked, numbers, numbers.askAfter) };
}

/**
 * `fresh` is the tap this is about. A press without a beginning is a question
 * only when it is that one: an older one at the edge of these days belongs to
 * a stay that began before them.
 */
export function replay(taps: readonly Tap[], fresh: Id, about: Setting): Stay[] {
  const clock = clockNumbers(about.settings);
  const stays: Stay[] = [];
  let open: Stay | null = null;
  let ended: Stay | null = null;
  const had = new Set<Stay>();
  const superseded = new Set<Stay>();

  const begin = (tap: Tap, inAt: number | null): Stay => {
    const shift = inAt === null ? null : shiftFor(about.shifts, tap.memberId, inAt);
    const askAt = inAt === null ? null : shift === null ? inAt + clock.forgotMostHours * HOUR : shift.ends + clock.forgotAfterHours * HOUR;
    const stay: Stay = { key: tap.id, taps: [], memberId: tap.memberId, began: tap.at, beganOn: tap.day, day: shift?.day ?? tap.day, shiftId: shift?.id ?? null, inAt, outAt: null, pieces: [], breakSince: null, breakMinutes: 0, minutes: 0, noBreakSeen: false, state: 'running', question: null, askAt, unsure: false, last: tap.at };
    stays.push(stay);
    return stay;
  };
  const take = (stay: Stay, tap: Tap): void => {
    stay.taps.push(tap.id);
    stay.unsure ||= tap.unsure;
    stay.last = tap.at;
  };
  /** Whether a press can still belong to the open stay: before it is asked about, or not too long after it began. */
  const fits = (stay: Stay, at: number): boolean => at - stay.began <= clock.lateOutHours * HOUR || (stay.askAt !== null && at <= stay.askAt);
  const endBreak = (stay: Stay, at: number): void => {
    if (stay.breakSince === null) return;
    stay.pieces.push(minutesBetween(stay.breakSince, at));
    stay.breakSince = null;
  };

  for (const tap of taps) {
    if (tap.kind === 'in') {
      if (open !== null && open.inAt !== null && tap.at - open.inAt <= JOINED) {
        take(open, tap);
        continue;
      }
      if (open === null && ended !== null && ended.inAt !== null && ended.outAt !== null && tap.at - ended.outAt <= JOINED) {
        // Out was the wrong button, or a step outside: the stay goes on.
        ended.outAt = null;
        had.delete(ended);
        open = ended;
        take(open, tap);
        continue;
      }
      if (open !== null) superseded.add(open);
      open = begin(tap, tap.at);
      take(open, tap);
      continue;
    }
    if (open !== null && fits(open, tap.at)) {
      take(open, tap);
      if (tap.kind === 'break') open.breakSince ??= tap.at;
      else if (tap.kind === 'back') endBreak(open, tap.at);
      else {
        endBreak(open, tap.at);
        open.outAt = tap.at;
        if (tap.breakSaid) had.add(open);
        ended = open;
        open = null;
      }
      continue;
    }
    if (tap.kind === 'out' && open === null && ended !== null && ended.outAt !== null && tap.at - ended.outAt <= JOINED) {
      take(ended, tap);
      continue;
    }
    if (stays.length === 0 && !same(tap.id, fresh)) continue;
    // It ends nothing that is known, so it is a question of its own.
    if (open !== null) superseded.add(open);
    const asked = begin(tap, null);
    take(asked, tap);
    if (tap.kind === 'out') {
      asked.outAt = tap.at;
      ended = asked;
      open = null;
    } else {
      if (tap.kind === 'break') asked.breakSince = tap.at;
      open = asked;
    }
  }

  for (const stay of stays) {
    if (stay.inAt !== null && stay.outAt !== null) {
      Object.assign(stay, lengthOf(stay.inAt, stay.outAt, stay.pieces, had.has(stay), about.settings, about.under18(stay.day)));
      stay.state = 'done';
      stay.askAt = null;
      continue;
    }
    stay.breakMinutes = stay.pieces.reduce((sum, piece) => sum + piece, 0);
    if (stay.inAt === null) {
      stay.state = 'asks';
      stay.question = 'no-in';
    } else if (superseded.has(stay) || about.now >= stay.askAt!) {
      stay.state = 'asks';
      stay.question = 'no-out';
      stay.askAt = null;
    }
  }
  return stays;
}

/** A tap whose day is nowhere near what its sender said: a question by itself, so that it is never lost. */
export function apart(tap: Tap, zone: string): Stay {
  return { key: tap.id, taps: [tap.id], memberId: tap.memberId, began: tap.at, beganOn: dayAt(zone, tap.at)!, day: tap.day, shiftId: null, inAt: tap.kind === 'in' ? tap.at : null, outAt: tap.kind === 'out' ? tap.at : null, pieces: [], breakSince: null, breakMinutes: 0, minutes: 0, noBreakSeen: false, state: 'asks', question: 'time', askAt: null, unsure: true, last: tap.at };
}
