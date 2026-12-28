// @vitest-environment happy-dom
/** The week of a business with no place yet, its very first week, and somebody whose last day is over. */
import { cleanup, render, screen, waitFor, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { openShop, rowsOf, SHOP_NOW } from '../../cases/shop.ts';
import { seed, world } from '../testing/host.tsx';
import Page from '../week/index.tsx';
import { leaversIn } from './leaving.ts';

const place = { id: 1, name: 'Markt', time_zone: 'Europe/Berlin', week_starts: 'mon', active: true, contact_id: null };
beforeEach(() => {
  openShop();
  world.splat = 'staff-rota-week';
  vi.useFakeTimers({ now: SHOP_NOW, toFake: ['Date'] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('without a place a planner is shown where to begin, and nobody else is', async () => {
  render(<Page />);
  fireEvent.click(await screen.findByRole('button', { name: 'Set up the rota' }));
  expect(world.navigated.at(-1)!.to).toBe('/add-ons/staff-rota/staff-rota-settings/first-run');
  cleanup();
  world.cannot.add('create:places');
  render(<Page />);
  await screen.findByText('You do not have permission to open this');
});

it('whoever stopped on the way finds the way back on the week, until everything is set', async () => {
  seed('places', [place]);
  Object.assign(rowsOf('settings')[0]!, { set_up: 'people' });
  render(<Page />);
  await screen.findByText('Setting up is not finished.');
  fireEvent.click(screen.getByRole('button', { name: 'Go on' }));
  expect(world.navigated.at(-1)!.to).toBe('/add-ons/staff-rota/staff-rota-settings/first-run');
  cleanup();
  Object.assign(rowsOf('settings')[0]!, { set_up: 'done' });
  render(<Page />);
  await screen.findByText('Start with the first shift: click a cell.');
  expect(screen.queryByText('Setting up is not finished.')).toBeNull();
});

it('the very first week offers no last week to copy; the next one does', async () => {
  seed('places', [place]);
  render(<Page />);
  await screen.findByText('Start with the first shift: click a cell.');
  expect(screen.queryByRole('button', { name: /Copy last week/ })).toBeNull();
  cleanup();
  seed('weeks', [{ id: 1, place_id: 1, week_of: '2027-04-19', state: 'published' }]);
  render(<Page />);
  await screen.findByRole('button', { name: /Copy last week/ });
});

it('whoever left loses their places, and not their own hours, when a planner opens the week, and a lead changes nothing', async () => {
  seed('places', [place]);
  seed('people', [{ id: 1, short_name: 'Mia K.', user_id: 'u-mia', active: true, left_on: '2027-05-01' }]);
  seed('members', [{ id: 1, place_id: 1, person_id: 1, active: true, lead: false, short_name: 'Mia K.', user_id: 'u-mia', left_on: '2027-05-01' }, { id: 2, place_id: 1, person_id: 2, active: true, lead: true, short_name: 'Selin A.', user_id: 'u-selin', left_on: null }]);
  world.cannot.add('create:places');
  render(<Page />);
  await screen.findByText(/Nothing planned yet/);
  expect(world.calls.filter((one) => one.kind === 'update')).toEqual([]);
  cleanup();
  world.cannot.clear();
  render(<Page />);
  await waitFor(() => expect(rowsOf('people')[0]).toMatchObject({ active: false, user_id: 'u-mia' }));
  expect(rowsOf('members').map((one) => one['active'])).toEqual([false, true]);
});

it('the last day itself is still theirs', () => {
  const member = { id: '1', personId: '9', active: true, leftOn: '2027-05-02' };
  expect(leaversIn([member], '2027-05-02')).toEqual([]);
  expect(leaversIn([member, { ...member, id: '2' }, { ...member, id: '3', active: false }], '2027-05-03')).toEqual([{ personId: '9', members: ['1', '2'] }]);
});
