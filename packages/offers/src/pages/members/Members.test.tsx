// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { Refused, resetWorld, seed, world } from '../testing/host.tsx';
import MembersPage from './index.tsx';
import { searched } from './List.tsx';
import { isMobile, mobileOf } from './words.tsx';

const DANA = { id: 2, name: 'Dana Whitfield', email: 'dana@daybreak.example', mobile: '0209120132', state: 'active', forgotten: false, balance: 1083, ever: 1583, level_id: 2, language: 'en-US', joined_at: '2026-08-02T07:55:00Z', joined_in: 'pos', joined_by: 'Sam Rivera', terms_version: '2026-01-01', last_at: '2026-11-11T08:05:00Z', last_app: 'pos', many_on: null, many_orders: null };
const LUIS = { ...DANA, id: 3, name: 'Luis Romano', email: null, mobile: '0209120781', balance: 432, ever: 432, level_id: 1, last_at: '2026-10-07T09:14:00Z' };
const KWAME = { ...DANA, id: 6, name: 'Kwame Boateng', email: 'kwame@daybreak.example', mobile: null, balance: -20, ever: 0, level_id: 1, last_at: '2026-10-25T09:14:00Z' };
const GONE = { ...DANA, id: 9, name: null, email: null, mobile: null, state: 'left', balance: 0 };

beforeEach(() => {
  resetWorld();
  world.api = (_method, path, payload) => {
    if (path.endsWith('/offers/kit')) return { connectionId: 'c1' };
    if (path.endsWith('/widget-data/batch')) return { results: Object.fromEntries((payload as { requests: { instanceId: string }[] }).requests.map(({ instanceId }) => [instanceId, { ok: true, result: { value: 3 } }])) };
    return {};
  };
  seed('settings', [{ id: 1, points_state: 'on', points_terms: 'Our terms.', points_months: 36, points_months_before: null, points_months_since: null }]);
  seed('points_members', [DANA, LUIS, KWAME, GONE]);
  seed('points_levels', [{ id: 1, name: 'Silver', from_points: 0 }, { id: 2, name: 'Gold', from_points: 1000 }, { id: 3, name: 'Platinum', from_points: 2500 }]);
  seed('points_entries', [
    { id: 1, member_id: 2, kind: 'bring', points: 1240, base: null, app: 'pos', source_label: null, at: '2026-08-02T07:55:00Z' },
    { id: 2, member_id: 2, kind: 'earn', points: 93, base: '93.10', app: 'pos', source_label: 'Ticket 6190', at: '2026-11-11T08:05:00Z' },
    { id: 3, member_id: 2, kind: 'swap', points: -250, base: null, app: 'pos', source_label: 'Latte', at: '2026-11-12T08:05:00Z' },
  ]);
  seed('points_lots', [{ id: 1, member_id: 2, month: '2026-08', ends_on: '2029-08-31', points_left: 1083, state: 'open' }]);
  seed('vouchers', [{ id: 40, points_member_id: 2, public_name: 'Latte', status: 'issued', code: 'KJ7Q2M4XWPRT', expires_on: '2099-01-01', points_spent: 250, uses_left: 1, issued_at: '2026-11-12T08:05:00Z' }]);
});
afterEach(() => cleanup());

const show = (id?: number): void => {
  world.splat = id === undefined ? 'offers-members' : `offers-members/${String(id)}`;
  render(<MembersPage />);
};
const desk = (): void => {
  world.unreadable['points_members'] = ['email', 'mobile'];
  world.unreadable['gift_cards'] = ['code'];
  world.unreadable['vouchers'] = ['code'];
  world.cannot.add('create:points_adjustments');
};
const page = (): string => document.body.textContent ?? '';
const made = (table: string): unknown[] => world.calls.filter((call) => call.kind === 'create' && call.table === table).map((call) => call.values);

describe('finding a member', () => {
  it('reads what is typed as a number, an address, a mobile or a name', () => {
    expect(searched('10002', true)).toEqual([{ column: 'id', op: 'eq', value: 2 }]);
    expect(searched('Dana@', true)).toEqual([{ column: 'email', op: 'contains', value: 'dana@' }]);
    expect(searched('0209 120-132', true)).toEqual([{ column: 'mobile', op: 'contains', value: '0209120132' }]);
    expect(searched('Dana', true)).toEqual([{ column: 'name', op: 'contains', value: 'Dana' }]);
    // A mobile typed in full is no member's number: larger than any row's, it is nobody, and never asked for.
    for (const typed of ['+4915550000042', '015550000042', '2147493648', '999999999999999999999']) expect(searched(typed, false), typed).toEqual([{ column: 'id', op: 'eq', value: 0 }]);
    expect(searched('2147493647', false)).toEqual([{ column: 'id', op: 'eq', value: 2_147_483_647 }]);
    expect(searched('10002', false)).toEqual([{ column: 'id', op: 'eq', value: 2 }]);
    expect(searched('  ', true)).toEqual([]);
    // Who may not read an address does not search by one: the server would refuse the whole list.
    expect(searched('dana@', false).every((filter) => !['email', 'mobile'].includes(filter.column))).toBe(true);
    expect(searched('0209 120', false).every((filter) => filter.column !== 'mobile')).toBe(true);
  });

  it('one mobile has one spelling, and letters make none', () => {
    expect(mobileOf(' +49 (151) 234-56.78 ')).toBe('+491512345678');
    expect(mobileOf('0049 151 2345678')).toBe('+491512345678');
    expect(isMobile(mobileOf('0151/2345678'))).toBe(true);
    for (const wrong of ['12-ab', '123', '++49151234567', 'x']) expect(isMobile(mobileOf(wrong)), wrong).toBe(false);
  });
});

