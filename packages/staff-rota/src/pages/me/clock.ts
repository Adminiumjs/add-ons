/**
 * THE CLOCK ON THE PHONE: what it shows and what a press sends. The phone
 * never works out hours. It adds what is still waiting here to what Adminium
 * says, so somebody who clocked out without a signal sees that they are out.
 */
import { addDays, dayAt, isoOf, MINUTE } from '../../shared/time.ts';
import type { QueueLine } from './kept/offline.ts';
import { NEAR, type ClockState, type Me, type Mine, type Shift, type Stay } from './mine.ts';
import type { Values } from './ports.ts';

export type Kind = 'in' | 'break' | 'back' | 'out';
export interface Pressed {
  lineId: string;
  kind: Kind;
  memberId: string;
  at: number;
  /** The clock on the wall where it was made. */
  zone: string | null;
  /** `sent` until the lists say the same. */
  state: 'waiting' | 'sent' | 'refused';
  sentAt: number | null;
  why: { code: string; message: string } | null;
  /** The press before it that this one takes back. */
  undoes: string | null;
}

export const TAP = 'tap';
const kindOf = (value: unknown): Kind => (['in', 'break', 'back', 'out'] as const).find((one) => one === value) ?? 'in';

/** The presses this phone holds, in the order they were made. */
export function pressesIn(lines: readonly QueueLine[]): readonly Pressed[] {
  return lines.flatMap((line): Pressed[] => {
    if (line.kind !== TAP || line.op.type !== 'create') return [];
    const { values } = line.op;
    return [
      {
        lineId: line.id,
        kind: kindOf(values['kind']),
        memberId: String(values['member_id']),
        at: Date.parse(String(values['said_at'])),
        zone: typeof line.meta['zone'] === 'string' ? line.meta['zone'] : null,
        state: line.state === 'sent' ? 'sent' : line.state === 'refused' ? 'refused' : 'waiting',
        sentAt: line.sentAt === null ? null : Date.parse(line.sentAt),
        why: line.refusal === null ? null : { code: line.refusal.code, message: line.refusal.message },
        undoes: typeof line.meta['undoes'] === 'string' ? line.meta['undoes'] : null,
      },
    ];
  });
}

export interface Clock {
  state: ClockState;
  /** Since when they are in, on a break or out. */
  since: number | null;
  /** While at work: since when. */
  inSince: number | null;
  /** Where they are clocked in. */
  memberId: string | null;
  /** The end of the last stay, just now: for "By mistake?". */
  outAt: number | null;
}

/** How long a press that went through is believed before the lists say so too. */
const SETTLES = 2 * MINUTE;

/**
 * `still`: the person said they are still at work, after Adminium had begun
 * to ask when they left.
 */
export function clockNow(me: Me, stays: readonly Stay[], presses: readonly Pressed[], now: number, still: ReadonlySet<string> = new Set()): Clock {
  const told = me.mine[0]?.clock ?? { state: 'out' as const, since: null, askAt: null, breakDueAt: null };
  const running = stays.filter((stay) => stay.state === 'running' || still.has(stay.id)).sort((a, b) => (b.inAt ?? 0) - (a.inAt ?? 0))[0];
  // No press ever moved this clock, yet a stay is running: it came with the example data, and the stay is right.
  const known = told.state === 'out' && told.since === null && running?.state === 'running' && running.inAt !== null ? { ...told, state: running.breakSince === null ? ('in' as const) : ('break' as const), since: running.breakSince ?? running.inAt, askAt: running.askAt } : told;
  // Once Adminium asks when they left, nobody knows whether they are here: the next press is a new beginning, unless they say otherwise.
  const unknown = known.state !== 'out' && known.askAt !== null && known.askAt <= now && (running === undefined || !still.has(running.id));
  let clock: Clock = unknown
    ? { state: 'out', since: null, inSince: null, memberId: null, outAt: null }
    : { state: known.state, since: known.since, inSince: known.state === 'out' ? null : (running?.inAt ?? (known.state === 'in' ? known.since : null)), memberId: known.state === 'out' ? null : (running?.memberId ?? null), outAt: known.state === 'out' ? known.since : null };
  for (const press of presses) {
    if (press.state === 'refused') continue;
    if (press.state === 'sent' && now - (press.sentAt ?? press.at) > SETTLES) continue;
    // What Adminium knows already is newer than this press, or is this press.
    if (known.since !== null && press.at <= known.since) continue;
    if (press.kind === 'in') {
      const again = clock.outAt !== null && press.at - clock.outAt <= 2 * MINUTE && clock.inSince !== null;
      clock = { state: 'in', since: again ? clock.inSince : press.at, inSince: again ? clock.inSince : press.at, memberId: press.memberId, outAt: null };
    } else if (press.kind === 'break') clock = { ...clock, state: 'break', since: press.at, memberId: press.memberId, outAt: null };
    else if (press.kind === 'back') clock = { ...clock, state: 'in', since: clock.inSince ?? press.at, memberId: press.memberId, outAt: null };
    else clock = { ...clock, state: 'out', since: press.at, memberId: null, outAt: press.at };
  }
  return clock;
}

/** Where a clock-in counts: the shift that is near, the only place there is, or nobody knows and the person is asked. */
export function placeFor(me: Me, shifts: readonly Shift[], now: number): Mine | null {
  if (me.mine.length === 1) return me.mine[0]!;
  const near = shifts.filter((shift) => shift.state === 'assigned' && Math.abs(shift.startsAt - now) <= NEAR).sort((a, b) => Math.abs(a.startsAt - now) - Math.abs(b.startsAt - now))[0];
  const inside = shifts.find((shift) => shift.state === 'assigned' && shift.startsAt <= now && now < shift.endsAt);
  return me.mine.find((one) => one.id === (near ?? inside)?.memberId) ?? null;
}

/** What a press sends. The moment is the one of the press, whenever it arrives. */
export function tapOf(where: Mine, kind: Kind, now: number, breakSaid = false): Values {
  const day = dayAt(where.zone, now) ?? dayAt('UTC', now)!;
  return { member_id: /^\d+$/.test(where.id) ? Number(where.id) : where.id, via: 'phone', kind, said_at: isoOf(now), said_on: day, said_prev: addDays(day, -1), break_said: breakSaid };
}

/** The press that takes another one back. Within two minutes the hours read as if neither had been. */
export const BACK: Readonly<Record<Kind, Kind>> = { in: 'out', out: 'in', break: 'back', back: 'break' };
/** A press later than this after it was made went when the line came back: its own time counts, not the time it arrived. */
export const LATE = MINUTE;
