/**
 * A whole month of a cafe and its shop, made into files by a running Adminium
 * and written to a folder, so that a program of somebody else's can look at
 * them: `ADMINIUM_REPO=… FILES_DIR=… npm run files`. Every day goes on its own
 * night, so what changes later is booked later: tips, sales taken back, money
 * given back, deposits, gift cards, credit notes. Each file is read back here
 * by the published format alone, and every day has to come to nothing.
 *
 * `FILES_CHART=04` writes the month in the other chart, with six digits.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { nightOf, ok, openWorld, sell, shop, stateOf, till, until } from '@adminium/add-on-books-console/contract';

import { agreement, pairOf, readSettings } from '../settings.ts';
import { balances, read } from './read.ts';
import { biller, built, invoices } from './shops.ts';

const DIR = process.env['FILES_DIR'];
if (DIR === undefined) throw new Error('FILES_DIR names the folder the files go to');
const other = process.env['FILES_CHART'] === '04';
const DIGITS = other ? 6 : 4;
const of = (three: string, four: string): string => (other ? four : three).padEnd(DIGITS, '0');
const SETTINGS = { adviser_number: '29098', client_number: '55003', chart: other ? '04' : '03', account_digits: DIGITS, year_month: other ? 7 : 1, day_account: of('1792', '3630'), customers_account: other ? '1000000' : '10000' };

/** The till goes to accounts that work out the tax by themselves; the shop to one that does not, with DATEV's keys beside it. */
function accountOf(line: string): { account: string; taxCode: string | null } | null {
  const [app, what] = line.includes(':') ? [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 1)] : ['', line];
  if (what.startsWith('reverse-charge')) return null;
  const rate = /(?:^|\.)(\d+)(?:\.|$)/.exec(what)?.[1];
  if (/^(?:sales|delivery|exempt)/.test(what)) {
    if (rate === '1900') return app === 'practice-shop' ? { account: of('8200', '4200'), taxCode: 'key-101' } : { account: of('8400', '4400'), taxCode: 'auto-19' };
    if (rate === '700') return app === 'practice-shop' ? { account: of('8200', '4200'), taxCode: 'key-102' } : { account: of('8300', '4300'), taxCode: 'auto-7' };
    return { account: of('8290', '4290'), taxCode: 'auto-0' };
  }
  if (/^tips/.test(what)) return { account: of('1755', '3790'), taxCode: null };
  if (/^cards|gift/.test(what)) return { account: of('1796', '3786'), taxCode: null };
  if (/^open/.test(what)) return rate === '1900' ? { account: of('1718', '3272'), taxCode: 'auto-19' } : rate === '700' ? { account: of('1711', '3260'), taxCode: 'auto-7' } : { account: of('1710', '3250'), taxCode: rate === '0' ? 'auto-0' : null };
  if (/^round/.test(what)) return { account: of('2660', '4840'), taxCode: null };
  if (/cash|drawer/.test(what)) return { account: of('1000', '1600'), taxCode: null };
  return { account: of('1360', '1460'), taxCode: null };
}

const euros = (cents: number): string => (cents / 100).toFixed(2);
const priced = (gross: number, rate: number): { net: string; tax: string; total: string; rate: string } => {
  const tax = Math.round((gross * rate) / (100 + rate));
  return { net: euros(gross - tax), tax: euros(tax), total: euros(gross), rate: String(rate) };
};
const pad = (day: number): string => String(day).padStart(2, '0');
const day = (n: number): string => `2027-06-${pad(n)}`;

