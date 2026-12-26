// @vitest-environment happy-dom
/** The vans' two screens in a stand-in host: what they show and what they save. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetWorld, seed, world, Refused } from '../testing/host.tsx';
import VansPage from './vans/index.tsx';

type Row = Record<string, string | number | boolean | null>;
const van = (id: number, name: string, more: Row = {}): Row => ({ id, name, plate: `NOM-SK ${String(200 + id)}`, over_2_8t: false, max_stops: null, inspection_due: null, service_due: null, depot_id: null, active: true, has_bar: false, ...more });
const fault = (id: number, vanId: number, text: string, more: Row = {}): Row => ({ id, vehicle_id: vanId, text, photo: null, stops_use: false, state: 'open', raised_name: 'Ali Kaya', created_at: '2027-03-10T07:00:00.000Z', fixed_at: null, fixed_name: null, fixed_note: null, ...more });
const saved = (kind: 'create' | 'update', table: string): unknown[] => world.calls.filter((call) => call.kind === kind && call.table === table).map((call) => (kind === 'update' ? [call.key, call.values] : call.values));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2027-03-11T09:00:00Z') });
  resetWorld();
  for (const table of ['vehicles', 'vehicle_faults', 'depots', 'runs']) seed(table, []);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the vans', () => {
  it('says what is due first, and what is over', async () => {
    seed('vehicles', [van(1, 'Green van', { inspection_due: '2027-03-20', service_due: '2027-06-02' }), van(2, 'Lorry', { inspection_due: '2027-03-08', over_2_8t: true })]);
    render(<VansPage />);
    expect((await screen.findByRole('region', { name: 'What is due' })).textContent).toContain('Lorry: Inspection Mon, Mar 8');
    expect(screen.getByText('Lorry is over 2.8 t.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Next inspection, Green van: Sat, Mar 20, in 9 days' })).toBeTruthy();
  });

  it('changes a date at the date itself', async () => {
    seed('vehicles', [van(1, 'Green van', { inspection_due: '2027-03-20' })]);
    render(<VansPage />);
    fireEvent.click(await screen.findByRole('button', { name: /^Next inspection, Green van/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Wed, Mar 24' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(saved('update', 'vehicles')).toEqual([['1', { inspection_due: '2027-03-24' }]]));
    expect((await screen.findAllByText(/Green van, inspection: Wed, Mar 24/)).length).toBeGreaterThan(0);
  });

  it('takes the first van with nothing but its name', async () => {
    render(<VansPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'New van' }));
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: ' Green van ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(saved('create', 'vehicles')).toEqual([{ name: 'Green van', plate: null, over_2_8t: false, max_stops: null, depot_id: null }]));
  });

  it('is shut to somebody who may not change a van, and reads nothing', async () => {
    world.cannot.add('update:vehicles');
    seed('vehicles', [van(1, 'Green van')]);
    render(<VansPage />);
    await waitFor(() => expect(screen.getByTestId('deliveries-vans').textContent).not.toBe(''));
    expect(screen.queryByText('Green van')).toBeNull();
    expect(world.calls).toEqual([]);
  });
});

describe('one van', () => {
  beforeEach(() => {
    world.splat = 'deliveries-vans/1';
    seed('vehicles', [van(1, 'Green van', { has_bar: true }), van(2, 'White van', { max_stops: 5 }), van(3, 'Old van', { active: false }), van(4, 'Blue van', { has_bar: true })]);
    seed('vehicle_faults', [fault(1, 1, 'Brake pulls to the left', { stops_use: true }), fault(2, 1, 'Rear light is out', { state: 'fixed', fixed_at: '2027-03-10T10:00:00.000Z', fixed_note: 'New bulb.' })]);
    seed('runs', [{ id: 7, name: 'North', day: '2027-03-12', state: 'planning', vehicle_id: 1, driver_id: null, stops_all: 12 }, { id: 8, name: 'South', day: '2027-03-11', state: 'out', vehicle_id: 1, driver_id: 'u', stops_all: 3 }]);
  });

  it('names the rounds it can no longer drive, and gives one another van that may', async () => {
    render(<VansPage />);
    const rounds = await screen.findByRole('region', { name: 'The rounds it stands on' });
    expect(within(rounds).getByText('Green van stands on 2 rounds')).toBeTruthy();
    // The one on the road is not swapped from here.
    expect(within(rounds).getAllByRole('button', { name: 'Choose another van' })).toHaveLength(1);
    fireEvent.click(within(rounds).getByRole('button', { name: 'Choose another van' }));
    expect(screen.queryByRole('menuitem', { name: /Blue van|Old van/ })).toBeNull();
    fireEvent.click(await screen.findByText('White van'));
    await waitFor(() => expect(saved('update', 'runs')).toEqual([['7', { vehicle_id: '2' }]]));
  });

  it('says a fault is fixed with what was done, and opens one again', async () => {
    render(<VansPage />);
    fireEvent.change(await screen.findByLabelText(/Note, if you like/), { target: { value: 'New pads' } });
    fireEvent.click(screen.getByRole('button', { name: 'Fixed' }));
    await waitFor(() => expect(saved('update', 'vehicle_faults')).toEqual([['1', { state: 'fixed', fixed_note: 'New pads' }]]));
    fireEvent.click((await screen.findAllByRole('button', { name: 'Not fixed after all' })).at(-1)!);
    await waitFor(() => expect(saved('update', 'vehicle_faults')).toHaveLength(2));
  });

  it('reports a fault it must not leave with, and asks for words first', async () => {
    render(<VansPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Report a fault' }));
    const box = await screen.findByRole('dialog');
    fireEvent.click(within(box).getByRole('button', { name: 'Report a fault' }));
    expect(within(box).getByRole('alert').textContent).toBe('Say in a few words what is wrong.');
    fireEvent.change(within(box).getByLabelText('What is wrong?'), { target: { value: 'In the workshop until Friday' } });
    fireEvent.click(within(box).getByRole('radio', { name: 'Must not drive' }));
    fireEvent.click(within(box).getByRole('button', { name: 'Report a fault' }));
    await waitFor(() => expect(saved('create', 'vehicle_faults')).toEqual([{ vehicle_id: '1', text: 'In the workshop until Friday', stops_use: true }]));
  });

  it('says why a save was refused, and keeps what was typed', async () => {
    world.before = (kind) => {
      if (kind === 'update') throw new Refused('FORBIDDEN', 'no');
    };
    render(<VansPage />);
    fireEvent.change(await screen.findByLabelText(/Note, if you like/), { target: { value: 'New pads' } });
    fireEvent.click(screen.getByRole('button', { name: 'Fixed' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect((screen.getByLabelText(/Note, if you like/) as HTMLInputElement).value).toBe('New pads');
  });

  it('says so when it is gone', async () => {
    world.splat = 'deliveries-vans/99';
    render(<VansPage />);
    expect(await screen.findByText('This van is not there any more.')).toBeTruthy();
  });
});
