// @vitest-environment happy-dom
/** The first day of a café owner, alone: from nothing to "Everything is set", stopping on the way. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { openShop, rowsOf, SHOP_NOW } from '../../../cases/shop.ts';
import { Refused, world } from '../../testing/host.tsx';
import Page from './index.tsx';

const settings = (): Record<string, unknown> => rowsOf('settings')[0]!;
const type = (label: string | RegExp, value: string): void => void fireEvent.change(screen.getByLabelText(label), { target: { value } });
const button = (name: string | RegExp): HTMLButtonElement => screen.getByRole<HTMLButtonElement>('button', { name });
/** As somebody presses it: not while the save before is still on its way. */
const press = async (name: string | RegExp): Promise<void> => {
  await waitFor(() => expect(button(name).disabled, String(name)).toBe(false));
  fireEvent.click(button(name));
};
const typed = (name: string): Promise<void> => waitFor(() => expect([...document.querySelectorAll('[data-part="typed"] b')].map((one) => one.textContent)).toContain(name));
const heading = (name: string): Promise<HTMLElement> => screen.findByRole('heading', { name });
const open = (): void => {
  cleanup();
  world.splat = 'staff-rota-settings/first-run';
  render(<Page />);
};
beforeEach(() => {
  openShop();
  vi.useFakeTimers({ now: SHOP_NOW, toFake: ['Date'] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

async function place(zone = 'Europe/Berlin'): Promise<void> {
  await heading('Where do you work?');
  type('Name of the place', 'Markt');
  type('Clock of', zone);
  type(/What people do there/, 'Counter, Kitchen, counter');
  await press('Next');
  await heading('Who works here?');
}

it('from nothing to everything set, and each time it opens where somebody stopped', async () => {
  open();
  await place();
  expect(rowsOf('places')).toMatchObject([{ name: 'Markt', time_zone: 'Europe/Berlin', week_starts: 'mon' }]);
  expect(rowsOf('jobs').map((one) => one['name'])).toEqual(['Counter', 'Kitchen']);
  expect([settings()['set_up'], settings()['preset']]).toEqual(['people', 'de']);

  open();
  await heading('Who works here?');
  expect(screen.getByRole('button', { name: 'Next' })).toHaveProperty('disabled', true);
  await press('I work here too');
  await typed('Selin A.');
  expect(rowsOf('people')).toMatchObject([{ short_name: 'Selin A.', user_id: 'u-selin' }]);
  expect(rowsOf('members')).toMatchObject([{ lead: true }]);
  expect(rowsOf('places')[0]!['contact_id']).toBe(rowsOf('people')[0]!['id']);
  expect(screen.queryByRole('button', { name: 'I work here too' })).toBeNull();
  type('Name', 'Paul Weber');
  type('Agreed hours a week', '20:30');
  await press('Add');
  await typed('Paul W.');
  expect(rowsOf('member_private').map((one) => one['hours_week'] ?? null)).toEqual([null, 20.5]);
  await waitFor(() => expect(screen.getByLabelText(/Whom staff ask/)).toHaveProperty('disabled', false));
  fireEvent.change(screen.getByLabelText(/Whom staff ask/), { target: { value: String(rowsOf('people')[1]!['id']) } });
  await waitFor(() => expect(rowsOf('places')[0]!['contact_id']).toBe(rowsOf('people')[1]!['id']));
  await press('Next');

  await heading('Which numbers do you keep to?');
  open();
  await heading('Which numbers do you keep to?');
  expect(document.body.textContent).toContain('They are a starting point, not legal advice.');
  expect(screen.getByRole('radio', { name: 'Germany' }).getAttribute('aria-checked')).toBe('true');
  expect(screen.getByRole('button', { name: 'Next' })).toHaveProperty('disabled', true);
  fireEvent.click(screen.getByLabelText('I have checked them'));
  await screen.findByText(/Checked by Selin Aydin, May 2, 2027\./);
  expect(JSON.parse(String(settings()['numbers_checked']))).toMatchObject({ day_hours: 8, y_from: '06:00', notice_days: 4 });
  await press('Next');

  await heading('A tablet at the door?');
  await waitFor(() => expect(screen.getByRole('radio', { name: /Yes, a shared tablet/ }).getAttribute('aria-checked')).toBe('true'));
  expect(document.body.textContent).toContain('Talk to your works council before you start.');
  await press('Done');
  await heading('Everything is set.');
  expect(settings()).toMatchObject({ set_up: 'done', tablet: true });
  await press('Connect the tablet');
  await press('Make the first week');
  expect(world.navigated.map((one) => one.to)).toEqual(['/add-ons/staff-rota/staff-rota-tablets', '/add-ons/staff-rota/staff-rota-week']);
  // Set up on a Sunday: the week that begins tomorrow, not the one that ends tonight.
  expect(world.navigated.at(-1)).toMatchObject({ search: { week: '2027-05-03' } });
});

describe('what may go wrong on the way', () => {
  it('a place needs a name and a clock that exists', async () => {
    open();
    await heading('Where do you work?');
    await press('Next');
    await screen.findByText('Type the name of the place.');
    type('Name of the place', 'Markt');
    type('Clock of', 'Berlin time');
    await press('Next');
    await screen.findByText('Choose one from the list, like Europe/Berlin.');
    expect(rowsOf('places')).toEqual([]);
  });

  it('a save that was refused says so and stays on the step', async () => {
    open();
    await heading('Where do you work?');
    world.before = (kind, table) => {
      if (kind === 'create' && table === 'places') throw new Refused('CLIENT_ERROR', 'no');
    };
    type('Name of the place', 'Markt');
    await press('Next');
    await screen.findByRole('alert');
    expect([settings()['set_up'], rowsOf('places')]).toEqual(['place', []]);
  });

  it('going back changes the place that is there and makes no second one', async () => {
    open();
    await place();
    await press('Back');
    await heading('Where do you work?');
    expect(screen.getByLabelText('Name of the place')).toHaveProperty('value', 'Markt');
    type('Name of the place', 'Market');
    await press('Next');
    await heading('Who works here?');
    expect(rowsOf('places').map((one) => one['name'])).toEqual(['Market']);
    expect(rowsOf('jobs').length).toBe(2);
  });

  it('a name that is not added yet is not lost without a word', async () => {
    open();
    await place();
    await press('I work here too');
    await typed('Selin A.');
    type('Name', 'Paul Weber');
    await press('Next');
    await screen.findByText('Add this name first, or empty the field.');
    type('Name', 'Selin Aydin');
    await press('Add');
    await screen.findByText('Is this the same Selin?');
    await press('Yes, the same');
    await waitFor(() => expect(screen.queryByText('Is this the same Selin?')).toBeNull());
    expect(rowsOf('people').length).toBe(1);
  });

  it('a country without numbers of its own chooses, and its own numbers are checked as they stand', async () => {
    open();
    await place('Europe/Vienna');
    await press('I work here too');
    await typed('Selin A.');
    await press('Next');
    await heading('Which numbers do you keep to?');
    expect(screen.queryByRole('table')).toBeNull();
    expect(settings()['preset']).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'My own' }));
    await screen.findByRole('table');
    fireEvent.click(await screen.findByLabelText('I have checked them'));
    await screen.findByText(/Checked by/);
    // Changed after the look: it has to be looked at again.
    const field = screen.getByLabelText('Hours in a day, 18 and over, h');
    fireEvent.change(field, { target: { value: '7:30' } });
    fireEvent.blur(field);
    await screen.findByLabelText('I have checked them');
    expect(settings()['day_hours']).toBe(7.5);
    expect(screen.getByRole('button', { name: 'Next' })).toHaveProperty('disabled', true);
  });

  it('an Adminium without a shared tablet does not offer one', async () => {
    openShop(false);
    seedReady();
    open();
    await heading('A tablet at the door?');
    const yes = screen.getByRole('radio', { name: /Yes, a shared tablet/ });
    await waitFor(() => expect(screen.getByRole('radio', { name: /No, only their own phones/ }).getAttribute('aria-checked')).toBe('true'));
    expect(yes).toHaveProperty('disabled', true);
    expect(yes.textContent).toContain('This Adminium cannot do that yet.');
    expect(document.body.textContent).toContain('1 person has no account yet.');
    await press('Done');
    await heading('Everything is set.');
    expect(settings()['tablet']).toBe(false);
    expect(screen.queryByRole('button', { name: 'Connect the tablet' })).toBeNull();
  });
});

function seedReady(): void {
  Object.assign(settings(), { set_up: 'tablet', preset: 'de' });
  world.tables['places'] = [{ id: 1, name: 'Markt', time_zone: 'Europe/Berlin', week_starts: 'mon', active: true, contact_id: null }];
  world.tables['people'] = [{ id: 1, short_name: 'Olga P.', user_id: null, active: true, left_on: null }];
  world.tables['members'] = [{ id: 1, place_id: 1, person_id: 1, active: true, lead: false }];
}

describe('the settings', () => {
  const show = async (): Promise<void> => {
    world.splat = 'staff-rota-settings';
    render(<Page />);
    await screen.findByRole('heading', { name: 'Numbers' });
  };
  it('say when a number changed since somebody checked, with both numbers, and by hand it is "My own"', async () => {
    seedReady();
    Object.assign(settings(), { set_up: 'done', numbers_checked_on: '2027-05-01', numbers_checked_by: 'u-selin', numbers_checked: JSON.stringify({ day_hours: 8, week_hours: 48 }) });
    await show();
    await screen.findByText('Checked by Selin Aydin, May 1, 2027.');
    const field = screen.getByLabelText('Hours in a day, 18 and over, h');
    fireEvent.change(field, { target: { value: '7:30' } });
    fireEvent.blur(field);
    await screen.findByText('One number has changed since Selin Aydin checked them.');
    expect(document.querySelector('[data-part="numbers"]')!.textContent).toMatch(/Hours in a day: 8:00.*7:30/);
    expect(screen.getByRole('radio', { name: 'My own' }).getAttribute('aria-checked')).toBe('true');
    await press('I have checked them');
    await screen.findByText('Checked by Selin Aydin, May 2, 2027.');
  });
  it('ask for another look after a year', async () => {
    seedReady();
    Object.assign(settings(), { set_up: 'done', numbers_checked_on: '2026-04-01', numbers_checked_by: 'u-selin', numbers_checked: '{}' });
    await show();
    await screen.findByText('Checked by Selin Aydin over a year ago.');
  });
  it('hours are kept for two years at the least', async () => {
    seedReady();
    await show();
    const field = screen.getByLabelText('Keep hours for, years');
    fireEvent.change(field, { target: { value: '1' } });
    fireEvent.blur(field);
    await screen.findByText('Not less than two years. An office may ask for them that long.');
    expect(settings()['keep_years']).toBe(2);
    fireEvent.change(field, { target: { value: '3' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    await waitFor(() => expect(settings()['keep_years']).toBe(3));
  });
  it('go on with setting up where it stopped, and tell who has no staff number', async () => {
    seedReady();
    Object.assign(settings(), { tablet: true, tablet_names: false });
    await show();
    await screen.findByText('Without a staff number they cannot clock in: Olga P.');
    fireEvent.click(screen.getByRole('button', { name: 'Go on' }));
    expect(world.navigated.at(-1)!.to).toBe('/add-ons/staff-rota/staff-rota-settings/first-run');
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Digits of a PIN' })).getByRole('radio', { name: '6' }));
    await waitFor(() => expect(settings()['digits']).toBe(6));
  });

  const clock = (engine: string, serverTimezone: string): void => {
    const rest = world.api!;
    world.api = (method, path, payload) => (path.endsWith('/kit') ? { connectionId: 'c1' } : path === '/api/v1/connections' ? { connections: [{ id: 'c0', engine: 'sqlite', serverTimezone: 'Europe/Berlin' }, { id: 'c1', engine, serverTimezone }] } : rest(method, path, payload));
  };
  it.each([
    ['sqlite', 'Europe/Berlin', true],
    ['mysql', 'America/New_York', true],
    ['sqlite', 'UTC', false],
    ['mysql', 'Asia/Tokyo', false],
    ['postgres', 'Europe/Berlin', false],
  ])('the night the clocks go back, on %s in %s: %s', async (engine, zone, said) => {
    seedReady();
    clock(engine, zone);
    await show();
    if (said) await screen.findByText(/a stay can come out an hour short/);
    else {
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(document.body.textContent).not.toContain('an hour short');
    }
  });
  it('and nobody is told who cannot read how the server stands', async () => {
    seedReady();
    await show();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(document.body.textContent).not.toContain('an hour short');
  });
  it('are not for somebody who does not make the rota', async () => {
    world.cannot.add('create:places');
    world.splat = 'staff-rota-settings';
    render(<Page />);
    await screen.findByText('You do not have permission to open this');
  });
});
