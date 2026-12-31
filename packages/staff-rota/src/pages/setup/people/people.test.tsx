// @vitest-environment happy-dom
/** The people of a business: new ones, one at two places, one without an account, and one who leaves. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { openShop, rowsOf, SHOP_NOW } from '../../../cases/shop.ts';
import { Refused, seed, world } from '../../testing/host.tsx';
import Page from './index.tsx';

const one = (table: string, id: number): Record<string, unknown> => rowsOf(table).find((row) => row['id'] === id)!;
const button = (name: string | RegExp): HTMLButtonElement => screen.getByRole<HTMLButtonElement>('button', { name });
const press = async (name: string | RegExp): Promise<void> => {
  await waitFor(() => expect(button(name).disabled, String(name)).toBe(false));
  fireEvent.click(button(name));
};
const type = (label: string | RegExp, value: string): void => void fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = (label: string | RegExp, value: string): void => {
  type(label, value);
  fireEvent.blur(screen.getByLabelText(label));
};
const text = (): string => document.body.textContent ?? '';
const open = async (view = ''): Promise<void> => {
  cleanup();
  world.splat = `staff-rota-people${view}`;
  render(<Page />);
  await waitFor(() => expect(document.querySelector('.srs')).not.toBeNull());
};
const shift = (id: number, member: number, day: string, state = 'assigned') => ({ id, week_id: 1, place_id: 1, week_state: 'published', member_id: member, person_id: 1, job_id: null, job_name: null, day, starts_at: `${day}T06:00:00.000Z`, ends_at: `${day}T14:00:00.000Z`, break_minutes: 30, state });

beforeEach(() => {
  openShop();
  vi.useFakeTimers({ now: SHOP_NOW, toFake: ['Date'] });
  seed('places', [{ id: 1, name: 'Markt', time_zone: 'Europe/Berlin', week_starts: 'mon', active: true, contact_id: null }, { id: 2, name: 'Weststadt', time_zone: 'Europe/Berlin', week_starts: 'mon', active: true, contact_id: null }]);
  seed('jobs', [{ id: 1, name: 'Counter', position: 1, active: true }, { id: 2, name: 'Kitchen', position: 2, active: true }]);
  const made = '2027-01-04T09:00:00.000Z';
  seed('people', [{ id: 1, short_name: 'Mia K.', user_id: null, active: true, left_on: null, created_at: made }, { id: 2, short_name: 'Lena H.', user_id: 'u-lena', active: true, left_on: null, created_at: made }]);
  seed('person_private', [{ id: 1, person_id: 1, full_name: 'Mia Keller' }, { id: 2, person_id: 2, full_name: 'Lena Hartmann' }]);
  seed('members', [{ id: 1, place_id: 1, person_id: 1, active: true, lead: false, staff_no: 12, short_name: 'Mia K.', left_on: null }, { id: 2, place_id: 2, person_id: 1, active: true, lead: false, staff_no: null, short_name: 'Mia K.', left_on: null }, { id: 3, place_id: 1, person_id: 2, active: true, lead: true, staff_no: null, short_name: 'Lena H.', left_on: null }]);
  seed('member_private', [{ id: 1, member_id: 1, hours_week: 14, under_18_until: '2028-02-14', phone: '0170 1' }, { id: 2, member_id: 2, hours_week: 6, under_18_until: '2028-02-14' }]);
  seed('member_pay', [{ id: 1, member_id: 1, personnel_no: '101' }]);
  seed('member_jobs', [{ id: 1, member_id: 1, job_id: 1 }, { id: 2, member_id: 2, job_id: 1 }]);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the list', () => {
  it('has one line for each person, with both places, and tells who has no account', async () => {
    await open();
    expect(text()).toContain('2 people');
    const lines = [...document.querySelectorAll<HTMLElement>('[data-part="person"]')].map((row) => row.textContent);
    expect(lines[0]).toMatch(/Lena H\..*leads Markt.*Account/);
    expect(lines[1]).toMatch(/Mia K\..*Markt, Weststadt.*Counter.*20:00.*until February 14, 2028.*Cannot yet/);
    // The phone number stands on the person's page alone.
    expect(text()).not.toContain('0170');
  });

  it('takes a new person with everything in one save, and goes on with the next', async () => {
    await open();
    await press('Add people');
    type('Name', 'Paul Weber');
    await screen.findByText('Everybody sees Paul W.');
    fireEvent.click(within(screen.getByRole('group', { name: 'Place' })).getByRole('button', { name: 'Weststadt' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Job' })).getByRole('button', { name: 'Kitchen' }));
    type('Agreed hours a week, Markt', '20');
    await press('Save and type the next');
    await waitFor(() => expect(rowsOf('people').length).toBe(3));
    const trees = world.calls.filter((call) => call.kind === 'tree');
    expect(trees.map((call) => call.values)).toEqual([
      {
        values: { short_name: 'Paul W.' },
        children: {
          person_private: [{ values: { full_name: 'Paul Weber' } }],
          person_contact: [{ values: {} }],
          members: [1, 2].map((place) => ({ values: { place_id: place }, children: { member_private: [{ values: place === 1 ? { hours_week: 20 } : {} }], member_jobs: [{ values: { job_id: 2 } }] } })),
        },
      },
    ]);
    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveProperty('value', ''));
  });

  it('asks whether it is the same person, and joins only with a yes', async () => {
    await open();
    await press('Add people');
    type('Name', 'mia keller');
    await press('Save');
    await screen.findByText('Is this the same Mia?');
    expect(rowsOf('people').length).toBe(2);
    await press('No, two people');
    await waitFor(() => expect(rowsOf('people').map((row) => row['short_name'])).toEqual(['Mia K.', 'Lena H.', 'mia ke.']));
  });

  it('brings a list: shown first, new jobs made with it, and where it was refused the rest stands there', async () => {
    await open();
    await press('Add people');
    await press('Bring a list');
    type('The list', 'Name;Job;Hours;Place\nPaul Weber;Counter;20:00;Markt\nAnna Ott;Bakery;;Weststadt\nTom Rau;;;Mars\nMia Keller;;;Weststadt');
    await screen.findByText('Is this the same Mia?');
    await press('Yes, the same');
    await screen.findByText('New jobs, made with it: Bakery');
    expect(text()).toContain('Not a place here: Mars. These people come to Markt.');
    world.before = (kind, _table, values) => {
      if (kind === 'tree' && JSON.stringify(values).includes('Tom Rau')) throw new Refused('CLIENT_ERROR', '');
    };
    await press('Save 4 people');
    await screen.findByText(/2 are saved, Tom Rau is not:/);
    world.before = null;
    await press('Save 2 people');
    await waitFor(() => expect(rowsOf('people').map((row) => row['short_name'])).toEqual(['Mia K.', 'Lena H.', 'Paul W.', 'Anna O.', 'Tom R.']));
    expect(rowsOf('jobs').map((row) => row['name'])).toEqual(['Counter', 'Kitchen', 'Bakery']);
    expect(rowsOf('members').filter((row) => row['person_id'] === 1).length).toBe(2);
  });

  it('who had a last day that is over loses their places on the next look, and not the account, and is named', async () => {
    Object.assign(one('people', 2), { left_on: '2027-04-30' });
    await open();
    await screen.findByText(/The last day is over for Lena H\./);
    expect(one('people', 2)).toMatchObject({ active: false, user_id: 'u-lena' });
    expect(one('members', 3)['active']).toBe(false);
    await press('Who has left (1)');
    expect(document.querySelector('[data-part="person"]')!.textContent).toContain('April 30, 2027');
  });

  it('is not for somebody who does not make the rota', async () => {
    world.cannot.add('create:places');
    world.splat = 'staff-rota-people';
    render(<Page />);
    await screen.findByText('You do not have permission to open this');
    expect(world.calls.filter((call) => call.kind === 'list')).toEqual([]);
  });
});

describe('one person', () => {
  it('each field is saved as it is left, and what cannot be is said beside it', async () => {
    await open('/1');
    save('Short name', 'M1a 23');
    await screen.findByText('A name with letters, and two digits at most.');
    save('Short name', 'Mia Ke.');
    await waitFor(() => expect(one('people', 1)['short_name']).toBe('Mia Ke.'));
    save('Agreed hours a week, Weststadt', '7:20');
    await waitFor(() => expect(one('member_private', 2)['hours_week']).toBe(7.33));
    await waitFor(() => expect(screen.getByLabelText('Agreed hours a week, Weststadt')).toHaveProperty('value', '7:20'));
    save('Phone, Markt', '0170 2');
    await waitFor(() => expect([one('member_private', 1)['phone'], one('member_private', 2)['phone'] ?? null]).toEqual(['0170 2', null]));
    save('Under 18 until', '');
    await waitFor(() => expect([one('member_private', 1)['under_18_until'], one('member_private', 2)['under_18_until']]).toEqual([null, null]));
    await waitFor(() => expect(screen.getByLabelText('Kitchen')).toHaveProperty('disabled', false));
    fireEvent.click(screen.getByLabelText('Kitchen'));
    await waitFor(() => expect(rowsOf('member_jobs').filter((row) => row['job_id'] === 2).map((row) => row['member_id'])).toEqual([1, 2]));
  });

  it('a staff number is one person’s', async () => {
    await open('/2');
    save('Staff number, Markt', '12');
    await screen.findByText('Mia K. has this number already.');
    expect(one('members', 3)['staff_no']).toBeNull();
  });

  it('gets an account out of those there are, and none that is somebody’s or made up', async () => {
    await open('/1');
    const choose = await screen.findByLabelText('Choose an account');
    expect(choose.textContent + (choose.parentElement?.textContent ?? '')).not.toContain('Made up');
    const option = [...document.querySelectorAll('option')].find((item) => item.textContent.includes('Mia Keller'))!;
    expect(option).toBeDefined();
    // Whoever has the same full name is one press away.
    await press('It is the account of Mia Keller');
    await waitFor(() => expect(one('people', 1)['user_id']).toBe('u-mia'));
    await screen.findByText(/Mia Keller signs in to Adminium/);
    await press('Not this account');
    await waitFor(() => expect(one('people', 1)['user_id']).toBeNull());
  });

  it('leaving says before how many shifts become open, and opens those after the day and no others', async () => {
    seed('weeks', [{ id: 1, place_id: 1, week_of: '2027-05-03', state: 'published' }]);
    seed('shifts', [shift(1, 1, '2027-05-02'), shift(2, 1, '2027-05-04'), shift(3, 2, '2027-05-05'), shift(4, 1, '2027-05-06', 'cancelled'), shift(5, 3, '2027-05-04')]);
    await open('/1');
    await press('Has left …');
    type('Last day at work', '2027-05-04');
    await screen.findByText('1 shift after that day becomes open.');
    type('Last day at work', '2027-05-01');
    await screen.findByText('2 shifts after that day become open.');
    await press('Has left');
    await screen.findByText('2 shifts after that day are open now.');
    // The one that has begun already stays theirs.
    expect(rowsOf('shifts').map((row) => row['member_id'])).toEqual([1, null, null, 1, 3]);
    expect(one('people', 1)).toMatchObject({ left_on: '2027-05-01', active: false, user_id: null });
    expect([one('members', 1)['active'], one('members', 2)['active']]).toEqual([false, false]);
    expect(text()).toContain('No new shifts and no PIN. The hours stay for 2 years, and whoever has an account still reads their own.');
    await press('Look at them');
    expect(world.navigated.at(-1)).toMatchObject({ to: '/add-ons/staff-rota/staff-rota-week', search: { week: '2027-05-03', place: '1' } });
    await press('Is back');
    const dialog = screen.getByRole('group', { name: 'Places' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Weststadt' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Is back' }).at(-1)!);
    await waitFor(() => expect(one('people', 1)).toMatchObject({ left_on: null, active: true }));
    expect([one('members', 1)['active'], one('members', 2)['active']]).toEqual([false, true]);
  });

  it('whoever has left: what is needed for nothing any more is offered to be cleared, and the hours are not', async () => {
    seed('weeks', []);
    seed('person_contact', [{ id: 1, person_id: 1, email: 'mia@example.org', note: 'Prefers mornings' }]);
    seed('availability', [{ id: 1, member_id: 1, kind: 'cannot', weekday: 'mon' }, { id: 2, member_id: 3, kind: 'cannot', weekday: 'tue' }]);
    await open('/1');
    await press('Has left …');
    // Before the last day is over all of it is still needed.
    expect(screen.queryByRole('checkbox', { name: /^Clear phone/ })).toBeNull();
    type('Last day at work', '2027-05-01');
    seed('messages', [{ id: 1, contact_id: 1, status: 'sent', to_address: 'mia@example.org' }, { id: 2, contact_id: 2, status: 'sent', to_address: 'lena@example.org' }]);
    fireEvent.click(await screen.findByRole('checkbox', { name: /^Clear phone/ }));
    await screen.findByText('There are no shifts after that day.');
    await press('Has left');
    await waitFor(() => expect(rowsOf('availability').map((row) => row['id'])).toEqual([2]));
    expect([one('member_private', 1), one('person_contact', 1)]).toMatchObject([{ phone: null, under_18_until: null, hours_week: 14 }, { email: null, note: null }]);
    // The address stood in what was sent to them, too.
    expect(rowsOf('messages').map((row) => row['id'])).toEqual([2]);
    expect(one('person_private', 1)['full_name']).toBe('Mia Keller');
    await waitFor(() => expect(document.querySelector('[data-part="forget"]')).toBeNull());
  });

  it('and is cleared later just as well, asked once more', async () => {
    Object.assign(one('people', 1), { active: false, left_on: '2027-04-01' });
    seed('weeks', []);
    await open('/1');
    await press('Clear them …');
    expect(one('member_private', 1)['phone']).toBe('0170 1');
    await press('Clear them');
    await waitFor(() => expect(one('member_private', 1)).toMatchObject({ phone: null, under_18_until: null }));
  });

  it('days away stand at every place of the person, and are taken back together', async () => {
    seed('weeks', []);
    seed('away', []);
    await open('/1');
    await screen.findByText('No days are written down.');
    await press('Away from … to …');
    type('From', '2027-05-10');
    type('To', '2027-05-14');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Not whole days' }));
    type('From, first day', '14');
    await press('Save');
    await screen.findByText('Write times like 9:00 or 14:30.');
    type('To, last day', '12:00');
    await press('Save');
    await waitFor(() => expect(rowsOf('away').length).toBe(2));
    for (const [index, member] of [1, 2].entries()) expect(rowsOf('away')[index]).toMatchObject({ member_id: member, first_day: '2027-05-10', last_day: '2027-05-14', from_time: '14:00', to_time: '12:00' });
    // No word about why, and no room for one.
    expect(Object.keys(rowsOf('away')[0]!).filter((name) => !['id', 'member_id', 'first_day', 'last_day', 'from_time', 'to_time', 'created_at'].includes(name))).toEqual([]);
    // One line for both places, and one press takes both back.
    seed('away', [1, 2].map((id) => ({ id, member_id: id, first_day: '2027-05-10', last_day: '2027-05-10', first_part: 'full', last_part: 'full', from_time: '09:00', to_time: '11:00', state: 'active', by_hand: true })).concat([{ id: 3, member_id: 1, first_day: '2027-06-01', last_day: '2027-06-04', first_part: 'full', last_part: 'full', from_time: '', to_time: '', state: 'active', by_hand: false }]));
    await open('/1');
    await screen.findByText(/May 10, 2027.*Away 09:00–11:00/);
    await screen.findByText(/from another app/);
    await press(/^Take back: May 10/);
    await waitFor(() => expect(rowsOf('away').map((row) => row['state'])).toEqual(['withdrawn', 'withdrawn', 'active']));
    // What another app wrote is asked for once more: that app hears nothing of it.
    await press(/^Take back: June 1/);
    await screen.findByText(/The other app keeps these days/);
    expect(rowsOf('away')[2]!['state']).toBe('active');
    await press('Take back here only');
    await waitFor(() => expect(rowsOf('away')[2]!['state']).toBe('withdrawn'));
    await screen.findByText('No days are written down.');
  });

  it('a whole date is kept at once, and not only when the field is left', async () => {
    await open('/1');
    type('Under 18 until', '2028-03-01');
    await waitFor(() => expect(one('member_private', 1)['under_18_until']).toBe('2028-03-01'));
  });

  it('a last day still to come ends nothing yet, and can be taken back', async () => {
    seed('weeks', []);
    await open('/2');
    await press('Has left …');
    type('Last day at work', '2027-05-31');
    await screen.findByText('There are no shifts after that day.');
    await press('Has left');
    await screen.findByText(/The last day is May 31, 2027\./);
    expect(one('people', 2)).toMatchObject({ left_on: '2027-05-31', active: true, user_id: 'u-lena' });
    await press('Stays after all');
    await waitFor(() => expect(one('people', 2)['left_on']).toBeNull());
  });

  it('one place less leaves the other, and another place takes the jobs and the birthday along', async () => {
    seed('weeks', [{ id: 1, place_id: 1, week_of: '2027-05-03', state: 'published' }]);
    seed('shifts', [shift(2, 1, '2027-05-04'), shift(3, 2, '2027-05-05')]);
    await open('/1');
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Not here any more' }).length).toBe(2));
    fireEvent.click(screen.getAllByRole('button', { name: 'Not here any more' })[1]!);
    await screen.findByText('Mia K. does not work at Weststadt any more?');
    await screen.findByText('1 shift after that day becomes open.');
    fireEvent.click(screen.getAllByRole('button', { name: 'Not here any more' }).at(-1)!);
    await waitFor(() => expect(rowsOf('shifts').map((row) => row['member_id'])).toEqual([1, null]));
    expect(one('people', 1)['active']).toBe(true);
    await press('Weststadt');
    await waitFor(() => expect(one('members', 2)['active']).toBe(true));
    await open('/2');
    await press('Weststadt');
    await waitFor(() => expect(rowsOf('members').at(-1)).toMatchObject({ place_id: 2, person_id: 2, active: true }));
  });

  it('a person who is not there says so', async () => {
    await open('/99');
    expect(text()).toContain('This is not there any more.');
  });
});

describe('what is left of the sample', () => {
  it('is said, and is put away for good: but whoever is real stays', async () => {
    for (const table of ['places', 'jobs', 'people', 'members']) for (const row of rowsOf(table)) row['sample'] = 'here';
    seed('settings', [{ ...rowsOf('settings')[0], id: 1, sample: 'here', set_up: 'done' }]);
    seed('weeks', [{ id: 1, place_id: 1, week_of: '2027-05-03', state: 'published' }]);
    // Of one who goes, at a shop where somebody real works too, and of one who stays.
    seed('shifts', [shift(1, 1, '2027-05-04'), shift(2, 3, '2027-05-04')]);
    seed('exports', [{ id: 1, state: 'ready', sample: null }]);
    seed('export_lines', [{ id: 1, export_id: 1, member_id: 1, sample: 'away' }]);
    seed('requests', [{ id: 1, kind: 'take', shift_id: 1, from_member: 1, state: 'asked', sample: 'away' }]);
    seed('messages', []);
    await open();
    expect(document.querySelector('[data-part="invented"]')!.textContent).toBe('2 people here are invented and came with the sample.');
    await press('Put the sample away …');
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Lena H.' }));
    await press('Put it away');
    await waitFor(() => expect(text()).toContain('The sample is put away.'));
    expect([one('people', 1), one('people', 2)]).toMatchObject([{ sample: 'away', active: false, user_id: null }, { sample: null, active: true, user_id: 'u-lena' }]);
    expect(rowsOf('members').map((row) => [row['sample'], row['active']])).toEqual([['away', false], ['away', false], [null, true]]);
    // The shop where nobody real works goes with them, and what nobody does.
    expect(rowsOf('places').map((row) => [row['sample'], row['active']])).toEqual([[null, true], ['away', false]]);
    expect([one('exports', 1)['sample'], one('requests', 1)['state'], one('settings', 1)['set_up']]).toEqual(['away', 'refused', 'done']);
    expect(rowsOf('shifts').map((row) => row['state'])).toEqual(['cancelled', 'assigned']);
    await waitFor(() => expect(document.querySelector('[data-part="invented"]')).toBeNull());
  });

  it('is said of nobody who was typed in', async () => {
    await open();
    expect(document.querySelector('[data-part="invented"]')).toBeNull();
  });
});

describe('away, but who?', () => {
  beforeEach(() => {
    const row = (id: number, who: string, source: string, first: string) => ({ id, member_id: null, first_day: first, last_day: first, first_part: null, last_part: null, state: 'active', who, person_table: 'staff', person_row: source });
    seed('away', [row(1, 'Mia Keller', '7', '2027-05-10'), row(2, 'Mia Keller', '7', '2027-06-10'), row(3, 'Nobody Known', '8', '2027-05-11')]);
  });
  it('the list points to it, the same name is offered, and a yes makes the rows theirs at every place', async () => {
    await open();
    await screen.findByText('2 people are away whom nobody here is linked to yet.');
    await open('/away');
    await waitFor(() => expect(document.querySelectorAll('[data-part="unknown"]').length).toBe(2));
    expect(rowsOf('away').every((row) => row['member_id'] === null)).toBe(true);
    const mia = document.querySelector<HTMLElement>('[data-part="unknown"]')!;
    expect(mia.textContent).toContain('May 10, 2027; June 10, 2027');
    fireEvent.click(within(mia).getByRole('button', { name: 'That is who it is' }));
    await waitFor(() => expect(document.querySelectorAll('[data-part="unknown"]').length).toBe(1));
    expect(rowsOf('away').filter((row) => row['member_id'] === 1).map((row) => row['first_day'])).toEqual(['2027-05-10', '2027-06-10']);
    expect(rowsOf('away').filter((row) => row['member_id'] === 2).map((row) => row['first_day'])).toEqual(['2027-05-10', '2027-06-10']);
    expect(one('people', 1)).toMatchObject({ source_table: 'staff', source_row: '7' });
    expect(within(document.querySelector<HTMLElement>('[data-part="unknown"]')!).getByRole('button', { name: 'That is who it is' })).toHaveProperty('disabled', true);
  });
});
