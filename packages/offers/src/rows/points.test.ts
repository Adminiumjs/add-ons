import { beforeEach, describe, expect, it } from 'vitest';

import { Book } from '../testing/book.ts';
import { rows } from './index.ts';
import { mobileOf, nameOf } from './points.ts';

let book: Book;
let guest: number;
let coffee: number;
let off: number;
let count = 0;

const reasons = (answer: { refusals?: { reason: string }[] }): string[] => (answer.refusals ?? []).map((one) => one.reason);
const sent = (values: Record<string, string | number | boolean | null>) => book.add('points_actions', { ...values, by: 'Dana' });
const join = (values: Record<string, string>, origin: 'staff' | 'public' = 'staff') => {
  const row = sent({ kind: 'join', ...values });
  const source = { table: 'offers:points_actions', row: String(row.id) };
  const answer = book.post('points-join', source, [{ inputs: { ...values, by: origin === 'staff' ? 'Dana' : null } }], { origin });
  if ((answer.refusals ?? []).length === 0) book.post('points-wipe', source, [{ inputs: { asked: row.id } }], { origin });
  return answer;
};
const swap = (reward: number, values: Record<string, string | number> = {}, member = guest, origin: 'staff' | 'public' = 'staff') => {
  const row = sent({ kind: 'swap', reward_id: reward });
  return book.post('points-swap', { table: 'offers:points_actions', row: String(row.id) }, [{ inputs: { kind: 'swap', member, reward, proof: '042', ...values } }], { origin });
};
const undo = (voucher: number, member = guest) => {
  const row = sent({ kind: 'undo', voucher_id: voucher });
  return book.post('points-swap', { table: 'offers:points_actions', row: String(row.id) }, [{ inputs: { kind: 'undo', member, voucher } }]);
};
const leave = (member = guest) => book.post('points-close', { table: 'offers:points_actions', row: String((count += 1)) }, [{ inputs: { kind: 'leave', member } }]);
const byHandFor = (member: number, points: number) => book.post('points-close', { table: 'offers:points_adjustments', row: String((count += 1)) }, [{ inputs: { kind: 'adjust', member, points, reason: 'A gift' } }]);
const byHand = (points: number, reason: string | null = 'A spilled coffee') => book.post('points-close', { table: 'offers:points_adjustments', row: String((count += 1)) }, [{ inputs: { kind: 'adjust', member: guest, points, reason } }]);
const finish = (order: string, base: string, more: Record<string, unknown> = {}, phase: 'post' | 'reverse' = 'post') => book.post('points-earn', { table: 'pos:orders', row: order }, [{ inputs: { member: guest, base, app: 'pos', label: `#${order}`, ...more } }], { phase });
const refund = (id: string, order: string, amount: string, goods: string, total = goods, phase: 'post' | 'reverse' = 'post') =>
  book.post('points-return', { table: 'pos:refunds', row: id }, [{ line: id, inputs: { order: { table: 'pos:orders', row: order }, amount, order_base: goods, order_total: total } }], { phase });
const endMonths = (day: string): void => {
  book.today = day;
  for (const lot of book.all('points_lots')) {
    if (lot['state'] !== 'open' || lot['ends_on'] === null || String(lot['ends_on']) >= day) continue;
    lot['state'] = 'ended';
    book.post('points-close', { table: 'offers:points_lots', row: String(lot.id) }, [{ inputs: { kind: 'end', member: lot['member_id'] } }], { origin: 'system' });
  }
};
const balance = (id = guest): number => Number(book.one('points_members', id)['balance']);
const vouchers = () => book.all('vouchers');
/** The use of a voucher, as the ledger for cards and vouchers leaves it. */
const use = (at: number): void => void Object.assign(vouchers()[at]!, { status: 'used', uses_left: 0 });

beforeEach(() => {
  book = new Book(rows);
  count = 0;
  join({ email: 'aisha@day-guests.dev', mobile: '+4915550000042', name: 'Aisha' });
  guest = book.all('points_members')[0]!.id;
  coffee = book.add('points_rewards', { name: 'Coffee', points: 50, worth: 'thing', what: 'item', source_table: 'pos:items', source_row: '3' }).id;
  off = book.add('points_rewards', { name: '5.00 off', points: 250, worth: 'amount', value: '5.00', min_spend: '20.00' }).id;
});

