// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { openFull, signIn } from '../../../cases/bakery-page.ts';
import { BAKERY_NOW, wall, type Bakery } from '../../../cases/bakery.ts';
import { resetWorld, world } from '../../testing/host.tsx';
import Page from './index.tsx';

let bakery: Bakery;
beforeEach(async () => {
  resetWorld();
  bakery = await openFull();
  vi.useFakeTimers({ now: BAKERY_NOW, toFake: ['Date'] });
  for (const name of ['Olga P.', 'Jon P.']) Object.assign(bakery.sheet(name, '2027-05-31'), { state: 'approved', approved_by: 'u-lena', approved_at: new Date(BAKERY_NOW - 60_000).toISOString() });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const says = (): string => document.querySelector('[data-part="says"]')?.textContent ?? '';
const sent = (minutes: number): void => {
  bakery.tables['exports']!.push({ id: 1, from_day: '2027-05-01', to_day: '2027-05-31', place_id: null, file: 'ref1', people: 2, minutes: 807, by_id: 'u-selin', created_at: '2027-06-01T06:40:00Z' });
  for (const name of ['Olga P.', 'Jon P.']) {
    const stay = bakery.stay(name, '2027-05-31');
    bakery.tables['export_lines']!.push({ id: bakery.tables['export_lines']!.length + 1, export_id: 1, member_id: stay['member_id'], stint_id: stay['id'], version: 1, day: stay['day'], in_at: stay['in_at'], out_at: stay['out_at'], break_minutes: stay['break_minutes'], minutes: name === 'Jon P.' ? minutes : stay['minutes'] });
  }
};

it('last month is offered, with its people and hours, and what is in the file below', async () => {
  signIn(bakery, 'u-selin', true);
  render(<Page />);
  await waitFor(() => expect(says()).toBe('2 people, 13:27. Nothing is left out.'));
  const lines = [...document.querySelectorAll('[data-part="view"] [data-part="line"]')].map((row) => [...row.querySelectorAll('td')].map((one) => one.textContent));
  expect(lines).toEqual([
    ['103', 'Jon Petersen', 'Mon May 31', '06:00', '14:00', '0:33', '7:27'],
    ['107', 'Olga Petrova', 'Mon May 31', '09:30', '15:30', '0:00', '6:00'],
  ]);
});

it('a month nobody has approved makes no file', async () => {
  signIn(bakery, 'u-selin', true);
  render(<Page />);
  fireEvent.click(await screen.findByRole('radio', { name: 'June 2027' }));
  await waitFor(() => expect(says()).toContain('Nothing is approved in these days.'));
  expect(says()).toMatch(/June 1\s–\s9: still open\./);
  expect((screen.getByRole('button', { name: 'Make the file' }) as HTMLButtonElement).disabled).toBe(true);
});

it('hours that changed since the last file are named with the difference', async () => {
  sent(420);
  signIn(bakery, 'u-selin', true);
  render(<Page />);
  await waitFor(() => expect(says()).toContain('1 day has changed since the file of June 1.'));
  expect(says()).toContain('Jon Petersen, Mon May 31: 7:00  becomes  7:27');
  expect(says()).toContain('is in the file of June 1 already. The new one replaces it.');
});

it('changed and not approved again: the file keeps what was sent, and says so', async () => {
  sent(447);
  const stay = bakery.stay('Jon P.', '2027-05-31');
  const row = { id: 50, member_id: stay['member_id'], stint_id: stay['id'], what: 'times', day: '2027-05-31', in_at: stay['in_at'], out_at: wall('2027-05-31 14:25'), break_minutes: stay['break_minutes'], reason: 'He stayed until later', state: 'applied', asked_by: 'u-lena', decided_by: null, decided_at: null };
  bakery.tables['corrections']!.push(row);
  expect(bakery.apply(row, 'u-lena')).toBeNull();
  // Payroll reads no membership, and no week that is open.
  for (const table of ['members', 'taps', 'corrections', 'stint_versions', 'weeks']) world.closed.add(table);
  signIn(bakery, 'u-pat');
  render(<Page />);
  await waitFor(() => expect(says()).toContain('2 people, 13:27.'));
  expect(says()).toContain('Jon Petersen, May 31: 7:27  becomes  7:52. The file keeps what was sent.');
});

it('makes the file: the lines first, the bytes last, and what is in them is what was on the screen', async () => {
  signIn(bakery, 'u-selin', true);
  const settle = world.decide;
  world.decide = (table, row): typeof row => (table === 'exports' ? { by_id: 'u-selin', created_at: new Date(BAKERY_NOW).toISOString(), file: null, ...row } : table === 'export_lines' ? { ...row, member_id: bakery.tables['stints']!.find((one) => one['id'] === row['stint_id'])!['member_id'] as number } : settle(table, row));
  render(<Page />);
  await waitFor(() => expect(says()).toBe('2 people, 13:27. Nothing is left out.'));
  fireEvent.click(screen.getByRole('button', { name: 'Make the file' }));
  await waitFor(() => expect(world.calls.some((one) => one.kind === 'upload')).toBe(true));
  const [file] = bakery.tables['exports']!;
  const lines = bakery.tables['export_lines']!;
  expect(lines.map((one) => [one['export_id'], one['minutes']])).toEqual([[file!['id'], 447], [file!['id'], 360]]);
  expect(String(file!['file'])).toMatch(/^file-/);
  const saves = world.calls.filter((one) => ['tree', 'createEach', 'upload'].includes(one.kind));
  expect(saves.map((one) => `${one.kind} ${one.table}`)).toEqual(['tree exports', 'upload exports']);
  expect((saves[1]!.values as { text: string }).text).toContain('107,Olga Petrova,Markt,2027-05-31,2027-05-31 09:30,2027-05-31 15:30,0:00,6:00,360');
});
