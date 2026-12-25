// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetWorld, seed, world } from '../testing/host.tsx';
import { spanOf } from '../week/when.ts';
import Page from './index.tsx';

/** Wednesday, 09:20. */
const NOW = Date.parse('2027-06-09T07:20:00Z');
const ZONE = 'Europe/Berlin';
const iso = (at: number): string => new Date(at).toISOString();
const shift = (id: number, member: number | null, day: string, from: string, to: string) => {
  const { startsAt, endsAt } = spanOf(ZONE, day, from, to);
  return { id, week_id: 1, place_id: 1, member_id: member, person_id: member, job_id: 1, job_name: 'Counter', day, starts_at: iso(startsAt), ends_at: iso(endsAt), break_minutes: 0, planned_minutes: (endsAt - startsAt) / 60_000, state: member === null ? 'open' : 'assigned', week_state: 'published' };
};
const request = (id: number, kind: string, shiftId: number, from: number, more: Record<string, unknown> = {}) => ({ id, kind, shift_id: shiftId, other_shift_id: null, from_member: from, to_member: null, state: 'asked', note: null, refused_why: null, agreed_by: null, answered_by: null, answered_at: null, begins_at: world.tables['shifts']!.find((one) => one['id'] === shiftId)!['starts_at'], created_at: '2027-06-08T14:10:00.000Z', ...more });
const row = (table: string, id: number) => world.tables[table]!.find((one) => one['id'] === id)!;