describe('an order, a swap, a refund and the next order', () => {
  it('takes back the points of what was refunded, and undoes a reward nobody used', () => {
    finish('1', '60.40');
    expect(balance()).toBe(60);
    swap(coffee);
    expect(balance()).toBe(10);
    refund('1', '1', '30.00', '60.40');
    expect(vouchers()[0]!['status']).toBe('voided');
    expect(balance()).toBe(30);
    refund('2', '1', '30.40', '60.40');
    expect(balance()).toBe(0);
    finish('2', '80.00');
    expect(balance()).toBe(80);
  });

  it('goes below nothing where the reward was used, and the next order fills it', () => {
    finish('1', '60.40');
    swap(coffee);
    use(0);
    refund('1', '1', '30.00', '60.40');
    expect(balance()).toBe(-20);
    refund('2', '1', '30.40', '60.40');
    expect(balance()).toBe(-50);
    finish('2', '80.00');
    expect(balance()).toBe(30);
  });

  it('leaves neither voucher nor points when the whole order goes back', () => {
    finish('1', '250.00');
    swap(off);
    expect(balance()).toBe(0);
    refund('1', '1', '250.00', '250.00');
    expect([balance(), vouchers()[0]!['status']]).toEqual([0, 'voided']);
  });

  it('writes what is owed off once when the member leaves', () => {
    finish('1', '250.00');
    swap(off);
    use(0);
    finish('2', '25.00');
    refund('1', '1', '250.00', '250.00');
    expect(balance()).toBe(-225);
    leave();
    expect(balance()).toBe(0);
    expect(reasons(leave())).toEqual(['void']);
  });

  it('counts the goods and neither the tax nor a gift card sold with them', () => {
    finish('1', '100.00');
    expect(balance()).toBe(100);
    refund('1', '1', '119.00', '100.00', '119.00');
    expect(balance()).toBe(0);
  });

  it('earns on what is kept where money went back before the end', () => {
    // Points were off that day: the money went back all the same.
    book.settings['points_state'] = 'off';
    refund('1', '1', '30.00', '100.00');
    book.settings['points_state'] = 'on';
    finish('1', '100.00');
    expect(balance()).toBe(70);
    refund('2', '1', '70.00', '100.00');
    expect(balance()).toBe(0);
  });
});

describe('earning', () => {
  it('has a floor a order, a rate with decimals, and points an order', () => {
    Object.assign(book.settings, { points_each: '1.5', points_from: '10.00' });
    finish('1', '9.99');
    expect(balance()).toBe(0);
    finish('2', '10.50');
    expect(balance()).toBe(15);
    Object.assign(book.settings, { points_by: 'order', points_each: '20' });
    finish('3', '12.00');
    expect(balance()).toBe(35);
    refund('1', '3', '5.00', '12.00');
    expect(balance()).toBe(35);
    refund('2', '3', '7.00', '12.00');
    expect(balance()).toBe(15);
  });
  it('keeps an old order at the rule it was earned by', () => {
    finish('1', '100.00');
    book.settings['points_each'] = '5';
    refund('1', '1', '50.00', '100.00');
    expect(balance()).toBe(50);
  });
  it('comes to nothing after three refunds of a third each', () => {
    finish('1', '100.00');
    for (const id of ['1', '2', '3']) refund(id, '1', '39.67', '100.00', '119.00');
    expect(balance()).toBeGreaterThanOrEqual(0);
    refund('4', '1', '119.00', '100.00', '119.00');
    expect(balance()).toBe(0);
  });
  it('gives the points of an undone finish back once', () => {
    finish('1', '60.00');
    finish('1', '60.00', {}, 'reverse');
    expect(balance()).toBe(0);
    finish('1', '60.00');
    expect(balance()).toBe(60);
  });
  it('lets a reward rest while its points went back with an undone finish, and wakes it with the next order', () => {
    finish('1', '60.00');
    swap(coffee);
    finish('1', '60.00', {}, 'reverse');
    expect([balance(), vouchers()[0]!['status'], vouchers()[0]!['points_below']]).toEqual([-50, 'issued', true]);
    finish('2', '49.00');
    expect([balance(), vouchers()[0]!['points_below']]).toEqual([-1, true]);
    finish('3', '10.00');
    expect([balance(), vouchers()[0]!['points_below']]).toEqual([9, false]);
  });
  it('takes nobody below nothing by hand, and says what is there', () => {
    finish('1', '30.00');
    expect(byHand(-31).refusals).toMatchObject([{ reason: 'empty' }]);
    expect(byHand(-30).refusals ?? []).toEqual([]);
    expect(balance()).toBe(0);
  });
  it('two refunds that were not sent leave the points of the whole order, in whichever order they come back', () => {
    finish('1', '100.00');
    refund('1', '1', '0.50', '100.00');
    refund('2', '1', '0.50', '100.00');
    expect(balance()).toBe(99);
    refund('1', '1', '0.50', '100.00', '100.00', 'reverse');
    refund('2', '1', '0.50', '100.00', '100.00', 'reverse');
    expect(balance()).toBe(100);
  });

  it('puts points on again when a refund was not sent', () => {
    finish('1', '60.00');
    refund('1', '1', '30.00', '60.00');
    refund('1', '1', '30.00', '60.00', '60.00', 'reverse');
    expect(balance()).toBe(60);
  });
  it('never stops an order: nobody named, somebody unknown, somebody who left, the programme off', () => {
    for (const inputs of [{ member: null }, { member: null, email: 'nobody@day-guests.dev' }]) expect(finish('1', '60.00', inputs).rows).toEqual([]);
    book.settings['points_state'] = 'off';
    expect(finish('2', '60.00').rows).toEqual([]);
    book.settings['points_state'] = 'on';
    leave();
    expect(finish('3', '60.00').rows).toEqual([]);
  });
  it('finds the member by the address of an order', () => {
    finish('1', '12.00', { member: null, email: 'aisha@day-guests.dev' });
    expect(balance()).toBe(12);
  });
  it('shows more than five orders in a day', () => {
    for (let n = 1; n <= 6; n += 1) finish(String(n), '1.00');
    expect(book.one('points_members', guest)).toMatchObject({ day_orders: '2026-12-01:6', many_on: '2026-12-01', many_orders: 6 });
  });
});

