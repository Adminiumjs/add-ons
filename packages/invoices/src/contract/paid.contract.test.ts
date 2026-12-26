/**
 * WHAT AN INVOICE SAYS AS IT IS PAID, inside a real Adminium: the foot asks
 * for what is open and for nothing more, and a file already drawn stays the
 * file it was, over a payment and over the add-on's own update.
 *
 * The Adminium and its callers are the ones Offers' contract runs on; the app
 * here is a small one that keeps bookings and draws its invoices from them.
 * `INVOICES_BEFORE` is a build of the add-on from before this foot.
 */
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ENGINES, ok, openWorld, REPO, type Row, type World } from '../../../offers/src/contract/harness.ts';
import { pack, packAddOn } from '../../../offers/src/contract/pack.ts';

const OWN = fileURLToPath(new URL('../..', import.meta.url));
const BEFORE = process.env['INVOICES_BEFORE'] ?? '';

const pk = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength = 80) => ({ ref, type: 'text', maxLength, nullable: true });
const money = (ref: string, more: Record<string, unknown> = {}) => ({ ref, type: 'money', scale: 'currency', ...more });
const named = (name: string) => ({ 'en-US': name });
const column = (name: string) => ({ column: name });
const lines = (table: string) => ({ collection: { table, via: 'booking_id', orderBy: 'id', columns: { desc: 'label', qty: 'qty', rate: 'price', amount: 'amount' } } });

const APP = pack('studio', '1.0.0', {
  'package.json': JSON.stringify({ name: '@adminiumjs/app-studio', version: '1.0.0' }),
  'staff/index.html': '<!doctype html><html><body></body></html>',
  'manifest.json': JSON.stringify({
    kind: 'app',
    manifestVersion: 1,
    key: 'studio',
    name: 'Studio',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.studio.desc', fallback: 'Bookings, and an invoice for each.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: '0.4.0', engines: ['postgres', 'mysql', 'sqlite'] },
    pages: [{ ref: 'studio-bookings', template: 'page-crud', title: { key: 'mft.studio.bookings', fallback: 'Bookings' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'bookings' } }],
    frontends: [{ side: 'staff', kind: 'spa' }],
    addOns: { requires: [{ key: 'invoices', range: '>=1.0.0', reason: named('Draws the invoices.') }] },
    documents: [
      { kind: 'invoice', addOn: 'invoices', table: 'bookings', name: named('Invoice'), mapping: { number: column('number'), issuedAt: column('issued_on'), customerName: column('buyer'), items: lines('booking_lines'), total: column('total'), paid: column('paid'), balance: column('balance'), status: column('status'), payments: { collection: { table: 'payments', via: 'booking_id', orderBy: 'id', columns: { paidOn: 'paid_on', method: 'method', amount: 'amount' }, unless: 'voided' } } } },
      { kind: 'credit-note', addOn: 'invoices', table: 'bookings', name: named('Credit note'), mapping: { number: column('number'), issuedAt: column('issued_on'), customerName: column('buyer'), items: lines('booking_lines') } },
    ],
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'bookings',
          columns: [
            pk,
            text('number', 24),
            text('buyer'),
            { ref: 'issued_on', type: 'date', nullable: true },
            { ref: 'status', type: 'enum', enum: ['sent', 'void'], default: 'sent' },
            money('total', { nullable: true, rules: { rollup: { from: 'booking_lines', via: 'booking_id', sum: 'amount' } } }),
            money('paid', { nullable: true, rules: { rollup: { from: 'payments', via: 'booking_id', sum: 'amount', where: { column: 'voided', eq: false } } } }),
            money('balance', { nullable: true, rules: { formula: { sub: [{ coalesce: ['total', 0] }, { coalesce: ['paid', 0] }] } } }),
          ],
        },
        { ref: 'booking_lines', columns: [pk, { ref: 'booking_id', type: 'fk', references: 'bookings' }, text('label'), { ref: 'qty', type: 'int', default: 1 }, money('price', { default: 0 }), money('amount', { nullable: true, rules: { formula: { mul: ['price', 'qty'] } } })] },
        { ref: 'payments', columns: [pk, { ref: 'booking_id', type: 'fk', references: 'bookings' }, money('amount', { default: 0 }), { ref: 'method', type: 'enum', enum: ['card', 'bank-transfer', 'cash'], default: 'card' }, { ref: 'paid_on', type: 'date', nullable: true }, { ref: 'voided', type: 'bool', default: false }] },
      ],
    },
  }),
});

interface Drawn { id: string; contentUrl: string; printUrl: string; reused: boolean }

