/** A week of a cafe with a till and a shop, sent to the practice books day by day. */
import { ok, until, type Caller, type World } from './harness.ts';
import type { BooksState, BooksLists, BooksLine } from '../doors.ts';

export const COMPANY = 'Corner Cafe Ltd';
export const START = '2027-06-01';
export const stateOf = async (caller: Caller): Promise<BooksState> => ok(await caller.send<BooksState>('GET', '/api/v1/books'));
const companyOf = async (world: World): Promise<NonNullable<BooksState['company']>> => (await stateOf(world.owner)).company!;

/** A ticket sold and paid in full, in euros. `short`: so much of its payment is missing. */
export async function sell(world: World, app: 'till' | 'shop' | 'desk', number: string, at: string, sum: { net: string; tax: string; total: string; paid?: string; way?: string; tip?: string; cards?: string; rate?: string }): Promise<number> {
  const table = `practice_${app}_`;
  const id = await world.make(`${table}orders`, { number, status: 'paid', rate: sum.rate ?? '20', net: sum.net, tax: sum.tax, total: sum.total, paid: sum.total, ...(sum.tip === undefined ? {} : { tip: sum.tip }), ...(sum.cards === undefined ? {} : { cards_sold: sum.cards }), closed_at: at });
  await world.make(`${table}order_payments`, { order_id: id, method: sum.way ?? 'cash', amount: sum.paid ?? sum.total, ...(sum.tip === undefined ? {} : { tip: sum.tip }), paid_at: at });
  return id;
}

/** A change of what is owed on a gift card, written as the add-on that sells them writes it. */
export async function moveCard(world: World, card: number | null, amount: number, at: string, way: 'app' | 'cash' | 'card' | 'corrected' | 'ended' | null, left = amount): Promise<number> {
  const id = card ?? (await world.make('practice_counter_gift_cards', { code: `C-${at}`, balance: '0.00' }));
  await world.make('practice_counter_card_ledger', { card_id: id, amount: amount.toFixed(2), books_way: way, at });
  await world.change('practice_counter_gift_cards', id, { balance: left.toFixed(2) });
  return id;
}

/** An order still open on the evening before the first day, with a part of it paid in advance. */
export async function advance(world: World, number: string, sum: string): Promise<void> {
  const id = await world.make('practice_till_orders', { number, status: 'open', rate: '20', paid: sum });
  await world.make('practice_till_order_payments', { order_id: id, method: 'cash', amount: sum, paid_at: '2027-05-31T15:00:00Z' });
}

/**
 * The day is over: the clock goes to an hour of the next night, never more
 * than a day on, because a server that stood still for longer asks first. Then
 * the books are looked after at once, as they are when a switch is set.
 */
export async function nightOf(world: World, night: string, settled: (counts: NonNullable<BooksState['company']>['counts']) => boolean, what: string): Promise<void> {
  await world.clock(Date.parse(`${night}Z`));
  await until(async () => {
    const { id, rules, counts } = await companyOf(world);
    if (settled(counts)) return true;
    for (const one of rules) if (one.gear !== 'off') ok(await world.owner.send('PUT', `/api/v1/books/company/${id}/switches/${encodeURIComponent(one.rule)}`, { gear: one.gear }));
    await new Promise((resolve) => setTimeout(resolve, 2000));
    return undefined;
  }, what, 100_000).catch(async (error: unknown) => {
    const { id, counts, hold, trouble } = await companyOf(world);
    const stuck = ok(await world.owner.send('GET', `/api/v1/books/company/${id}/entries?list=needs-you`));
    throw new Error(`${String(error)}: ${JSON.stringify({ counts, hold, trouble, stuck })}`);
  });
}

/** Each line gets the first account of its kind, as an owner would choose it. */
export async function matchAll(world: World, leave: readonly string[] = []): Promise<void> {
  const { id } = await companyOf(world);
  const { lines } = ok(await world.owner.send<{ lines: BooksLine[] }>('GET', `/api/v1/books/company/${id}/lines`));
  const { accounts, taxCodes } = ok(await world.owner.send<BooksLists>('GET', `/api/v1/books/company/${id}/lists`));
  const kinds: Record<string, readonly string[]> = { sales: ['sales'], debts: ['debt'], money: ['money'] };
  const said = lines.filter((one) => !leave.includes(one.line)).map((one) => ({ line: one.line, account: accounts.find((account) => (one.line.includes('card') && one.group === 'money' ? account.id === 'acc-card' : kinds[one.group]?.includes(account.use)))!.id, taxCode: one.taxed ? taxCodes.find((code) => (one.rateBp === null ? code.rateBp === 2000 : code.rateBp === one.rateBp))!.id : null }));
  ok(await world.owner.send('PUT', `/api/v1/books/company/${id}/lines`, { lines: said }));
}