describe('a reward', () => {
  it('costs its points once, and not without them', () => {
    finish('1', '99.00');
    expect(reasons(swap(coffee))).toEqual([]);
    expect(swap(coffee).refusals).toEqual([{ line: '', reason: 'empty', left: '49' }]);
    expect([balance(), vouchers().length]).toEqual([49, 1]);
  });
  it('asks at the till for the number or the address', () => {
    finish('1', '60.00');
    expect(reasons(swap(coffee, { proof: '043' }))).toEqual(['not-allowed']);
    expect(reasons(swap(coffee, { proof: '' }))).toEqual(['not-allowed']);
    expect(reasons(swap(coffee, { proof: 'aisha@day-guests.dev' }))).toEqual([]);
  });
  it('says whether what was typed was right, before anything else can refuse it', () => {
    const said = (values: Record<string, string | number>, member = guest) => { const answer = swap(coffee, values, member); return [answer.proofs, reasons(answer)]; };
    const right = [{ line: '', right: true }];
    const wrong = [{ line: '', right: false }];
    expect(said({})).toEqual([right, ['empty']]);
    expect(said({ proof: '043' })).toEqual([wrong, ['not-allowed']]);
    // Nothing typed is no try.
    expect(said({ proof: '' })).toEqual([undefined, ['not-allowed']]);
    expect(said({ reward: 999 })).toEqual([right, ['not-valid']]);
    book.settings['points_state'] = 'off';
    expect(said({})).toEqual([right, ['inactive']]);
    expect(said({ proof: '043' })).toEqual([wrong, ['inactive']]);
    leave();
    expect(said({ proof: '043' })).toEqual([wrong, ['void']]);
  });
  it('is in nobody\'s name where the member gave no address', () => {
    join({ mobile: '+4915550000077', name: 'Luis' });
    const luis = book.all('points_members').at(-1)!.id;
    byHandFor(luis, 60);
    expect(reasons(swap(coffee, { proof: '077' }, luis))).toEqual([]);
    expect(vouchers()[0]).toMatchObject({ points_member_id: luis });
    for (const none of ['holder_email', 'holder_name']) expect(vouchers()[0]![none] ?? null, none).toBeNull();
  });
  it('asks whoever reads the member\'s details for no proof, and nobody for one to undo', () => {
    finish('1', '60.00');
    const row = sent({ kind: 'swap', reward_id: coffee });
    const answer = book.post('points-swap', { table: 'offers:points_actions', row: String(row.id) }, [{ known: true, inputs: { kind: 'swap', member: guest, reward: coffee } }]);
    expect([answer.proofs, reasons(answer), balance()]).toEqual([undefined, [], 10]);
    const back = undo(vouchers()[0]!.id);
    expect([back.proofs, reasons(back), balance()]).toEqual([undefined, [], 60]);
  });
  it('gives its points back to the month they came from', () => {
    finish('1', '40.00');
    book.today = '2027-01-10';
    finish('2', '40.00');
    swap(coffee);
    expect(book.all('points_lots').map((lot) => lot['points_left'])).toEqual([0, 30]);
    undo(vouchers()[0]!.id);
    expect(book.all('points_lots').map((lot) => lot['points_left'])).toEqual([40, 40]);
    expect(reasons(undo(vouchers()[0]!.id))).toEqual(['void']);
    expect(balance()).toBe(80);
  });
  it('is not undone once used, once held in an order, once ended, or for somebody else', () => {
    finish('1', '200.00');
    swap(coffee);
    swap(coffee);
    swap(coffee);
    use(0);
    vouchers()[1]!['uses_left'] = 0;
    vouchers()[2]!['expires_on'] = '2026-11-30';
    expect(vouchers().map((voucher) => reasons(undo(voucher.id))[0])).toEqual(['used-up', 'used-up', 'expired']);
    join({ email: 'luis@day-guests.dev' });
    expect(reasons(undo(vouchers()[0]!.id, book.all('points_members')[1]!.id))).toEqual(['not-allowed']);
  });
  it('can still be had while the programme ends, not when it is off', () => {
    finish('1', '100.00');
    book.settings['points_state'] = 'ending';
    expect(reasons(swap(coffee))).toEqual([]);
    book.settings['points_state'] = 'off';
    expect(reasons(swap(coffee))).toEqual(['inactive']);
  });
});