describe.skipIf(REPO === '').each(ENGINES)('the foot of an invoice on %s', (engine) => {
  let w: World;
  let made = 0;
  const own = packAddOn(OWN);
  beforeAll(async () => {
    w = await openWorld({ engine, file: 12, now: Date.UTC(2026, 11, 1, 9), app: APP, addOn: BEFORE === '' ? own : packAddOn(BEFORE, '1.0.1') });
    ok(await w.root.send('PUT', '/api/v1/add-ons/invoices/settings', { values: { business_name: 'Harbour Tours', payment_instructions: 'Pay by bank transfer to DE00 1234' } }));
  });
  afterAll(async () => {
    await w?.close();
  });

  const booking = async (price: string): Promise<Row> => {
    made += 1;
    return w.make('studio_bookings', { number: `R-${String(made).padStart(4, '0')}`, buyer: 'Ann Lee', issued_on: '2026-12-01' }, { booking_lines: [{ label: 'Harbour tour', qty: 1, price }] });
  };
  const pays = (of: Row, amount: string, method: string, paid_on: string): Promise<Row> => w.make('studio_payments', { booking_id: of['id'], amount, method, paid_on });
  const draw = async (of: Row, kind = 'invoice', locale = 'en-US'): Promise<Drawn & { page: string }> => {
    const drawn = ok(await w.root.send<Drawn>('POST', '/api/v1/apps/studio/documents/render', { kind, ref: 'bookings', pk: { id: Number(of['id']) }, locale }));
    return { ...drawn, page: (await w.root.text(drawn.printUrl)).replace(/[\u2066-\u2069]/g, '') };
  };
  const bytes = async (of: Drawn): Promise<string[]> => Promise.all([of.contentUrl, of.printUrl].map(async (url) => createHash('sha256').update(await w.root.text(url)).digest('hex')));

  it.skipIf(BEFORE === '')('a file drawn before the update is the same file after it, and is handed out while nothing of it changed', async () => {
    const paid = await booking('80.00');
    await pays(paid, '80.00', 'card', '2026-12-02');
    const old = await draw(paid);
    expect(old.page).toContain('How to pay');
    const kept = await bytes(old);
    await w.update(own);
    expect(await bytes(old)).toEqual(kept);
    const again = await draw(paid);
    expect([again.reused, again.id]).toEqual([true, old.id]);
  });

  it('open it asks for all of it, in part for the rest, and paid it says when and how; each drawn file stays as it was', async () => {
    const of = await booking('80.00');
    const open = await draw(of);
    expect(open.page).toContain('How to pay');
    expect(open.page).toContain('Pay by bank transfer to DE00 1234');
    expect(open.page).not.toContain('Still to pay');
    await pays(of, '30.00', 'card', '2026-12-02');
    const part = await draw(of);
    expect(part.reused).toBe(false);
    expect(part.page).toMatch(/How to pay[^]*Still to pay: €50\.00[^]*Pay by bank transfer/);
    const kept = [await bytes(open), await bytes(part)];
    await pays(of, '50.00', 'bank-transfer', '2026-12-05');
    const paid = await draw(of);
    expect(paid.page).not.toMatch(/How to pay|Still to pay|Pay by bank transfer to/);
    expect(paid.page).toMatch(/Paid on Dec 5, 2026[^]*Card · Bank transfer/);
    // The same invoice each time: its number is its own from the first file on.
    const numberOf = (page: string): string | undefined => /<title>([^<]+)<\/title>/.exec(page)?.[1];
    expect(numberOf(open.page)).toMatch(/^Invoice .*\d$/);
    expect([numberOf(part.page), numberOf(paid.page)]).toEqual([numberOf(open.page), numberOf(open.page)]);
    expect([await bytes(open), await bytes(part)]).toEqual(kept);
    // Unchanged since: the same file, not a new one.
    expect((await draw(of)).id).toBe(paid.id);
    const german = await draw(of, 'invoice', 'de-DE');
    expect(german.page).not.toContain('So bezahlen Sie');
    expect(german.page).toMatch(/Karte · Überweisung/);
  });

  it('a payment taken back opens it again; a cancelled one, a sum of 0.00 and a credit note ask for nothing', async () => {
    const back = await booking('40.00');
    const payment = await pays(back, '40.00', 'cash', '2026-12-03');
    expect((await draw(back)).page).toMatch(/Paid on Dec 3, 2026[^]*Cash/);
    await w.set('studio_payments', payment['id'], { voided: true });
    const open = await draw(back);
    expect(open.page).toContain('How to pay');
    expect(open.page).not.toContain('Paid on');
    await w.set('studio_bookings', back['id'], { status: 'void' });
    expect((await draw(back)).page).not.toContain('How to pay');
    const nothing = await draw(await booking('0.00'));
    expect(nothing.page).not.toMatch(/How to pay|Paid on/);
    const credit = await draw(await booking('25.00'), 'credit-note');
    expect(credit.page).not.toMatch(/How to pay|Pay by bank transfer to/);
  });
});
