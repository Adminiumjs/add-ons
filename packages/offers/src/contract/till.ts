/** A counter with points switched on, and what its tests do all day: join, order, finish, give back, swap. */
import { ok, openWorld, type Caller, type Engine, type Reply, type Row } from './harness.ts';
import type { Bundle } from './pack.ts';

export const START = Date.UTC(2026, 11, 1, 9);
export type Till = Awaited<ReturnType<typeof openTill>>;

export async function openTill(engine: Engine, file: number, app: Bundle, twoServers = false, customers = false) {
  const w = await openWorld({ engine, file, now: START, app, twoServers, customers });
  const [settings] = await w.rows('offers_settings');
  const set = (values: Row): Promise<Row> => w.set('offers_settings', settings!['id'], values);
  await set({ points_state: 'on', points_terms: 'Points are kept for 36 months.', points_terms_version: '1' }).catch(async (error: unknown) => {
    throw new Error(`${(await w.why()).split(`"cause"`).at(-1)} ${String(error)}`);
  });
  /** The rate, as the Points page saves it. */
  const rate = (each: string, from = '0', by = 'money'): Promise<Row> => w.make('offers_points_rate_changes', { settings_id: settings!['id'], points_by: by, points_each: each, points_from: from });
  const latte = await w.make('counter_items', { name: 'Latte', price: '5.00' });
  let people = 0;

  const act = (values: Row, caller: Caller = w.root): Promise<Reply<{ data: Row }>> => w.save('offers_points_actions', { app: 'counter', ...values }, undefined, caller);
  const joins = async (values: Row = {}): Promise<Row> => {
    people += 1;
    const asked: Row = { email: `guest.${String(people)}@day-guests.dev`, mobile: `+4915550${String(people).padStart(6, '0')}`, name: 'A guest', language: 'en-US', ...values };
    ok(await act({ kind: 'join', ...asked }));
    const by = asked['email'] === null ? 'mobile' : 'email';
    return (await w.rows('offers_points_members')).find((row) => row[by] === asked[by])!;
  };
  const order = (of: Row | null, price: string, more: Row = {}, codes: string[] = [], caller: Caller = w.root) =>
    w.save('counter_orders', { member_id: of?.['id'] ?? null, note: '#1', ...more }, { order_lines: [{ item_id: latte['id'], unit_price: price, qty: 1 }], ...(codes.length === 0 ? {} : { order_codes: codes.map((typed) => ({ typed })) }) }, caller);
  const paid = async (of: Row | null, price: string, more: Row = {}): Promise<Row> => w.set('counter_orders', ok(await order(of, price, more)).data['id'], { status: 'paid' });
  const finished = async (of: Row | null, price: string, more: Row = {}): Promise<Row> => w.set('counter_orders', (await paid(of, price, more))['id'], { status: 'done' });
  /** An order of somebody signed in, with these codes on it. */
  const signedIn = async (of: Row, codes: string[], price = '20.00') => {
    const customer = await w.make('counter_customers', { name: 'Ann', email: of['email'] });
    return order(null, price, { customer_id: customer['id'], proved: true }, codes);
  };
  const back = (of: Row, amount: string, caller: Caller = w.root) => w.save('counter_refunds', { order_id: of['id'], amount }, undefined, caller);
  const reward = (name: string, points: number, more: Row = {}): Promise<Row> => w.make('offers_points_rewards', { name, points, worth: 'amount', value: '5.00', min_spend: '0', ...more });
  const swap = (of: Row, what: Row, caller: Caller = w.root, proof: unknown = of['email']) => act({ kind: 'swap', member_id: of['id'], reward_id: what['id'], proof }, caller);
  const undo = (of: Row, voucher: Row) => act({ kind: 'undo', member_id: of['id'], voucher_id: voucher['id'] });
  const merge = (stays: Row, goes: Row) => act({ kind: 'merge', member_id: stays['id'], other_id: goes['id'] });
  const member = (of: Row): Promise<Row> => w.row('offers_points_members', of['id']);
  const balance = async (of: Row): Promise<number> => Number((await member(of))['balance']);
  const vouchers = async (of: Row): Promise<Row[]> => (await w.rows('offers_vouchers')).filter((row) => String(row['points_member_id']) === String(of['id']));
  const lots = async (of: Row): Promise<Row[]> => (await w.rows('offers_points_lots')).filter((row) => String(row['member_id']) === String(of['id']));
  /** Every row of the add-on's own that still says one of these words. */
  const saying = async (...words: unknown[]): Promise<string[]> => {
    const found: string[] = [];
    for (const table of w.tables().filter((name) => name.startsWith('offers_'))) for (const row of await w.rows(table)) if (words.some((word) => JSON.stringify(row).includes(String(word)))) found.push(`${table} ${JSON.stringify(row)}`);
    return found;
  };
  /** The balance, and the same figure as the ledger and the months have it. */
  const agreed = async (of: Row): Promise<number> => {
    const sum = (rows: Row[], column: string): number => rows.filter((row) => String(row['member_id']) === String(of['id'])).reduce((total, row) => total + Number(row[column]), 0);
    const [figure, entries, months] = [await balance(of), sum(await w.rows('offers_points_entries'), 'points'), sum(await w.rows('offers_points_lots'), 'points_left')];
    if (figure !== entries || figure !== months) throw new Error(`the member has ${String(figure)}, the entries ${String(entries)}, the months ${String(months)}`);
    return figure;
  };
  const said = (reply: Reply<unknown>): string => `${String(reply.status)} ${JSON.stringify(reply.body)}`;
  return { w, set, rate, latte, act, joins, order, paid, finished, signedIn, back, reward, swap, undo, merge, member, balance, vouchers, lots, saying, agreed, said };
}