describe('joining', () => {
  it('makes nobody twice', () => {
    join({ email: 'aisha@day-guests.dev' });
    join({ mobile: '+4915550000042' });
    expect(book.all('points_members')).toHaveLength(1);
  });
  it('puts no address on somebody known by a number: an address opens the account', () => {
    join({ mobile: '+4915550000077' });
    expect(reasons(join({ mobile: '+4915550000077', email: 'luis@day-guests.dev' }))).toEqual(['not-allowed']);
    expect(reasons(join({ mobile: '+4915550000077', email: 'aisha@day-guests.dev' }))).toEqual(['not-allowed']);
    expect(book.all('points_members')[1]).toMatchObject({ email: null, mobile: '+4915550000077' });
    // The guest joins by the address, and a manager joins the two.
    join({ email: 'luis@day-guests.dev' });
    merge(book.all('points_members')[2]!.id, book.all('points_members')[1]!.id);
    expect(book.all('points_members')[2]).toMatchObject({ email: 'luis@day-guests.dev', mobile: '+4915550000077' });
  });
  it('believes no number typed online, and needs an address or a number', () => {
    join({ email: 'eve@day-guests.dev', mobile: '+4915550000042' }, 'public');
    expect(book.all('points_members')[1]).toMatchObject({ email: 'eve@day-guests.dev', mobile: null, joined_by: 'customer' });
    expect(reasons(join({ name: 'Nobody' }))).toEqual(['needs-customer']);
  });
  it('waits for the terms, and for the programme', () => {
    book.settings['points_terms_version'] = null;
    expect(reasons(join({ email: 'new@day-guests.dev' }))).toEqual(['inactive']);
  });
  it('takes a mobile in one spelling only', () => {
    expect(['0155 5000-0042', '+49 155 50000042', '0049 155 50000042', ''].map(mobileOf)).toEqual(['01555 0000042'.replace(' ', ''), '+4915550000042', '+4915550000042', null]);
    expect(reasons(join({ mobile: '0155 5000 0042' }))).toEqual(['not-valid']);
  });
  it('leaves out of a name what no name holds', () => {
    expect(['Dr. Ana O’Neil-Ruiz', 'Tom 2 (blue car)', 'www.win.example', '42'].map(nameOf)).toEqual(['Dr. Ana O’Neil-Ruiz', 'Tom blue car', 'www win example', null]);
  });
  it('keeps nothing of what was typed for it', () => {
    expect(book.all('points_actions')[0]).toMatchObject({ email: null, mobile: null, name: null });
  });
});

