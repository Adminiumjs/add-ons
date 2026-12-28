// @vitest-environment happy-dom
/** The set-up and the list in a stand-in host: from nothing, step by step, and what is said where something is missing. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, resetWorld, seed, world } from '../testing/host.tsx';
import ImportPage from './import/index.tsx';
import SetupPage from './setup/index.tsx';

type Row = Record<string, string | number | boolean | null>;
const SETTINGS: Row = { id: 1, business_name: null, phone: null, reply_to: null, proof_door: 'name', proof_left: 'photo', window_minutes: 120, next_minutes: 15, tell_planned: true, tell_left: true, tell_next: true, tell_done: true, tell_failed: true, show_ahead: true, amount_shown: true, take_later: true, own_phone_note: null, setup_done: false, setup_step: 1, open_days: '123456' };
const saved = (kind: 'create' | 'update' | 'createEach', table: string): unknown[] => world.calls.filter((call) => call.kind === kind && call.table === table).map((call) => call.values);
const asked: [string, string, unknown][] = [];
let boot: Record<string, unknown>;
let answers: Record<string, unknown>;
const at = (step: string): void => {
  world.splat = `deliveries-setup/${step}`;
};
/** Adminium without the tables that keep days, windows and areas. */
const older = (): void => {
  for (const table of ['windows', 'closed_days', 'areas']) world.closed.add(table);
  const { setup_step: _step, open_days: _days, ...rest } = SETTINGS;
  seed('settings', [rest]);
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2027-03-11T09:00:00Z') });
  resetWorld();
  asked.length = 0;
  for (const table of ['depots', 'vehicles', 'vehicle_faults', 'drivers', 'fail_reasons', 'runs', 'stops', 'stop_items', 'addresses', 'windows', 'closed_days', 'areas']) seed(table, []);
  seed('settings', [SETTINGS]);
  boot = { user: { id: 'u-1', name: 'Hanna Weiß' }, systemActions: ['users.manage', 'roles.manage', 'settings.manage'], maps: { enabled: true } };
  answers = {
    '/api/v1/system/info': { smtpConfigured: true },
    '/api/v1/add-ons/deliveries/kit': { hosts: [], currency: 'EUR' },
    '/api/v1/roles': { roles: [{ id: 'r-1', slug: 'deliveries-driver', appKey: 'deliveries' }, { id: 'r-2', slug: 'admin' }] },
    '/api/v1/users': { users: [{ id: 'u-1', name: 'Hanna Weiß', email: 'hanna@example.com', status: 'active', roles: [] }, { id: 'u-2', name: 'Ali Kaya', email: 'ali@example.com', status: 'active', roles: [] }], nextCursor: null },
  };
  api['get'] = async (path) => (path === '/api/v1/bootstrap' ? { data: boot } : (answers[path.split('?')[0]!] ?? {}));
  api['post'] = async (path, body) => {
    asked.push(['POST', path, body]);
    if (path === '/api/v1/users') return { user: { id: 'u-9' }, invite: { activationPath: '/set-password?token=one' }, emailSent: answers['mail'] !== false };
    if (path === '/api/v1/geo/places/match') return { data: ((body as { items?: unknown[] }).items ?? []).map(() => ({ id: 77 })) };
    return {};
  };
});
afterEach(cleanup);
afterEach(() => vi.useRealTimers());

