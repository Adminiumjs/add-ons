// @vitest-environment happy-dom
/** The two doors of a newer Adminium, on doubles that answer as they do; and nothing at all where they are missing. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { openEmpty, signIn } from '../../cases/bakery-page.ts';
import { BAKERY_NOW, type Bakery } from '../../cases/bakery.ts';
import { resetWorld, world } from '../testing/host.tsx';
import Page from './clear-up/index.tsx';
import { DOORS } from './doors.ts';

let bakery: Bakery;
beforeEach(async () => {
  resetWorld();
  bakery = await openEmpty();
  vi.useFakeTimers({ now: BAKERY_NOW, toFake: ['Date'] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const press = (id: string, more: Record<string, unknown> = {}) => ({ id, device: { id: 'd1', label: 'Counter' }, place: bakery.tables['places']![0]!['id'], person: { row: bakery.tables['members']!.find((row) => row['short_name'] === 'Jon P.')!['id'], name: 'Jon P.' }, act: 'in', saidAt: '2027-06-09T04:00:00Z', receivedAt: '2027-06-09T04:00:01Z', why: 'pin', fits: true, ...more });

describe('presses a tablet kept', () => {
  it('without a tablet nobody asks for them', async () => {
    expect(await DOORS.noted({ reader: { userId: '1', planner: true }, settings: { tablet: false }, places: [], members: [] })).toEqual({ presses: [], more: false });
    expect(world.calls.filter((one) => JSON.stringify(one).includes('pin-noted'))).toEqual([]);
  });

  it('an Adminium without the door shows the page all the same', async () => {
    bakery.tables['settings']![0]!['tablet'] = true;
    signIn(bakery, 'u-lena');
    const rest = world.api!;
    world.api = (method, path, payload) => {
      if (path.includes('/pin-')) throw Object.assign(new Error(''), { code: 'NOT_FOUND', status: 404 });
      return rest(method, path, payload);
    };
    render(<Page />);
    await waitFor(() => expect(document.body.textContent).toContain('Everything is clear.'));
  });

  it('a press whose person is gone is shown with its tablet and its time, and counts for nobody', async () => {
    bakery.tables['settings']![0]!['tablet'] = true;
    const asked: { path: string; payload: unknown }[] = [];
    signIn(bakery, 'u-lena');
    const rest = world.api!;
    world.api = (method, path, payload) => {
      if (method.toUpperCase() !== 'GET') asked.push({ path, payload });
      if (path.startsWith('/api/v1/pin-noted?')) return { data: asked.length === 0 ? [press('n1', { person: null, act: 'out' })] : [], more: false };
      if (path.startsWith('/api/v1/pin-devices')) return { data: { places: [], devices: [] } };
      return path.includes('/pin-') ? {} : rest(method, path, payload);
    };
    render(<Page />);
    const row = await waitFor(() => {
      const found = document.querySelector<HTMLElement>('[data-kind="nameless"]');
      expect(found, document.body.textContent ?? '').not.toBeNull();
      return found!;
    });
    expect(row.textContent).toContain('Counter');
    expect(row.textContent).toContain('It does not count.');
    expect(row.textContent).toContain('Out Wed Jun 9, 06:00');
    fireEvent.click(within(row).getByRole('button', { name: 'I have seen it' }));
    await waitFor(() => expect(asked).toEqual([{ path: '/api/v1/pin-noted/n1/settle', payload: { count: false } }]));
  });

  it('somebody ended while their name was open is named; what would begin anew cannot count, the way out of a running stay can', async () => {
    bakery.tables['settings']![0]!['tablet'] = true;
    const at = (name: string) => ({ row: bakery.who[name], name });
    await bakery.tap('Sara C.', 'in', '2027-06-09 05:00');
    for (const name of ['Jon P.', 'Sara C.']) bakery.tables['members']!.find((row) => row['id'] === bakery.who[name])!['active'] = false;
    signIn(bakery, 'u-lena');
    const rest = world.api!;
    world.api = (method, path, payload) => {
      if (path.startsWith('/api/v1/pin-noted?')) return { data: [press('n1', { act: 'in', why: 'inactive' }), press('n2', { act: 'out', why: 'inactive', person: at('Sara C.') })], more: false };
      if (path.startsWith('/api/v1/pin-devices')) return { data: { places: [], devices: [] } };
      return path.includes('/pin-') ? {} : rest(method, path, payload);
    };
    render(<Page />);
    const row = (name: string): HTMLElement => [...document.querySelectorAll<HTMLElement>('[data-kind="noted"]')].find((one) => one.textContent.includes(name))!;
    await waitFor(() => expect(row('Jon')).toBeDefined());
    expect(row('Jon').textContent).toContain('In, the PIN was right. Jon was not on the rota any more. It does not count.');
    expect(within(row('Jon')).queryByRole('button', { name: /It was/ })).toBeNull();
    within(row('Jon')).getByRole('button', { name: 'I have seen it' });
    expect(row('Sara').textContent).toContain('Not counted until you say.');
    within(row('Sara')).getByRole('button', { name: 'It was Sara' });
  });

  it('one press is counted by its own button, and nothing is counted by itself', async () => {
    bakery.tables['settings']![0]!['tablet'] = true;
    const asked: { path: string; payload: unknown }[] = [];
    signIn(bakery, 'u-lena');
    const rest = world.api!;
    world.api = (method, path, payload) => {
      if (method.toUpperCase() !== 'GET') asked.push({ path, payload });
      if (path.startsWith('/api/v1/pin-noted?')) return { data: asked.length === 0 ? [press('n1')] : [], more: false };
      if (path.startsWith('/api/v1/pin-devices')) return { data: { places: [], devices: [{ id: 'd1', label: 'Counter', place: String(bakery.tables['places']![0]!['id']), language: null, state: 'on', pairedAt: null, lastSeenAt: null, alikeAt: null }] } };
      return path.includes('/pin-') ? {} : rest(method, path, payload);
    };
    render(<Page />);
    const row = await waitFor(() => {
      const found = document.querySelector('[data-kind="noted"]');
      expect(found, document.body.textContent ?? '').not.toBeNull();
      return found as HTMLElement;
    });
    expect(asked).toEqual([]);
    expect(row.textContent).toContain('Jon P.');
    fireEvent.click(within(row).getAllByRole('button')[0]!);
    await waitFor(() => expect(asked.length).toBe(1));
    expect(asked[0]).toEqual({ path: '/api/v1/pin-noted/n1/settle', payload: { count: true } });
    expect(screen.queryAllByRole('alert').length).toBe(0);
  });
});