describe('levels', () => {
  let regulars: number;
  beforeEach(() => {
    regulars = book.add('groups', { name: 'Regulars' }).id;
    book.add('points_levels', { name: 'Silver', from_points: 0 });
    book.add('points_levels', { name: 'Gold', from_points: 100, group_id: regulars });
  });
  const place = () => book.all('group_members').map(({ email, active, held }) => ({ email, active, held }));
  it('puts a member in the group of a level and takes them out below it', () => {
    finish('1', '100.00');
    expect(place()).toEqual([{ email: 'aisha@day-guests.dev', active: true, held: 1 }]);
    refund('1', '1', '1.00', '100.00');
    expect(place()).toEqual([{ email: 'aisha@day-guests.dev', active: false, held: 0 }]);
  });
  it('leaves somebody staff put there, or another thing holds there', () => {
    book.add('group_members', { group_id: regulars, email: 'aisha@day-guests.dev', active: true });
    finish('1', '100.00');
    leave();
    expect(place()).toEqual([{ email: 'aisha@day-guests.dev', active: true, held: null }]);
    book.all('group_members')[0]!['held'] = 1;
    join({ email: 'aisha@day-guests.dev', mobile: '+4915550000042' });
    guest = book.all('points_members')[1]!.id;
    finish('2', '100.00');
    expect(place()[0]!.held).toBe(2);
    leave();
    expect(place()).toEqual([{ email: 'aisha@day-guests.dev', active: true, held: 1 }]);
  });
  it('is not lost by a swap or by a month that ends', () => {
    finish('1', '100.00');
    swap(coffee);
    endMonths('2030-01-02');
    expect([balance(), book.one('points_members', guest)['ever'], place()[0]!.active]).toEqual([0, 100, true]);
  });
});

describe('the end of a month’s points', () => {
  it('is the last day of the month, so many months on, and never moves', () => {
    finish('1', '40.00');
    expect(book.all('points_lots')[0]).toMatchObject({ month: '2026-12', ends_on: '2029-12-31', remind_on: '2029-12-01' });
    Object.assign(book.settings, { points_months: 12, points_months_before: 36, points_months_since: '2027-01-01' });
    join({ email: 'luis@day-guests.dev' });
    const luis = book.all('points_members')[1]!.id;
    finish('2', '5.00', { member: luis });
    book.today = '2027-01-03';
    finish('3', '5.00', { member: luis });
    expect(book.all('points_lots').map((lot) => lot['ends_on'])).toEqual(['2029-12-31', '2029-12-31', '2028-01-31']);
  });
  it('takes what is left of it, once', () => {
    finish('1', '60.00');
    swap(coffee);
    endMonths('2029-12-31');
    expect(balance()).toBe(10);
    endMonths('2030-01-01');
    expect(balance()).toBe(0);
  });
  it('is no debt: a refund takes back what is there or was used, and not what ended', () => {
    finish('1', '60.00');
    finish('2', '100.00');
    swap(coffee);
    use(0);
    endMonths('2030-01-01');
    expect(balance()).toBe(0);
    // 110 of the 160 ended with nobody having used them: this order's 60 among them.
    refund('1', '1', '60.00', '60.00');
    expect([balance(), book.one('points_members', guest)['ever']]).toEqual([0, 100]);
    // Of the second order's 100 the other 50 ended, and 50 bought a coffee.
    refund('2', '2', '40.00', '100.00');
    expect(balance()).toBe(0);
    refund('3', '2', '60.00', '100.00');
    expect([balance(), book.one('points_members', guest)['ever']]).toEqual([-50, 0]);
    // Never sent after all: what was taken is back, and what had ended has ended still.
    refund('3', '2', '60.00', '100.00', '100.00', 'reverse');
    expect([balance(), book.one('points_members', guest)['ever']]).toEqual([0, 60]);
  });
  it('is no debt either when the finish of an old order is undone', () => {
    finish('1', '60.00');
    endMonths('2030-01-01');
    finish('1', '60.00', {}, 'reverse');
    expect([balance(), book.one('points_members', guest)['ever']]).toEqual([0, 0]);
  });
  it('gives an undone reward thirty days more, and those end too', () => {
    finish('1', '60.00');
    book.today = '2029-12-20';
    swap(coffee);
    endMonths('2030-01-05');
    undo(vouchers()[0]!.id);
    expect(book.all('points_lots').map((lot) => [lot['month'], lot['state'], lot['ends_on'], lot['points_left']])).toEqual([['2026-12', 'ended', '2029-12-31', 0], ['2030-01-05', 'open', '2030-02-04', 50]]);
    // Swapped again from those days, and undone again after them.
    book.today = '2030-01-20';
    swap(coffee);
    endMonths('2030-02-10');
    undo(vouchers()[1]!.id);
    expect(balance()).toBe(50);
    endMonths('2030-03-13');
    expect(balance()).toBe(0);
    expect(reasons(swap(coffee))).toEqual(['empty']);
  });
  it('remembers sixty months for one reward', () => {
    for (let month = 0; month < 60; month += 1) {
      book.today = `${String(2027 + Math.floor(month / 12))}-${String(1 + (month % 12)).padStart(2, '0')}-10`;
      book.settings['points_months'] = 0;
      finish(String(month), '5.00');
    }
    swap(off);
    expect([balance(), String(vouchers()[0]!['points_lots']).split(',')]).toEqual([50, expect.objectContaining({ length: 50 })]);
    undo(vouchers()[0]!.id);
    expect(balance()).toBe(300);
  });
  it('says for a month that was ended by hand what every month says, once', () => {
    finish('1', '60.00');
    Object.assign(book.all('points_lots')[0]!, { ends_on: '2026-12-02' });
    endMonths('2026-12-04');
    finish('2', '30.00');
    expect(book.all('points_lots').map((lot) => [lot['month'], lot['state'], lot['ends_on'], lot['points_left']])).toEqual([['2026-12', 'ended', '2026-12-02', 0], ['2026-12-04', 'open', '2029-12-31', 30]]);
    endMonths('2030-01-01');
    expect(balance()).toBe(0);
  });
});