function setTheWorld(): void {
  seed('places', [{ id: 1, name: 'Markt', time_zone: ZONE, week_starts: 'mon', active: true }, { id: 2, name: 'West', time_zone: ZONE, week_starts: 'mon', active: true }]);
  seed('members', [[1, 'Lena H.', 'u-lena', true], [2, 'Tom R.', 'u-tom', false], [3, 'Jon P.', 'u-jon', false], [4, 'Sara C.', 'u-sara', false], [5, 'Mia K.', 'u-mia', false]].map(([id, name, user, lead]) => ({ id, place_id: 1, person_id: id, short_name: name, user_id: user, lead, active: true })) as never);
  seed('member_private', [{ id: 1, member_id: 2, hours_week: '20', under_18_until: null }]);
  seed('jobs', [{ id: 1, name: 'Counter', position: 1, active: true }]);
  seed('settings', [{ id: 1, notice_days: 0, rest_hours: 11 }]);
  seed('weeks', [{ id: 1, place_id: 1, week_of: '2027-06-07', state: 'published' }]);
  seed('shifts', [shift(1, 3, '2027-06-11', '06:00', '12:00'), shift(2, 4, '2027-06-12', '07:00', '13:00'), shift(3, null, '2027-06-12', '12:00', '18:00'), shift(4, 1, '2027-06-10', '08:00', '14:00')]);
  seed('away', [{ id: 1, member_id: 5, first_day: '2027-06-11', last_day: '2027-06-11', state: 'active' }]);
}
const as = (userId: string, planner = false): void => {
  if (!planner) world.cannot.add('create:places');
  world.api = (_method, path) => (path.endsWith('/bootstrap') ? { data: { user: { id: userId } } } : { data: {} });
};
const text = (): string => document.body.textContent!;
const press = async (name: string | RegExp): Promise<void> => {
  await act(async () => void fireEvent.click(screen.getByRole('button', { name })));
};
const show = async (): Promise<void> => {
  render(<Page />);
  await waitFor(() => expect(text()).toMatch(/wait|Nothing to decide|do not have permission/));
};

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  resetWorld();
  world.decide = (table, one) => (table === 'shift_notes' ? { ...one, created_at: iso(Date.now()) } : table === 'requests' && one['state'] === 'approved' ? { ...one, answered_at: iso(Date.now()) } : one);
  setTheWorld();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('requests', () => {
  it('a swap: what it means for the day, and one press', async () => {
    seed('requests', [request(1, 'swap', 1, 3, { other_shift_id: 2, to_member: 4, state: 'agreed', agreed_by: 'u-sara', agreed_at: '2027-06-08T16:40:00.000Z' })] as never);
    as('u-lena');
    await show();
    expect(text()).toContain('1 waits for you');
    expect(text()).toContain('Sara agreed, Tue 18:40');
    expect(text()).toContain('Would break: Nothing');
    expect(text()).toContain('Fri Jun 11: 1 person is there, away: Mia K.');
    expect(text()).toContain('Sat Jun 12: 1 person is there, 1 shift has nobody');
    await press('Approve');
    await waitFor(() => expect(text()).toContain('Both are told. The week is changed.'));
    expect([row('shifts', 1)['member_id'], row('shifts', 2)['member_id']]).toEqual([4, 3]);
    expect(row('requests', 1)['state']).toBe('approved');
    expect(world.tables['shift_notes']!.map((note) => [note['shift_id'], note['member_id'], note['change']])).toEqual([[1, 3, 'taken'], [1, 4, 'given'], [2, 4, 'taken'], [2, 3, 'given']]);
  });

  it('says what a swap would break', async () => {
    seed('shifts', [...world.tables['shifts']!, shift(5, 4, '2027-06-10', '16:00', '22:00')]);
    seed('requests', [request(1, 'swap', 1, 3, { other_shift_id: 2, to_member: 4, state: 'agreed' })] as never);
    as('u-lena');
    await show();
    expect(text()).toContain('Rest 8:00, at least 11:00 is set');
  });

  it('says that somebody hears of their new shift too late', async () => {
    seed('settings', [{ ...world.tables['settings']![0], notice_days: 7 }]);
    seed('requests', [request(1, 'swap', 1, 3, { other_shift_id: 2, to_member: 4, state: 'agreed' })] as never);
    as('u-lena');
    await show();
    expect(text()).toMatch(/full days? between hearing of it and the shift, 7 are set/);
    expect(text()).not.toContain('Would break: Nothing');
  });

  it('nobody answers what is about themselves, and nobody before the colleague', async () => {
    seed('requests', [request(1, 'take', 3, 1), request(2, 'swap', 1, 3, { other_shift_id: 2, to_member: 4 })] as never);
    as('u-lena');
    await show();
    expect(text()).toContain('It is about you: somebody else who makes the week decides this.');
    expect(text()).toContain('Waiting for Sara');
    expect(screen.queryByRole('button', { name: /Approve|Give it|No, …/ })).toBeNull();
    expect(text()).toContain('Nothing waits for you');
  });

  it('two people for one open shift: one gets it, the other hears it', async () => {
    seed('requests', [request(1, 'take', 3, 2), request(2, 'take', 3, 3)] as never);
    as('u-lena');
    await show();
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(text()).toContain('That week 0:00, then 6:00 of 20:00 agreed');
    await press('Give it to Tom R.');
    await waitFor(() => expect(text()).toContain('Tom R. has it.'));
    expect(text()).toContain('Told to Jon P.:');
    expect(row('shifts', 3)).toMatchObject({ member_id: 2, state: 'assigned' });
    expect(row('requests', 2)['state']).toBe('refused');
  });

  it('a shift somebody else has by now is not given twice', async () => {
    seed('requests', [request(1, 'swap', 1, 3, { other_shift_id: 2, to_member: 4, state: 'agreed' })] as never);
    as('u-lena');
    await show();
    // The other lead was at it, a second ago, and this screen has not heard.
    Object.assign(row('shifts', 1), { member_id: 2, person_id: 2 });
    await press('Approve');
    await waitFor(() => expect(text()).toContain('Nothing was changed.'));
    expect(row('requests', 1)['state']).toBe('agreed');
    expect(row('shifts', 2)['member_id']).toBe(4);
    await waitFor(() => expect(text()).toContain('Jon P. does not have this shift any more.'));
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
  });

  it('a no can say why, and changes no shift', async () => {
    seed('requests', [request(1, 'swap', 1, 3, { other_shift_id: 2, to_member: 4, state: 'agreed' })] as never);
    as('u-lena');
    await show();
    await press('No, …');
    fireEvent.change(screen.getByLabelText(/Why not/), { target: { value: 'Jon opens the shop on Friday' } });
    await press('Say no');
    await waitFor(() => expect(row('requests', 1)).toMatchObject({ state: 'refused', refused_why: 'Jon opens the shop on Friday' }));
    expect(row('shifts', 1)['member_id']).toBe(3);
  });

  it('a shift given away goes to somebody who can, or is shown to everybody', async () => {
    seed('requests', [request(1, 'drop', 1, 3, { note: 'Exam that morning' })] as never);
    as('u-lena');
    await show();
    expect(text()).toContain('Exam that morning');
    // Away that day: not among those who could.
    expect(screen.queryByRole('button', { name: 'Give it to Mia K.' })).toBeNull();
    await press('Make it an open shift');
    await waitFor(() => expect(row('shifts', 1)).toMatchObject({ member_id: null, state: 'open' }));
    expect(row('requests', 1)['state']).toBe('approved');
  });

  it('a yes that was cut short is finished with one press', async () => {
    seed('requests', [request(1, 'swap', 1, 3, { other_shift_id: 2, to_member: 4, state: 'approved', answered_at: iso(NOW - 60_000) })] as never);
    as('u-lena');
    await show();
    expect(text()).toContain('Approved, and the week is not changed yet.');
    await press('Change the week');
    await waitFor(() => expect([row('shifts', 1)['member_id'], row('shifts', 2)['member_id']]).toEqual([4, 3]));
  });

  it('where Adminium moves the shifts with the yes, only the two are told', async () => {
    seed('requests', [request(1, 'swap', 1, 3, { other_shift_id: 2, to_member: 4, state: 'agreed' })] as never);
    const decide = world.decide;
    world.decide = (table, one) => {
      if (table === 'requests' && one['state'] === 'approved') {
        Object.assign(row('shifts', 1), { member_id: 4, person_id: 4 });
        Object.assign(row('shifts', 2), { member_id: 3, person_id: 3 });
      }
      return decide(table, one);
    };
    as('u-lena');
    await show();
    await press('Approve');
    await waitFor(() => expect(text()).toContain('Both are told.'));
    expect(world.calls.filter((call) => call.kind === 'updateEach' && call.table === 'shifts')).toHaveLength(0);
    expect(world.tables['shift_notes']!.map((note) => [note['member_id'], note['change']])).toEqual([[3, 'taken'], [4, 'given'], [4, 'taken'], [3, 'given']]);
  });

  it('nothing to decide, and nobody without a place of theirs', async () => {
    seed('requests', []);
    as('u-lena');
    await show();
    expect(text()).toContain('Nothing to decide.');
    cleanup();
    as('u-tom');
    await show();
    expect(text()).toContain('You do not have permission');
    expect(within(document.body).queryByRole('article')).toBeNull();
  });
});
