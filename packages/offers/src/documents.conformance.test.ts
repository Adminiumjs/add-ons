/**
 * THE CONTRACT'S OWN CHECKS OVER WHAT OFFERS PRINTS, and what the shared
 * suite does not look at: what a first print says and what a later one says,
 * how a code is grouped, and that it reads left to right on an Arabic card.
 */
import { isDocumentError, type DocumentSubject, type RenderedDocument } from '@adminium/add-on-contracts';
import { describeDocumentRenderer } from '@adminium/add-on-contracts/testing';
import { describe, expect, it } from 'vitest';

import manifest from '../manifest.json' with { type: 'json' };
import provider from './documents.ts';
import { groupedCode } from './documents/render.ts';
import { PER_SHEET, placeAsked } from './documents/sheet.ts';

const NOW = { iso: '2026-10-01T10:00:00.000Z', timezone: 'Europe/Lisbon' };
// A QR code as Adminium hands one: its text, its modules, and a picture of it.
const side = 21;
const QR = { text: 'GC-7K2MW3HNQ4XP', modules: Array.from({ length: side }, (_, row) => Array.from({ length: side }, (_, column) => ((row * 3 + column) % 2 === 0 ? '1' : '0')).join('')), png: 'data:image/png;base64,iVBORw0KGgo=' };
const subject = (fields: Record<string, unknown>, more: Partial<DocumentSubject> = {}): DocumentSubject => ({ now: NOW, locale: 'en-US', currency: 'USD', business: { name: 'Daybreak Coffee', lines: [] }, entity: { connectionId: 'c1', table: 'offers_gift_cards', pk: { id: 1 }, label: 'Q4XP' }, number: null, fields, collections: {}, ...more });
// Money reaches a provider in the currency's smallest unit, a whole number.
const CARD = { code: 'GC-7K2MW3HNQ4XP', qr: QR, amount: 1900, useBy: '2027-08-03', printedAt: NOW.iso };
const VOUCHER = { code: 'AAAABBBB7K2M', qr: { ...QR, text: 'AAAABBBB7K2M' }, name: '10 classes', worth: 'pack', value: null, usesLeft: 6, usesTotal: 10, useBy: null, printedAt: NOW.iso };
const FOOT = ['issuer', 'address', 'taxName', 'taxNumber'];
/** A printed card of a batch, as a row of the sheet's list: still to be sold, or sold and good until a day. */
const ON_SHEET = (n: number, more: Record<string, unknown> = {}) => ({ code: `GC-7K2MW3HN${String(n).padStart(4, '0')}`, qr: { ...QR, text: `GC-7K2MW3HN${String(n).padStart(4, '0')}` }, amount: 2500, status: 'inactive', useBy: null, ...more });
const sheetOf = (count: number, more: Record<string, unknown> = {}): Partial<DocumentSubject> => ({ collections: { cards: Array.from({ length: count }, (_, at) => ON_SHEET(at + 1, more)) } });
const ONE = { ...ON_SHEET(7), status: 'active', useBy: '2027-08-03', balance: 1200, position: 4 };

describeDocumentRenderer(provider, {
  settings: {},
  subject: (kind) => (kind.id === 'gift-card-sheet' ? subject({}, sheetOf(3)) : kind.id === 'gift-card-sheet-one' ? subject(ONE) : subject(kind.id.startsWith('gift-card') ? CARD : VOUCHER)),
  // The name on a voucher; a card has no text of the place's own on it but its code. A sheet's every word is in its list.
  textSlot: (kind) => (kind.id === 'gift-card-sheet' ? undefined : kind.id.startsWith('gift-card') ? 'code' : 'name'),
});

const html = async (kind: string, fields: Record<string, unknown>, more: Partial<DocumentSubject> = {}, paper: 'a4' | 'a6' | 'receipt-80mm' = kind.endsWith('-strip') ? 'receipt-80mm' : kind.startsWith('gift-card-sheet') ? 'a4' : 'a6'): Promise<string> => {
  const out = await provider.render({ kind, subject: subject(fields, more), formats: ['html'], paper, settings: {} });
  if (isDocumentError(out)) throw new Error(`refused: ${out.code} ${out.detail ?? ''}`);
  return new TextDecoder().decode((out[0] as RenderedDocument).bytes);
};

