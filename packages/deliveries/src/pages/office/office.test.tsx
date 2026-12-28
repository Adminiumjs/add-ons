// @vitest-environment happy-dom
/** The office's five screens in a stand-in host: what they show, what they ask for, and what they never say. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, resetWorld, seed, world } from '../testing/host.tsx';
import { momentIn, zoneHere } from './common/time.ts';
import DayPage from './day/index.tsx';
import NotFinishedPage from './not-finished/index.tsx';
import RoundPage from './round/index.tsx';
import StopPage from './stop/index.tsx';
import WherePage from './where/index.tsx';

const DAY = '2027-03-12';
const at = (time: string, day = DAY): string => new Date(momentIn(zoneHere(), day, time)).toISOString();
type Row = Record<string, string | number | boolean | null>;
const pin = (n: number): string => JSON.stringify({ lat: 51.65 + n / 100, lng: 9.63 + (n % 3) / 100, by: 'person' });
const stop = (id: number, name: string, more: Row = {}): Row => ({ id, name, reference: String(1000 + id), line1: `Weg ${String(id)}`, postcode: '37170', town: 'Uslar', country: 'DE', address_key: `DOOR${String(id)}`, place: pin(id), phone: '05571 1', email: null, state: 'waiting', wanted_day: DAY, run_id: null, position: null, source_table: null, tries_count: 0, ...more });
const run = (id: number, name: string, more: Row = {}): Row => ({ id, name, day: DAY, state: 'planning', vehicle_id: id, driver_id: null, starts_at: at('08:00'), ends_at: at('16:00'), stops_all: 0, stops_open: 0, stops_done: 0, stops_failed: 0, ...more });
const on = (runId: number, position: number, more: Row = {}): Row => ({ state: 'planned', run_id: runId, position, run_state: 'planning', run_day: DAY, ...more });

function shop(): void {
  seed('settings', [{ id: 1, business_name: 'Kiste', window_minutes: 120, amount_shown: true, tell_planned: true, tell_left: true }]);
  seed('vehicles', [{ id: 1, name: 'Green van', active: true, has_bar: false, max_stops: 2 }, { id: 2, name: 'White van', active: true, has_bar: false, max_stops: 20 }]);
  seed('drivers', [{ id: 1, user_id: 'u-ali', name: 'Ali Kaya', active: true }]);
  seed('depots', [{ id: 1, name: 'Yard', place: JSON.stringify({ lat: 51.65, lng: 9.63 }), active: true }]);
  seed('fail_reasons', [{ id: 1, code: 'nobody_there', name: 'Nobody there', names: '{}', again: true, active: true }, { id: 2, code: 'refused', name: 'Not accepted', names: '{}', again: false, active: true }]);
}
const saves = (table: string, kind = 'updateEach'): unknown[] => world.calls.filter((call) => call.kind === kind && call.table === table).map((call) => call.values);
const part = (name: string): Promise<HTMLElement> =>
  waitFor(() => {
    const found = document.querySelector<HTMLElement>(`[data-part="${name}"]`);
    if (found === null) throw new Error(`no ${name} yet`);
    return found;
  });
/** Adminium keeps a stop's round and its state in step; here a save is a save. */
const state = (table: string, id: number): Row => world.tables[table]!.find((row) => row['id'] === id)!;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(at('07:40')) });
  resetWorld();
  // The one condition of a save here is the state the row was seen in.
  world.updateEach = (table, keys, values, options) =>
    keys.map((key) => {
      const row = world.tables[table]!.find((one) => String(one['id']) === key);
      if (row === undefined || (options?.from !== undefined && row['state'] !== options.from)) return { key, ok: false as const, error: { code: 'STATE_MOVE_REFUSED', message: '' } };
      Object.assign(row, values);
      return { key, ok: true as const, row };
    });
  api['post'] = async (_path, body) => ({ data: ((body as { items?: unknown[] }).items ?? []).map(() => ({ id: 77 })) });
  shop();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the day board', () => {
  beforeEach(() => {
    seed('stops', [stop(1, 'Anna Berger'), stop(2, 'Ben Lohse', { town: 'Bodenfelde', postcode: '37194' }), stop(3, 'Clara Pohl', { wanted_day: '2027-03-16' }), stop(4, 'Dora Rabe', on(1, 1))]);
    seed('runs', [run(1, 'Round 1', { stops_all: 1, stops_open: 1 })]);
  });

  it('puts what is ticked on the round, in the place after the last', async () => {
    render(<DayPage />);
    fireEvent.click(await screen.findByRole('checkbox', { name: /Anna Berger/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Ben Lohse/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Put on “Round 1”' }));
    await waitFor(() => expect(state('stops', 2)['state']).toBe('planned'));
    expect([state('stops', 1), state('stops', 2)].map((row) => [String(row['run_id']), row['position']])).toEqual([['1', 2], ['1', 3]]);
    expect(state('stops', 3)['state']).toBe('waiting');
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(state('stops', 1)).toMatchObject({ state: 'waiting', run_id: null, position: null }));
  });

  it('goes from the search to a tick and onto the round without a mouse', async () => {
    render(<DayPage />);
    const search = await screen.findByRole('searchbox', { name: 'Search' });
    fireEvent.change(search, { target: { value: 'lohse' } });
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: /Anna Berger/ })).toBeNull());
    fireEvent.keyDown(search, { key: 'Enter' });
    const box = screen.getByRole<HTMLInputElement>('checkbox', { name: /Ben Lohse/ });
    expect(box.checked).toBe(true);
    fireEvent.keyDown(box, { key: 'Enter' });
    await waitFor(() => expect(state('stops', 2)['state']).toBe('planned'));
  });

  it('says who was faster, and leaves the stop where they put it', async () => {
    render(<DayPage />);
    fireEvent.click(await screen.findByRole('checkbox', { name: /Anna Berger/ }));
    Object.assign(state('stops', 1), on(9, 1));
    fireEvent.click(screen.getByRole('button', { name: 'Put on “Round 1”' }));
    expect(await screen.findByText(/Somebody else|somebody else/)).toBeTruthy();
    expect(state('stops', 1)['run_id']).toBe(9);
  });

  it('gives a stop without a place that of its town, by itself', async () => {
    Object.assign(state('stops', 1), { place: null });
    render(<DayPage />);
    await waitFor(() => expect(saves('stops')).toEqual([{ ids: ['1'], values: { place: { placeId: 77 } } }]));
  });

  it('says who cannot sign in yet, and leaves the round without them', async () => {
    seed('drivers', [{ id: 1, user_id: 'u-ali', name: 'Ali Kaya', active: true }, { id: 2, user_id: null, name: 'Karl Maas', active: true }]);
    render(<DayPage />);
    const drivers = await screen.findByRole<HTMLSelectElement>('combobox', { name: 'Driver' });
    const karl = within(drivers).getByRole<HTMLOptionElement>('option', { name: 'Karl Maas (no sign-in yet)' });
    fireEvent.change(drivers, { target: { value: karl.value } });
    expect(await screen.findByText(/Karl Maas has no sign-in yet: invite them/)).toBeTruthy();
    expect(saves('runs')).toEqual([]);
    expect(drivers.value).toBe('');
  });

  it('offers a copy that broke off again, and one that is there no more', async () => {
    const before = run(8, 'Round 1', { day: '2027-03-05', state: 'closed' });
    seed('runs', [before, run(1, 'Round 1', { copy_key: `8|${DAY}`, copying: true })]);
    render(<DayPage />);
    expect(await screen.findByRole('button', { name: 'Go on copying' })).toBeTruthy();
    cleanup();
    seed('runs', [before, run(1, 'Round 1', { copy_key: `8|${DAY}`, copying: false })]);
    render(<DayPage />);
    await screen.findByRole('checkbox', { name: /Anna Berger/ });
    expect(screen.queryByRole('button', { name: /[Cc]opy/ })).toBeNull();
  });

  it('is shut to somebody who may not plan, and reads nothing of anybody', async () => {
    world.cannot.add('update:stops');
    render(<DayPage />);
    await waitFor(() => expect(screen.getByTestId('deliveries-day').textContent).not.toBe(''));
    expect(screen.queryByText(/Anna Berger/)).toBeNull();
    expect(world.calls.some((call) => call.table === 'stops')).toBe(false);
  });
});