describe('leaving', () => {
  it('keeps the sums of the orders and nothing that says who it was', () => {
    finish('1', '60.00');
    leave();
    expect(book.one('points_members', guest)).toMatchObject({ state: 'left', email: null, mobile: null, name: null, balance: 0, ever: 60 });
    refund('1', '1', '60.00', '60.00');
    expect(balance()).toBe(-60);
    join({ email: 'aisha@day-guests.dev' });
    expect(balance(book.all('points_members')[1]!.id)).toBe(0);
  });
  it('takes a reward nobody paid for in the end', () => {
    finish('1', '60.00');
    swap(coffee);
    leave();
    expect(vouchers()[0]!['status']).toBe('issued');
    refund('1', '1', '60.00', '60.00');
    expect(vouchers()[0]!['status']).toBe('voided');
    expect(balance()).toBeLessThanOrEqual(0);
  });
  it('marks a member who left owing, so that a reward an order holds is not had again', () => {
    finish('1', '60.00');
    swap(coffee);
    use(0);
    leave();
    refund('1', '1', '60.00', '60.00');
    expect([book.one('points_members', guest)['left_owing'], vouchers()[0]!['points_owing']]).toEqual([true, true]);
  });
});

describe('points by hand', () => {
  it('needs a reason, and never raises a level', () => {
    byHand(100);
    expect([balance(), book.one('points_members', guest)['ever']]).toEqual([100, 0]);
    byHand(-30);
    expect(balance()).toBe(70);
    expect([reasons(byHand(10, null)), reasons(byHand(0))]).toEqual([['not-valid'], ['not-valid']]);
  });
});

describe('more points than a member can have', () => {
  it('stops at a figure every database holds, and no sale with it', () => {
    for (const order of ['1', '2', '3']) {
      const answer = finish(order, '900000000.00');
      expect([reasons(answer), answer.notes]).toEqual([[], order === '3' ? [{ line: '', note: 'to-check' }] : undefined]);
    }
    expect(balance()).toBe(2_000_000_000);
    finish('4', '5000.00');
    expect(balance()).toBe(2_000_000_000);
    // What the last order did not get, a refund of it does not give.
    refund('1', '4', '10.00', '5000.00');
    expect(balance()).toBe(2_000_000_000);
    byHand(-1000);
    refund('2', '4', '10.00', '5000.00');
    expect(balance()).toBe(1_999_999_000);
    // A person who types is told.
    expect(reasons(byHand(2000))).toEqual(['over-limit']);
    join({ email: 'ay@day-guests.dev' });
    finish('5', '5000.00', { member: book.all('points_members')[1]!.id });
    expect(reasons(merge(guest, book.all('points_members')[1]!.id))).toEqual(['over-limit']);
  });
  it('takes no such figure from an older program', () => {
    expect(reasons(join({ email: 'ay@day-guests.dev', kept: '1500000000' }))).toEqual(['over-limit']);
    expect(reasons(join({ email: 'ay@day-guests.dev', ever: '1500000000' }))).toEqual(['over-limit']);
  });
});

/** Two members made one: the second goes into the first. */
const merge = (member: number, other: number) => book.post('points-merge', { table: 'offers:points_actions', row: String((count += 1)) }, [{ inputs: { member, other } }]);

