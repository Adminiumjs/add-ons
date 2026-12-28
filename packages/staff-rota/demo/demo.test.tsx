// @vitest-environment happy-dom
/** The demo, clicked through: every page of every person, and the five things to try. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { icons } from 'lucide-react';
import type { ReactNode } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { EVERY_TAG } from '../src/messages/kinds.ts';
import { instantOf } from '../sample/resolve.ts';
import { hereZone } from '../src/shared/time.ts';
import { aheadBy } from './clock.ts';
import { ICONS } from './icons.ts';
import { PARTS, STEPS, Stage, VISITORS, WHERE } from './stage.ts';
import { WORDS } from './words.ts';

// The visitor's own clock, as in `main.tsx`.
const ZONE = hereZone();
/** A Wednesday in the middle of a month, twenty past ten. */
const NOW = instantOf(ZONE, '2027-06-16', '10:20');
const outside = vi.fn(() => Promise.reject(new Error('the demo asks nobody')));

let stage: Stage;
let app: () => ReactNode;
let host: typeof import('./host.tsx');
beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  vi.stubGlobal('fetch', outside);
  vi.stubGlobal('indexedDB', undefined);
  stage = new Stage(() => Date.now(), ZONE, 'en-US');
  host = await import('./host.tsx');
  host.openHost(stage);
  const { App } = await import('./App.tsx');
  const { PAGES } = await import('./pages.ts');
  app = () => <App stage={stage} pages={PAGES} />;
}, 60_000);
beforeEach(() => {
  stage.begin('en-US');
  host.setState({ part: 'planner', path: VISITORS.planner.pages[0]!, search: {}, toasts: [], locale: 'en-US' });
});
afterEach(cleanup);

const main = (): HTMLElement => document.querySelector('main')!;
const press = async (name: string | RegExp): Promise<void> => void fireEvent.click(await screen.findByRole('button', { name }, { timeout: 20_000 }));
const step = (name: (typeof STEPS)[number]): void => void fireEvent.click(screen.getByRole('button', { name: name === 'file' && stage.thisMonth() ? WORDS['en-US']!.thisMonth : WORDS['en-US']!.step[name] }));
const settled = async (): Promise<void> => waitFor(() => expect(main().querySelector('h1') !== null && main().querySelector('.dk-skeleton') === null).toBe(true), { timeout: 20_000 });

describe('the demo', () => {
  it.each(PARTS.flatMap((part) => VISITORS[part].pages.map((path) => [part, path] as const)))('shows %s the page %s, with something on it', async (part, path) => {
    host.setState({ part, path });
    render(app());
    await settled();
    expect(document.querySelector('[data-part=nothing]')).toBeNull();
    expect(main().textContent!.length).toBeGreaterThan(80);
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

  it('nothing is done as it opens', () => {
    expect([...stage.done()]).toEqual([]);
  });

  it('an empty week is filled from the one before', async () => {
    render(app());
    step('copy');
    await press('Copy last week');
    await waitFor(() => expect(stage.done().has('copy')).toBe(true), { timeout: 20_000 });
  });

  it('the draft is published', async () => {
    render(app());
    step('publish');
    // Each warning is known first, and kept with the week. Then once to look at what goes out, and once to send it.
    await waitFor(() => {
      for (const warning of screen.queryAllByRole('button', { name: /I know/ })) fireEvent.click(warning);
      for (const send of screen.queryAllByRole('button', { name: 'Publish' })) fireEvent.click(send);
      expect(stage.done().has('publish')).toBe(true);
    }, { timeout: 20_000, interval: 400 });
    expect(screen.getByText(WORDS['en-US']!.told)).toBeTruthy();
  });

  it('Jon comes back from his break', async () => {
    render(app());
    step('back');
    await press('Back');
    await waitFor(() => expect(stage.done().has('back')).toBe(true), { timeout: 20_000 });
  });

  it('Lena clears up a missing clock-out', async () => {
    render(app());
    step('clear');
    await press('12:30, as planned');
    fireEvent.change(await screen.findByLabelText('What happened?'), { target: { value: 'Went home with the last customer' } });
    await press('Save');
    await waitFor(() => expect(stage.done().has('clear')).toBe(true), { timeout: 20_000 });
  });

  it('the pay file is made, and fetched without an address of a server', async () => {
    render(app());
    step('file');
    if (stage.thisMonth()) fireEvent.click(await screen.findByRole('radio', { name: 'June 2027' }));
    await press('Make the file');
    await waitFor(() => expect(stage.done().has('file')).toBe(true), { timeout: 20_000 });
    expect(stage.files.size).toBe(1);
  });

  it('asks nobody anything', () => {
    expect(outside).not.toHaveBeenCalled();
  });

  it('opens on the Wednesday of the week somebody is in', () => {
    for (const day of ['2026-12-28T23:50:00', '2027-01-03T00:10:00', '2027-03-28T12:00:00', '2027-06-16T10:20:00']) {
      const now = new Date(day);
      const there = new Date(now.getTime() + aheadBy(now));
      expect([there.getDay(), there.getHours(), there.getMinutes()]).toEqual([3, 10, 20]);
      expect(Math.abs(there.getTime() - now.getTime())).toBeLessThan(5 * 86_400_000);
    }
  });

  it('says its own words in every language, each of them', () => {
    expect(Object.keys(WORDS).sort()).toEqual([...EVERY_TAG].sort());
    const said = (one: object): string[] => Object.values(one).flatMap((value) => (typeof value === 'object' && value !== null ? said(value) : [String(value)]));
    for (const words of Object.values(WORDS)) expect(said(words).every((one) => one.trim() !== '') && said(words).length === said(WORDS['en-US']!).length).toBe(true);
    expect(Object.keys(WHERE).sort()).toEqual([...STEPS].sort());
  });

  it('has every icon a page names', () => {
    // Words that are the name of an icon as well, and stand in the pages as something else.
    const words = ['baseline', 'code', 'contact', 'dot', 'file', 'files', 'filter', 'ghost', 'group', 'key', 'link', 'list', 'mails', 'move', 'pill', 'pin', 'pointer', 'radio', 'search', 'sun', 'text', 'type', 'underline', 'view'];
    const known = new Set(Object.keys(icons).map((name) => name.replace(/([a-z])([A-Z0-9])/g, '$1-$2').toLowerCase()));
    const pages = join(import.meta.dirname, '..', 'src', 'pages');
    const named = new Set<string>();
    for (const file of readdirSync(pages, { recursive: true, encoding: 'utf8' })) {
      if (!/\.tsx?$/.test(file) || file.includes('test')) continue;
      for (const [, name] of readFileSync(join(pages, file), 'utf8').matchAll(/['"]([a-z][a-z0-9-]*)['"]/g)) if (known.has(name!) && !words.includes(name!)) named.add(name!);
    }
    expect(named.size).toBeGreaterThan(40);
    expect([...named].filter((name) => ICONS[name] === undefined)).toEqual([]);
  });
});