const world = await openWorld({ now: Date.parse('2027-06-01T06:00:00Z'), first: [invoices()], apps: [till(), shop(), biller()], addOns: [built()] });
try {
  const { owner } = world;
  const books = async () => (await stateOf(owner)).company!;
  const order = (app: 'till' | 'shop', values: Record<string, unknown>): Promise<number> => world.make(`practice_${app}_orders`, values);
  const pay = (app: 'till' | 'shop', order_id: number, amount: string, paid_at: string, method = 'cash'): Promise<number> => world.make(`practice_${app}_order_payments`, { order_id, amount, method, paid_at });
  const back = (app: 'till' | 'shop', payment_id: number, amount: string, made_at: string, method = 'cash'): Promise<number> => world.make(`practice_${app}_order_refunds`, { payment_id, amount, method, made_at });
  /** So many entries there are: two days for every evening somebody sold, and what an invoice brings. */
  let due = 0;
  const client = await world.make('practice_biller_clients', { company: 'Müller & Söhne GmbH', address: 'Größenweg 1, Köln' });
  const bill = async (number: string, on: string, lines: [net: string, tax: string, rate: string][], more: Record<string, unknown> = {}): Promise<number> => {
    const sum = (at: 0 | 1): number => lines.reduce((total, line) => total + Math.round(Number(line[at]) * 100), 0);
    const key = await world.make('practice_biller_bills', { number, status: 'draft', issued_on: on, due_on: '2027-07-14', currency: 'EUR', client_id: client, net: euros(sum(0)), tax: euros(sum(1)), total: euros(sum(0) + sum(1)), ...more });
    for (const [net, tax, tax_rate] of lines) await world.make('practice_biller_bill_lines', { document_id: key, net, tax, tax_rate });
    await world.change('practice_biller_bills', key, { status: 'sent' });
    due += 1;
    return key;
  };
  const paid = (document_id: number, amount: string, on: string, method = 'bank-transfer'): Promise<number> => ((due += 1), world.make('practice_biller_bill_payments', { document_id, amount, method, paid_on: on }));

  ok(await owner.send('PUT', '/api/v1/add-ons/accounting-datev/settings', { values: SETTINGS }));
  const file = (await stateOf(owner)).files.find((one) => one.key === 'accounting-datev')!;
  if (file.company === null) throw new Error(`the settings are not taken: ${JSON.stringify(file.problems)}`);
  ok(await owner.send('POST', '/api/v1/books/company', { addOn: 'accounting-datev', company: file.company.id, startDay: day(1) }));
  /** Whatever a switch asks is answered: one rate for a day's sales, and tax on a deposit when it arrives. */
  const answer = async (): Promise<void> => {
    const { id, questions, hold } = await books();
    // A clock that jumps a whole day looks like a server that stood still.
    if (hold === 'away') ok(await owner.send('POST', `/api/v1/books/company/${id}/go-on`, { hold }));
    for (const one of questions) if (one.answer === null && one.options.includes('yes')) ok(await owner.send('PUT', `/api/v1/books/company/${id}/answers/${encodeURIComponent(one.question)}`, { answer: 'yes', about: one.about }));
  };
  const turnOn = async (): Promise<void> => {
    await answer();
    const { id, rules } = await books();
    for (const one of rules) if (one.gear !== 'self') ok(await owner.send('PUT', `/api/v1/books/company/${id}/switches/${encodeURIComponent(one.rule)}`, { gear: 'self' }));
  };
  const match = async (): Promise<void> => {
    const { id } = await books();
    const { lines } = ok(await owner.send<{ lines: { line: string; account: string | null }[] }>('GET', `/api/v1/books/company/${id}/lines`));
    const said = lines.flatMap(({ line, account }) => {
      const to = accountOf(line);
      return account !== null || to === null ? [] : [{ line, ...to }];
    });
    if (said.length > 0) ok(await owner.send('PUT', `/api/v1/books/company/${id}/lines`, { lines: said }));
  };
  await turnOn();

  const kept: Record<string, number> = {};
  for (let n = 1; n <= 30; n += 1) {
    const at = (hour: string): string => `${day(n)}T${hour}:00Z`;
    // On the 13th nothing is open: a day without a sale.
    if (n !== 13) {
      await sell(world, 'till', `T-${String(n * 10)}`, at('09:10'), priced(4180 + ((n * 1373) % 6000), 7));
      await sell(world, 'till', `T-${String(n * 10 + 1)}`, at('12:40'), { ...priced(6390 + ((n * 2711) % 9000), 19), way: 'card', ...(n % 3 === 0 ? { tip: '4.00' } : {}) });
      for (const more of [5, 6, 7]) await sell(world, 'till', `T-${String(n * 10 + more)}`, at('13:30'), priced(310 + n * more, 19));
      await sell(world, 'shop', `S-${String(n * 10)}`, at('10:20'), { ...priced(2990 + ((n * 977) % 4000), 19), way: 'online' });
      if (n % 2 === 0) await sell(world, 'shop', `S-${String(n * 10 + 1)}`, at('11:20'), { ...priced(1290 + ((n * 431) % 2000), 7), way: 'transfer' });
    }
    if (n === 4) await sell(world, 'till', 'T-49', at('15:00'), priced(1000, 0));
    // Gift cards: sold on the 5th and the 12th, used on the 19th.
    if (n === 5 || n === 12) await sell(world, 'till', `G-${String(n)}`, at('16:00'), { net: '0.00', tax: '0.00', total: '50.00', cards: '50.00', rate: '19', way: 'card' });
    if (n === 19) {
      const used = await order('till', { number: 'T-199', status: 'paid', ...priced(6420, 19), paid: '64.20', closed_at: at('17:00') });
      await pay('till', used, '50.00', at('17:00'), 'gift_card');
      await pay('till', used, '14.20', at('17:00'));
    }
    // Deposits: one of the shop at 19 %, one of the till at 7 %, each finished later.
    if (n === 6) {
      kept['shop ahead'] = await order('shop', { number: 'S-AN', status: 'open', ...priced(24_900, 19), paid: '80.00' });
      await pay('shop', kept['shop ahead'], '80.00', at('10:00'), 'online');
      kept['till ahead'] = await order('till', { number: 'T-AN', status: 'open', ...priced(10_700, 7), paid: '30.00' });
      await pay('till', kept['till ahead'], '30.00', at('10:30'));
    }
    if (n === 16) {
      await pay('shop', kept['shop ahead']!, '169.00', at('10:00'), 'online');
      await world.change('practice_shop_orders', kept['shop ahead']!, { status: 'paid', paid: '249.00', closed_at: at('10:00') });
      await pay('till', kept['till ahead']!, '77.00', at('10:30'));
      await world.change('practice_till_orders', kept['till ahead']!, { status: 'paid', paid: '107.00', closed_at: at('10:30') });
    }
    // All that the 21st sold in the evening is taken back on the 22nd: once at each rate.
    if (n === 21) {
      for (const rate of [7, 19]) {
        const total = rate === 7 ? 2140 : 23_800;
        kept[`void ${String(rate)}`] = await order('till', { number: `T-V${String(rate)}`, status: 'paid', ...priced(total, rate), paid: euros(total), closed_at: at('18:00') });
        kept[`void ${String(rate)} paid`] = await pay('till', kept[`void ${String(rate)}`]!, euros(total), at('18:00'), 'card');
      }
    }
    if (n === 22) {
      for (const [rate, total] of [[7, '21.40'], [19, '238.00']] as const) {
        await back('till', kept[`void ${String(rate)} paid`]!, total, at('08:30'), 'card');
        await world.change('practice_till_orders', kept[`void ${String(rate)}`]!, { status: 'void' });
      }
    }
    // A part of a sale is given back days later.
    if (n === 9) {
      kept['part'] = await order('shop', { number: 'S-99', status: 'paid', ...priced(11_900, 19), paid: '119.00', closed_at: at('14:00') });
      kept['part paid'] = await pay('shop', kept['part'], '119.00', at('14:00'), 'online');
    }
    if (n === 25) await back('shop', kept['part paid']!, '35.70', at('14:00'), 'online');
    // Invoices, with letters, signs and lengths as people write them.
    if (n === 3) kept['R-1'] = await bill('RE-2027/Ä-041 für Köln', day(n), [['1200.00', '228.00', '19'], ['50.00', '3.50', '7']]);
    if (n === 10) kept['R-2'] = await bill('RE €uro "042"; ß', day(n), [['480.00', '33.60', '7']]);
    if (n === 11) await bill('=1+1', day(n), [['10.05', '1.91', '19']]);
    if (n === 12) await bill('RE-2027-0000000000000000000000-044', day(n), [['99.99', '19.00', '19']]);
    if (n === 17) await bill('RE-RC', day(n), [['950.00', '0.00', '0']], { tax_note: 'Reverse charge' });
    if (n === 18) await bill('RE-USD', day(n), [['300.00', '57.00', '19']], { currency: 'USD' });
    if (n === 14) await paid(kept['R-1']!, '1000.00', day(n));
    if (n === 24) await paid(kept['R-1']!, '481.50', day(n), 'cash');
    if (n === 26) await paid(kept['R-2']!, '400.00', day(n));
    if (n === 27) {
      await world.make('practice_biller_bill_credits', { document_id: kept['R-2'], number: 'GU-Ö 7', issued_on: day(n), amount: '113.60' });
      due += 1;
    }

    const next = new Date(Date.UTC(2027, 5, n + 1, 3, 45)).toISOString().slice(0, 19);
    await world.clock(Date.parse(`${next}Z`));
    // A rate or a way of paying seen for the first time asks, and wants its account.
    await answer();
    due += n === 13 ? 0 : 2;
    // A night that is over in a moment looks like a server that stood still, and that is only noticed while waiting.
    let over = false;
    await Promise.all([
      nightOf(world, next, (counts) => counts['on-its-way'] + counts['needs-you'] >= due, `day ${String(n)}`).finally(() => (over = true)),
      (async () => {
        while (!over) {
          await new Promise((resolve) => setTimeout(resolve, 2500));
          if ((await books()).hold === 'away') await answer();
        }
      })(),
    ]);
    await match();
    await until(async () => ((await books()).lookingAgain === 0 ? true : undefined), 'what waited for its account');
    console.log(`NIGHT ${next.slice(0, 10)} ${JSON.stringify((await books()).counts)}`);
  }

  const { id } = await books();
  const { lines } = ok(await owner.send<{ lines: { line: string; account: string | null; taxCode: string | null }[] }>('GET', `/api/v1/books/company/${id}/lines`));
  const { datev } = readSettings(SETTINGS);
  const agreed = agreement(datev!, lines.flatMap((one) => (one.account === null ? [] : [pairOf(one.account, one.taxCode)])));
  ok(await owner.send('PUT', '/api/v1/add-ons/accounting-datev/settings', { values: { agreed_accounts: agreed } }));
  ok(await owner.send('POST', `/api/v1/books/company/${id}/files`, { month: '2027-06', anyway: true }));
  mkdirSync(DIR, { recursive: true });
  const { files } = ok(await owner.send<{ files: { id: string; name: string; entries: number; lines: number; notes: unknown[] }[] }>('GET', `/api/v1/books/company/${id}/files`));
  for (const one of files) {
    const bytes = await owner.bytes(`/api/v1/books/files/${one.id}`);
    writeFileSync(join(DIR, one.name), bytes);
    const back = read(bytes);
    if (one.name.includes('Tageseinnahmen')) {
      for (const on of new Set(back.rows.map((row) => row.day))) {
        const rest = balances([{ ...back, rows: back.rows.filter((row) => row.day === on) }])[SETTINGS.day_account];
        if (rest !== 0) throw new Error(`the day ${on} leaves ${String(rest)} on its account`);
      }
    }
    console.log(`FILE ${one.name} entries ${String(one.entries)} lines ${String(one.lines)} notes ${JSON.stringify(one.notes)} keys ${JSON.stringify([...new Set(back.rows.map((row) => row.key))])} sums ${JSON.stringify(balances([back]))}`);
  }
  const open = ok(await owner.send<{ entries: { number: string; code: string; part: string }[] }>('GET', `/api/v1/books/company/${id}/entries?list=needs-you`)).entries;
  console.log(`NOT IN THEM ${JSON.stringify(open.map((one) => [one.number, one.code, one.part]))}`);
} finally {
  await world.close();
}