describe('what Offers prints', () => {
  it('is six kinds, HTML only, each on its own paper, and the manifest declares the same six', () => {
    expect(provider.kinds().map((kind) => `${kind.id} ${kind.formats.join(',')} ${kind.paper.join(',')} ${kind.coverage}`)).toEqual([
      'gift-card html a6 all',
      'gift-card-strip html receipt-80mm all',
      'gift-card-sheet html a4 all',
      'gift-card-sheet-one html a4 all',
      'voucher html a6 all',
      'voucher-strip html receipt-80mm all',
    ]);
    const declared = manifest.documents as unknown as { kind: string; addOn: string; table: string; mapping: Record<string, { column: string }>; requestValues?: string[]; where?: unknown }[];
    expect(declared.map((one) => `${one.kind} ${one.addOn} ${one.table}`)).toEqual([
      'gift-card offers gift_cards',
      'gift-card-strip offers gift_cards',
      'gift-card-sheet offers card_batches',
      'gift-card-sheet-one offers gift_cards',
      'voucher offers vouchers',
      'voucher-strip offers vouchers',
    ]);
    for (const one of declared) {
      const slots = provider.describe(one.kind).slots;
      // Every slot the manifest fills is one the kind has; every slot it must have is filled, asked for, or Adminium's own.
      for (const id of Object.keys(one.mapping)) expect(slots.map((slot) => slot.id), `${one.kind}: ${id}`).toContain(id);
      for (const slot of slots.filter((candidate) => candidate.required)) expect(Object.keys(one.mapping), `${one.kind}: ${slot.id}`).toContain(slot.id);
      for (const asked of one.requestValues ?? []) expect(slots.map((slot) => slot.id)).toContain(asked);
    }
    // A credit has no code: no card is printed for one.
    expect(declared[0]).toMatchObject({ where: { column: 'kind', in: ['card'] }, requestValues: ['first', ...FOOT] });
    // Who issues it is handed over by whoever prints: on a page and on a strip, and nowhere on the small cards of a sheet.
    expect(Object.fromEntries(declared.map((one) => [one.kind, (one.requestValues ?? []).filter((id) => FOOT.includes(id)).length]))).toEqual({ 'gift-card': 4, 'gift-card-strip': 4, 'gift-card-sheet': 0, 'gift-card-sheet-one': 0, voucher: 4, 'voucher-strip': 4 });
    // The figure a card prints is what is on it, and the QR code is of the code as it is stored.
    expect(declared[0]!.mapping).toEqual({ code: { column: 'code' }, qr: { column: 'code' }, amount: { column: 'balance' }, useBy: { column: 'expires_on' } });
  });

  it('a first print shows the amount', async () => {
    const page = await html('gift-card', { ...CARD, first: '1' });
    expect(page).toContain('<div class="figure"><bdi>$19.00</bdi></div>');
    expect(page).not.toContain('Balance');
    // The amount comes in the currency's smallest unit: a currency with none is not divided.
    expect(await html('gift-card', { ...CARD, first: '1' }, { currency: 'JPY' })).toContain('<bdi>¥1,900</bdi>');
    // A currency the language data writes with no decimals and Adminium counts with two: 500000 is 5,000.00, not 500,000.
    expect(await html('gift-card', { ...CARD, amount: 500000, first: '1' }, { currency: 'RSD' })).toMatch(/5,000\.00/);
    expect(await html('gift-card', { ...CARD, amount: 19000, first: '1' }, { currency: 'KWD' })).toMatch(/19\.000/);
  });

  it('with no currency said, a figure is a plain number with two decimals, as the paper\'s language writes one', async () => {
    const card = { ...CARD, amount: 120050, first: '1' };
    expect(await html('gift-card', card, { currency: '' })).toContain('<div class="figure"><bdi>1,200.50</bdi></div>');
    expect(await html('gift-card', card, { currency: '', locale: 'de-DE' })).toContain('<div class="figure"><bdi>1.200,50</bdi></div>');
    // A voucher's value is kept as a plain figure, not in the smallest unit.
    expect(await html('voucher', { ...VOUCHER, worth: 'amount', value: '5.000' }, { currency: '', locale: 'de-DE' })).toContain('<bdi>5,00</bdi>');
  });

  it('a re-print shows the balance and the day', async () => {
    const page = await html('gift-card', CARD);
    expect(page).toContain('Balance $19.00 on Oct 1, 2026');
    // Any value of `first` but the one the issue sends is a re-print.
    expect(await html('gift-card', { ...CARD, first: 'yes' })).toContain('Balance $19.00 on Oct 1, 2026');
    // The day is the venue's: a card printed late in the evening in Lisbon is printed that day.
    expect(await html('gift-card', { ...CARD, printedAt: '2026-10-01T23:30:00.000Z' }, { now: { iso: '2026-10-01T23:30:00.000Z', timezone: 'Europe/Lisbon' } })).toContain('on Oct 2, 2026');
    expect(await html('gift-card', { ...CARD, printedAt: '2026-10-01T23:30:00.000Z' }, { now: { iso: '2026-10-01T23:30:00.000Z', timezone: 'America/New_York' } })).toContain('on Oct 1, 2026');
  });

  it('two renders are the same bytes', async () => {
    for (const kind of provider.kinds()) {
      const fields = kind.id === 'gift-card-sheet-one' ? ONE : kind.id.startsWith('gift-card') ? CARD : VOUCHER;
      const more = kind.id === 'gift-card-sheet' ? sheetOf(12) : {};
      expect(await html(kind.id, fields, more), kind.id).toBe(await html(kind.id, fields, more));
    }
  });

  it('groups a code in fours behind its two letters: a card keeps them, a voucher is given them by its worth', async () => {
    expect(groupedCode('GC-7K2MW3HNQ4XP', 'GC')).toBe('GC-7K2M-W3HN-Q4XP');
    expect(groupedCode('gc7k2mw3hnq4xp', 'GC')).toBe('GC-7K2M-W3HN-Q4XP');
    expect(groupedCode('AAAABBBB7K2M', 'VC')).toBe('VC-AAAA-BBBB-7K2M');
    // Twelve characters that happen to begin with the letters are all code.
    expect(groupedCode('GCAABBBB7K2M', 'GC')).toBe('GC-GCAA-BBBB-7K2M');
    // An older card from a till: its letters and eight characters, printed as it is typed.
    expect(groupedCode('GC-48219930', 'GC')).toBe('GC-4821-9930');
    expect(await html('gift-card', CARD)).toContain('<div class="code" dir="ltr">GC-7K2M-W3HN-Q4XP</div>');
    expect(await html('voucher', VOUCHER)).toContain('>PK-AAAA-BBBB-7K2M<');
    expect(await html('voucher', { ...VOUCHER, worth: 'amount', value: '5.000', usesTotal: 1, usesLeft: 1 })).toContain('>VC-AAAA-BBBB-7K2M<');
  });

  it('the code is drawn left-to-right in an Arabic card, and the page itself right to left', async () => {
    const page = await html('gift-card', CARD, { locale: 'ar-EG' });
    expect(page).toContain('<html lang="ar-EG" dir="rtl">');
    expect(page).toContain('<div class="code" dir="ltr">GC-7K2M-W3HN-Q4XP</div>');
    expect(page).toContain('بطاقة هدية');
    expect(page).toMatch(/<div class="figure"><bdi>[^<]+<\/bdi><\/div>/);
  });

  it('who issues it stands at the foot, a line each, on a page and on a strip; with neither address nor number the print is as it was', async () => {
    const foot = { issuer: 'Harbour Tours', address: 'Kai 7\r\n\n 20457 Hamburg ', taxNumber: 'USt-IdNr. DE123456789 <b>' };
    const lines = '<div dir="auto">Kai 7</div><div dir="auto">20457 Hamburg</div><div dir="auto">USt-IdNr. DE123456789 &lt;b&gt;</div>';
    for (const [kind, of] of [['gift-card', CARD], ['gift-card-strip', CARD], ['voucher', VOUCHER], ['voucher-strip', VOUCHER]] as const) {
      const page = await html(kind, { ...of, ...foot });
      expect(page, kind).toContain(`<div class="issuer"><div dir="auto">Harbour Tours</div>${lines}</div>`);
      // Below everything the card says.
      expect(page.indexOf('class="issuer"'), kind).toBeGreaterThan(page.lastIndexOf('class="small"'));
      const without = await html(kind, of);
      expect(without, kind).not.toContain('issuer');
      // A name alone is no foot, and empty words are none.
      expect(await html(kind, { ...of, issuer: 'Harbour Tours' }), kind).toBe(without);
      expect(await html(kind, { ...of, issuer: '', address: ' \n ', taxNumber: null }), kind).toBe(without);
      // The name at the head is not said twice.
      expect(await html(kind, { ...of, ...foot, issuer: 'Daybreak Coffee' }), kind).toContain(`<div class="issuer">${lines}</div>`);
    }
    // On an Arabic card each line runs its own way.
    expect(await html('voucher', { ...VOUCHER, address: 'شارع النيل ٧\nCairo', taxNumber: '' }, { locale: 'ar-EG' })).toContain('<div class="issuer"><div dir="auto">شارع النيل ٧</div><div dir="auto">Cairo</div></div>');
  });

  it('a tax number with dashes is read from its beginning behind Arabic words', async () => {
    expect(await html('voucher', { ...VOUCHER, taxName: 'الرقم الضريبي', taxNumber: '123 456-789' }, { locale: 'ar-EG' })).toContain('<div class="issuer"><div dir="auto">الرقم الضريبي <bdi dir="ltr">123 456-789</bdi></div></div>');
    // The word alone says nothing, and a number typed with its word is kept in order too.
    expect(await html('voucher', { ...VOUCHER, taxName: 'VAT ID' })).toBe(await html('voucher', VOUCHER));
    expect(await html('voucher', { ...VOUCHER, taxNumber: 'الرقم الضريبي 123-456-789' }, { locale: 'ar-EG' })).toContain('<div class="issuer"><div dir="auto">الرقم الضريبي <bdi dir="ltr">123-456-789</bdi></div></div>');
  });

  it('the strip is 80 mm wide, the card A6, and neither is drawn on the other\'s paper', async () => {
    expect(await html('gift-card-strip', CARD)).toContain('@page { size: 80mm auto;');
    expect(await html('gift-card', CARD)).toContain('@page { size: A6;');
    const wrong = await provider.render({ kind: 'gift-card-strip', subject: subject(CARD), formats: ['html'], paper: 'a6', settings: {} });
    expect(isDocumentError(wrong) && wrong.code).toBe('INVALID_SUBJECT');
  });

  it('a voucher says what it is: an amount, a percent, or the uses a pack has left', async () => {
    expect(await html('voucher', VOUCHER)).toContain('6 of 10 uses left');
    // A pack nobody has used yet has every use it was made with.
    expect(await html('voucher', { ...VOUCHER, usesLeft: null })).toContain('10 of 10 uses left');
    expect(await html('voucher', { ...VOUCHER, worth: 'amount', value: '5.000' })).toContain('>$5.00<');
    expect(await html('voucher', { ...VOUCHER, worth: 'percent', value: '12.500' })).toContain('12.5% off');
    expect(await html('voucher', { ...VOUCHER, useBy: '2026-11-30' })).toContain('Use it by Nov 30, 2026');
    expect(await html('voucher', VOUCHER)).not.toContain('Use it by');
  });

  it('draws the QR code it was handed, writes what a person typed as text, and refuses a card with no code', async () => {
    expect(await html('gift-card', CARD)).toContain(`<img class="qr" alt="" src="${QR.png}">`);
    expect(await html('gift-card', { ...CARD, qr: undefined })).not.toContain('<img');
    const named = await html('voucher', { ...VOUCHER, name: '<b>Tea & cake</b>' }, { business: { name: 'Bread "n" Butter', lines: [] } });
    expect(named).toContain('&lt;b&gt;Tea &amp; cake&lt;/b&gt;');
    expect(named).toContain('Bread &quot;n&quot; Butter');
    expect(named).not.toContain('<b>');
    const none = await provider.render({ kind: 'gift-card', subject: subject({ ...CARD, code: '' }), formats: ['html'], paper: 'a6', settings: {} });
    expect(isDocumentError(none) && `${none.code} ${String(none.detail)}`).toBe('MISSING_SLOT code');
    const unknown = await provider.render({ kind: 'coupon', subject: subject(CARD), formats: ['html'], paper: 'a6', settings: {} });
    expect(isDocumentError(unknown) && unknown.code).toBe('UNSUPPORTED_KIND');
  });
});

