// @vitest-environment happy-dom
/** The tablets of a place, on a door that answers as Adminium does. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { openShop, rowsOf, SHOP_NOW } from '../../cases/shop.ts';
import type { PinDoor } from '../testing/pin-door.ts';
import { seed, world } from '../testing/host.tsx';
import Page from './index.tsx';

let door: PinDoor;
const button = (name: string | RegExp): HTMLButtonElement => screen.getByRole<HTMLButtonElement>('button', { name });
const press = async (name: string | RegExp): Promise<void> => {
  await waitFor(() => expect(button(name).disabled, String(name)).toBe(false));
  fireEvent.click(button(name));
};
const text = (): string => (document.body.textContent ?? '').replace(/\s+/g, ' ');
const ago = (hours: number): string => new Date(SHOP_NOW - hours * 3_600_000).toISOString();
const changes = (): string[] => door.asked.filter((one) => one.method !== 'GET').map((one) => `${one.method} ${one.path}`);
const open = async (): Promise<void> => {
  world.splat = 'staff-rota-tablets';
  render(<Page />);
  await waitFor(() => expect(document.querySelector('.srs')).not.toBeNull());
};
function set(withDoor = true): void {
  door = openShop(withDoor);
  Object.assign(rowsOf('settings')[0]!, { tablet: true, set_up: 'done' });
  seed('places', [{ id: 1, name: 'Markt', time_zone: 'Europe/Berlin', week_starts: 'mon', active: true, contact_id: null }]);
  seed('people', [{ id: 1, short_name: 'Olga P.', active: true }, { id: 2, short_name: 'Mia K.', active: true }]);
  seed('members', [{ id: 11, place_id: 1, person_id: 1, active: true, lead: false, short_name: 'Olga P.', user_id: null }, { id: 12, place_id: 1, person_id: 2, active: true, lead: true, short_name: 'Mia K.', user_id: 'u-mia' }]);
  door.people = [{ person: '11', name: 'Olga P.', place: '1', state: 'none' }, { person: '12', name: 'Mia K.', place: '1', state: 'set', lastCode: { round: 1, at: ago(48), by: 'Lena Hartmann' } }];
}
const tablet = (more: Record<string, unknown> = {}) => ({ id: 't1', label: 'Counter', place: '1', state: 'on' as const, pairedAt: ago(100), lastSeenAt: ago(0.1), ...more });

beforeEach(() => {
  set();
  vi.useFakeTimers({ now: SHOP_NOW, toFake: ['Date'] });
  window.print = () => window.dispatchEvent(new Event('afterprint'));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('connecting one', () => {
  it('a name, six digits, and the page says when the tablet has answered', async () => {
    await open();
    await screen.findByText('No tablet here yet.');
    await press('Connect a tablet');
    fireEvent.change(screen.getByLabelText('Where does it stand?'), { target: { value: 'Shelf by the oven' } });
    await press('Next');
    await waitFor(() => expect(document.querySelector('.srs-digits')?.textContent).toMatch(/^\d{3} \d{3}$/));
    expect(door.asked.find((one) => one.method === 'POST')!.payload).toEqual({ addOn: 'staff-rota', door: 'clock', label: 'Shelf by the oven', place: '1' });
    expect(text()).toContain('for 10:00 more');
    expect(text()).toContain('/x/pin');
    door.tablets[0]!.state = 'on';
    await waitFor(() => expect(text()).toContain('Done. The tablet belongs to Markt.'), { timeout: 6000 });
    expect(document.querySelector('.srs-digits')).toBeNull();
    expect(text()).toContain('Now everybody needs a start code to choose a PIN with.');
  }, 10_000);
  it('Cancel takes the digits back at once', async () => {
    await open();
    await press('Connect a tablet');
    await press('Next');
    await waitFor(() => expect(document.querySelector('.srs-digits')).not.toBeNull());
    await press('Cancel');
    await waitFor(() => expect(door.tablets).toEqual([]));
    await screen.findByText('No tablet here yet.');
  });
});

describe('looking after one', () => {
  it('a stolen one is ended with a yes, and what waits is said to count for nothing by itself', async () => {
    door.tablets = [tablet()];
    door.presses = [{ id: 'n1', tablet: 't1' }];
    await open();
    await screen.findByText('1 tap from here waits for a yes.');
    await press('Disconnect');
    expect(text()).toContain('If it is lost or stolen, do it now.');
    expect(text()).toContain('none counts by itself');
    expect(changes()).toEqual([]);
    fireEvent.click(screen.getAllByRole('button', { name: 'Disconnect' }).at(-1)!);
    await waitFor(() => expect(changes()).toEqual(['DELETE /api/v1/pin-devices/t1']));
    await screen.findByText('No tablet here yet.');
  });
  it('one that went quiet says since when', async () => {
    door.tablets = [tablet({ lastSeenAt: ago(15) })];
    await open();
    await screen.findByText(/^Not heard since .*20:00\.$/);
    expect(text()).toContain('Taps made there are kept and come later.');
  });
  it('after many wrong PINs a yes makes it fine, with how many count and how many wait', async () => {
    door.tablets = [{ ...tablet({ alikeAt: ago(10) }), state: 'alike' }];
    door.presses = [{ id: 'n1', tablet: 't1', right: true }, { id: 'n2', tablet: 't1', right: true }, { id: 'n3', tablet: 't1' }];
    await open();
    await screen.findByText(/^Many PINs did not fit within an hour, /);
    expect(text()).toContain('3 taps wait since then.');
    await press('It is fine again');
    await screen.findByText(/^Fine again, /);
    expect(text()).toContain('2 taps count now with their own time.');
    await press('1 to clear up');
    expect(world.navigated.at(-1)!.to).toBe('/add-ons/staff-rota/staff-rota-clear-up');
  });
});

describe('start codes', () => {
  beforeEach(() => {
    door.tablets = [tablet()];
  });
  it('the PIN there is dies only after it was said, and the code is shown once', async () => {
    await open();
    const [mia] = [...document.querySelectorAll<HTMLElement>('[data-part="pin"]')];
    expect(mia!.textContent).toMatch(/Mia K\..*PIN set.*start code from Lena Hartmann/);
    fireEvent.click(within(mia!).getByRole('button', { name: 'New start code' }));
    await screen.findByText('The PIN Mia has now stops working at once. With the code they choose a new one on the tablet.');
    expect(changes()).toEqual([]);
    await press('Make the code');
    await waitFor(() => expect(document.querySelector('.srs-digits')?.textContent).toMatch(/^\d{3} \d{3}$/));
    expect(text()).toContain('Shown only this once.');
    expect(text()).toContain('The tablet tells Mia who made the code.');
    await press('Done');
    const code = document.querySelector('.srs-digits');
    expect(code).toBeNull();
    await waitFor(() => expect(text()).toContain('start code until'));
  });
  it('several at once: only who has no PIN is ticked, and each has a slip of their own', async () => {
    await open();
    await press('Slips for several …');
    const box = (name: string): HTMLInputElement => within(document.querySelector<HTMLElement>('[data-part="several"]')!).getByLabelText<HTMLInputElement>(new RegExp(name));
    expect([box('Olga').checked, box('Mia').checked]).toEqual([true, false]);
    fireEvent.click(box('Mia'));
    await screen.findByText('The PINs they have now stop working at once: Mia K.');
    await press('Make 2 codes');
    await screen.findByText('Shown only this once. Print them now, or write them down.');
    expect(changes()).toEqual(['POST /api/v1/pin-codes/12/reset', 'POST /api/v1/pin-codes/11/reset']);
    window.print = () => undefined;
    await press('Print the slips');
    const slips = [...document.querySelectorAll('[data-part="slip"]')].map((one) => one.textContent);
    expect(slips.length).toBe(2);
    expect(slips[0]).toMatch(/Mia K\.1\. Touch your name.*3\. Choose four digits that only you know\.\d{3} \d{3}Until /);
    window.dispatchEvent(new Event('afterprint'));
    await waitFor(() => expect(document.querySelector('[data-part="slips"]')).toBeNull());
  });
  it('where one was refused, the codes made before it are shown all the same', async () => {
    const rest = world.api!;
    world.api = (method, path, payload) => {
      if (path.includes('/11/reset')) throw Object.assign(new Error(''), { code: 'NOT_FOUND', status: 404 });
      return rest(method, path, payload);
    };
    await open();
    await press('Slips for several …');
    fireEvent.click(within(document.querySelector<HTMLElement>('[data-part="several"]')!).getByLabelText(/Mia/));
    await press('Make 2 codes');
    await screen.findByText(/^It stopped at Olga P\.: /);
    expect([...document.querySelectorAll('[data-part="several"] tr')].map((row) => row.textContent)).toEqual([expect.stringMatching(/^Mia K\.\d{3} \d{3}$/)]);
  });
});

describe('who sees it', () => {
  it('an Adminium without a shared tablet says so, and offers nothing', async () => {
    set(false);
    await open();
    await screen.findByText('A shared tablet is not possible here yet.');
    expect(screen.queryAllByRole('button')).toEqual([]);
  });
  it('switched off in the settings, it says who can switch it on', async () => {
    rowsOf('settings')[0]!['tablet'] = false;
    await open();
    await screen.findByText('The shared tablet is switched off.');
    await press('Settings');
    expect(world.navigated.at(-1)!.to).toBe('/add-ons/staff-rota/staff-rota-settings');
  });
  it('a lead sees their own place alone, and somebody who leads nothing nothing at all', async () => {
    world.cannot.add('create:places');
    seed('places', [...(rowsOf('places') as never[]), { id: 2, name: 'Weststadt', time_zone: 'Europe/Berlin', week_starts: 'mon', active: true, contact_id: null } as never]);
    rowsOf('members')[1]!['user_id'] = 'u-selin';
    await open();
    await screen.findByText('No tablet here yet.');
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(text()).toContain('Markt');
    cleanup();
    door.asked = [];
    rowsOf('members')[1]!['lead'] = false;
    render(<Page />);
    await screen.findByText('You do not have permission to open this');
    expect(door.asked).toEqual([]);
  });
});
