// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resetWorld, seed, world } from '../testing/host.tsx';
import { today } from '../shared/cash.ts';
import { nextMonth } from './back.ts';
import PointsPage from './index.tsx';

let sums: Record<string, number> = {};
let postings: { table: string; tableLabel: string; owner: string | null; action: string; enabled: boolean; state: string }[] = [];
const SETTINGS = { id: 1, points_state: 'on', points_by: 'money', points_each: '1.00', points_from: '0.00', points_months: 36, points_months_before: null, points_months_since: null, points_warn_days: 30, points_terms: 'Our terms.', points_terms_version: '2026-09-01', points_since: '2026-09-01' };
const LATTE = { id: 1, name: 'Latte', points: 250, worth: 'thing', value: '4.80', what: 'item', source_table: 'pos:items', source_row: '7', app: 'pos', min_spend: '0.00', not_alone: true, valid_days: 30, active: true, position: 1, swapped: 1 };
const FIVE = { id: 2, name: '$5.00 off', points: 250, worth: 'amount', value: '5.00', what: null, source_table: '', source_row: '', app: null, min_spend: '0.00', not_alone: false, valid_days: 30, active: true, position: 2, swapped: 2 };
let menu: { id: number; name: string; price: string }[] = [];

beforeEach(() => {
  resetWorld();
  sums = { members: 8, out: 3757, open: -20, earned: 910, brought: 4255, returned: -78, swapped: -1350, byHand: 0, ended: 0 };
  postings = [{ table: 'tbl_tickets', tableLabel: 'Tickets', owner: 'pos', action: 'points-earn', enabled: true, state: 'live' }];
  menu = [{ id: 7, name: 'Latte', price: '4.80' }, { id: 8, name: 'Croissant', price: '3.80' }];
  world.api = (method, path, payload) => {
    if (path.endsWith('/offers/kit')) return { connectionId: 'c1' };
    if (path.includes('/adjusts?')) return { adjusts: [{ table: 'tbl_tickets', tableLabel: 'Tickets', owner: 'pos', enabled: true, state: 'live', holding: 0, adjust: {}, what: [{ table: 'tbl_items', ref: 'pos:items', label: 'Menu', as: 'item' }] }], canChange: true };
    if (path.includes('/postings?')) return { postings };
    if (method === 'get' && path.includes('/data/c1/tbl_items/')) {
      const found = menu.find((row) => path.endsWith(`/${String(row.id)}`));
      if (found === undefined) throw Object.assign(new Error('gone'), { code: 'NOT_FOUND' });
      return { data: found };
    }
    if (method === 'get' && path.includes('/data/c1/tbl_items?')) return { data: menu.filter((row) => row.name.toLowerCase().includes((new URLSearchParams(path.split('?')[1]).get('q') ?? '').toLowerCase())) };
    if (path.endsWith('/widget-data/batch')) return { results: Object.fromEntries((payload as { requests: { instanceId: string }[] }).requests.map(({ instanceId }) => [instanceId, { ok: true, result: { value: sums[instanceId] ?? 0 } }])) };
    return {};
  };
  seed('settings', [SETTINGS]);
  seed('points_rewards', [LATTE, FIVE]);
  seed('points_lots', []);
  seed('points_levels', []);
  seed('points_members', []);
  seed('groups', []);
});
afterEach(() => cleanup());

const show = (tab?: string): void => {
  world.search = tab === undefined ? {} : { tab };
  render(<PointsPage />);
};
const page = (): string => document.body.textContent ?? '';
const saves = (kind: 'create' | 'update', table: string): unknown[] => world.calls.filter((call) => call.kind === kind && call.table === table).map((call) => call.values);

