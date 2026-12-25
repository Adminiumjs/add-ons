// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Refused, resetWorld, seed, world } from '../testing/host.tsx';
import Page from './index.tsx';
import { spanOf } from './when.ts';

/** Thursday evening before the week of 14 June. */
const NOW = Date.parse('2027-06-10T16:20:00Z');
const ZONE = 'Europe/Berlin';
const iso = (at: number): string => new Date(at).toISOString();
const shift = (id: number, member: number | null, day: string, from: string, to: string, more: Record<string, string | number | null> = {}) => {
  const { startsAt, endsAt } = spanOf(ZONE, day, from, to);
  return { id, week_id: 1, place_id: 1, member_id: member, person_id: member, job_id: 1, job_name: 'Counter', day, starts_at: iso(startsAt), ends_at: iso(endsAt), break_minutes: 0, state: 'draft', week_state: 'draft', ...more };
};
const row = (table: string, id: number) => world.tables[table]!.find((one) => one['id'] === id)!;
const calls = (...kinds: string[]) => world.calls.filter((call) => kinds.includes(call.kind));

function setTheWeek({ published = false } = {}): void {
  seed('places', [{ id: 1, name: 'Markt', time_zone: ZONE, week_starts: 'mon', active: true }, { id: 2, name: 'Bahnhof', time_zone: ZONE, week_starts: 'mon', active: true }]);
  seed('members', [
    { id: 1, place_id: 1, person_id: 1, short_name: 'Lena H.', user_id: 'u-lena', lead: true, active: true },
    { id: 2, place_id: 1, person_id: 2, short_name: 'Tom R.', user_id: 'u-tom', lead: false, active: true },
    { id: 3, place_id: 1, person_id: 3, short_name: 'Olga P.', user_id: null, lead: false, active: true },
    { id: 4, place_id: 2, person_id: 4, short_name: 'Ben Z.', user_id: 'u-ben', lead: false, active: true },
  ]);
  seed('member_private', [{ id: 1, member_id: 2, hours_week: '20', under_18_until: null }]);
  seed('jobs', [{ id: 1, name: 'Counter', position: 1, active: true }, { id: 2, name: 'Café', position: 2, active: true }]);
  seed('shift_templates', [{ id: 1, place_id: 1, job_id: 2, name: 'Café', starts: '10:00', ends: '16:00', break_minutes: 0, active: true }]);
  seed('settings', [{ id: 1, notice_days: 0, rest_hours: 11 }]);
  const state: Record<string, string> = published ? { state: 'assigned', week_state: 'published' } : {};
  const sent = [{ id: '1', member: '2', from: spanOf(ZONE, '2027-06-14', '10:00', '16:00').startsAt, to: spanOf(ZONE, '2027-06-14', '10:00', '16:00').endsAt, job: '1', pause: 0 }];
  seed('weeks', [{ id: 1, place_id: 1, week_of: '2027-06-14', state: published ? 'published' : 'draft', published_at: published ? iso(NOW - 60_000) : null, published_by: null }]);
  seed('week_private', published ? [{ id: 1, week_id: 1, known: null, published_as: JSON.stringify(sent) }] : []);
  seed('shifts', [shift(1, 2, '2027-06-14', '10:00', '16:00', state), shift(2, null, '2027-06-19', '12:00', '18:00', published ? { state: 'open', week_state: 'published' } : {})]);
  world.search = { week: '2027-06-14' };
}
const as = (userId: string, planner = false): void => {
  if (!planner) world.cannot.add('create:places');
  world.api = (_method, path) => (path.endsWith('/bootstrap') ? { data: { user: { id: userId } } } : { data: {} });
};

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  resetWorld();
  // A new shift and a new week are drafts, as Adminium makes them.
  world.decide = (table, one) => (['shifts', 'weeks'].includes(table) && one['state'] === undefined ? { ...one, state: 'draft' } : table === 'shift_notes' && one['created_at'] === undefined ? { what: 'note', ...one, created_at: iso(Date.now()) } : one);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the week', () => {
  it('a lead sees the place they lead, its shifts, its gap and the hours', async () => {
    setTheWeek();
    as('u-lena');
    render(<Page />);
    expect(await screen.findByRole('button', { name: /^Tom R\., Monday June 14, 10:00 to 16:00, Counter/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Nobody yet, Saturday June 19/ })).toBeTruthy();
    expect(screen.getByText('6:00 of 20:00')).toBeTruthy();
    expect(screen.queryByText('Ben Z.')).toBeNull();
    expect(screen.queryByText('Bahnhof')).toBeNull();
  });

  it('whoever leads no place is refused, and no number of the rules is asked for', async () => {
    setTheWeek();
    as('u-tom');
    render(<Page />);
    await waitFor(() => expect(calls('list').some((call) => call.table === 'members')).toBe(true));
    await waitFor(() => expect(screen.getByTestId('staff-rota-week').textContent).not.toBe(''));
    expect(screen.queryByRole('grid')).toBeNull();
    expect(calls('list').some((call) => ['settings', 'shifts', 'member_private'].includes(call.table))).toBe(false);
  });

  it('an empty cell offers the templates, and one press makes the shift', async () => {
    setTheWeek();
    as('u-lena');
    render(<Page />);
    fireEvent.click(await screen.findByRole('button', { name: /^Add a shift: Tom R\., Wednesday/ }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /^Café/ }));
    await screen.findByRole('button', { name: /^Tom R\., Wednesday June 16, 10:00 to 16:00, Café/ });
    await waitFor(() => expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Tom R\., Wednesday June 16, 10:00/));
    expect(calls('create').map((call) => [call.table, call.values])).toEqual([['shifts', { week_id: 1, place_id: 1, member_id: 2, job_id: 2, day: '2027-06-16', starts_at: '2027-06-16T08:00:00.000Z', ends_at: '2027-06-16T14:00:00.000Z', break_minutes: 0 }]]);
  });

  it('a shift of other times begins with a job the person is trained for', async () => {
    setTheWeek();
    seed('member_jobs', [{ id: 1, member_id: 2, job_id: 2 }]);
    as('u-lena');
    render(<Page />);
    fireEvent.click(await screen.findByRole('button', { name: 'Add a shift: Tom R., Tuesday June 15' }));
    fireEvent.click(await screen.findByRole('button', { name: /Other times/ }));
    expect((await screen.findByLabelText<HTMLSelectElement>('Job')).value).toBe('2');
  });

  it('a gap lists who could take it, with what each would have', async () => {
    setTheWeek();
    as('u-lena');
    seed('away', [{ id: 1, member_id: 3, state: 'active', first_day: '2027-06-19', last_day: '2027-06-20', first_part: 'full', last_part: 'full' }]);
    render(<Page />);
    fireEvent.click(await screen.findByRole('button', { name: /^Nobody yet, Saturday/ }));
    const list = await screen.findByRole('dialog');
    expect(within(list).getByRole('button', { name: /Olga P\./ }).textContent).toMatch(/away/i);
    fireEvent.click(within(list).getByRole('button', { name: /Tom R\./ }));
    await screen.findByRole('button', { name: /^Tom R\., Saturday/ });
    expect(row('shifts', 2)['member_id']).toBe(2);
    expect(world.tables['shift_notes'] ?? []).toEqual([]);
  });

  it('somebody busy elsewhere is marked for a lead, without where, and stands among those who cannot', async () => {
    setTheWeek();
    as('u-lena');
    const asked: string[] = [];
    // Tom is busy then; nobody else is.
    world.dryRun = (table, tree) => {
      asked.push(table);
      const lines = tree.children!['busy_lines']!.map((line) => line.values['member_id']);
      return { postings: [{ ledger: 'days', state: 'ok', notes: lines.flatMap((who, line) => (who === 2 ? [{ line, note: 'to-check' }] : [])) }] };
    };
    render(<Page />);
    expect((await screen.findAllByText(/Already busy at this time/)).length).toBeGreaterThan(0);
    fireEvent.click(await screen.findByRole('button', { name: /^Nobody yet, Saturday/ }));
    const list = await screen.findByRole('dialog');
    await waitFor(() => expect(within(list).getByRole('button', { name: /Tom R\./ }).textContent).toMatch(/Already busy at this time/));
    expect(within(list).getByRole('button', { name: /Olga P\./ }).textContent).toMatch(/available/);
    expect(new Set(asked)).toEqual(new Set(['busy_asks']));
  });

  it('a planner is not asked for: they read every place', async () => {
    setTheWeek();
    as('u-pia', true);
    world.search = { week: '2027-06-14', place: '1' };
    render(<Page />);
    await screen.findByRole('button', { name: /^Tom R\., Monday/ });
    expect(calls('dryRun')).toEqual([]);
  });

  it('the arrow keys go over the week, and the list that opens has the focus', async () => {
    setTheWeek();
    as('u-lena');
    render(<Page />);
    const cell = await screen.findByRole('button', { name: /^Tom R\., Monday/ });
    cell.focus();
    fireEvent.keyDown(cell, { key: 'ArrowRight' });
    expect(document.activeElement?.getAttribute('aria-label')).toMatch(/Tom R\., Tuesday/);
    fireEvent.click(document.activeElement!);
    const list = await screen.findByRole('dialog');
    await waitFor(() => expect(list.contains(document.activeElement)).toBe(true));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement?.getAttribute('aria-label')).toMatch(/Tom R\., Tuesday/);
  });

  it('a change somebody else made first is said, and theirs stands', async () => {
    setTheWeek();
    as('u-lena');
    render(<Page />);
    fireEvent.click(await screen.findByRole('button', { name: /^Tom R\., Monday/ }));
    row('shifts', 1)['member_id'] = 3;
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Make it open' }));
    await screen.findByText(/Somebody else changed this shift a moment ago/);
    expect(row('shifts', 1)['member_id']).toBe(3);
    expect(await screen.findByRole('button', { name: /^Olga P\., Monday/ })).toBeTruthy();
  });

  it('too many requests are waited out, not lost', async () => {
    setTheWeek();
    as('u-lena');
    render(<Page />);
    fireEvent.click(await screen.findByRole('button', { name: /^Add a shift: Tom R\., Wednesday/ }));
    let first = true;
    world.before = (kind) => {
      if (kind !== 'create' || !first) return;
      first = false;
      throw new Refused('RATE_LIMITED');
    };
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /^Café/ }));
    await screen.findByRole('button', { name: /^Tom R\., Wednesday June 16, 10:00/ }, { timeout: 8000 });
  }, 12_000);
});

