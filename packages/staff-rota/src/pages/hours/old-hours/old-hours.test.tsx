// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { openFull, signIn } from '../../../cases/bakery-page.ts';
import { BAKERY_NOW, type Bakery } from '../../../cases/bakery.ts';
import { wordsFor } from '../../shared/messages.ts';
import { OLD, REFUSAL, SHARED } from '../../strings/index.ts';
import { Refused, resetWorld, world } from '../../testing/host.tsx';
import Page from './index.tsx';
import { OldHours } from './OldHours.tsx';

const t = wordsFor(OLD, REFUSAL, SHARED);
let bakery: Bakery;
const settings = (): Record<string, unknown> => bakery.tables['settings']![0]!;
const says = (part?: string): string => (part === undefined ? screen.getByTestId('staff-rota-old-hours') : document.querySelector(`[data-part="${part}"]`))?.textContent ?? '';
const going = (): string[][] => [...document.querySelectorAll('[data-part="going"]')].map((row) => [...row.children].map((cell) => cell.textContent.replace(/\s/g, ' ')));

beforeEach(async () => {
  resetWorld();
  bakery = await openFull();
  // Two weeks of two years ago, beside what stands there.
  const [jon, olga] = ['Jon P.', 'Olga P.'].map((name) => bakery.sheet(name, '2027-05-31'));
  for (const [i, [like, from, to, minutes]] of ([[jon, '2025-05-26', '2025-05-31', 1500], [olga, '2025-06-09', '2025-06-15', 900]] as const).entries()) bakery.tables['sheets']!.push({ ...like!, id: 900 + i, from_day: from, to_day: to, minutes, state: 'approved' });
  vi.useFakeTimers({ now: BAKERY_NOW, toFake: ['Date'] });
  signIn(bakery, 'u-selin', true);
  const settle = world.decide;
  world.decide = (table, row) => (table === 'settings' ? { ...row, keep_agreed_by: 'u-selin', keep_agreed_at: new Date(BAKERY_NOW).toISOString() } : settle(table, row));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('until Adminium can take hours out: the reason, the days, and no yes is asked for', async () => {
  render(<Page />);
  await waitFor(() => expect(says('why')).toContain('Here hours are kept for 2 years from the end of their week.'));
  expect(says()).toContain('Nothing goes yet: Adminium cannot take hours out here.');
  expect(says('next')).toContain('What would go next');
  expect(going()).toEqual([
    ['Jon P.', 'May 26 – 31, 2025', '25:00', 'June 17, 2027'],
    ['Olga P.', 'June 9 – 15, 2025', '15:00', 'June 17, 2027'],
  ]);
  expect(screen.queryByRole('button', { name: 'Let old hours go' })).toBeNull();
});

it('nothing goes before somebody has read the list and said yes, once', async () => {
  render(<OldHours t={t} removes />);
  fireEvent.click(await screen.findByRole('button', { name: 'Let old hours go' }));
  expect(says()).toContain('From June 17, 2027 on, what is listed below goes, and each night what has become old enough. It cannot be brought back.');
  expect(settings()['keep_agreed'] ?? null).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Yes, let hours go after 2 years' }));
  await waitFor(() => expect(says()).toMatch(/Hours go after 2 years\. .+ said yes to that on June 9, 2027\./));
  expect(world.calls.filter((one) => one.kind === 'update')).toEqual([{ kind: 'update', table: 'settings', key: String(settings()['id']), values: { keep_agreed: 2 } }]);
  expect(says('next')).toContain('What goes next');
  expect(going().map((row) => row[3])).toEqual(['June 17, 2027', 'June 17, 2027']);
  // And taken back as easily.
  fireEvent.click(screen.getByRole('button', { name: 'Let nothing go' }));
  await screen.findByRole('button', { name: 'Let old hours go' });
  expect(settings()['keep_agreed']).toBeNull();
});

it('with other years set, the yes is asked for again', async () => {
  Object.assign(settings(), { keep_years: 3, keep_agreed: 2, keep_agreed_by: 'u-selin', keep_agreed_at: '2027-01-04T09:00:00.000Z' });
  render(<OldHours t={t} removes />);
  await waitFor(() => expect(says()).toContain('Somebody said yes to 2 years, and 3 years are set now. Nothing goes until somebody says yes to that.'));
  expect(says('next')).toContain('Nothing in the next weeks.');
});

it('a yes that was not kept says so, and nothing is said to go', async () => {
  world.before = (kind, table) => {
    if (kind === 'update' && table === 'settings') throw new Refused('FORBIDDEN');
  };
  render(<OldHours t={t} removes />);
  fireEvent.click(await screen.findByRole('button', { name: 'Let old hours go' }));
  fireEvent.click(screen.getByRole('button', { name: 'Yes, let hours go after 2 years' }));
  await screen.findByRole('alert');
  expect(says('next')).toContain('What would go next');
});

it('is nobody’s but a planner’s', async () => {
  signIn(bakery, 'u-lena');
  render(<Page />);
  await screen.findByText('You do not have permission to open this');
  expect(world.calls.filter((one) => one.kind === 'list')).toEqual([]);
});
