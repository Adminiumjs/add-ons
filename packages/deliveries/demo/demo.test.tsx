// @vitest-environment happy-dom
/** The demo, clicked through: every page of every person, and the five steps, on three days of the year. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { icons } from 'lucide-react';
import type { ReactNode } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { momentIn } from '../src/shared/clock.ts';
import { aheadBy, phoneSignal, setSignal } from './clock.ts';
import { ICONS } from './icons.ts';
import { PARTS, STEPS, Stage, VISITORS, type Step } from './stage.ts';
import { WORDS } from './words.ts';
import shipped from '../translations/index.json';

const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const outside = vi.fn(() => Promise.reject(new Error('the demo asks nobody')));
const WAIT = { timeout: 20_000 };

let stage: Stage;
let app: () => ReactNode;
let host: typeof import('./host.tsx');
let forget: () => void;
const on = (day: string): void => void vi.setSystemTime(momentIn(ZONE, day, '13:40'));
beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: momentIn(ZONE, '2027-06-16', '13:40') });
  vi.stubGlobal('fetch', outside);
  vi.stubGlobal('indexedDB', undefined);
  phoneSignal();
  stage = new Stage(() => Date.now(), ZONE, 'en-US');
  host = await import('./host.tsx');
  host.openHost(stage);
  const { App } = await import('./App.tsx');
  const { PAGES } = await import('./pages.ts');
  forget = (await import('../src/pages/driver/phone.ts')).forgetLists;
  app = () => <App stage={stage} pages={PAGES} />;
}, 60_000);
beforeEach(() => {
  on('2027-06-16');
  setSignal(true);
  forget();
  localStorage.clear();
  stage.begin('en-US');
  host.setState({ part: 'planner', path: VISITORS.planner.pages[0]!, search: {}, customer: null, toasts: [], locale: 'en-US' });
});
afterEach(cleanup);

const main = (): HTMLElement => document.querySelector('main')!;
const press = async (name: string | RegExp): Promise<void> => void fireEvent.click((await within(main()).findAllByRole('button', { name }, WAIT))[0]!);
const step = (name: Step): void => {
  const folded = document.querySelector('.dm-card.folded .dm-fold');
  if (folded !== null) fireEvent.click(folded);
  fireEvent.click(document.querySelectorAll('.dm-card li button')[STEPS.indexOf(name)]!);
};
const done = async (name: Step): Promise<void> => waitFor(() => expect(stage.done().has(name)).toBe(true), WAIT);
const settled = async (): Promise<void> => waitFor(() => expect(main().querySelector('h1') !== null && main().querySelector('.dk-skeleton') === null).toBe(true), WAIT);
const said = (): string => main().querySelector('[data-part=customer-page]')!.textContent!;

describe('the demo', () => {
  it.each(PARTS.flatMap((part) => VISITORS[part].pages.map((path) => [part, path] as const)))('shows %s the page %s, with something on it', async (part, path) => {
    host.setState({ part, path });
    render(app());
    await waitFor(() => expect(main().textContent!.length).toBeGreaterThan(60), WAIT);
    expect(document.querySelector('[data-part=nothing]')).toBeNull();
    expect(main().textContent).not.toMatch(/undefined|NaN|\[object|\{\w+\}/);
  });

  it('has an answer for an address it does not know, and a way back', async () => {
    render(app());
    await settled();
    fireEvent(window, new Event('focus'));
    host.go('/audit-log');
    await screen.findByText(WORDS['en-US']!.only);
    await press('Back');
    await settled();
    expect(host.state.path).toBe(VISITORS.planner.pages[0]);
  });

  it.each(['2027-03-24', '2027-06-16', '2027-12-29'])('goes through its five steps on %s, and begins again', async (day) => {
    on(day);
    stage.begin('en-US');
    render(app());
    await settled();
    expect([...stage.done()]).toEqual([]);
    expect(screen.queryByRole('button', { name: 'Start again' })).toBeNull();

    step('plan');
    // As wide as here, those without a round stand beside the rounds.
    const list = main();
    for (const name of ['Friedel Ahrens', 'Merle Bischoff', 'Familie Hoang']) fireEvent.click(await within(list).findByRole('checkbox', { name: new RegExp(name) }, WAIT));
    fireEvent.click(await screen.findByRole('button', { name: /^Put on “/ }, WAIT));
    await done('plan');
    expect(document.querySelector('.dm-count')!.textContent).toBe('1/5');

    step('order');
    await press('Suggested order');
    await press('Take it');
    await done('order');

    step('hand');
    await press('Hand over');
    await press(/^Anna Berger took it/);
    await done('hand');
    expect(stage.done().has('signal')).toBe(false);

    step('signal');
    await press('No signal');
    await press(/Next stop/);
    await press('Hand over');
    await press(/^Oliver Brandt took it/);
    await done('signal');
    // On the phone it is done; Adminium, and with it everybody else, has not heard.
    const oliver = stage.kernel.tables['stops']!.find((one) => one['name'] === 'Oliver Brandt')!['id'];
    expect(stage.kernel.row('stops', oliver)!['state']).toBe('planned');

    step('customer');
    await waitFor(() => expect(said()).toContain('Yours is the next stop'), WAIT);
    expect(stage.done().has('customer')).toBe(false);
    await press('Signal is back');
    await waitFor(() => expect(said()).toContain('Handed over at the door'), WAIT);
    await done('customer');
    expect(stage.kernel.row('stops', oliver)!['state']).toBe('delivered');
    expect(document.querySelector('.dm-count')!.textContent).toBe('5/5');
    expect(screen.getByText(WORDS['en-US']!.all)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Start again' }));
    await settled();
    expect([...stage.done()]).toEqual([]);
    expect(host.state.part).toBe('planner');
    expect(stage.kernel.tables['stops']!.find((one) => one['name'] === 'Anna Berger')!['state']).toBe('on_way');
    // The phone, too, is as it was: it has lost nothing, and hands over again.
    step('hand');
    await press('Hand over');
    await press(/^Anna Berger took it/);
    await done('hand');
  }, 90_000);

  it('the customer’s page changes with each thing the driver does', async () => {
    render(app());
    step('customer');
    await waitFor(() => expect(said()).toContain('On its way to you'), WAIT);
    await press('The driver hands it over');
    await waitFor(() => expect(said()).toContain('Handed over at the door'), WAIT);
    await done('customer');
    // What the demo did as the driver is not what the visitor did as the driver.
    expect(stage.done().has('hand')).toBe(false);
    await press('Another customer');
    await waitFor(() => expect(said()).toContain('Yours is the next stop'), WAIT);
    await press('The driver sets off to them');
    await waitFor(() => expect(said()).not.toContain('Yours is the next stop'), WAIT);
  });

  it('what the driver does is in the office at once', async () => {
    const north = () => stage.kernel.tables['runs']!.find((one) => one['state'] === 'out')!;
    const before = Number(north()['stops_done']);
    host.setState({ part: 'driver', path: VISITORS.driver.pages[0]! });
    render(app());
    await press('Hand over');
    await press('A neighbour');
    expect(Number(north()['stops_done'])).toBe(before);
    fireEvent.click(screen.getByRole('button', { name: 'Customer' }));
    await press('The driver hands it over');
    await waitFor(() => expect(Number(north()['stops_done'])).toBe(before + 1), WAIT);
  });

  it('what lacked at a door is brought as a stop of its own', async () => {
    const selma = () => stage.kernel.tables['stops']!.filter((one) => one['name'] === 'Selma Quast');
    host.setState({ part: 'planner', path: '/add-ons/deliveries/deliveries-not-finished' });
    render(app());
    await screen.findByText('Selma Quast', {}, WAIT);
    await press('Bring the rest');
    await waitFor(() => expect(selma()).toHaveLength(2), WAIT);
    const [had, rest] = selma();
    await waitFor(() => expect(had!['rest_open']).toBe(0), WAIT);
    expect(rest!['state']).toBe('waiting');
    expect(stage.kernel.tables['stop_items']!.filter((one) => one['stop_id'] === rest!['id']).map((one) => Number(one['quantity']))).toEqual([2]);
  });

  it('a round is let out: customers read the clock the visitor reads', async () => {
    host.setState({ part: 'planner', path: `/add-ons/deliveries/deliveries-setup` });
    render(app());
    await waitFor(() => expect(main().textContent).toMatch(/Your customers read times in/), WAIT);
  });

  it('a press on a phone number leads nowhere', async () => {
    host.setState({ part: 'driver', path: VISITORS.driver.pages[0]! });
    render(app());
    await settled();
    const link = await waitFor(() => main().querySelector('a[href]')!, WAIT);
    expect(fireEvent.click(link)).toBe(false);
    await screen.findByText(WORDS['en-US']!.outside);
  });

  it('asks nobody anything', () => {
    expect(outside).not.toHaveBeenCalled();
  });

  it('opens on the Wednesday of the week somebody is in', () => {
    for (const day of ['2026-12-28T23:50:00', '2027-01-03T00:10:00', '2027-03-28T12:00:00', '2027-06-16T10:20:00']) {
      const now = new Date(day);
      const there = new Date(now.getTime() + aheadBy(now));
      expect([there.getDay(), there.getHours(), there.getMinutes()]).toEqual([3, 13, 40]);
      expect(Math.abs(there.getTime() - now.getTime())).toBeLessThan(5 * 86_400_000);
    }
  });

  it('says its own words in every language the pages have, each of them', () => {
    expect(Object.keys(WORDS).sort()).toEqual([...shipped.languages].sort());
    const all = (one: object): string[] => Object.values(one).flatMap((value) => (typeof value === 'object' && value !== null ? all(value) : [typeof value === 'function' ? String(value('Anna')) : String(value)]));
    for (const words of Object.values(WORDS)) expect(all(words).every((one) => one.trim() !== '') && all(words).length === all(WORDS['en-US']!).length).toBe(true);
    for (const [tag, words] of Object.entries(WORDS)) if (tag !== 'en-US') expect(words.steps).not.toBe(WORDS['en-US']!.steps);
  });

  it('has every icon a page names', () => {
    // Words that are the name of an icon as well, and stand in the pages as something else.
    const words = ['baseline', 'code', 'currency', 'delete', 'file', 'files', 'filter', 'ghost', 'group', 'import', 'link', 'menu', 'pointer', 'radio', 'settings', 'table', 'text', 'type', 'underline', 'user'];
    const known = new Set(Object.keys(icons).map((name) => name.replace(/([a-z])([A-Z0-9])/g, '$1-$2').toLowerCase()));
    const pages = join(import.meta.dirname, '..', 'src', 'pages');
    const named = new Set<string>();
    for (const file of readdirSync(pages, { recursive: true, encoding: 'utf8' })) {
      if (!/\.tsx?$/.test(file) || /test|strings/.test(file)) continue;
      for (const [, name] of readFileSync(join(pages, file), 'utf8').matchAll(/['"]([a-z][a-z0-9-]*)['"]/g)) if (known.has(name!) && !words.includes(name!)) named.add(name!);
    }
    expect(named.size).toBeGreaterThan(40);
    expect([...named].filter((name) => ICONS[name] === undefined)).toEqual([]);
  });
});
