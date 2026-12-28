/** What the phone works out for itself: the clock, what is new, a week's pieces, and the night the clocks change. */
import { describe, expect, it } from 'vitest';

import { HOUR, MINUTE } from '../../shared/time.ts';
import { clockAt, momentAt, spanOf } from '../week/when.ts';
import { clockNow, placeFor, tapOf, type Kind, type Pressed } from './clock.ts';
import { firstAfter, momentFor, piecesOf } from './hours.ts';
import { awayOn, awayUntil, cannotIn, changesIn, meIn, requestIn, shiftsIn, staysIn, takenBack, waiting, withWhom } from './mine.ts';

const ZONE = 'Europe/Berlin';
const NOW = Date.parse('2027-06-09T08:00:00Z');
const iso = (at: number): string => new Date(at).toISOString();
const row = (id: number, more: Record<string, unknown> = {}) => ({ id, place_id: id, person_id: 5, short_name: 'Tom R.', user_id: 'u-tom', time_zone: ZONE, week_starts: 'mon', lead: false, active: true, clock_state: 'out', since: null, ask_at: null, break_due_at: null, ...more }) as never;
const shift = (id: number, member: number, day: string, from: string, to: string, more: Record<string, unknown> = {}) => {
  const { startsAt, endsAt } = spanOf(ZONE, day, from, to);
  return { id, week_id: 1, place_id: member, member_id: member, person_id: 5, job_id: 1, job_name: 'Counter', day, starts_at: iso(startsAt), ends_at: iso(endsAt), break_minutes: 0, planned_minutes: 0, state: 'assigned', week_state: 'published', ...more } as never;
};
const press = (kind: Kind, at: number, more: Partial<Pressed> = {}): Pressed => ({ lineId: `${kind} ${String(at)}`, kind, memberId: '1', at, zone: null, state: 'waiting', sentAt: null, why: null, undoes: null, ...more });

describe('whose rows', () => {
  it('counts nobody else’s membership, though the list answered it', () => {
    const me = meIn('u-tom', [row(1), row(2, { active: false }), row(3, { user_id: 'u-lena' })]);
    expect(me.all.map((one) => one.id)).toEqual(['1', '2']);
    expect(me.mine.map((one) => one.id)).toEqual(['1']);
    expect(staysIn(me, [{ id: 1, member_id: 3 }, { id: 2, member_id: 2 }] as never).map((one) => one.id)).toEqual(['2']);
  });
  it('a week that is not out is not there', () => {
    expect(shiftsIn(meIn('u-tom', [row(1)]), [shift(1, 1, '2027-06-14', '10:00', '16:00', { week_state: 'draft', state: 'assigned' })])).toEqual([]);
  });
});

