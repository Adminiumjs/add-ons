/**
 * STATEMENTS AND PAYOUTS, MONTH AFTER MONTH, inside a real Adminium: what a
 * payout paid is taken off one statement and never off the next, a statement
 * has one currency, and a payee who sends an invoice of their own gets no
 * self-billed paper.
 *
 * The Adminium and its callers are the ones Offers' contract runs on; the app
 * here is a small school whose payments post their sales. `EARNINGS_BEFORE`
 * is a build of the release the update starts from; without it, this build
 * under an older number.
 */
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ENGINES, ok, openWorld, REPO, type Reply, type Row, type World } from '../../../offers/src/contract/harness.ts';
import { pack, packAddOn } from '../../../offers/src/contract/pack.ts';

const folder = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
const BEFORE = process.env['EARNINGS_BEFORE'] ?? folder('../..');

const pk = { ref: 'id', type: 'int', role: 'pk' };
const named = (name: string) => ({ 'en-US': name });
const APP = pack('school', '1.0.0', {
  'package.json': JSON.stringify({ name: '@adminiumjs/app-school', version: '1.0.0' }),
  'staff/index.html': '<!doctype html><html><body></body></html>',
  'manifest.json': JSON.stringify({
    kind: 'app',
    manifestVersion: 1,
    key: 'school',
    name: 'School',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.school.desc', fallback: 'Courses, and what is paid for them.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: '0.4.14', engines: ['postgres', 'mysql', 'sqlite'] },
    pages: [{ ref: 'school-payments', template: 'page-crud', title: { key: 'mft.school.payments', fallback: 'Payments' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'payments' } }],
    frontends: [{ side: 'staff', kind: 'spa' }],
    addOns: { requires: [{ key: 'earnings', range: '>=1.0.0', reason: named('Shares what a course earns.') }, { key: 'invoices', range: '>=1.0.0', reason: named('Prints the statements.') }] },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'courses', columns: [pk, { ref: 'title', type: 'text', maxLength: 80 }] },
        {
          ref: 'payments',
          columns: [pk, { ref: 'course_id', type: 'fk', references: 'courses' }, { ref: 'amount', type: 'decimal', scale: 2 }, { ref: 'vat', type: 'decimal', scale: 2, default: 0 }, { ref: 'currency', type: 'text', maxLength: 3, default: 'EUR' }, { ref: 'paid_on', type: 'date' }, { ref: 'label', type: 'text', maxLength: 80, nullable: true }],
          postings: [{ id: 'sale', into: { addOn: 'earnings', ledger: 'earnings', action: 'sale' }, post: { on: { create: true } }, map: { amount: 'amount', vat: 'vat', currency: 'currency', on: 'paid_on', what: 'course_id', label: 'label' } }],
        },
        // As an app credits a guide for a tour: it says no currency.
        {
          ref: 'departures',
          columns: [pk, { ref: 'guide_code', type: 'text', maxLength: 40 }, { ref: 'pay', type: 'decimal', scale: 2 }, { ref: 'day', type: 'date' }, { ref: 'title', type: 'text', maxLength: 80, nullable: true }],
          postings: [{ id: 'guide-pay', into: { addOn: 'earnings', ledger: 'earnings', action: 'credit' }, post: { on: { create: true } }, map: { code: 'guide_code', amount: 'pay', on: 'day', label: 'title' } }],
        },
        {
          ref: 'money_events',
          columns: [pk, { ref: 'payment_id', type: 'fk', references: 'payments' }, { ref: 'kind', type: 'enum', enum: ['refund', 'refund_undone'], default: 'refund' }, { ref: 'amount', type: 'decimal', scale: 2 }, { ref: 'at', type: 'date' }],
          postings: [{ id: 'event', into: { addOn: 'earnings', ledger: 'earnings', action: 'event' }, post: { on: { create: true } }, map: { kind: 'kind', amount: 'amount', at: 'at', payment: 'payment_id' } }],
        },
      ],
    },
  }),
});

const cents = (value: unknown): number => Math.round(Number(value) * 100);
const at = (month: number, day: number): number => Date.UTC(2026, month - 1, day, 9);