describe('two members who are one person', () => {
  it('has every point, month, reward and order of both, once', () => {
    finish('1', '60.00');
    join({ email: 'ay@day-guests.dev' });
    const second = book.all('points_members')[1]!.id;
    finish('2', '80.00', { member: second });
    book.today = '2027-01-05';
    finish('3', '70.00', { member: second });
    swap(coffee, { proof: 'ay@day-guests.dev' }, second);
    const merged = (member: number, other: number) => book.post('points-merge', { table: 'offers:points_actions', row: String((count += 1)) }, [{ inputs: { member, other } }]);
    merged(guest, second);
    expect([balance(), balance(second)]).toEqual([160, 0]);
    expect(book.one('points_members', guest)).toMatchObject({ ever: 210, email: 'aisha@day-guests.dev' });
    expect(book.one('points_members', second)).toMatchObject({ state: 'left', name: null, email: 'ay@day-guests.dev', merged_into: guest });
    // The reward that moved is the one's who stays.
    expect(vouchers()[0]).toMatchObject({ points_member_id: guest, holder_email: 'aisha@day-guests.dev', holder_name: 'Aisha' });
    refund('1', '2', '80.00', '80.00');
    expect(balance()).toBe(80);
    undo(vouchers()[0]!.id);
    expect(balance()).toBe(130);
    expect(reasons(merged(guest, second))).toEqual(['void']);
    expect(reasons(merged(guest, guest))).toEqual(['not-allowed']);
  });
  it('is found by what was dropped: an order still open, the address, the number', () => {
    join({ email: 'ay@day-guests.dev', mobile: '+4915550000077' });
    const second = book.all('points_members')[1]!.id;
    merge(guest, second);
    const address = { member: null, email: 'ay@day-guests.dev' };
    finish('1', '80.00', { member: second });
    expect([balance(), book.one('points_members', guest)['day_orders']]).toEqual([80, null]);
    finish('2', '20.00', address);
    expect([balance(), balance(second)]).toEqual([100, 0]);
    refund('1', '2', '20.00', '20.00');
    finish('1', '80.00', { member: second }, 'reverse');
    expect(balance()).toBe(0);
    finish('3', '60.00', address);
    // Swapped online by the old address, the reward is good for whoever showed that address.
    book.post('points-swap', { table: 'offers:points_actions', row: 'online' }, [{ inputs: { kind: 'swap', email: 'ay@day-guests.dev', reward: coffee } }], { origin: 'public' });
    expect([balance(), vouchers()[0]!['holder_email']]).toEqual([10, 'ay@day-guests.dev']);
    // Joining again by either makes nobody new.
    join({ email: 'ay@day-guests.dev' }, 'public');
    join({ mobile: '+4915550000077' });
    expect(book.all('points_members')).toHaveLength(2);
    // Whoever others stand for has to stay.
    join({ email: 'third@day-guests.dev' });
    const third = book.all('points_members')[2]!.id;
    expect(reasons(merge(third, guest))).toEqual(['not-allowed']);
    merge(guest, third);
    finish('4', '30.00', { member: third });
    expect(balance()).toBe(40);
    // And when they leave, nothing of any of the three is kept.
    leave();
    for (const row of book.all('points_members')) expect([row['email'], row['mobile'], row['name'], row['address_too']]).toEqual([null, null, null, null]);
  });
  it('takes over an address, and leaves a sign of it behind', () => {
    join({ mobile: '+4915550000088', name: 'Aisha' });
    const till = book.all('points_members')[1]!.id;
    merge(till, guest);
    expect(book.one('points_members', till)).toMatchObject({ email: 'aisha@day-guests.dev', address_too: 'aisha@day-guests.dev', mobile: '+4915550000088' });
    expect(book.one('points_members', guest)).toMatchObject({ email: null, address_too: 'aisha@day-guests.dev', mobile: '+4915550000042' });
  });
  it('makes a new account of an address whose member was forgotten since', () => {
    join({ email: 'ay@day-guests.dev' });
    const second = book.all('points_members')[1]!.id;
    merge(guest, second);
    // As Adminium empties the row of somebody who asked for it.
    Object.assign(book.one('points_members', guest), { email: null, name: null, mobile: null, address_too: null, forgotten: true });
    finish('1', '60.00', { member: guest });
    expect(balance()).toBe(0);
    join({ email: 'ay@day-guests.dev' });
    expect(book.one('points_members', second)).toMatchObject({ state: 'active', merged_into: null, email: 'ay@day-guests.dev' });
    finish('2', '60.00', { member: null, email: 'ay@day-guests.dev' });
    expect(balance(second)).toBe(60);
  });
  it('keeps two lots of one month apart where one of them has ended', () => {
    finish('1', '60.00');
    join({ email: 'ay@day-guests.dev' });
    const second = book.all('points_members')[1]!.id;
    finish('2', '80.00', { member: second });
    Object.assign(book.all('points_lots')[0]!, { ends_on: '2026-12-10' });
    endMonths('2026-12-15');
    merge(guest, second);
    expect(balance()).toBe(80);
    endMonths('2030-01-01');
    expect(balance()).toBe(0);
  });
  it('moves two hundred and fifty visits and a hundred rewards at once, and says when it is too much', () => {
    join({ email: 'ay@day-guests.dev' });
    const second = book.all('points_members')[1]!.id;
    for (let n = 0; n < 250; n += 1) finish(String(n), '20.00', { member: second });
    for (let n = 0; n < 100; n += 1) swap(coffee, { proof: 'ay@day-guests.dev' }, second);
    expect(reasons(merge(guest, second))).toEqual([]);
    expect(balance()).toBe(0);
    join({ email: 'often@day-guests.dev' });
    const third = book.all('points_members')[2]!.id;
    for (let n = 0; n < 480; n += 1) finish(`x${String(n)}`, '1.00', { member: third });
    expect(reasons(merge(guest, third))).toEqual(['over-limit']);
    expect(balance(third)).toBe(480);
  });
});