describe('the clock', () => {
  const me = (more: Record<string, unknown> = {}) => meIn('u-tom', [row(1, more)]);
  it('shows a press that waits, whatever has arrived', () => {
    expect(clockNow(me(), [], [press('in', NOW)], NOW + HOUR)).toMatchObject({ state: 'in', since: NOW, inSince: NOW });
    expect(clockNow(me(), [], [press('in', NOW), press('break', NOW + HOUR)], NOW + 2 * HOUR)).toMatchObject({ state: 'break', since: NOW + HOUR, inSince: NOW });
    expect(clockNow(me(), [], [press('in', NOW, { state: 'refused' })], NOW + 1000).state).toBe('out');
  });
  it('believes Adminium where it knows more', () => {
    const known = me({ clock_state: 'out', since: iso(NOW + HOUR) });
    expect(clockNow(known, [], [press('in', NOW, { state: 'sent', sentAt: NOW })], NOW + HOUR + 1000).state).toBe('out');
  });
  it('a press that went through long ago and shows nowhere is not claimed for ever', () => {
    expect(clockNow(me(), [], [press('in', NOW, { state: 'sent', sentAt: NOW })], NOW + 10 * MINUTE).state).toBe('out');
  });
  it('once it is asked when they left, a new day begins; unless they said they are still there', () => {
    const forgot = me({ clock_state: 'in', since: iso(NOW - 10 * HOUR), ask_at: iso(NOW - HOUR) });
    const stays = staysIn(forgot, [{ id: 4, member_id: 1, day: '2027-06-08', in_at: iso(NOW - 10 * HOUR), state: 'asks', question: 'no-out' }] as never);
    expect(clockNow(forgot, stays, [], NOW).state).toBe('out');
    expect(clockNow(forgot, stays, [], NOW, new Set(['4']))).toMatchObject({ state: 'in', inSince: NOW - 10 * HOUR });
  });
  it('goes by the running stay where no press ever moved the clock, as in the example data', () => {
    const stays = (more: Record<string, unknown> = {}) => staysIn(me(), [{ id: 4, member_id: 1, day: '2027-06-09', in_at: iso(NOW - HOUR), state: 'running', ...more }] as never);
    expect(clockNow(me(), stays(), [], NOW)).toMatchObject({ state: 'in', inSince: NOW - HOUR });
    expect(clockNow(me(), stays({ break_since: iso(NOW - MINUTE) }), [], NOW)).toMatchObject({ state: 'break', since: NOW - MINUTE, inSince: NOW - HOUR });
    expect(clockNow(me(), stays(), [press('out', NOW)], NOW).state).toBe('out');
    expect(clockNow(me({ since: iso(NOW - MINUTE) }), stays(), [], NOW).state).toBe('out');
  });
  it('in again within two minutes: as if they had never gone', () => {
    const presses = [press('in', NOW - 5 * HOUR), press('out', NOW - MINUTE), press('in', NOW)];
    expect(clockNow(me(), [], presses, NOW + 1000)).toMatchObject({ state: 'in', inSince: NOW - 5 * HOUR });
  });
  it('counts where the near shift is, and asks where nothing says it', () => {
    const two = meIn('u-tom', [row(1), row(2)]);
    const shifts = shiftsIn(two, [shift(1, 2, '2027-06-09', '10:30', '16:00')]);
    expect(placeFor(two, shifts, NOW)?.id).toBe('2');
    expect(placeFor(two, shifts, NOW - 5 * HOUR)).toBeNull();
  });
  it('a press after midnight is on the new day at the place, and names the day before', () => {
    const [mine] = me().mine;
    expect(tapOf(mine!, 'out', Date.parse('2027-06-09T22:10:00Z'))).toMatchObject({ said_on: '2027-06-10', said_prev: '2027-06-09', via: 'phone' });
  });
});

describe('what is new', () => {
  const me = meIn('u-tom', [row(1)]);
  const was = (from: string, to: string) => {
    const { startsAt, endsAt } = spanOf(ZONE, '2027-06-11', from, to);
    return { was_day: '2027-06-11', was_starts: iso(startsAt), was_ends: iso(endsAt), was_job: 'Counter', was_break: 0 };
  };
  const note = (id: number, change: string, more: Record<string, unknown> = {}) => ({ id, shift_id: 1, member_id: 1, for_whom: 'person', what: 'changed', change, created_at: iso(NOW + id * 1000), ...more }) as never;
  const now = shiftsIn(me, [shift(1, 1, '2027-06-11', '10:00', '16:00')]);
  it('three changes since they looked are one, from what they knew', () => {
    const found = changesIn(me, [note(1, 'changed', was('08:00', '14:00')), note(2, 'changed', was('09:00', '15:00'))], [], now, '2027-06-09');
    expect(found).toHaveLength(1);
    expect(clockAt(ZONE, found[0]!.note.was!.startsAt)).toBe('08:00');
  });
  it('changed and changed back is nothing, and so is what was given and taken before they looked', () => {
    expect(changesIn(me, [note(1, 'changed', was('10:00', '16:00')), note(2, 'changed', was('09:00', '15:00'))], [], now, '2027-06-09')).toEqual([]);
    expect(changesIn(me, [note(1, 'given'), note(2, 'taken', was('10:00', '16:00'))], [], [], '2027-06-09')).toEqual([]);
  });
  it('seen covers what was before it, and not what came after', () => {
    const seen = [{ id: 1, shift_id: 1, member_id: 1, what: 'seen', created_at: iso(NOW + 1500) }] as never;
    expect(changesIn(me, [note(1, 'changed', was('08:00', '14:00'))], seen, now, '2027-06-09')).toEqual([]);
    expect(changesIn(me, [note(1, 'changed', was('08:00', '14:00')), note(2, 'changed', was('09:00', '15:00'))], seen, now, '2027-06-09')).toHaveLength(1);
  });
  it('a shift taken away is said, although it is not theirs to read any more', () => {
    expect(changesIn(me, [note(1, 'taken', was('10:00', '16:00'))], [], [], '2027-06-09')).toMatchObject([{ now: null, note: { change: 'taken' }, day: '2027-06-11' }]);
  });
});