const sums = (statement: Row): number[] => [statement['total'], statement['paid'], statement['unpaid']].map(cents);
/** What somebody at the office does. */
function desk(at: () => { w: World; course: Row }) {
  const teacher = async (name: string, more: Row = {}): Promise<Row> => {
    const payee = await at().w.make('earnings_payees', { name, kind: 'instructor', tax_number: 'PT123456789', address: 'Rua Augusta 12\nLisboa', ...more });
    return payee;
  };
  const shares = (payee: Row, of: Row = at().course): Promise<Row> => at().w.make('earnings_rules', { payee_id: payee['id'], kind: 'sale', applies_table: 'school:courses', applies_row: String(of['id']), percent: 50, base: 'net' });
  const sale = (amount: string, paid_on: string, of: Row = at().course, currency: string | null = 'EUR'): Promise<Row> => at().w.make('school_payments', { course_id: of['id'], amount, currency, paid_on, label: 'Pronunciation Lab' });
  const files = (payee: Row, period_to: string, more: Row = {}): Promise<Reply<{ data: Row }>> => at().w.save('earnings_statements', { payee_id: payee['id'], period_to, ...more });
  const filed = async (payee: Row, period_to: string, more: Row = {}): Promise<Row> => at().w.row('earnings_statements', ok(await files(payee, period_to, more)).data['id']);
  const pays = (payee: Row, amount: string, paid_on: string, statement: Row | null, more: Row = {}): Promise<Reply<{ data: Row }>> => at().w.save('earnings_payouts', { payee_id: payee['id'], amount, paid_on, ...(statement === null ? {} : { statement_id: statement['id'] }), ...more });
  const owed = async (payee: Row): Promise<number> => cents((await at().w.row('earnings_payees', payee['id']))['owed']);
  return { teacher, shares, sale, files, filed, pays, owed };
}

describe.skipIf(REPO === '').each(ENGINES)('what people are owed, month after month, on %s', (engine) => {
  let w: World;
  let course: Row;
  const own = packAddOn(folder('../..'));
  const invoices = packAddOn(folder('../../../invoices'));

  beforeAll(async () => {
    w = await openWorld({ engine, file: 13, now: at(9, 30), app: APP, addOn: invoices, beside: [packAddOn(BEFORE, '1.0.1')] });
    course = await w.make('school_courses', { title: 'Pronunciation Lab' });
  });
  afterAll(async () => {
    await w?.close();
  });

  const { teacher, shares, sale, files, filed, pays, owed } = desk(() => ({ w, course }));

  it('a payout is taken off its own statement and not off the next, over an update too; an advance is', async () => {
    const kofi = await teacher('Kofi Mensah');
    await shares(kofi);
    await sale('200.00', '2026-09-12');
    const september = await filed(kofi, '2026-09-30');
    expect(sums(september)).toEqual([10_000, 0, 10_000]);
    ok(await pays(kofi, '100.00', '2026-09-30', september));
    expect(await owed(kofi)).toBe(0);
    await w.update(own);
    // What was issued before the update says what it said.
    expect(sums(await w.row('earnings_statements', september['id']))).toEqual([10_000, 10_000, 0]);
    await w.clock(at(10, 31));
    await sale('100.00', '2026-10-20');
    const october = await filed(kofi, '2026-10-31');
    expect(sums(october)).toEqual([5000, 0, 5000]);
    expect(await owed(kofi)).toBe(5000);
    ok(await pays(kofi, '50.00', '2026-10-31', october));
    // Nothing is left to file but the two payouts, each taken off already.
    expect((await files(kofi, '2026-10-31')).status).toBeGreaterThanOrEqual(400);
    // Ahead of November: on no statement, so the next one takes it off.
    ok(await pays(kofi, '20.00', '2026-10-31', null));
    await w.clock(at(11, 30));
    const late = await sale('80.00', '2026-11-05');
    const november = await filed(kofi, '2026-11-30');
    expect(sums(november)).toEqual([2000, 0, 2000]);
    ok(await pays(kofi, '20.00', '2026-11-30', november));
    expect(await owed(kofi)).toBe(0);
    // Given back after it was paid out: the next statement is lower by the share of it.
    await w.clock(at(12, 31));
    await w.make('school_money_events', { payment_id: late['id'], kind: 'refund', amount: '40.00', at: '2026-12-03' });
    await sale('100.00', '2026-12-10');
    expect(sums(await filed(kofi, '2026-12-31'))).toEqual([3000, 0, 3000]);
    expect(await owed(kofi)).toBe(3000);
  });

  it('a statement has one currency, and a payout fits its statement', async () => {
    const lab = await w.make('school_courses', { title: 'Meetings in English' });
    const ines = await teacher('Ines Rocha');
    const other = await teacher('Ruben Dias');
    await shares(ines, lab);
    await sale('200.00', '2026-12-12', lab);
    await sale('90.00', '2026-12-13', lab, 'USD');
    const euros = await filed(ines, '2026-12-31');
    expect([euros['currency'], ...sums(euros)]).toEqual(['EUR', 10_000, 0, 10_000]);
    // Only dollars are left: no statement in euros takes them.
    expect((await files(ines, '2026-12-31')).status).toBeGreaterThanOrEqual(400);
    const dollars = await filed(ines, '2026-12-31', { currency: 'USD' });
    expect([dollars['currency'], ...sums(dollars)]).toEqual(['USD', 4500, 0, 4500]);
    for (const wrong of [await pays(ines, '10.00', '2026-12-31', dollars), await pays(other, '10.00', '2026-12-31', euros)]) expect(wrong.status).toBeGreaterThanOrEqual(400);
    ok(await pays(ines, '45.00', '2026-12-31', dollars, { currency: 'USD' }));
    expect(sums(await w.row('earnings_statements', dollars['id']))).toEqual([4500, 4500, 0]);
  });

  it('prints the self-billed paper, and none for a payee who sends an invoice of their own', async () => {
    const print = (of: Row): Promise<Reply> => w.root.send('POST', '/api/v1/add-ons/earnings/documents/render', { kind: 'credit-note', table: 'statements', key: Number(of['id']), locale: 'en-US' });
    const lab = await w.make('school_courses', { title: 'Reading' });
    const [written, self] = [await teacher('Ada Blum'), await teacher('Studio Sol', { self_billed: false })];
    await shares(written, lab);
    await shares(self, lab);
    await sale('60.00', '2026-12-14', lab);
    const drawn = ok(await print(await filed(written, '2026-12-31')));
    const page = await w.root.text(String(drawn['printUrl']));
    expect(page).toContain('Ada Blum');
    expect(page).toContain('Self-billed');
    const none = await print(await filed(self, '2026-12-31'));
    expect(none.body['printUrl']).toBeUndefined();
  });

  it('hides e-mail, address and IBAN from its two roles, whose printed statement shows the address', async () => {
    const rui = await teacher('Rui Sousa', { email: 'rui@day-guests.dev', address: 'Travessa do Carmo 4', iban: 'PT50000201231234567890154' });
    await w.make('earnings_corrections', { payee_id: rui['id'], amount: '12.00', why: 'Bus fare' });
    const made = await filed(rui, '2026-12-31');
    for (const name of ['Earnings · finance', 'Earnings · viewer']) {
      const person = await w.hire(name);
      const read = async (table: string, id: unknown): Promise<Row> => ok(await person.send<{ data: Row }>('GET', `${w.at(table)}/${String(id)}`)).data;
      expect(await read('earnings_payees', rui['id'])).toMatchObject({ name: 'Rui Sousa', tax_number: 'PT123456789', email: null, address: null, iban: null, _masked: ['email', 'address', 'iban'] });
      expect(await read('earnings_statements', made['id'])).toMatchObject({ payee_name: 'Rui Sousa', payee_tax_number: 'PT123456789', payee_address: null, _masked: ['payee_address'] });
      const drawn = ok(await person.send<{ printUrl: string }>('POST', '/api/v1/add-ons/earnings/documents/render', { kind: 'credit-note', table: 'statements', key: Number(made['id']), locale: 'en-US' }));
      expect(await person.text(drawn.printUrl)).toContain('Travessa do Carmo 4');
      expect((await w.change('earnings_payees', rui['id'], { iban: 'PT50000201231234567890154' }, person)).status).toBe(name === 'Earnings · finance' ? 200 : 403);
    }
  });
});

