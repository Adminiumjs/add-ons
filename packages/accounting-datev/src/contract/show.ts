/**
 * Leaves an Adminium running with a month of takings and invoices in it and no
 * books yet, to look at the screens in a browser: `ADMINIUM_REPO=… npm run show`.
 * The signal SIGUSR2 lets an hour pass: the first collects the month, the next
 * looks again at what had no account. Ends with Ctrl-C.
 */
import { writeFileSync } from 'node:fs';

import { nightOf, openWorld, sell, shop, stateOf, till } from '@adminium/add-on-books-console/contract';

import { biller, built, invoices } from './shops.ts';

const world = await openWorld({ now: Date.parse('2027-07-01T03:30:00Z'), first: [invoices()], apps: [till(), shop(), biller()], addOns: [built()] });
const end = (): void => void world.close().then(() => process.exit(0));
process.once('SIGINT', end);
process.once('SIGTERM', end);
let hour = 2;
const night = (): void => {
  // What waited for an account is looked at again an hour later.
  hour += 1;
  const at = new Date(Date.UTC(2027, 6, 1, hour, 45)).toISOString().slice(0, 19);
  void nightOf(world, at, (counts) => counts[hour === 3 ? 'needs-you' : 'on-its-way'] >= 30, 'the month').catch(() => undefined).then(async () => console.log(`NIGHT ${at} ${JSON.stringify((await stateOf(world.owner)).company?.counts)}`));
};
process.on('SIGUSR2', night);
try {
  const keeper = await world.hire('Ben Keeper', ['Bookkeeper']);
  const euros = (cents: number): string => (cents / 100).toFixed(2);
  const cents = (gross: number, rate: number): { net: string; tax: string; total: string; rate: string } => {
    const tax = Math.round((gross * rate) / (100 + rate));
    return { net: euros(gross - tax), tax: euros(tax), total: euros(gross), rate: String(rate) };
  };
  // One rate for everything the till sells: that is what its owner says before its days may go.
  for (let day = 1; day <= 30; day += 1) {
    const at = (hour: string): string => `2027-06-${String(day).padStart(2, '0')}T${hour}:00Z`;
    await sell(world, 'till', `T-${String(day * 10)}`, at('09:10'), cents(4180 + ((day * 1373) % 6000), 19));
    await sell(world, 'till', `T-${String(day * 10 + 1)}`, at('12:40'), { ...cents(6390 + ((day * 2711) % 9000), 19), way: 'card', ...(day % 3 === 0 ? { tip: '4.00' } : {}) });
    // A few small ones, so that the tax added up order by order is not the tax of the sum.
    for (const more of [5, 6, 7]) await sell(world, 'till', `T-${String(day * 10 + more)}`, at('13:30'), cents(310 + day * more, 19));
    if (day % 7 === 0) await sell(world, 'till', `T-${String(day * 10 + 2)}`, at('15:00'), { net: '0.00', tax: '0.00', total: '50.00', cards: '50.00', rate: '19', way: 'card' });
  }
  const client = await world.make('practice_biller_clients', { company: 'Atelier Nord', address: 'Hafenstr. 1, Hamburg' });
  const bill = async (number: string, day: string, net: string, tax: string, tax_rate: string, more: Record<string, unknown> = {}): Promise<number> => {
    const key = await world.make('practice_biller_bills', { number, status: 'draft', issued_on: day, due_on: '2027-07-14', currency: 'EUR', client_id: client, net, tax, total: (Number(net) + Number(tax)).toFixed(2), ...more });
    await world.make('practice_biller_bill_lines', { document_id: key, net, tax, tax_rate });
    await world.change('practice_biller_bills', key, { status: 'sent' });
    return key;
  };
  const first = await bill('RE-2027-041', '2027-06-04', '1200.00', '228.00', '19');
  await bill('RE-2027-042', '2027-06-11', '480.00', '33.60', '7');
  await bill('RE-2027-043', '2027-06-18', '950.00', '0.00', '0', { tax_note: 'Reverse charge' });
  await bill('RE-2027-044', '2027-06-25', '300.00', '57.00', '19', { currency: 'USD' });
  await world.make('practice_biller_bill_payments', { document_id: first, amount: '1428.00', method: 'bank-transfer', paid_on: '2027-06-16' });
  const people = Object.fromEntries(Object.entries({ owner: world.owner, keeper }).map(([who, { email, password }]) => [who, { email, password }]));
  // Made up for this server alone, which is gone with it. Written beside it, never printed.
  if (process.env['SHOW_FILE'] !== undefined) writeFileSync(process.env['SHOW_FILE'], JSON.stringify({ base: world.base, pid: world.pid, people }), { mode: 0o600 });
  console.log(`SHOWING ${world.base}`);
} catch (error) {
  // Nothing is left running of a world that did not open.
  await world.close();
  throw error;
}