describe('printed gift cards, ten to a sheet of A4', () => {
  const cards = (page: string): number => page.split('<div class="card" ').length - 1;
  const pages = (page: string): number => page.split('<div class="page">').length - 1;

  it('lists the cards of a batch with their codes and the value each carries, the codes Adminium reads and draws', () => {
    const declared = (manifest.documents as unknown as { kind: string; mapping: Record<string, unknown>; requestValues?: string[]; where?: unknown }[]).filter((one) => one.kind.startsWith('gift-card-sheet'));
    expect(declared[0]!.mapping).toEqual({
      cards: { collection: { table: 'gift_cards', via: 'batch_id', orderBy: 'id', columns: { code: 'code', qr: 'code', amount: 'face', status: 'status', useBy: 'expires_on' }, where: { column: 'status', in: ['inactive', 'active'] } } },
    });
    // One card again, on the same sheet, at the place asked for; a credit has no code, and is never printed.
    expect(declared[1]).toMatchObject({ mapping: { code: { column: 'code' }, qr: { column: 'code' }, amount: { column: 'face' }, balance: { column: 'balance' }, status: { column: 'status' }, useBy: { column: 'expires_on' } }, requestValues: ['position'], where: { column: 'kind', in: ['card'] } });
  });

  it('is A4 with no margin of its own: ten cards of 85 by 55 mm, two across and five down, in the middle, a page for every ten', async () => {
    const page = await html('gift-card-sheet', {}, sheetOf(23));
    expect(page).toContain('@page { size: A4; margin: 0; }');
    expect(page).toContain('.card { position: absolute; width: 85mm; height: 55mm;');
    expect(pages(page)).toBe(3);
    expect(cards(page)).toBe(23);
    expect(PER_SHEET).toBe(10);
    // The first card at the top left of the block, the tenth at its bottom right: (210 − 170) / 2 and (297 − 275) / 2.
    expect(page).toContain('<div class="card" style="left:20mm;top:11mm">');
    expect(page).toContain('<div class="card" style="left:105mm;top:231mm">');
    expect(page.indexOf('GC-7K2M-W3HN-0010')).toBeLessThan(page.indexOf('GC-7K2M-W3HN-0011'));
  });

  it('marks where to cut, in the margin and nowhere on a card', async () => {
    const page = await html('gift-card-sheet', {}, sheetOf(10));
    const marks = [...page.matchAll(/<i class="mark" style="left:([\d.]+)mm;top:([\d.]+)mm;width:([\d.]+)mm;height:([\d.]+)mm"><\/i>/g)].map((m) => m.slice(1).map(Number) as [number, number, number, number]);
    // Three cuts across (two at the top, two at the bottom each) and six down (one at the left and the right each).
    expect(marks).toHaveLength(3 * 2 + 6 * 2);
    for (const [left, top, width, height] of marks) {
      const inside = left + width > 20 && left < 190 && top + height > 11 && top < 286;
      expect(inside, `${String(left)} ${String(top)}`).toBe(false);
      expect(Math.max(width, height)).toBe(5);
    }
    expect(page).toContain('.mark { position: absolute; display: block; background: #9a9a9a; }');
  });

  it('says on each card whose it is, that it is a gift card, what it is worth, its code and its QR code', async () => {
    const page = await html('gift-card-sheet', {}, { ...sheetOf(1), locale: 'de-DE', currency: 'EUR' });
    expect(page).toContain('<html lang="de-DE" dir="ltr">');
    expect(page).toContain('<div class="from">Daybreak Coffee</div>');
    expect(page).toContain('<div class="title">Geschenkkarte</div>');
    // The language's own figure: a no-break space before the sign.
    expect(page).toContain('<div class="figure"><bdi>25,00\u00a0€</bdi></div>');
    expect(page).toContain('<div class="code" dir="ltr">GC-7K2M-W3HN-0001</div>');
    expect(page).toContain(`<img class="qr" alt="" src="${QR.png}">`);
  });

  it('a card still to be sold names no day: it is good once activated; a card sold says until when', async () => {
    const later = await html('gift-card-sheet', {}, { ...sheetOf(1), locale: 'de-DE', currency: 'EUR' });
    expect(later).toContain('<div class="small">Gültig ab Aktivierung an der Kasse</div>');
    expect(later).not.toContain('Einlösbar bis');
    const now = await html('gift-card-sheet', {}, { ...sheetOf(1, { status: 'active', useBy: '2027-08-03' }), locale: 'de-DE', currency: 'EUR' });
    expect(now).toContain('<div class="small">Einlösbar bis 3. Aug. 2027</div>');
    expect(now).not.toContain('Aktivierung');
    // Sold, with no last day where the place sets none: nothing is said.
    expect(await html('gift-card-sheet', {}, sheetOf(1, { status: 'active' }))).not.toContain('class="small"');
    expect(await html('gift-card-sheet', {}, sheetOf(1))).toContain('Valid once activated at the counter');
  });

  it('is drawn in each of the eight languages, right to left in Arabic with the code left to right', async () => {
    const words: Record<string, string> = { 'en-US': 'Gift card', 'de-DE': 'Geschenkkarte', 'fr-FR': 'Carte cadeau', 'da-DK': 'Gavekort', 'cs-CZ': 'Dárková karta', 'ar-EG': 'بطاقة هدية', 'zh-CN': '礼品卡', 'zh-TW': '禮品卡' };
    for (const [locale, title] of Object.entries(words)) expect(await html('gift-card-sheet', {}, { ...sheetOf(1), locale }), locale).toContain(`<div class="title">${title}</div>`);
    const arabic = await html('gift-card-sheet', {}, { ...sheetOf(1), locale: 'ar-EG' });
    expect(arabic).toContain('<html lang="ar-EG" dir="rtl">');
    expect(arabic).toContain('<div class="code" dir="ltr">GC-7K2M-W3HN-0001</div>');
  });

  it('writes what a person typed as text', async () => {
    const page = await html('gift-card-sheet', {}, { ...sheetOf(1), business: { name: '<b>Bread "n" Butter</b>', lines: [] } });
    expect(page).toContain('&lt;b&gt;Bread &quot;n&quot; Butter&lt;/b&gt;');
    expect(page).not.toContain('<b>');
  });

  it('refuses a sheet with no card, or a card with no code', async () => {
    const empty = await provider.render({ kind: 'gift-card-sheet', subject: subject({}, sheetOf(0)), formats: ['html'], paper: 'a4', settings: {} });
    expect(isDocumentError(empty) && `${empty.code} ${String(empty.detail)}`).toBe('MISSING_SLOT cards');
    const blank = await provider.render({ kind: 'gift-card-sheet', subject: subject({}, sheetOf(2, { code: '' })), formats: ['html'], paper: 'a4', settings: {} });
    expect(isDocumentError(blank) && `${blank.code} ${String(blank.detail)}`).toBe('MISSING_SLOT cards.code');
    const one = await provider.render({ kind: 'gift-card-sheet-one', subject: subject({ ...ONE, code: '' }), formats: ['html'], paper: 'a4', settings: {} });
    expect(isDocumentError(one) && `${one.code} ${String(one.detail)}`).toBe('MISSING_SLOT code');
    const wrong = await provider.render({ kind: 'gift-card-sheet', subject: subject({}, sheetOf(1)), formats: ['html'], paper: 'a6', settings: {} });
    expect(isDocumentError(wrong) && wrong.code).toBe('INVALID_SUBJECT');
  });

  it('prints one card again at the place asked for, with the value printed on it, or what it holds when it has none', async () => {
    const page = await html('gift-card-sheet-one', ONE);
    expect(pages(page)).toBe(1);
    expect(cards(page)).toBe(1);
    // Place 4: the second row, on the right.
    expect(page).toContain('<div class="card" style="left:105mm;top:66mm">');
    expect(page).toContain('<bdi>$25.00</bdi>');
    expect(page).toContain('Use it by Aug 3, 2027');
    expect(await html('gift-card-sheet-one', { ...ONE, amount: null })).toContain('<bdi>$12.00</bdi>');
    // The marks are the card's own: two at each of its four cuts.
    expect(page.split('<i class="mark"').length - 1).toBe(8);
    expect([placeAsked(undefined), placeAsked('1'), placeAsked(10), placeAsked(11), placeAsked('2.5'), placeAsked('x')]).toEqual([0, 0, 9, 0, 0, 0]);
  });
});