describe.skipIf(REPO === '').each(ENGINES)('lines that name no currency, on %s', (engine) => {
  let w: World;
  let course: Row;
  const own = packAddOn(folder('../..'));
  const { teacher, shares, sale, files, filed, pays, owed } = desk(() => ({ w, course }));
  const guided = (code: string, pay: string, day: string): Promise<Row> => w.make('school_departures', { guide_code: code, pay, day, title: 'Old town' });

  beforeAll(async () => {
    w = await openWorld({ engine, file: 14, now: at(9, 30), currency: null, app: APP, addOn: packAddOn(folder('../../../invoices')), beside: [packAddOn(BEFORE, '1.0.1')] });
    course = await w.make('school_courses', { title: 'Pronunciation Lab' });
  });
  afterAll(async () => {
    await w?.close();
  });

  it('are on the next statement, whether Adminium had a currency when they were written or not', async () => {
    const guide = await teacher('Joana Reis', { code: 'JOANA' });
    const ada = await teacher('Ada Blum');
    await shares(ada);
    await guided('JOANA', '60.00', '2026-09-10');
    await guided('JOANA', '15.00', '2026-10-10');
    // Had 40 ahead, before anybody set a currency.
    ok(await pays(ada, '40.00', '2026-09-20', null));
    await w.update(own);

    // Nobody has set one yet: everything as it was.
    const first = await filed(guide, '2026-09-30');
    expect([first['currency'] ?? null, ...sums(first)]).toEqual([null, 6000, 0, 6000]);
    ok(await pays(guide, '60.00', '2026-09-30', first));

    ok(await w.root.send('PATCH', `/api/v1/connections/${w.connection}`, { currency: 'EUR' }));
    await w.clock(at(10, 31));
    await guided('JOANA', '20.00', '2026-10-20');
    const second = await filed(guide, '2026-10-31');
    expect([second['currency'], ...sums(second)]).toEqual(['EUR', 3500, 0, 3500]);
    ok(await pays(guide, '35.00', '2026-10-31', second));
    expect(await owed(guide)).toBe(0);

    // The advance from before is taken off, once.
    await sale('200.00', '2026-10-25');
    const october = await filed(ada, '2026-10-31');
    expect(sums(october)).toEqual([6000, 0, 6000]);
    ok(await pays(ada, '60.00', '2026-10-31', october));
    expect(await owed(ada)).toBe(0);
    expect((await files(ada, '2026-10-31')).status).toBe(409);
  });

  it('are refused beside two currencies where a statement says neither, and a correction without one is counted', async () => {
    ok(await w.root.send('PATCH', `/api/v1/connections/${w.connection}`, { currency: null }));
    const lab = await w.make('school_courses', { title: 'Meetings in English' });
    const ines = await teacher('Ines Rocha');
    await shares(ines, lab);
    await sale('200.00', '2026-10-26', lab);
    await w.make('earnings_corrections', { payee_id: ines['id'], amount: '5.00', why: 'Bus fare' });
    await sale('90.00', '2026-10-27', lab, 'USD');
    const neither = await files(ines, '2026-10-31');
    expect([neither.status, neither.details['reason']]).toEqual([409, 'not-valid']);
    const euros = await filed(ines, '2026-10-31', { currency: 'EUR' });
    expect(sums(euros)).toEqual([10_500, 0, 10_500]);
    // Paid without naming a currency: in the statement's.
    ok(await pays(ines, '105.00', '2026-10-31', euros));
    const line = (await w.rows('earnings_lines')).find((one) => one['payee_id'] === ines['id'] && one['kind'] === 'payout')!;
    expect(line['currency']).toBe('EUR');
  });
});