describe('how guests earn', () => {
  it('says what a hundred spent gives back, and moves with what is typed before it is saved', async () => {
    show();
    // 5.00 for 250 points is more than 4.80 for 250.
    await waitFor(() => expect(page()).toContain('you give back up to 2.00'));
    fireEvent.change(screen.getByLabelText(/^Points for each/), { target: { value: '2' } });
    await waitFor(() => expect(page()).toContain('you give back up to 4.00'));
    expect(saves('create', 'points_rate_changes')).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(saves('create', 'points_rate_changes')).toEqual([{ settings_id: 1, points_by: 'money', points_each: '2', points_from: '0.00' }]));
    // Nothing else was changed, so nothing else is sent.
    expect(saves('update', 'settings')).toEqual([]);
  });

  it('a new end counts from next month, and the end of today stays beside it', async () => {
    show();
    fireEvent.click(await screen.findByRole('radio', { name: /24/ }).catch(() => screen.getByRole('button', { name: /24/ })));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(saves('update', 'settings')).toEqual([expect.objectContaining({ points_months: 24, points_months_before: 36, points_months_since: nextMonth(today()) })]));
  });

  it('a change that has not begun yet is written over, and the end that counts today is kept', async () => {
    seed('settings', [{ ...SETTINGS, points_months: 24, points_months_before: 36, points_months_since: nextMonth(today()) }]);
    show();
    fireEvent.click(await screen.findByRole('radio', { name: /12/ }).catch(() => screen.getByRole('button', { name: /12/ })));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(saves('update', 'settings')).toHaveLength(1));
    expect(saves('update', 'settings')[0]).toMatchObject({ points_months: 12, points_months_since: nextMonth(today()) });
    expect(saves('update', 'settings')[0]).not.toHaveProperty('points_months_before');
  });

  it('names the app that gives points, and says so where none does', async () => {
    show();
    expect(await screen.findByText('Point of Sale')).toBeTruthy();
    cleanup();
    postings = [];
    show();
    expect(await screen.findByText(/^No app here gives points yet/)).toBeTruthy();
  });

  it('refuses a rate that is no number, and saves nothing', async () => {
    show();
    fireEvent.change(await screen.findByLabelText(/^Points for each/), { target: { value: '0' } });
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    expect(page()).toContain('Enter a number above zero.');
  });
});

describe('on, ending and on again', () => {
  it('is switched on only by who has read the terms, and keeps the terms with the day', async () => {
    seed('settings', [{ ...SETTINGS, points_state: 'off', points_terms: null, points_terms_version: null, points_since: null }]);
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Switch on' }));
    const dialog = await screen.findByRole('dialog');
    const yes = within(dialog).getByRole('button', { name: 'Switch on' }) as HTMLButtonElement;
    expect(yes.disabled).toBe(true);
    fireEvent.click(within(dialog).getByRole('checkbox'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Switch on' }));
    await waitFor(() => expect(saves('update', 'settings')).toHaveLength(1));
    expect(saves('update', 'settings')[0]).toMatchObject({ points_state: 'on', points_since: today(), points_terms_version: today(), points_terms: expect.stringMatching(/no money value/) });
    // The rate is as it was: nothing says it again in a spelling of its own.
    for (const figure of ['points_by', 'points_each', 'points_from', 'points_warn_days', 'points_months']) expect(saves('update', 'settings')[0], figure).not.toHaveProperty(figure);
    expect(saves('create', 'points_rate_changes')).toEqual([]);
  });

  it('ends with a question that says how many points stay good, and is switched on again', async () => {
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'End the program' }));
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(dialog.textContent).toContain('3,757'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'End the program' }));
    await waitFor(() => expect(saves('update', 'settings')).toEqual([{ points_state: 'ending' }]));
    fireEvent.click(await screen.findByRole('button', { name: 'Switch it on again' }));
    await waitFor(() => expect(saves('update', 'settings')).toEqual([{ points_state: 'ending' }, { points_state: 'on' }]));
  });

  it('a reader sees all of it and may change none of it', async () => {
    for (const table of ['settings', 'points_rewards', 'points_levels']) for (const what of ['create', 'update']) world.cannot.add(`${what}:${table}`);
    show();
    await screen.findByText('How guests earn');
    for (const name of ['Save', 'Switch on', 'End the program', 'New reward']) expect(screen.queryByRole('button', { name }), name).toBeNull();
    expect((screen.getByLabelText(/^Points for each/) as HTMLInputElement).disabled).toBe(true);
  });
});