describe('the rest', () => {
  it('two absences without a gap are one, and a colleague of an hour is nobody to look for', () => {
    expect(awayUntil([{ first: '2027-06-07', last: '2027-06-11' }, { first: '2027-06-12', last: '2027-06-20' }], '2027-06-09')).toBe('2027-06-20');
    expect(awayUntil([{ first: '2027-06-10', last: '2027-06-11' }], '2027-06-09')).toBeNull();
    // Half of a day away is said with its hours, and nobody is "away until" a day they work on.
    const half = [{ first: '2027-06-09', last: '2027-06-10', from: '14:00', to: null }];
    expect(['2027-06-08', '2027-06-09', '2027-06-10'].map((day) => awayOn(half, day))).toEqual([null, '14:00–24:00', '']);
    expect(awayUntil(half, '2027-06-09')).toBeNull();
    const me = meIn('u-tom', [row(1)]);
    const [own, long, short] = shiftsIn(me, [shift(1, 1, '2027-06-09', '10:00', '16:00'), shift(2, 1, '2027-06-09', '12:00', '20:00', { person_id: 6 }), shift(3, 1, '2027-06-09', '15:00', '22:00', { person_id: 7 })]);
    expect(withWhom(own!, [own!, long!, short!], (id) => ({ '6': 'Jon P.', '7': 'Mia K.' })[id] ?? null)).toEqual(['Jon P.']);
  });
  it('a request whose shift has begun is over at once', () => {
    const request = requestIn({ id: 1, kind: 'swap', state: 'agreed', shift_id: 1, from_member: 1, begins_at: iso(NOW) } as never);
    expect(waiting(request, NOW - 1)).toBe(true);
    expect(waiting(request, NOW)).toBe(false);
  });
  it('a day told to two places is one entry, and what is over is gone', () => {
    const me = meIn('u-tom', [row(1), row(2)]);
    const rows = [{ id: 1, member_id: 1, kind: 'cannot', weekday: 'wed' }, { id: 2, member_id: 2, kind: 'cannot', weekday: 'wed' }, { id: 3, member_id: 1, kind: 'cannot', day: '2027-06-01' }] as never;
    expect(cannotIn(me, rows, '2027-06-09')).toMatchObject([{ ids: ['1', '2'], weekday: 2 }]);
    // Several days stay until the last of them is over.
    expect(cannotIn(me, [{ id: 4, member_id: 1, kind: 'cannot', day: '2027-06-08', until: '2027-06-12' }] as never, '2027-06-09')).toMatchObject([{ day: '2027-06-08', until: '2027-06-12' }]);
  });
  it('a week a month ends in is two pieces with their own sums; a press taken back is no work', () => {
    const me = meIn('u-tom', [row(1)]);
    const stays = staysIn(me, [
      { id: 1, member_id: 1, day: '2027-06-30', in_at: '2027-06-30T04:00:00Z', out_at: '2027-06-30T10:00:00Z', minutes: 360, state: 'done' },
      { id: 2, member_id: 1, day: '2027-07-01', in_at: '2027-07-01T04:00:00Z', out_at: '2027-07-01T08:00:00Z', minutes: 240, state: 'done' },
      { id: 3, member_id: 1, day: '2027-07-02', in_at: '2027-07-02T04:00:00Z', out_at: '2027-07-02T04:00:09Z', minutes: 0, state: 'done' },
    ] as never);
    expect(takenBack(stays[2]!)).toBe(true);
    const pieces = piecesOf('2027-06-28', [{ from_day: '2027-07-01', to_day: '2027-07-04', state: 'open' }, { from_day: '2027-06-28', to_day: '2027-06-30', state: 'approved' }] as never, stays, []);
    expect(pieces.map((one) => [one.from, one.state, one.minutes, one.stays.length])).toEqual([['2027-06-28', 'approved', 360, 1], ['2027-07-01', 'open', 240, 1]]);
  });
});

describe('the night the clocks go back', () => {
  // 31 October 2027: 02:00 to 03:00 is there twice.
  const came = momentAt(ZONE, '2027-10-30', '22:00');
  it('an end at 06:00 is nine hours later, not eight', () => {
    expect(firstAfter(ZONE, came, '06:00') - came).toBe(9 * HOUR);
  });
  it('a time that stood there stays the very moment, also the second 02:30', () => {
    const second = momentAt(ZONE, '2027-10-31', '02:30') + HOUR;
    expect(clockAt(ZONE, second)).toBe('02:30');
    expect(momentFor(ZONE, '2027-10-31', '02:30', second)).toBe(second);
    // In at the first 02:40, out at 02:10: half an hour later, not a day.
    const first = momentAt(ZONE, '2027-10-31', '02:40');
    expect(firstAfter(ZONE, first, '02:10') - first).toBe(30 * MINUTE);
  });
});