describe('the set-up', () => {
  it('begins at the first step, and makes one depot however often it is saved', async () => {
    at('business');
    render(<SetupPage />);
    const name = await screen.findByLabelText(/^Name of the business/);
    expect(screen.getByText('Step 1 of 5')).toBeTruthy();
    fireEvent.change(name, { target: { value: 'Sollinger Kiste' } });
    fireEvent.blur(name);
    const street = screen.getByLabelText(/^Depot: street and number/);
    fireEvent.change(street, { target: { value: 'Am Bienenstand 2' } });
    const town = screen.getByLabelText(/^Postcode and town/);
    fireEvent.change(town, { target: { value: '37170 Uslar' } });
    fireEvent.blur(town);
    fireEvent.click(screen.getByRole('button', { name: /^Next/ }));
    await waitFor(() => expect(world.navigated.at(-1)?.to).toBe('/add-ons/deliveries/deliveries-setup/vans'));
    expect(world.tables['depots']).toHaveLength(1);
    expect(world.tables['depots']![0]).toMatchObject({ line1: 'Am Bienenstand 2', postcode: '37170', town: 'Uslar', place: { placeId: 77 } });
    expect(world.tables['settings']![0]).toMatchObject({ business_name: 'Sollinger Kiste', setup_step: 2 });
  });

  it('asks an older Adminium’s owner once which clock customers read, and says it where Adminium does', async () => {
    const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
    at('business');
    render(<SetupPage />);
    fireEvent.click(await screen.findByRole('button', { name: /^Yes, it is / }));
    await waitFor(() => expect(world.tables['settings']![0]).toMatchObject({ clock_said: here }));
    expect(await screen.findByText(/^Your customers read times in: /)).toBeTruthy();
    cleanup();
    seed('settings', [SETTINGS]);
    const kit = answers['/api/v1/add-ons/deliveries/kit'] as object;
    for (const [zone, words] of [[{ timeZone: here }, /^Your customers read times in: /], [{ timeZone: here, timeZoneGuessed: true }, /^Nobody has set the time zone/], [{ timeZone: 'Pacific/Kiritimati' }, /mails are written by the clock of Kiritimati/]] as const) {
      answers['/api/v1/add-ons/deliveries/kit'] = { ...kit, ...zone };
      render(<SetupPage />);
      expect(await screen.findByText(words)).toBeTruthy();
      expect(screen.queryByRole('button', { name: /^Yes, it is / })).toBeNull();
      cleanup();
    }
  });

  it('says that mails go out without a link, to whoever may change that', async () => {
    const lacking = async (locks: object, may = true): Promise<boolean> => {
      answers['/api/v1/settings/email'] = { data: { publicOrigin: null, locks } };
      boot = { ...boot, systemActions: may ? ['settings.manage'] : [] };
      seed('settings', [{ ...SETTINGS, setup_done: true, business_name: 'Kiste', clock_said: Intl.DateTimeFormat().resolvedOptions().timeZone }]);
      at('ready');
      render(<SetupPage />);
      await screen.findByText('Almost ready');
      const shown = screen.queryByText('Mails go out without a link.') !== null;
      cleanup();
      return shown;
    };
    expect(await lacking({ publicOrigin: { allowed: true } })).toBe(true);
    expect(await lacking({ publicOrigin: { allowed: false } })).toBe(false);
    expect(await lacking({ publicOrigin: { allowed: true } }, false)).toBe(false);
  });

  it('takes a press on “Next” that also left a field, while that field is being saved', async () => {
    let answer = (): void => undefined;
    const wait = new Promise<void>((resolve) => (answer = resolve));
    const post = api['post']!;
    api['post'] = async (path, body) => (await wait, post(path, body));
    at('business');
    render(<SetupPage />);
    const town = await screen.findByLabelText(/^Postcode and town/);
    fireEvent.change(town, { target: { value: '37170 Uslar' } });
    fireEvent.blur(town);
    await new Promise((resolve) => setTimeout(resolve, 20));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    answer();
    await waitFor(() => expect(world.navigated.map((one) => one.to)).toEqual(['/add-ons/deliveries/deliveries-setup/vans']));
    expect(world.tables['depots']).toHaveLength(1);
  });

  it('goes on where somebody stopped', async () => {
    seed('settings', [{ ...SETTINGS, setup_step: 3 }]);
    world.splat = 'deliveries-setup';
    render(<SetupPage />);
    await waitFor(() => expect(world.navigated.at(-1)).toMatchObject({ to: '/add-ons/deliveries/deliveries-setup/proof', replace: true }));
  });

  it('works on a version that keeps no days, windows or areas', async () => {
    older();
    at('vans');
    render(<SetupPage />);
    expect(await screen.findByRole('heading', { name: 'Vans and drivers' })).toBeTruthy();
    expect(screen.queryByText('Days and areas')).toBeNull();
    expect(screen.getByText('Bring a list')).toBeTruthy();
    expect(world.calls.some((call) => call.table === 'areas')).toBe(false);
  });

  it('invites a driver with the driver’s role alone, and hands the way in over where no mail went out', async () => {
    answers['mail'] = false;
    at('vans');
    render(<SetupPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Invite a driver' }));
    const box = await screen.findByRole('dialog');
    fireEvent.change(within(box).getByLabelText('Name'), { target: { value: 'Mirjam Lüders' } });
    fireEvent.change(within(box).getByLabelText('Mail address'), { target: { value: 'mirjam@example.com' } });
    await waitFor(() => expect((within(box).getByRole('button', { name: 'Send the invitation' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(within(box).getByRole('button', { name: 'Send the invitation' }));
    expect(await screen.findByText('No mail went out.')).toBeTruthy();
    expect((screen.getByLabelText('Address to sign in for the first time') as HTMLInputElement).value).toContain('/set-password?token=one');
    expect(asked.filter(([, path]) => path === '/api/v1/users')).toEqual([['POST', '/api/v1/users', { email: 'mirjam@example.com', name: 'Mirjam Lüders', roleIds: ['r-1'] }]]);
    expect(saved('create', 'drivers')).toEqual([{ user_id: 'u-9', name: 'Mirjam Lüders', phone: null }]);
  });

  it('gives somebody who signs in here already the role, and no second account', async () => {
    at('vans');
    render(<SetupPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Invite a driver' }));
    const box = await screen.findByRole('dialog');
    await within(box).findByText('Signs in here already');
    fireEvent.change(within(box).getByLabelText('Name'), { target: { value: 'Ali' } });
    fireEvent.change(within(box).getByLabelText('Mail address'), { target: { value: 'ALI@example.com' } });
    fireEvent.click(await within(box).findByRole('button', { name: 'Let them drive' }));
    await waitFor(() => expect(saved('create', 'drivers')).toEqual([{ user_id: 'u-2', name: 'Ali Kaya', phone: null }]));
    expect(asked.map(([, path]) => path)).toEqual(['/api/v1/users/u-2/roles']);
  });

  it('lets a planner write a name down, and asks nothing they may not see', async () => {
    boot = { ...boot, systemActions: [] };
    const paths: string[] = [];
    const get = api['get']!;
    api['get'] = async (path) => (paths.push(path), get(path));
    at('vans');
    render(<SetupPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Invite a driver' }));
    expect(await screen.findByText('Only the owner can invite people.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Mirjam' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(saved('create', 'drivers')).toEqual([{ name: 'Mirjam', phone: null }]));
    expect(paths.filter((path) => /roles|users/.test(path))).toEqual([]);
  });

  it('says what is still missing once it is done, and goes there', async () => {
    seed('settings', [{ ...SETTINGS, setup_done: true, business_name: 'Kiste' }]);
    at('ready');
    render(<SetupPage />);
    expect(await screen.findByText('Almost ready')).toBeTruthy();
    expect(screen.getByText('No van yet.')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Do it now' })[0]!);
    expect(world.navigated.at(-1)?.to).toBe('/add-ons/deliveries/deliveries-setup/vans');
  });

  it('closes a day and moves what nobody has been promised', async () => {
    seed('stops', [{ id: 5, name: 'Anna', reference: 'A', state: 'waiting', wanted_day: '2027-03-12', window_from: null, window_to: null, postcode: '37170' }]);
    at('days');
    render(<SetupPage />);
    fireEvent.change(await screen.findByLabelText('Day'), { target: { value: '2027-03-12' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Close, and move to Sat, Mar 13' }));
    await waitFor(() => expect(world.tables['stops']![0]).toMatchObject({ wanted_day: '2027-03-13' }));
    expect(saved('create', 'closed_days')).toEqual([{ day: '2027-03-12', name: null }]);
  });
});

describe('a list brought in', () => {
  const give = async (text: string, name = 'orders.csv'): Promise<void> => {
    world.splat = 'deliveries-import';
    render(<ImportPage />);
    const input = await waitFor(() => {
      const found = document.querySelector<HTMLInputElement>('input[type="file"]');
      if (found === null) throw new Error('no file input yet');
      return found;
    });
    fireEvent.change(input, { target: { files: [new File([text], name)] } });
  };

  it('shows each line and what is wrong with it before anything is written', async () => {
    await give('Bestellnr;Name;Straße;PLZ;Ort\n1;Anna;Weg 1;37170;Uslar\n2;Ben;;37170;Uslar\n3;Clara;Weg 3;37170;Uslar\n');
    const button = await screen.findByRole('button', { name: /Bring in 2/ });
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
    expect(world.calls.filter((call) => call.kind !== 'list' && call.kind !== 'get')).toEqual([]);
    fireEvent.click(button);
    expect(await screen.findByText('2 deliveries are here')).toBeTruthy();
    expect(world.tables['stops']!.map((row) => row['name'])).toEqual(['Anna', 'Clara']);
    expect(screen.getByText('Line 3')).toBeTruthy();
  });

  it('says what a file that is no list is', async () => {
    await give('%PDF-1.7 something', 'invoice.pdf');
    expect(await screen.findByText(/This is no list/)).toBeTruthy();
  });
});