export async function openBooks(world: World): Promise<string> {
  const { accounts } = await stateOf(world.owner);
  const { companies } = ok(await world.owner.send<{ companies: { id: string; name: string }[] }>('GET', `/api/v1/books/accounts/${accounts[0]!.id}/companies`));
  const mine = companies.find((one) => one.name === COMPANY)!;
  return ok(await world.owner.send<{ id: string }>('POST', '/api/v1/books/company', { accountId: accounts[0]!.id, company: mine.id, name: mine.name, startDay: START })).id;
}
export async function turnOn(world: World, app: 'till' | 'shop', gear: 'first' | 'self'): Promise<void> {
  const { id, rules, questions } = await companyOf(world);
  const rule = rules.find((one) => one.words.app === (app === 'till' ? 'Point of Sale' : 'Online Shop'))!.rule;
  const asked = questions.find((one) => one.question === `one-rate:${rule.slice(5)}`);
  // An app that says each rate itself is asked nothing.
  if (asked !== undefined) ok(await world.owner.send('PUT', `/api/v1/books/company/${id}/answers/${encodeURIComponent(asked.question)}`, { answer: 'yes', about: asked.about }));
  ok(await world.owner.send('PUT', `/api/v1/books/company/${id}/switches/${encodeURIComponent(rule)}`, { gear }));
}

/** Two days sent, a third with a payment that is short, a fourth to look at, and a line without a day. */
export async function tradeAWeek(world: World): Promise<void> {
  await advance(world, 'T-1000', '80.00');
  await openBooks(world);
  await sell(world, 'till', 'T-1001', '2027-06-01T09:00:00Z', { net: '100.00', tax: '20.00', total: '120.00' });
  await sell(world, 'till', 'T-1002', '2027-06-01T11:00:00Z', { net: '250.00', tax: '50.00', total: '300.00', way: 'card' });
  await sell(world, 'till', 'T-1003', '2027-06-01T12:00:00Z', { net: '0.00', tax: '0.00', cards: '50.00', total: '50.00', way: 'card' });
  await turnOn(world, 'till', 'self');
  await matchAll(world);
  await nightOf(world, '2027-06-02T03:50:00', (counts) => counts.sent >= 1, 'the first day in the books');
  await sell(world, 'till', 'T-1004', '2027-06-02T10:00:00Z', { net: '180.00', tax: '36.00', total: '216.00' });
  await sell(world, 'till', 'T-1005', '2027-06-02T13:00:00Z', { net: '75.50', tax: '15.10', total: '90.60', way: 'card' });
  await nightOf(world, '2027-06-03T03:40:00', (counts) => counts.sent >= 2, 'the second day in the books');
  await sell(world, 'till', 'T-1006', '2027-06-03T10:00:00Z', { net: '320.00', tax: '64.00', total: '384.00', way: 'card' });
  await sell(world, 'till', 'T-1007', '2027-06-03T11:30:00Z', { net: '40.00', tax: '8.00', total: '48.00', paid: '28.00', way: 'card' });
  await nightOf(world, '2027-06-04T03:30:00', (counts) => counts['needs-you'] >= 1, 'the day that does not add up');
  const { id, rules } = await companyOf(world);
  ok(await world.owner.send('PUT', `/api/v1/books/company/${id}/switches/${encodeURIComponent(rules.find((one) => one.words.app === 'Point of Sale')!.rule)}`, { gear: 'first' }));
  await sell(world, 'till', 'T-1008', '2027-06-04T09:15:00Z', { net: '410.00', tax: '82.00', total: '492.00' });
  await sell(world, 'till', 'T-1009', '2027-06-04T15:40:00Z', { net: '133.00', tax: '26.60', total: '159.60', way: 'card' });
  await world.make('practice_till_orders', { number: 'T-1010', status: 'paid', rate: '20', net: '10.00', tax: '2.00', total: '12.00', paid: '12.00' });
  await nightOf(world, '2027-06-05T03:20:00', (counts) => counts.waiting >= 1, 'the day to look at');
}
