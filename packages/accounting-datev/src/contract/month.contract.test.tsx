/**
 * FOUR DAYS OF A CAFE THAT ALSO WRITES INVOICES, from the adviser's answers to
 * the files, on every database there is. The sums were worked out by hand from
 * the orders below; the files are read back by the published format alone.
 */
import type { Entry } from '@adminium/add-on-books-console/parts';
import { ENGINES, nightOf, ok, openWorld, sell, shop, stateOf, till, until, type Engine, type World } from '@adminium/add-on-books-console/contract';
import { dialog, text, visit, wentTo } from '@adminium/add-on-books-console/contract/visit';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { DATEV } from '../screens/service.ts';
import { balances, read, type Read } from './read.ts';
import { biller, built, invoices } from './shops.ts';

const LONG = { timeout: 30_000 };
/** As somebody would write it who wants a sheet to run it, with a line break and signs no file of this kind can hold. */
const CUSTOMER = '=cmd|\' /C calc\'!A0;"Müller"\r\n;99,99';

describe.each(ENGINES)('a month for DATEV on %s', (engine: Engine) => {
  let world: World;
  /** Somebody with only the role that keeps the books. */
  let keeper: World['owner'];
  const press = (name: string | RegExp): void => void fireEvent.click(screen.getByRole('button', { name }));
  const fill = (label: string, value: string): void => void fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const company = async (): Promise<string> => (await stateOf(world.owner)).company!.id;
  const listed = async (list: string): Promise<Entry[]> => ok(await world.owner.send<{ entries: Entry[] }>('GET', `/api/v1/books/company/${await company()}/entries?list=${list}`)).entries;
  interface Made { id: string; name: string; kinds: string[]; entries: number; lines: number; sums: { currency: string; total: number }[]; notes: { code: string; ref: string | null }[]; handedAt: number | null }
  const made = async (): Promise<Made[]> => ok(await world.owner.send<{ files: Made[] }>('GET', `/api/v1/books/company/${await company()}/files`)).files;
  const fetched = async (kind: string): Promise<{ file: Made; read: Read; bytes: Uint8Array }> => {
    const file = (await made()).find((one) => one.kinds.includes(kind))!;
    const bytes = await world.owner.bytes(`/api/v1/books/files/${file.id}`);
    return { file, bytes, read: read(bytes) };
  };
  const night = async (at: string, settled: Parameters<typeof nightOf>[2], what: string): Promise<void> => {
    vi.setSystemTime(Date.parse(`${at}Z`));
    await world.clock(Date.parse(`${at}Z`));
    // Asked again whenever the app has a rate it did not have before.
    const { id, questions } = (await stateOf(world.owner)).company!;
    for (const one of questions) if (one.question.startsWith('one-rate:') && one.question.includes('practice-till') && one.answer !== 'yes') ok(await world.owner.send('PUT', `/api/v1/books/company/${id}/answers/${encodeURIComponent(one.question)}`, { answer: 'yes', about: one.about }));
    await nightOf(world, at, settled, what);
  };
  const order = (values: Record<string, unknown>): Promise<number> => world.make('practice_till_orders', { rate: '19', ...values });
  const pay = (order_id: number, amount: string, paid_at: string, method = 'cash'): Promise<number> => world.make('practice_till_order_payments', { order_id, amount, method, paid_at });
  const back = (payment_id: number, amount: string, made_at: string, method = 'cash'): Promise<number> => world.make('practice_till_order_refunds', { payment_id, amount, method, made_at });
  const bill = async (number: string, issued_on: string, lines: [net: string, tax: string, rate: string][], more: Record<string, unknown> = {}): Promise<number> => {
    const sum = (at: 0 | 1): number => lines.reduce((total, line) => total + Math.round(Number(line[at]) * 100), 0);
    const [net, tax] = [sum(0), sum(1)];
    const key = await world.make('practice_biller_bills', { number, status: 'draft', issued_on, due_on: '2027-07-12', currency: 'EUR', client_id: client, net: (net / 100).toFixed(2), tax: (tax / 100).toFixed(2), total: ((net + tax) / 100).toFixed(2), ...more });
    for (const [n, t, tax_rate] of lines) await world.make('practice_biller_bill_lines', { document_id: key, net: n, tax: t, tax_rate });
    await world.change('practice_biller_bills', key, { status: 'sent' });
    return key;
  };
  let client: number;
  /** What the days need later on. */
  const kept: Record<string, number> = {};

  beforeAll(async () => {
    const now = Date.parse('2027-06-27T06:00:00Z');
    vi.useFakeTimers({ now, toFake: ['Date'] });
    world = await openWorld({ now, engine, first: [invoices()], apps: [till(), shop(), biller()], addOns: [built()] });
    keeper = await world.hire('Ben Keeper', ['Bookkeeper']);
    client = await world.make('practice_biller_clients', { company: CUSTOMER.replace(/\s/g, ' '), address: 'Hafenstr. 1', tax_number: 'DE123456789' });
    kept['D-0'] = await order({ number: 'D-0', status: 'open', paid: '50.00' });
    await pay(kept['D-0'], '50.00', '2027-06-26T15:00:00Z');
  });
  afterAll(async () => {
    vi.useRealTimers();
    await world?.close();
  });

  it('asks what the adviser said before anything else, and keeps it', async () => {
    visit(world.owner, DATEV, 'start', 'company');
    await screen.findByLabelText('Adviser number', {}, LONG);
    fill('Adviser number', '29098');
    fill('Client number', '55003');
    fill('Business year starts in', '1');
    fill('Digits of an account', '4');
    fireEvent.click(screen.getByRole('radio', { name: 'SKR 03' }));
    press('Save');
    await waitFor(() => expect(wentTo()).toBe('accounting-datev-start/company'), LONG);
    const writer = (await stateOf(world.owner)).files.find((one) => one.key === DATEV.key);
    expect(writer).toMatchObject({ key: 'accounting-datev', company: { id: '29098/55003' }, problems: [], customer: [] });
  });
  it('opens the books by the two numbers, with nothing of the customers to agree to', async () => {
    visit(world.owner, DATEV, 'start', 'company');
    fireEvent.change(await screen.findByLabelText('Type its number, so nothing lands in the wrong books', {}, LONG), { target: { value: '29098/55003' } });
    expect(screen.queryAllByRole('checkbox')).toEqual([]);
    fireEvent.change(screen.getByLabelText('Start day'), { target: { value: '2027-06-27' } });
    press('Yes, this is my company');
    await waitFor(async () => expect((await stateOf(world.owner)).company).toMatchObject({ byFile: true, startDay: '2027-06-27' }), LONG);
  });
  it('switches the till and the invoices on', async () => {
    visit(world.owner, DATEV, 'switches');
    fireEvent.click(within(await screen.findByRole('radiogroup', { name: 'Takings of Point of Sale' }, LONG)).getByRole('radio', { name: 'By itself' }));
    fireEvent.click(dialog().getByRole('radio', { name: 'Yes, one rate for everything' }));
    fireEvent.click(dialog().getByRole('button', { name: 'Save' }));
    const gear = async (word: string): Promise<string | undefined> => (await stateOf(world.owner)).company!.rules.find((one) => one.words.app === word || one.words.key === word)?.gear;
    await waitFor(async () => expect(await gear('Point of Sale')).toBe('self'), LONG);
    const { rules } = (await stateOf(world.owner)).company!;
    ok(await world.owner.send('PUT', `/api/v1/books/company/${await company()}/switches/${encodeURIComponent(rules.find((one) => one.words.key === 'invoices')!.rule)}`, { gear: 'self' }));
    // What was open before is written down as it stands now: D-0 has no price yet, so its 50.00 carries no tax.
    await until(async () => ((await stateOf(world.owner)).company!.counts['left-out'] === 1 ? true : undefined), 'what was open before');
  });
  it('trades for four days', async () => {
    const [one, two, three, four] = ['2027-06-27', '2027-06-28', '2027-06-29', '2027-06-30'];
    // A day with each rate, a gift card sold, a tip, and an order paid ahead before the books began.
    kept['T-1'] = await order({ number: 'T-1', status: 'paid', net: '100.00', tax: '19.00', total: '119.00', paid: '119.00', closed_at: `${one}T09:00:00Z` });
    kept['T-1 paid'] = await pay(kept['T-1'], '119.00', `${one}T09:00:00Z`);
    // Rounded item by item, as a till does: 7 % out of 21.40 is 1.40.
    await sell(world, 'till', 'T-2', `${one}T10:00:00Z`, { net: '20.01', tax: '1.39', total: '21.40', rate: '7', way: 'card' });
    await sell(world, 'till', 'T-3', `${one}T11:00:00Z`, { net: '10.00', tax: '0.00', total: '10.00', rate: '0' });
    await sell(world, 'till', 'T-4', `${one}T12:00:00Z`, { net: '0.00', tax: '0.00', total: '50.00', cards: '50.00', rate: '19', way: 'card' });
    await sell(world, 'till', 'T-5', `${one}T13:00:00Z`, { net: '10.00', tax: '1.90', total: '11.90', tip: '2.00', rate: '19', way: 'card' });
    await pay(kept['D-0']!, '69.00', `${one}T14:00:00Z`);
    await world.change('practice_till_orders', kept['D-0']!, { status: 'paid', net: '100.00', tax: '19.00', total: '119.00', paid: '119.00', closed_at: `${one}T14:00:00Z` });
    await night('2027-06-28T03:30:00', (counts) => counts['needs-you'] === 1, 'the first day, which has no accounts yet');
    // A gift card used, a deposit, and a sale that will be undone.
    const six = await order({ number: 'T-6', status: 'paid', net: '84.03', tax: '15.97', total: '100.00', paid: '100.00', closed_at: `${two}T09:00:00Z` });
    await pay(six, '30.00', `${two}T09:00:00Z`, 'gift_card');
    await pay(six, '70.00', `${two}T09:00:00Z`);
    kept['D-1'] = await order({ number: 'D-1', status: 'open', paid: '40.00' });
    await pay(kept['D-1'], '40.00', `${two}T10:00:00Z`, 'card');
    kept['V-1'] = await order({ number: 'V-1', status: 'paid', net: '20.00', tax: '3.80', total: '23.80', paid: '23.80', closed_at: `${two}T11:00:00Z` });
    kept['V-1 paid'] = await pay(kept['V-1'], '23.80', `${two}T11:00:00Z`, 'card');
    kept['R-1'] = await bill('R-1', two!, [['1000.00', '190.00', '19']]);
    kept['R-2'] = await bill('R-2', two!, [['100.00', '19.00', '19'], ['50.00', '3.50', '7']]);
    await night('2027-06-29T03:30:00', (counts) => counts['needs-you'] >= 4, 'the second day');
    await back(kept['V-1 paid'], '23.80', `${three}T08:00:00Z`, 'card');
    await world.change('practice_till_orders', kept['V-1'], { status: 'void' });
    await pay(kept['D-1'], '79.00', `${three}T10:00:00Z`);
    await world.change('practice_till_orders', kept['D-1'], { status: 'paid', net: '100.00', tax: '19.00', total: '119.00', paid: '119.00', closed_at: `${three}T10:00:00Z` });
    await bill('R-3', three!, [['500.00', '0.00', '0']], { tax_note: 'Reverse charge' });
    await night('2027-06-30T03:30:00', (counts) => counts['needs-you'] >= 6, 'the third day');
    // A day on which money only went back.
    await back(kept['T-1 paid'], '11.90', `${four}T09:00:00Z`);
    await bill('RÄ 4;=1+1"', four!, [['10.00', '1.90', '19']]);
    await bill('R-5', four!, [['10.00', '1.90', '19']], { currency: 'USD' });
    await world.make('practice_biller_bill_payments', { document_id: kept['R-1'], amount: '1190.00', method: 'bank-transfer', paid_on: four });
    await world.make('practice_biller_bill_credits', { document_id: kept['R-2'], number: 'C-1', issued_on: four, amount: '17.25' });
    await night('2027-07-01T03:30:00', (counts) => counts['needs-you'] >= 9, 'the last day');
  });
  it('fills in the usual accounts, takes the one for tips as it is typed, and refuses a wrong one', async () => {
    visit(world.owner, DATEV, 'matching');
    fireEvent.click(await screen.findByRole('button', { name: 'Fill in the usual accounts' }, LONG));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Fill in the usual accounts' })).toBeNull(), LONG);
    const type = (label: string, value: string): void => {
      const field = screen.getByLabelText<HTMLInputElement>(label);
      fireEvent.change(field, { target: { value } });
      fireEvent.blur(field);
    };
    type('Account for Tips', '8400');
    expect(text()).toContain('Account 8400 takes tax out of every amount. Here there is none.');
    type('Account for Tips', '1755');
    type('Account for Sales at 0% · Point of Sale', '8290');
    // Lines nobody used have no account, and hold nothing up.
    await waitFor(() => expect(text()).toContain('13 of 17 matched'), LONG);
    expect(text()).toContain('Here the customer pays the tax.');
  });
  it('makes no file before the adviser’s yes', async () => {
    visit(world.owner, DATEV, 'files', '2027-06');
    await screen.findByText('First your adviser looks at the accounts', {}, LONG);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Make the files' }).disabled).toBe(true);
    // Pressed past the page, there is still none.
    expect((await world.owner.send('POST', `/api/v1/books/company/${await company()}/files`, { month: '2027-06', anyway: true })).status).toBeGreaterThanOrEqual(400);
    expect(await made()).toEqual([]);
    // Who keeps the books and may not manage add-ons is told that it is missing, and whose word it is.
    visit(keeper, DATEV, 'matching');
    await screen.findByText('Not said yet. Somebody who may manage add-ons ticks this.', {}, LONG);
    visit(world.owner, DATEV, 'matching');
    fireEvent.click(await screen.findByRole('checkbox', { name: /My adviser has looked at these accounts/ }, LONG));
    await waitFor(() => expect(screen.getByRole<HTMLInputElement>('checkbox').checked).toBe(true), LONG);
    await waitFor(async () => expect((await stateOf(keeper)).company!.agreed).toMatchObject({ holds: true, by: expect.any(String) }), LONG);
    visit(keeper, DATEV, 'matching');
    await screen.findByText(/^Said by .+ on July 1\.$/, {}, LONG);
    expect(screen.getByRole<HTMLInputElement>('checkbox').disabled).toBe(true);
  });
  it('makes three files, and names what cannot be in them', async () => {
    // What waited for an account is looked at again as soon as it has one, at the same hour.
    await until(async () => {
      const { counts, lookingAgain } = (await stateOf(world.owner)).company!;
      return counts['on-its-way'] === 10 && counts['needs-you'] === 1 && lookingAgain === 0 ? true : undefined;
    }, 'all that has its accounts');
    visit(world.owner, DATEV, 'files', '2027-06');
    await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Make the files' }).disabled).toBe(false), LONG);
    press('Make the files');
    await screen.findByRole('dialog', {}, LONG);
    fireEvent.click(dialog().getByRole('button', { name: 'Make them without these' }));
    await screen.findByRole('heading', { name: 'Your files are ready' }, LONG);
    expect((await made()).map((one) => [one.name, one.entries, one.sums]).sort()).toEqual([
      ['EXTF_Rechnungen_2027-06.csv', 4, [expect.objectContaining({ currency: 'EUR', total: 135_715 })]],
      ['EXTF_Tageseinnahmen_2027-06.csv', 4, [expect.anything()]],
      ['EXTF_Zahlungen_2027-06.csv', 1, [expect.anything()]],
    ]);
    // The one cent by which the till rounded another way; everything else comes out the same.
    expect((await made()).map((one) => [one.kinds[0], one.notes]).sort()).toEqual([['invoice', []], ['payment', []], ['takings', [{ code: 'cents-apart', ref: '1' }]]]);
    await waitFor(() => expect(text()).toContain('For these files we reckon €0.01 more tax in DATEV than in your apps.'), LONG);
    const open = await listed('needs-you');
    expect(open.map((one) => [one.number, one.code, one.part, one.ref])).toEqual(expect.arrayContaining([['R-3', 'no-match', 'account', 'practice-biller:reverse-charge'], ['R-5', 'not-in-file', 'only-euro', 'USD']]));
    visit(world.owner, DATEV, 'documents', 'entry', open.find((one) => one.number === 'R-5')!.id);
    await screen.findByText(/These files are in euros, and this is in USD/, {}, LONG);
    visit(world.owner, DATEV, 'documents', 'entry', open.find((one) => one.number === 'R-3')!.id);
    await screen.findByRole('button', { name: 'I did it by hand' }, LONG);
    expect(text()).toContain('Here the customer pays the tax.');
  });
  it('every day meets on the day’s account, and each account comes to what was worked out by hand', async () => {
    const takings = await fetched('takings');
    expect(takings.file.lines).toBe(takings.read.rows.length);
    for (const day of ['2706', '2806', '2906', '3006']) expect(balances([{ ...takings.read, rows: takings.read.rows.filter((one) => one.day === day) }])['1792'], day).toBe(0);
    // D-0 was paid ahead before the books began: that half of it is not here.
    expect(balances([takings.read])).toEqual({ 1000: 33_510, 1360: 12_530, 1710: 5000, 1755: -200, 1792: 0, 1796: -2000, 8290: -1000, 8300: -2140, 8400: -45_700 });
    const bills = await fetched('invoice');
    expect(balances([bills.read])).toEqual({ 10000: 135_715, 8300: -4815, 8400: -130_900 });
    const paid = await fetched('payment');
    expect(balances([paid.read])).toEqual({ 10000: -119_000, 1360: 119_000 });
    // The payment names its invoice, so that the two find each other.
    expect(paid.read.rows.map((one) => one.number)).toEqual(['R-1']);
    expect(bills.read.rows.map((one) => one.number)).toEqual(expect.arrayContaining(['R-1', 'R-2', 'C-1']));
  });
  it('holds nothing of a customer, no formula and no line break', async () => {
    for (const kind of ['takings', 'invoice', 'payment']) {
      const { read: file, bytes } = await fetched(kind);
      const all = new TextDecoder('windows-1252').decode(bytes);
      for (const part of ['cmd', 'calc', 'Müller', 'Hafenstr', 'DE123456789', '99,99']) expect(all, `${kind}: ${part}`).not.toContain(part);
      for (const row of file.rows) {
        expect(row.number).toMatch(/^[\w$&%*+\-/]{0,36}$/);
        for (const cell of row.cells) expect(cell).not.toMatch(/^[=+\-@\t\r]/);
      }
      expect(file.head.slice(0, 5)).toEqual(['EXTF', '700', '21', 'Buchungsstapel', '13']);
      expect(file.head.slice(10, 16)).toEqual(['29098', '55003', '20270101', '4', '20270627', '20270630']);
    }
  });
  it('is made once when it is asked for twice at the same moment, and the other is told to wait', async () => {
    const id = await company();
    const ask = (): Promise<{ status: number; body: unknown }> => world.owner.send('POST', `/api/v1/books/company/${id}/files`, { month: '2027-06', anyway: true });
    const both = await Promise.all([ask(), ask(), ask()]);
    for (const one of both) if (one.status !== 200) expect([one.status, JSON.stringify(one.body)]).toEqual([409, expect.stringContaining('"busy"')]);
    expect(both.some((one) => one.status === 200)).toBe(true);
    expect(await made()).toHaveLength(3);
  });
  it('stays as it is once the adviser has it', async () => {
    const before = await fetched('takings');
    visit(world.owner, DATEV, 'files', '2027-06');
    fireEvent.click(await screen.findByRole('button', { name: 'My adviser has them' }, LONG));
    fireEvent.click(dialog().getByRole('button', { name: 'Yes, they have them' }));
    await screen.findByRole('heading', { name: 'Your adviser has them' }, LONG);
    const after = await fetched('takings');
    expect(after.file.handedAt).not.toBeNull();
    expect(Buffer.from(after.bytes).equals(Buffer.from(before.bytes))).toBe(true);
  });
  it('refuses by its name a line that has an account all the same, and says that nothing else is left', async () => {
    ok(await world.owner.send('PUT', `/api/v1/books/company/${await company()}/lines`, { lines: [{ line: 'practice-biller:reverse-charge', account: '8290', taxCode: 'auto-0' }] }));
    await until(async () => ((await listed('on-its-way')).some((one) => one.number === 'R-3') ? true : undefined), 'the one that has an account now');
    expect((await stateOf(world.owner)).company!.agreed).toMatchObject({ holds: true });
    const answer = await world.owner.send('POST', `/api/v1/books/company/${await company()}/files`, { month: '2027-06', anyway: true });
    expect(answer.status).toBe(409);
    expect(JSON.stringify(answer.body)).toContain('open-problems');
    expect((await listed('needs-you')).map((one) => [one.number, one.code, one.part])).toContainEqual(['R-3', 'not-in-file', 'reverse-charge']);
  });
});