describe('a round', () => {
  beforeEach(() => {
    world.splat = 'deliveries-round/1';
    seed('stops', [1, 2, 3].map((n) => stop(n, ['Anna', 'Ben', 'Clara'][n - 1]!, on(1, n, { amount_open: n === 2 ? '18.50' : null, currency: 'EUR' }))));
    seed('runs', [run(1, 'Round 1', { stops_all: 3, stops_open: 3 })]);
  });
  const order = (): number[] => world.tables['stops']!.filter((row) => row['run_id'] === 1).sort((a, b) => Number(a['position']) - Number(b['position'])).map((row) => Number(row['id']));

  it('says what is missing before it can be let out, and that the van is too full', async () => {
    render(<RoundPage />);
    expect((await screen.findByRole('button', { name: 'Release' })).getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText('Choose a driver first.')).toBeTruthy();
    expect(screen.getByText('One more than usual.')).toBeTruthy();
    // In the order's own money, not in dollars because nobody set another.
    expect(document.body.textContent).toContain('€18.50 to collect at the doors');
  });

  it('moves a stop with the keyboard, puts it down with Enter and leaves it with Escape', async () => {
    render(<RoundPage />);
    const grip = (name: string): HTMLElement => screen.getByRole('button', { name: new RegExp(`^Move ${name}`) });
    await screen.findByRole('button', { name: /^Move Clara/ });
    fireEvent.keyDown(grip('Clara'), { key: 'Enter' });
    fireEvent.keyDown(grip('Clara'), { key: 'ArrowUp' });
    fireEvent.keyDown(grip('Clara'), { key: 'Escape' });
    expect(saves('stops')).toEqual([]);
    fireEvent.keyDown(grip('Clara'), { key: 'Enter' });
    fireEvent.keyDown(grip('Clara'), { key: 'ArrowUp' });
    fireEvent.keyDown(grip('Clara'), { key: 'ArrowUp' });
    fireEvent.keyDown(grip('Clara'), { key: 'Enter' });
    await waitFor(() => expect(order()).toEqual([3, 1, 2]));
  });

  it('shows a suggested order beside the one there is, and changes nothing until it is taken', async () => {
    world.tables['stops']!.forEach((row, i) => Object.assign(row, { position: [2, 3, 1][i] }));
    render(<RoundPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Suggested order' }));
    await part('compare');
    expect(saves('stops')).toEqual([]);
    expect(order()).toEqual([3, 1, 2]);
    fireEvent.click(screen.getByRole('button', { name: /^Take/ }));
    await waitFor(() => expect(order()).toEqual([1, 2, 3]));
  });

  it('does not take a stop off a van that is out, and does not call an open one delivered', async () => {
    seed('runs', [run(1, 'Round 1', { state: 'out', driver_id: 'u-ali', left_said_at: at('07:30'), stops_all: 3, stops_open: 2, stops_done: 1 })]);
    for (const row of world.tables['stops']!) row['run_state'] = 'out';
    Object.assign(state('stops', 1), { state: 'delivered', outcome: 'door', ended_at: at('07:35') });
    render(<RoundPage />);
    const list = await screen.findByRole('region', { name: 'Stops in their order' });
    expect(within(list).getAllByText('Delivered')).toHaveLength(1);
    expect(list.querySelector('[data-stop="1"]')!.textContent).toContain('Delivered');
    expect(within(list).queryByRole('button', { name: /^Move Anna/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Release' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Close this round' })).toBeTruthy();
  });
});

describe('what was not finished', () => {
  beforeEach(() => {
    const ended = { run_state: 'closed', run_day: '2027-03-11', released_at: at('16:00', '2027-03-10') };
    // Its round is over and nobody said a word: it is off that one, and waits.
    const behind = { left_run_id: 1, state: 'waiting' };
    seed('runs', [run(1, 'North', { day: '2027-03-11', state: 'closed', stops_all: 4 })]);
    seed('stops', [
      stop(1, 'Said late', behind),
      stop(2, 'No word', behind),
      stop(3, 'Nobody home', on(1, 3, { ...ended, state: 'failed', outcome: 'nobody_there', ended_at: at('11:00', '2027-03-11'), tries_count: 1 })),
      stop(4, 'Sent away', on(1, 4, { ...ended, state: 'failed', outcome: 'refused', ended_at: at('12:00', '2027-03-11'), tries_count: 1 })),
    ]);
    seed('tries', [{ id: 1, stop_id: 3, run_id: 1, reason_id: 1, said_at: at('11:00', '2027-03-11') }, { id: 2, stop_id: 4, run_id: 1, reason_id: 2, said_at: at('12:00', '2027-03-11') }]);
    seed('late_acts', [{ id: 1, stop_ref: 1, run_ref: 1, kind: 'handover', words: null, how: 'door', by_customer: true, why: 'over', state: 'open', said_at: at('17:30', '2027-03-11'), received_at: at('07:00'), by_name: 'Ali Kaya' }]);
  });

  it('asks about what was said too late, and ticks only what the shop brings again', async () => {
    render(<NotFinishedPage />);
    const late = await part('late');
    expect(late.textContent).toContain('Said late');
    expect(document.querySelector('[data-part="open"]')!.textContent).not.toContain('Said late');
    const ticked = screen.getAllByRole<HTMLInputElement>('checkbox').map((box) => [box.getAttribute('aria-label')!.replace(/^Bring (.*) again.*$/, '$1'), box.checked]);
    expect(Object.fromEntries(ticked)).toEqual({ 'No word': true, 'Nobody home': true, 'Sent away': false });
  });

  it('lists what was not handed over whole, and brings what lacked once on a stop of its own', async () => {
    world.tables['stops']!.push(stop(9, 'Half', { ...on(1, 5, { run_state: 'closed', run_day: '2027-03-11' }), state: 'delivered', outcome: '3/6', ended_how: 'door', ended_at: at('11:30', '2027-03-11'), part_in: 3, part_all: 6, rest_open: true, rest_settled: false }));
    seed('stop_items', [{ id: 91, stop_id: 9, name: 'Oat milk', quantity: 4, short: 2, damaged: 0, not_wanted: false }, { id: 92, stop_id: 9, name: 'Bread', quantity: 2, short: 1, damaged: 0, not_wanted: true }]);
    render(<NotFinishedPage />);
    const half = await part('part');
    expect(half.textContent).toContain('3 of 6 handed over');
    expect(half.textContent).toMatch(/Oat milk.*2 missing.*Bread.*1 not wanted/);
    fireEvent.click(within(half).getByRole('button', { name: 'Bring the rest' }));
    await waitFor(() => expect(state('stops', 9)['rest_settled']).toBe(true));
    expect(saves('stop_items', 'create')).toMatchObject([{ name: 'Oat milk', quantity: '2' }]);
  });

  it('counts a late word as a hand-over only when it is taken as true', async () => {
    render(<NotFinishedPage />);
    const late = await part('late');
    expect(saves('handovers', 'create')).toEqual([]);
    fireEvent.click(within(late).getByRole('button', { name: 'It was delivered' }));
    await waitFor(() => expect(saves('handovers', 'create')).toHaveLength(1));
    expect(saves('handovers', 'create')[0]).toMatchObject({ stop_id: 1, kind: 'door', by_customer: true, by_office: true, said_at: at('17:30', '2027-03-11') });
    await waitFor(() => expect(state('late_acts', 1)['state']).toBe('settled'));
  });

  it('says of one pressed by mistake what the driver said last', async () => {
    seed('stops', [stop(5, 'Taken back', on(1, 5, { run_state: 'done', run_day: '2027-03-11', state: 'in_doubt' }))]);
    const said = { stop_ref: 5, run_ref: 1, kind: 'try', state: 'open', received_at: at('07:00'), by_name: 'Ali Kaya' };
    seed('late_acts', [
      { ...said, id: 8, words: null, why: 'mistake', said_at: at('11:00', '2027-03-11') },
      { ...said, id: 9, words: null, why: 'not_after_all', reason_ref: 1, said_at: at('11:05', '2027-03-11') },
    ]);
    render(<NotFinishedPage />);
    expect((await part('doubt')).textContent).toContain('Ali said: Nobody there');
  });
});

describe('one stop', () => {
  it('strikes what was corrected and keeps it, and locks the address of an order', async () => {
    world.splat = 'deliveries-stop/1';
    seed('runs', [run(1, 'North', { state: 'out', driver_id: 'u-ali' })]);
    seed('stops', [stop(1, 'Anna Berger', on(1, 1, { state: 'delivered', outcome: 'neighbour', ended_at: at('07:20'), source_table: 'shop:orders', source_row: '5', run_state: 'out' }))]);
    seed('handovers', [
      { id: 1, stop_id: 1, run_id: 1, kind: 'door', by_customer: true, by_name: 'Ali Kaya', said_at: at('07:20'), received_at: at('07:20') },
      { id: 2, stop_id: 1, run_id: 1, kind: 'neighbour', to_name: 'Herr Kolbe', by_office: true, replaces_id: 1, by_name: 'Olga', said_at: at('07:20'), received_at: at('07:30') },
    ]);
    render(<StopPage />);
    await screen.findAllByText(/A neighbour took it: Herr Kolbe/);
    expect([...document.querySelectorAll('s')].map((one) => one.textContent)).toEqual(['Anna Berger took it']);
    expect(screen.getByText(/The address belongs to the order/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Change the address/ })).toBeNull();
  });

  it('says nothing of an address on a stop that names nobody any more', async () => {
    world.splat = 'deliveries-stop/1';
    seed('stops', [stop(1, '', { state: 'delivered', outcome: 'door', ended_at: at('07:20'), source_table: 'shop:orders', source_row: '5', phone: '', email: '', line1: '', postcode: '', town: '', emptied: true })]);
    render(<StopPage />);
    await screen.findByLabelText('Who and where');
    expect(screen.queryByText(/The address belongs to the order/)).toBeNull();
    expect(screen.queryByRole('button', { name: /Change the address/ })).toBeNull();
  });
});

describe('where is it', () => {
  it('answers with the state and never with who or where', async () => {
    world.cannot.add('update:stops');
    world.unreadable['stops'] = ['name', 'phone', 'email', 'line1', 'postcode', 'place', 'note', 'address_key'];
    seed('stops', [stop(1, 'Anna Berger', on(1, 1, { state: 'on_way' })), stop(2, 'Ben Lohse')]);
    render(<WherePage />);
    fireEvent.change(await screen.findByRole('searchbox'), { target: { value: '1001' } });
    expect(await screen.findByText('The driver is on the way there now.', {}, { timeout: 3000 })).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Anna|Berger|Weg 1|05571|elivered/);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '9999' } });
    expect((await screen.findAllByText('No delivery has this number.', {}, { timeout: 3000 })).length).toBeGreaterThan(0);
  });
});