describe('a week that is out', () => {
  it('a change is saved once, and told to the person it is about and to nobody else', async () => {
    setTheWeek({ published: true });
    as('u-lena');
    render(<Page />);
    fireEvent.click(await screen.findByRole('button', { name: /^Tom R\., Monday/ }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Change' }));
    const from = await screen.findByLabelText('From');
    fireEvent.change(from, { target: { value: '11' } });
    fireEvent.blur(from);
    expect(row('shifts', 1)['starts_at']).toBe('2027-06-14T08:00:00.000Z');
    fireEvent.click(screen.getByRole('button', { name: 'Save and tell Tom R.' }));
    await waitFor(() => expect(row('shifts', 1)['starts_at']).toBe('2027-06-14T09:00:00.000Z'));
    await waitFor(() => expect(world.tables['shift_notes']?.length).toBe(1));
    expect(world.tables['shift_notes']![0]).toMatchObject({ shift_id: 1, member_id: 2, for_whom: 'person', what: 'changed', change: 'changed', was_day: '2027-06-14', was_starts: '2027-06-14T08:00:00.000Z', was_job: 'Counter' });
    expect(world.tables['shift_notes']![0]).not.toHaveProperty('text');
    await screen.findByText(/Tom R\. has not seen the change/);
  });
});

describe('publishing', () => {
  it('the shifts go first, the week last, and gaps stay unseen where nobody offers them', async () => {
    setTheWeek();
    as('u-lena');
    world.splat = 'staff-rota-week/publish/1';
    render(<Page />);
    fireEvent.click(await screen.findByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await screen.findAllByText('The week is published.');
    expect(calls('updateEach').map((call) => call.table)).toEqual(['shifts', 'weeks']);
    expect([row('shifts', 1)['state'], row('shifts', 2)['state'], row('weeks', 1)['state']]).toEqual(['assigned', 'draft', 'published']);
    expect(JSON.parse(String(world.tables['week_private']![0]!['published_as']))).toHaveLength(1);
  });

  it('whoever sets up the rota reads how many a mail reaches, by their address and not by their account', async () => {
    setTheWeek();
    seed('shifts', [shift(1, 2, '2027-06-14', '10:00', '16:00'), shift(2, 3, '2027-06-15', '10:00', '16:00')]);
    seed('person_contact', [{ id: 1, person_id: 2, email: null }, { id: 2, person_id: 3, email: 'olga@early-shift.dev' }]);
    as('u-selin', true);
    world.splat = 'staff-rota-week/publish/1';
    render(<Page />);
    await screen.findByRole('heading', { name: '1 person gets a message.' });
  });

  it('whom no mail reached is named once the week is out, to whoever sets up the rota', async () => {
    setTheWeek({ published: true });
    seed('messages', [{ id: 1, kind: 'week_out', week_id: 1, person_id: 2, status: 'skipped' }, { id: 2, kind: 'week_out', week_id: 1, person_id: 3, status: 'sent' }]);
    as('u-selin', true);
    world.splat = 'staff-rota-week/publish/1';
    render(<Page />);
    await screen.findByText('No mail reached 1 person.');
    await screen.findByText(/Tell them in another way: Tom R\./);
  });

  it('a warning is passed with "I know" before it goes out, and who knew is kept', async () => {
    setTheWeek();
    as('u-lena');
    seed('away', [{ id: 1, member_id: 2, state: 'active', first_day: '2027-06-14', last_day: '2027-06-14', first_part: 'full', last_part: 'full' }]);
    world.splat = 'staff-rota-week/publish/1';
    render(<Page />);
    const know = await screen.findByRole('button', { name: /^I know/ });
    expect((screen.getByRole('button', { name: 'Publish' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(know);
    await waitFor(() => expect((screen.getByRole('button', { name: 'Publish' }) as HTMLButtonElement).disabled).toBe(false));
    expect(JSON.parse(String(world.tables['week_private']![0]!['known']))).toMatchObject([{ by: 'u-lena', key: expect.stringContaining('away') }]);
  });
});