describe('the rewards', () => {
  it('a new one costs what the others do until a figure is typed, and a dear one is said to be dear', async () => {
    show('rewards');
    fireEvent.click(await screen.findByRole('button', { name: 'New reward' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/^Money off/, { selector: 'input:not([type=radio])' }), { target: { value: '10' } });
    const points = within(dialog).getByLabelText(/^Points/) as HTMLInputElement;
    await waitFor(() => expect(Number(points.value)).toBeGreaterThanOrEqual(500));
    fireEvent.change(points, { target: { value: '50' } });
    expect(await within(dialog).findByText('This gives back 20.00 for every 100.')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save anyway' }));
    await waitFor(() => expect(saves('create', 'points_rewards')).toHaveLength(1));
    expect(saves('create', 'points_rewards')[0]).toMatchObject({ name: '10.00 off', points: 50, worth: 'amount', value: '10.00', what: null, source_table: '', source_row: '', app: null, min_spend: '0', valid_days: 30, active: true, position: 3 });
  });

  it('a thing is found on the menu, keeps its price of today, and is only given with something paid for', async () => {
    show('rewards');
    fireEvent.click(await screen.findByRole('button', { name: 'New reward' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('radio', { name: /One thing at no charge/ }));
    const search = await within(dialog).findByPlaceholderText('Search by name');
    fireEvent.change(search, { target: { value: 'croi' } });
    fireEvent.click(await within(dialog).findByText(/Croissant/));
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Save' }));
    await waitFor(() => expect(saves('create', 'points_rewards')).toHaveLength(1));
    expect(saves('create', 'points_rewards')[0]).toMatchObject({ name: 'Croissant', worth: 'thing', value: '3.80', what: 'item', source_table: 'pos:items', source_row: '8', app: 'pos', min_spend: '0', not_alone: true });
  });

  it('a thing that left the menu is told of, and counts in no figure', async () => {
    menu = [];
    seed('points_rewards', [{ ...LATTE, points: 10 }, FIVE]);
    show('rewards');
    expect(await screen.findByText('Latte is no longer on the menu.')).toBeTruthy();
    expect(page()).toContain('you give back up to 2.00');
  });

  it('the switch turns a reward off, and opens no dialog', async () => {
    show('rewards');
    fireEvent.click(await screen.findByLabelText('Latte can be swapped for'));
    await waitFor(() => expect(saves('update', 'points_rewards')).toEqual([{ active: false }]));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('the levels', () => {
  beforeEach(() => {
    seed('points_levels', [{ id: 1, name: 'Silver', from_points: 0, group_id: null, position: 1, members: 6 }, { id: 2, name: 'Gold', from_points: 1000, group_id: null, position: 2, members: 1 }, { id: 3, name: 'Old', from_points: null, group_id: null, position: 3, members: 0 }]);
    seed('points_members', [{ id: 2, name: 'Dana Whitfield', state: 'active', forgotten: false, level_id: 2, ever: 1583, balance: 1083 }]);
  });

  it('each says from what to what; one that was removed is not shown', async () => {
    show('levels');
    await screen.findByText('Gold');
    expect(page()).toContain('0 to 999 points');
    expect(page()).toContain('from 1,000 points');
    expect(screen.queryByText('Old')).toBeNull();
  });

  it('raising one names who would fall back, and two never start at one figure', async () => {
    show('levels');
    fireEvent.click(await screen.findByRole('button', { name: 'Change Gold' }));
    const dialog = await screen.findByRole('dialog');
    const from = within(dialog).getByLabelText(/^From points ever earned/);
    fireEvent.change(from, { target: { value: '0' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByText('Another level starts at this figure.')).toBeTruthy();
    fireEvent.change(from, { target: { value: '2000' } });
    await waitFor(() => expect(dialog.textContent).toContain('1 member would fall back to Silver.'));
    expect(dialog.textContent).toContain('Dana Whitfield');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(saves('update', 'points_levels')).toEqual([{ name: 'Gold', from_points: 2000, group_id: null }]));
  });

  it('removing one empties its figure and deletes no row', async () => {
    show('levels');
    fireEvent.click(await screen.findByRole('button', { name: 'Change Gold' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Remove level' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Remove it' }));
    await waitFor(() => expect(saves('update', 'points_levels')).toHaveLength(1));
    expect(saves('update', 'points_levels')[0]).toMatchObject({ from_points: null });
    expect(world.calls.some((call) => call.kind === 'remove')).toBe(false);
  });
});