/** A build that took a payout off twice: 1.0.70 and before. */
describe.skipIf(REPO === '' || process.env['EARNINGS_BEFORE'] === undefined).each(ENGINES)('a statement that came out too low before the update, on %s', (engine) => {
  let w: World;
  let course: Row;
  const { teacher, shares, sale, filed, pays, owed } = desk(() => ({ w, course }));
  beforeAll(async () => {
    w = await openWorld({ engine, file: 15, now: at(10, 31), app: APP, addOn: packAddOn(folder('../../../invoices')), beside: [packAddOn(BEFORE, '1.0.1')] });
    course = await w.make('school_courses', { title: 'Pronunciation Lab' });
  });
  afterAll(async () => {
    await w?.close();
  });

  it('is right again once an administrator asks for it, and the rest is paid there', async () => {
    const kofi = await teacher('Kofi Mensah');
    await shares(kofi);
    await sale('200.00', '2026-09-05');
    const september = await filed(kofi, '2026-09-30');
    ok(await pays(kofi, '100.00', '2026-10-01', september));
    await sale('300.00', '2026-10-05');
    const october = await filed(kofi, '2026-10-31');
    // 150 was earned; September's 100 came off a second time.
    expect(sums(october)).toEqual([5000, 0, 5000]);
    ok(await pays(kofi, '50.00', '2026-10-31', october));
    await w.update(packAddOn(folder('../..')));
    expect(await owed(kofi)).toBe(10_000);

    for (const role of ['Earnings · finance', 'Earnings · viewer']) expect((await w.change('earnings_statements', october['id'], { undo_double: true }, await w.hire(role))).status).toBe(403);
    ok(await w.change('earnings_statements', october['id'], { undo_double: true }));
    expect(sums(await w.row('earnings_statements', october['id']))).toEqual([15_000, 5000, 10_000]);
    ok(await pays(kofi, '100.00', '2026-10-31', october));
    expect(await owed(kofi)).toBe(0);
    // Asked of one with nothing to undo, it says so and changes nothing.
    expect((await w.change('earnings_statements', september['id'], { undo_double: true })).status).toBe(409);
    expect(sums(await w.row('earnings_statements', september['id']))).toEqual([10_000, 10_000, 0]);
    await w.clock(at(11, 30));
    await sale('300.00', '2026-11-05');
    expect(sums(await filed(kofi, '2026-11-30'))).toEqual([15_000, 0, 15_000]);
  });
});