/** The same question of chance every time: a run that fails fails again. */
function dice(seed: number): (sides: number) => number {
  let state = seed;
  return (sides) => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
    return (state >> 8) % sides;
  };
}

describe('whatever is done, in any order', () => {
  it('gives no reward nobody paid for', () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const roll = dice(seed);
      book = new Book(rows);
      count = 0;
      join({ email: 'aisha@day-guests.dev', mobile: '+4915550000042' });
      guest = book.all('points_members')[0]!.id;
      coffee = book.add('points_rewards', { name: 'Coffee', points: 50, worth: 'thing', what: 'item' }).id;
      const orders = new Map<string, { goods: number; back: number; done: boolean }>();
      const sent: { id: string; order: string; part: number }[] = [];
      let refunds = 0;
      let undone = 0;
      for (let step = 0; step < 60; step += 1) {
        const order = String(1 + roll(6));
        const at = orders.get(order) ?? { goods: 1000 + roll(9000), back: 0, done: false };
        orders.set(order, at);
        const goods = (at.goods / 100).toFixed(2);
        const what = roll(8);
        if (what === 0 && !at.done) {
          finish(order, goods);
          at.done = true;
        } else if (what === 1 && at.back < at.goods) {
          const part = Math.min(at.goods - at.back, 1 + roll(at.goods));
          refund(String((refunds += 1)), order, (part / 100).toFixed(2), goods);
          at.back += part;
          sent.push({ id: String(refunds), order, part });
        } else if (what === 2) swap(coffee);
        else if (what === 3 && vouchers().length > 0) undo(vouchers()[roll(vouchers().length)]!.id);
        else if (what === 4 && vouchers().length > 0) {
          const one = vouchers()[roll(vouchers().length)]!;
          if (one['status'] === 'issued') Object.assign(one, { status: 'used', uses_left: 0 });
        } else if (what === 5) endMonths(`${String(2027 + Math.floor(step / 12))}-0${String(1 + roll(9))}-01` > book.today ? `${String(2027 + Math.floor(step / 12))}-0${String(1 + roll(9))}-01` : book.today);
        else if (what === 6 && at.done) {
          // Finished by mistake: a round is given back with what it wrote itself.
          finish(order, goods, {}, 'reverse');
          at.done = false;
          undone += 1;
        } else if (what === 7 && sent.length > 0) {
          // The provider would not send one of the refunds, whichever.
          const [one] = sent.splice(roll(sent.length), 1);
          const whose = orders.get(one!.order)!;
          refund(one!.id, one!.order, (one!.part / 100).toFixed(2), (whose.goods / 100).toFixed(2), (whose.goods / 100).toFixed(2), 'reverse');
          whose.back -= one!.part;
        }
        // Every point there is comes from money that was kept, less what rewards cost and what ended.
        const kept = [...orders.values()].filter((one) => one.done).reduce((total, one) => total + Math.floor((one.goods - one.back) / 100), 0);
        const live = vouchers().filter((one) => one['status'] !== 'voided').length * 50;
        const ended = book.all('points_entries').filter((one) => one['kind'] === 'end').reduce((total, one) => total - Number(one['points']), 0);
        expect(balance(), `seed ${String(seed)}, step ${String(step)}`).toBe(kept - live - ended);
        // Below nothing no reward can be used: each is undone, or rests until the points are there again.
        for (const one of vouchers()) expect(Boolean(one['points_below']), `seed ${String(seed)}, step ${String(step)}`).toBe(balance() < 0);
      }
      if (seed === 1) expect(undone).toBeGreaterThan(0);
    }
  });
});