describe('the list', () => {
  it('shows who is a member, not who left, and marks who is below zero or known by a mobile only', async () => {
    show();
    expect(await screen.findByText('Dana Whitfield')).toBeTruthy();
    expect(page()).toContain('dana@daybreak.example');
    expect(screen.queryByText('Member 10009')).toBeNull();
    expect(page()).toContain('Below zero after a refund');
    expect(screen.getAllByText(/Mobile only/).length).toBeGreaterThan(1);
  });

  it('asks for no address on behalf of who may not read one', async () => {
    desk();
    show();
    expect(await screen.findByText('Dana Whitfield')).toBeTruthy();
    expect(page()).not.toContain('daybreak.example');
    expect(page()).not.toContain('0209120781');
    for (const call of world.calls.filter((one) => one.kind === 'list' && one.table === 'points_members')) expect(JSON.stringify(call.options)).not.toMatch(/"(email|mobile)"/);
  });

  it('a name that is blotted out is not shown as dots', async () => {
    seed('points_members', [{ ...DANA, name: '•••' }]);
    show();
    expect(await screen.findByText('Member 10002')).toBeTruthy();
  });
});

describe('taking a guest in', () => {
  const open = async (): Promise<HTMLElement> => {
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Enroll a guest' }));
    return screen.findByRole('dialog');
  };

  it('needs their yes and one of the two, and sends the mobile in its one spelling', async () => {
    const dialog = await open();
    const yes = (): HTMLButtonElement => within(dialog).getByRole('button', { name: 'They said yes' }) as HTMLButtonElement;
    expect(yes().disabled).toBe(true);
    fireEvent.click(within(dialog).getByRole('checkbox'));
    fireEvent.click(yes());
    expect(await within(dialog).findByText('Give an email or a mobile number.')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Mobile'), { target: { value: '12-ab' } });
    fireEvent.click(yes());
    expect(await within(dialog).findByText(/^Check the mobile number/)).toBeTruthy();
    expect(made('points_actions')).toEqual([]);
    fireEvent.change(within(dialog).getByLabelText('Mobile'), { target: { value: '0049 151 2345678' } });
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Ann Lee' } });
    fireEvent.click(yes());
    await waitFor(() => expect(made('points_actions')).toEqual([{ kind: 'join', name: 'Ann Lee', mobile: '+491512345678', email: null, language: 'en-US', app: 'offers' }]));
  });

  it('says in words that the address and the mobile are two members', async () => {
    world.before = (kind, table) => {
      if (kind === 'create' && table === 'points_actions') throw new Refused('POSTING_REFUSED', '', { reason: 'not-allowed' });
    };
    const dialog = await open();
    fireEvent.click(within(dialog).getByRole('checkbox'));
    fireEvent.change(within(dialog).getByLabelText(/^Email/), { target: { value: 'dana@daybreak.example' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'They said yes' }));
    expect(await within(dialog).findByText(/not with this email/)).toBeTruthy();
  });

  it('is not offered while the program is off', async () => {
    seed('settings', [{ id: 1, points_state: 'off', points_terms: null }]);
    const dialog = await open();
    fireEvent.click(within(dialog).getByRole('checkbox'));
    expect((within(dialog).getByRole('button', { name: 'They said yes' }) as HTMLButtonElement).disabled).toBe(true);
    expect(dialog.textContent).toContain('The program is not on.');
  });
});

describe('one member', () => {
  it('counts each row back from the balance of now', async () => {
    show(2);
    await screen.findByText('Every point');
    await waitFor(() => expect(page()).toContain('+1,240'));
    const rows = screen.getAllByRole('row').map((row) => row.textContent ?? '');
    expect(rows.find((row) => row.includes('Swapped'))).toMatch(/-250.*1,083$/);
    expect(rows.find((row) => row.includes('Ticket 6190'))).toMatch(/\+93.*1,333$/);
    expect(rows.find((row) => row.includes('Brought'))).toMatch(/\+1,240.*1,240$/);
    expect(page()).toContain('917 more to Platinum');
  });

  it('points are not taken below what is there', async () => {
    show(2);
    fireEvent.click(await screen.findByRole('button', { name: /Give or take points/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByText('Take'));
    fireEvent.change(within(dialog).getByLabelText(/^Points/), { target: { value: '1084' } });
    fireEvent.change(within(dialog).getByLabelText(/^Reason/), { target: { value: 'A typing error' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Take 1,084 points' }));
    expect(await within(dialog).findByText('The member does not have that many points.')).toBeTruthy();
    expect(made('points_adjustments')).toEqual([]);
    fireEvent.change(within(dialog).getByLabelText(/^Points/), { target: { value: '83' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Take 83 points' }));
    await waitFor(() => expect(made('points_adjustments')).toEqual([{ member_id: 2, points: -83, reason: 'A typing error' }]));
  });

  it('the desk undoes a reward and lets a guest leave, and neither gives points nor joins two', async () => {
    desk();
    show(2);
    fireEvent.click(await screen.findByRole('button', { name: 'Undo Latte' }));
    expect(screen.queryByRole('button', { name: /Give or take points/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Join two members' })).toBeNull();
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(made('points_actions')).toEqual([expect.objectContaining({ kind: 'undo', voucher_id: 40 })]));
    fireEvent.click(await screen.findByRole('button', { name: 'Let them leave' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Let them leave' }));
    await waitFor(() => expect(made('points_actions').at(-1)).toMatchObject({ kind: 'leave', member_id: 2 }));
  });

  it('whoever manages points lets a member try again after too many wrong tries, and nobody else is offered it', async () => {
    let lifted = true;
    const kit = world.api!;
    world.api = (method, path, payload) => (path.endsWith('/proofs/lift') ? { lifted } : path === '/api/v1/add-ons/offers/kit' ? { connectionId: 'shop' } : kit(method, path, payload));
    show(2);
    fireEvent.click(await screen.findByRole('button', { name: 'Let them try again' }));
    await waitFor(() => expect(world.toasts.at(-1)).toEqual({ variant: 'success', title: 'They can try again now' }));
    expect(world.calls.filter((call) => call.kind === 'api' && call.table.endsWith('/proofs/lift'))).toEqual([{ kind: 'api', table: 'post /api/v1/ledgers/offers/points/proofs/lift', values: { connectionId: 'shop', action: 'points-swap', person: { member: 2 } } }]);
    lifted = false;
    fireEvent.click(screen.getByRole('button', { name: 'Let them try again' }));
    await waitFor(() => expect(world.toasts.at(-1)).toEqual({ variant: 'info', title: 'There were no wrong tries' }));
    cleanup();
    desk();
    show(2);
    expect(await screen.findByRole('button', { name: 'Let them leave' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Let them try again' })).toBeNull();
  });

  it('two members are joined into the one that is open, once the other is picked', async () => {
    show(2);
    fireEvent.click(await screen.findByRole('button', { name: 'Join two members' }));
    const dialog = await screen.findByRole('dialog');
    const join = (): HTMLButtonElement => within(dialog).getByRole('button', { name: 'Join them' }) as HTMLButtonElement;
    fireEvent.change(within(dialog).getByLabelText('Goes into it'), { target: { value: 'a' } });
    // The member who is open is not offered to be joined to themselves.
    await within(dialog).findByRole('radio', { name: /Luis Romano/ });
    expect(within(dialog).queryByRole('radio', { name: /Dana/ })).toBeNull();
    expect(join().disabled).toBe(true);
    fireEvent.click(within(dialog).getByRole('radio', { name: /Luis Romano/ }));
    expect(dialog.textContent).toContain('Together 1,515 points under number 10002.');
    fireEvent.click(join());
    await waitFor(() => expect(made('points_actions')).toEqual([{ kind: 'merge', member_id: 2, other_id: 3 }]));
  });

  it('whoever others stand for cannot go into somebody else', async () => {
    seed('points_members', [DANA, { ...LUIS, merged_into: 3 }]);
    show(2);
    fireEvent.click(await screen.findByRole('button', { name: 'Join two members' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Goes into it'), { target: { value: 'a' } });
    fireEvent.click(await within(dialog).findByRole('radio', { name: /Luis Romano/ }));
    expect(dialog.textContent).toContain('Open it and join from there.');
    expect((within(dialog).getByRole('button', { name: 'Join them' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('says plainly that whoever left or was forgotten is not here', async () => {
    seed('points_members', [GONE, { ...KWAME, name: null, email: null, forgotten: true }]);
    show(9);
    expect(await screen.findByText('Nobody is here any more')).toBeTruthy();
    cleanup();
    show(6);
    expect(await screen.findByText('Nobody is here any more')).toBeTruthy();
    // An address nobody can have, typed by hand: no such member, and no question the database refuses.
    cleanup();
    show(4915550000042);
    expect(await screen.findByText('Nobody is here any more')).toBeTruthy();
    expect(JSON.stringify(world.calls)).not.toContain('4915550000042');
  });

  it('leads from the one who was joined to the one who stays', async () => {
    seed('points_members', [DANA, { ...GONE, merged_into: 2 }]);
    show(9);
    fireEvent.click(await screen.findByRole('button', { name: 'Open that member' }));
    await waitFor(() => expect(world.navigated.at(-1)).toMatchObject({ to: expect.stringMatching(/offers-members\/2$/) }));
  });
});
