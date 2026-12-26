/** Who issues a card or a voucher, at the foot of its print and of its mail: nothing until it is typed, filled once by an app, and never over the owner's words. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ENGINES, ok, openWorld, REPO, until, type Caller, type Reply, type Row, type World } from './harness.ts';
import { shopBundle } from './shop.ts';

const ADDRESS = 'Kai 7\n20457 Hamburg';
const [WORD, TAX] = ['USt-IdNr.', 'DE123456789'];

describe.skipIf(REPO === '').each(ENGINES)('the foot on %s', (engine) => {
  let w: World;
  let manager: Caller;
  let desk: Caller;
  let id: unknown;
  let sent = 0;
  beforeAll(async () => {
    w = await openWorld({ engine, file: 11, now: Date.UTC(2026, 11, 1, 9), app: shopBundle(true) });
    manager = await w.hire('Offers manager');
    desk = await w.hire('Offers desk');
    id = (await w.rows('offers_settings'))[0]!['id'];
  });
  afterAll(async () => {
    const failed = await w?.why();
    await w?.close();
    expect(failed).toBe('[]');
  });

  const settings = (): Promise<Row> => w.row('offers_settings', id);
  /** What an app does with a business it knows: its words, only while the row is as it saw it, empty. */
  const suggest = (app: string, address_lines: string, caller: Caller = manager): Promise<Reply<{ data: Row }>> =>
    caller.send('PATCH', `${w.at('offers_settings')}/${String(id)}`, { values: { address_lines, tax_name: WORD, tax_number: TAX, foot_from: app }, seen: { address_lines: null, tax_name: null, tax_number: null, foot_from: null } });
  const printed = async (kind: string, table: string, key: unknown, values: Row): Promise<string> => {
    const { printUrl } = ok(await manager.send<{ printUrl: string }>('POST', '/api/v1/add-ons/offers/documents/render', { kind, table, key: String(key), locale: 'de-DE', values }));
    return manager.text(printUrl);
  };
  const voucher = (language: string): Promise<Row> => {
    sent += 1;
    return w.make('offers_vouchers', { worth: 'amount', value: '5.00', public_name: '5.00 off', holder_email: `foot.${String(sent)}@day-guests.dev`, holder_name: 'Ann', language });
  };
  const mailOf = (row: Row) => until(async () => (await w.mails()).find((one) => one.to.some((to) => to.includes(String(row['holder_email'])))), 'the mail');
  /** The last lines of a mail as text, below the rule. */
  const footOf = (text: string): string[] => text.replace(/[\u2066-\u2069\u200e\u200f]/g, '').trimEnd().split('\n').slice(-4).map((line) => line.trim());

  it('nothing typed: the print and the mail are as they were', async () => {
    await w.set('offers_settings', id, { from_name: 'Harbour Tours' });
    const row = await voucher('en-US');
    expect(await printed('voucher', 'vouchers', row['id'], {})).not.toContain('issuer');
    const mail = await mailOf(row);
    expect(footOf(mail.text).at(-1)).toBe('Harbour Tours');
    expect(mail.html).not.toContain('practice.');
    expect(mail.html).toMatch(/>Harbour Tours<\/p>/);
  });

  it('an app fills it once; a second one, and the same one again, change nothing', async () => {
    ok(await suggest('tours', ADDRESS));
    expect(await settings()).toMatchObject({ address_lines: ADDRESS, tax_number: TAX, foot_from: 'tours' });
    // Whoever prints reads it, to send it along; whoever only prints does not write it.
    expect((await w.rows('offers_settings', desk))[0]).toMatchObject({ from_name: 'Harbour Tours', address_lines: ADDRESS, tax_number: TAX });
    expect((await suggest('counter', 'Elsewhere 1', desk)).status).toBe(403);
    for (const app of ['tours', 'counter']) {
      const again = await suggest(app, 'Elsewhere 1');
      expect([again.status, again.code]).toEqual([409, 'ROW_CHANGED']);
    }
    expect(await settings()).toMatchObject({ address_lines: ADDRESS, foot_from: 'tours' });
  });

  it('it stands at the foot of a voucher and a card, on a page and on a strip, and of the mail in each language', async () => {
    const row = await voucher('de-DE');
    const card = await w.make('offers_gift_cards', { kind: 'card', recipient_name: 'Maya', language: 'de-DE' });
    await w.make('offers_card_actions', { card_id: card['id'], action: 'issue', amount: '50.00', reason: 'Sold at the counter', paid_by: 'cash' });
    const values = { issuer: 'Harbour Tours', address: ADDRESS, taxName: WORD, taxNumber: TAX };
    for (const [kind, table, of] of [['voucher', 'vouchers', row], ['voucher-strip', 'vouchers', row], ['gift-card', 'gift_cards', card], ['gift-card-strip', 'gift_cards', card]] as const) {
      const page = await printed(kind, table, of['id'], { ...values, ...(table === 'gift_cards' ? { first: '1' } : {}) });
      expect(page, kind).toContain('<div class="issuer"><div dir="auto">Harbour Tours</div><div dir="auto">Kai 7</div><div dir="auto">20457 Hamburg</div><div dir="auto">USt-IdNr. <bdi dir="ltr">DE123456789</bdi></div></div>');
    }
    for (const one of [row, await voucher('ar-EG'), await voucher('en-US')]) expect(footOf((await mailOf(one)).text), String(one['language'])).toEqual(['Harbour Tours', 'Kai 7', '20457 Hamburg', `${WORD} ${TAX}`]);
  });

  it("the owner's words stand, and so does an empty field once it was theirs", async () => {
    ok(await w.change('offers_settings', id, { address_lines: 'Am Markt 1\n28195 Bremen' }, manager));
    expect((await suggest('tours', ADDRESS)).status).toBe(409);
    expect(await settings()).toMatchObject({ address_lines: 'Am Markt 1\n28195 Bremen' });
    // An Arabic mail: the number behind its word in its own order, in the page and in the text.
    ok(await w.change('offers_settings', id, { address_lines: 'القاهرة', tax_name: 'الرقم الضريبي', tax_number: '123-456-789' }, manager));
    const arabic = await mailOf(await voucher('ar-EG'));
    expect(arabic.text).toContain('الرقم الضريبي \u2066123-456-789\u2069');
    expect(arabic.html).toMatch(/الرقم الضريبي \u2066(?:<span dir="ltr">)?123-456-789(?:<\/span>)?\u2069/);
    ok(await w.change('offers_settings', id, { address_lines: null, tax_name: null, tax_number: null }, manager));
    const bare = await mailOf(await voucher('ar-EG'));
    expect(bare.text.trimEnd().split('\n').at(-1)).toBe('Harbour Tours');
    expect((await suggest('tours', ADDRESS)).status).toBe(409);
    const mail = await mailOf(await voucher('en-US'));
    expect(footOf(mail.text).at(-1)).toBe('Harbour Tours');
  });
});
