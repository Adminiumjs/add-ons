/**
 * `invoice@4`: the shape an e-invoice can be made of. Beside all `invoice@3`
 * has: the customer's address in parts, frozen with the invoice; a price of
 * four places; a tax worked out once for each rate; and a credit note that
 * says which tax it takes back.
 */
import { createHash } from 'node:crypto';

import { evaluateFormula, rollupValue } from '@adminiumjs/manifest';
import type { RenderedDocument } from '@adminium/add-on-host/contracts';
import { describe, expect, it } from 'vitest';

import manifest from '../manifest.json' with { type: 'json' };
import { describe as outlineOf } from './kinds.ts';
import provider from './server.ts';
import { partsOf, takenBack, taxesByRate, wrongIn, type CreditTaken } from './tax-parts.ts';
import type { StoredLine } from './subject.ts';
import { ask, BY_RATE, COMPLETE, NOTES, ownCredit, partCredit, subject, THREE_SORTS, TWO_RATES } from './testing/einvoice-samples.ts';

type Json = Record<string, unknown>;
type Column = Json & { ref: string; rules?: Json };
type Shape = { name: string; version: number; parts: Record<string, { columns: Column[]; states?: Json }>; documentProfiles: { kind: string; part: string; mapping: Record<string, Json> }[]; outbox: Json; books: Json };
type Formula = Parameters<typeof evaluateFormula>[0];

const SHAPES = manifest.addOn.shapes as unknown as Shape[];
const shape = (version: number) => SHAPES.find((entry) => entry.name === 'invoice' && entry.version === version)!;
const [v3, v4] = [shape(3), shape(4)];
const column = (entry: Shape, part: string, ref: string) => entry.parts[part]!.columns.find((one) => one.ref === ref)!;

describe('invoice@4 beside invoice@3', () => {
  it('leaves @3 as release 1.0.69 shipped it', () => {
    expect(createHash('sha256').update(JSON.stringify(v3)).digest('hex')).toBe('82d40c2ab9e3b7c74158ad38fc446d4292050be98de482464a2e497921127047');
  });

  it('adds columns a table can take on where it stands: all may be empty, none is gone', () => {
    const added: Record<string, string[]> = {
      document: ['buyer_street', 'buyer_postcode', 'buyer_city', 'buyer_country', 'buyer_private', 'buyer_reference', 'order_number', 'service_from', 'service_to', 'tax_by', 'rates_tax'],
      lines: ['service_on', 'unit'],
      payments: [],
      credits: ['tax_rate'],
    };
    const changed: Record<string, string[]> = { document: ['tax'], lines: ['rate'], payments: [], credits: [] };
    for (const [part, refs] of Object.entries(added)) {
      const now = v4.parts[part]!.columns;
      expect(now.filter((one) => refs.includes(one.ref)).map((one) => [one.ref, one['nullable']]).sort()).toEqual(refs.map((ref) => [ref, true]).sort());
      expect(now.filter((one) => !refs.includes(one.ref) && !changed[part]!.includes(one.ref)), part).toEqual(v3.parts[part]!.columns.filter((one) => !changed[part]!.includes(one.ref)));
      expect(v4.parts[part]!.states, part).toEqual(v3.parts[part]!.states);
    }
    expect(v4.outbox).toEqual(v3.outbox);
    expect(column(v4, 'lines', 'rate')).toEqual({ ...column(v3, 'lines', 'rate'), scale: 4 });
  });

  it('works out the tax once for each rate on a new invoice, and by line on one from before', () => {
    expect(column(v4, 'document', 'tax_by').rules).toEqual({ stamp: { set: { byOrigin: { public: 'rate', staff: 'rate' } }, on: 'create' } });
    const { from, via, unlessSet, ...of } = column(v4, 'document', 'rates_tax').rules!['rollup'] as Json;
    // A line that has a reason for no tax is not counted.
    expect([from, via, unlessSet]).toEqual(['lines', 'document_id', 'exempt_reason']);
    const rows = [...Array.from({ length: 3 }, () => ({ amount: '33.33', tax_rate: '19', exempt_reason: null })), ...Array.from({ length: 3 }, () => ({ amount: '3.50', tax_rate: '7', exempt_reason: null })), { amount: '40.00', tax_rate: '19', exempt_reason: 'Art. 132' }];
    const rates = rollupValue(rows.filter((row) => row.exempt_reason === null), of as never, 2);
    expect(rates).toBe('19.74');
    const tax = (row: Json) => evaluateFormula(column(v4, 'document', 'tax').rules!['formula'] as Formula, { tax_note: null, tax_by: null, lines_tax: '19.73', rates_tax: rates, ...row }, 2);
    expect([tax({ tax_by: 'rate' }), tax({}), tax({ tax_by: 'rate', tax_note: 'exempt' }), tax({ tax_note: 'exempt' }), tax({ tax_by: 'rate', rates_tax: null })]).toEqual(['19.74', '19.73', '0.00', '0.00', '0.00']);
  });

  it('tells the books how its tax was worked out, and the rate a credit note takes back', () => {
    const [before, now] = [v3, v4].map((one) => one.books as { document: { lines: Json }; credits: Json });
    expect(now).toEqual({ ...before, document: { ...before!.document, lines: { ...before!.document.lines, taxBy: 'tax_by' } }, credits: { ...before!.credits, rate: 'tax_rate' } });
  });

  it.each(v4.documentProfiles.map((profile) => [profile.kind, profile] as const))('%s maps only slots its kind describes, each once', (_, profile) => {
    const outline = outlineOf(profile.kind);
    for (const [slot, mapping] of Object.entries(profile.mapping)) {
      const described = outline.slots.find((entry) => entry.id === slot);
      expect(described, `${profile.kind} has no slot ${slot}`).toBeDefined();
      const collection = (mapping as { collection?: { columns: Record<string, string> } }).collection;
      if (collection !== undefined) for (const id of Object.keys(collection.columns)) expect(described!.columns?.map((entry) => entry.id), `${slot}.${id}`).toContain(id);
    }
  });

  it('leaves the customer’s name to the app, and reads a credit note’s customer from its invoice', () => {
    for (const { mapping } of v4.documentProfiles) expect(mapping).not.toHaveProperty('customerName');
    const note = v4.documentProfiles.find((entry) => entry.kind === 'credit-note')!.mapping;
    for (const slot of ['referenceDate', 'customerLines', 'customerPostcode', 'customerCity', 'customerCountry', 'customerPrivate', 'taxNote', 'taxBy', 'total']) expect(note[slot], slot).toHaveProperty('via', 'document_id');
    for (const slot of ['number', 'issuedAt', 'amount', 'reason']) expect(note[slot], slot).not.toHaveProperty('via');
  });
});

const line = (amount: string, taxRate: number | null, tax: string, exemptReason = ''): StoredLine => ({ desc: 'x', qty: '1', rate: amount, amount, discount: null, discountKind: '', share: null, date: '', options: [], unit: '', taxRate, tax, exemptReason });
const parts = (lines: StoredLine[], figures: { subtotal: string; tax: string; taxNote?: string; byRate?: boolean }, scale = 2) => partsOf({ lines, taxNote: '', byRate: true, scale, ...figures });
const note = (amount: number, rate: number | null = null): CreditTaken => ({ number: '', day: '', amount, rate });

describe('an invoice’s figures by rate', () => {
  it('takes the coin a rate of three places leaves from the stored tax', () => {
    expect([...taxesByRate([line('100.00', 888, '8.88')], '8.88', 2)]).toEqual([[888, '8.88']]);
    // 8.875 % is known here as 8.88 %: of 1000.00 the invoice stored 88.75.
    expect([...taxesByRate([line('1000.00', 888, '88.75')], '88.75', 2)]).toEqual([[888, '88.75']]);
    // Further off it is no rounding: the figures are left as they are worked out.
    expect([...taxesByRate([line('100.00', 888, '9.90')], '9.90', 2)]).toEqual([[888, '8.88']]);
  });

  it('says a sale without tax by its reason, and nothing where the lines do not come to the figures', () => {
    expect(parts([line('100.00', 1900, '19.00'), line('40.00', 1900, '0.00', 'Art. 132')], { subtotal: '140.00', tax: '19.00' })).toEqual([{ line: 'exempt', net: 4000, tax: 0 }, { line: 'sales.1900', net: 10_000, tax: 1900 }]);
    expect(parts([line('100.00', 1900, '19.00')], { subtotal: '100.00', tax: '0.00', taxNote: 'reverse-charge' })).toEqual([{ line: 'reverse-charge', net: 10_000, tax: 0 }]);
    expect(parts([line('100.00', 1900, '19.00')], { subtotal: '110.00', tax: '19.00' })).toBeNull();
  });

  it('takes back as the invoice is divided, of one rate where the note says so, and in the end all there is', () => {
    const whole = parts([line('100.00', 1900, '19.00'), line('100.00', 700, '7.00')], { subtotal: '200.00', tax: '26.00' })!;
    const notes = [note(5000), note(3570, 1900), note(14_030)];
    const taken = notes.map((_, at) => takenBack(whole, notes.slice(0, at + 1)));
    expect(taken).toEqual([
      [{ line: 'sales.1900', net: 2213, tax: 420 }, { line: 'sales.700', net: 2212, tax: 155 }],
      [{ line: 'sales.1900', net: 3000, tax: 570 }],
      [{ line: 'sales.1900', net: 4787, tax: 910 }, { line: 'sales.700', net: 7788, tax: 545 }],
    ]);
    for (const [at, one] of whole.entries()) for (const of of ['net', 'tax'] as const) expect(taken.flat().filter((part) => part.line === one.line).reduce((sum, part) => sum + part[of], 0), `${String(at)} ${of}`).toBe(one[of]);
  });

  it('comes to the invoice exactly, whatever it is credited in', () => {
    let seed = 7;
    const next = (to: number): number => (seed = (seed * 48_271) % 2_147_483_647) % to;
    for (let round = 0; round < 400; round += 1) {
      const lines = Array.from({ length: 1 + next(6) }, () => {
        const amount = 1 + next(40_000);
        const rate = [1900, 700, 0][next(3)]!;
        return rate === 0 ? line((amount / 100).toFixed(2), 1900, '0.00', 'Art. 132') : line((amount / 100).toFixed(2), rate, (Math.round((amount * rate) / 10_000) / 100).toFixed(2));
      });
      const net = lines.reduce((sum, one) => sum + Math.round(Number(one.amount) * 100), 0);
      const tax = [...taxesByRate(lines, '0', 2)].length === 0 ? 0 : [1900, 700].reduce((sum, rate) => sum + Math.round((lines.filter((one) => one.taxRate === rate && one.exemptReason === '').reduce((all, one) => all + Math.round(Number(one.amount) * 100), 0) * rate) / 10_000), 0);
      const whole = parts(lines, { subtotal: (net / 100).toFixed(2), tax: (tax / 100).toFixed(2) })!;
      const notes: CreditTaken[] = [];
      for (let left = net + tax; left > 0; ) {
        const amount = notes.length === 5 ? left : 1 + next(left);
        notes.push(note(amount, [null, null, 1900, 700][next(4)]!));
        left -= amount;
      }
      const taken = notes.map((_, at) => takenBack(whole, notes.slice(0, at + 1)));
      taken.forEach((one, at) => expect(one.reduce((sum, part) => sum + part.net + part.tax, 0)).toBe(notes[at]!.amount));
      for (const one of whole) {
        const back = taken.flat().filter((part) => part.line === one.line);
        expect([back.reduce((sum, part) => sum + part.net, 0), back.reduce((sum, part) => sum + part.tax, 0)], JSON.stringify({ round, whole, notes })).toEqual([one.net, one.tax]);
      }
    }
  });
});

const files = async (input: Parameters<typeof provider.render>[0]): Promise<readonly RenderedDocument[]> => (await provider.render(input)) as readonly RenderedDocument[];
const page = async (input: Parameters<typeof provider.render>[0]): Promise<string> => new TextDecoder().decode((await files(input)).find((file) => file.format === 'html')!.bytes).replace(/<[^>]+>/g, ' ').replace(/[\s\u00a0\u202f]+/g, ' ');

describe('what an invoice@4 prints', () => {
  it('prints each rate once, adding up to the stored tax', async () => {
    const text = await page(COMPLETE['tax-by-rate']!);
    expect(text).toContain('USt. 19 % auf 99,99 € 19,00 €');
    expect(text).toContain('USt. 7 % auf 10,50 € 0,74 €');
  });

  it('prints a price with the places it has, and every other one as money', async () => {
    expect(await page(COMPLETE['price-of-four-places']!)).toContain('1,529 €');
    const plain = subject({}, { items: [{ desc: 'Diesel', qty: 2, rate: 153, price: '1.5300', amount: 306 }] });
    expect(await page(ask(plain, { original: undefined } as never))).toContain('1,53 € 3,06 €');
  });

  it('prints the buyer’s reference', async () => {
    expect(await page(COMPLETE['buyer-reference']!)).toContain('Käuferreferenz 04011000-1234512345-35');
  });
});

describe('a credit note on a part of an invoice', () => {
  it('has a line for each rate it takes back, its own tax, and names its invoice with the day', async () => {
    const text = await page(COMPLETE['credit-of-a-part']!);
    expect(text).toContain('CN-0001');
    expect(text).toContain('INV-0042 · 12. Jan');
    for (const figure of ['22,13 €', '4,20 €', '22,12 €', '1,55 €', '50,00 €']) expect(text).toContain(figure);
    // Nothing of the invoice's own.
    for (const word of ['Gestaltung', '226,00', '200,00']) expect(text).not.toContain(word);
  });

  it('stays the same whatever is credited after it', async () => {
    const [then] = await files(ask(partCredit(0, NOTES.slice(0, 1)), { kind: 'credit-note' }));
    const [now] = await files(ask(partCredit(0), { kind: 'credit-note' }));
    expect(new TextDecoder().decode(now!.bytes)).toBe(new TextDecoder().decode(then!.bytes));
  });

  it('is an e-invoice of its own with the invoice it corrects', async () => {
    const drawn = await files({ ...COMPLETE['credit-of-one-rate']!, formats: ['html', 'pdf', 'xml'] as never });
    expect(drawn.some((file) => file.original?.format === 'zugferd')).toBe(true);
  });

  it('follows its invoice: an ordinary PDF where that went out as one, none where it has none', async () => {
    const as = (format: string) => files(ask(partCredit(0), { kind: 'credit-note', original: { others: [{ kind: 'invoice', format, profile: null, number: 'INV-0042' }] } }));
    expect((await as('pdf')).find((file) => file.original !== undefined)?.original).toMatchObject({ format: 'pdf' });
    expect(await files(ask(partCredit(0), { kind: 'credit-note' }, { einvoices_from: '' }))).toEqual([]);
  });

  it('draws its amount in one line where the invoice’s lines do not say its figures', async () => {
    const off = { lines: TWO_RATES.lines, figures: { ...TWO_RATES.figures, subtotal: 20_100, total: 22_700 } };
    const text = await page(ask(partCredit(0, NOTES, off), { kind: 'credit-note', original: undefined } as never));
    expect(text).toContain('50,00 €');
    expect(text).not.toContain('227,00');
    expect(text).not.toContain('Gestaltung');
  });

  it('is not drawn for nobody: it says which detail is not mapped', async () => {
    expect(await provider.render(ask(partCredit(0, NOTES, TWO_RATES, { customerName: undefined }), { kind: 'credit-note', original: undefined } as never))).toEqual({ code: 'MISSING_SLOT', detail: "'customerName' has no value" });
  });

  it('reads the notes of a day by their number, the tenth after the ninth', async () => {
    const day = '2027-01-14';
    const notes = [10, 9].map((n) => ({ number: `CN-${String(n)}`, issuedOn: day, amount: 5000, taxRate: n === 9 ? 1900 : undefined }));
    const text = await page(ask(partCredit(0, notes), { kind: 'credit-note', original: undefined } as never));
    // After 50.00 of the 19 % by CN-9, 69.00 of that rate and 107.00 of the other are left.
    expect(text).toContain('USt. 19 % auf 16,47 € 3,13 €');
  });
});

describe('a credit note whose app says itself what it takes back', () => {
  const as = { kind: 'credit-note', original: { others: [{ kind: 'invoice', format: 'zugferd', profile: 'en16931', number: 'INV-0042' }] } };
  const why = async (one: ReturnType<typeof ownCredit>) => (await provider.check(ask(one, as))).map((reason) => reason.code);
  const FIGURES = { net1: 6000, tax1: 1140, taxRate1: 1900, net2: 2000, tax2: 140, taxRate2: 700 };

  it('prints and sends the figures as they are, whatever the invoice’s own division would be', async () => {
    const text = await page(ask(ownCredit(FIGURES, 9280), { ...as, original: undefined } as never));
    expect(text).toContain('USt. 19 % auf 60,00 € 11,40 €');
    expect(text).toContain('USt. 7 % auf 20,00 € 1,40 €');
    expect(text).toContain('92,80 €');
    // A coin of the app's own rounding stays where the app put it.
    const coin = await page(ask(ownCredit({ net1: 3333, tax1: 634, taxRate1: 1900 }, 3967), { ...as, original: undefined } as never));
    expect(coin).toContain('USt. 19 % auf 33,33 € 6,34 €');
    expect(await why(ownCredit(FIGURES, 9280))).toEqual([]);
    const [xml] = await files({ ...ask(ownCredit(FIGURES, 9280), as), formats: ['xml'] as never });
    const said = new TextDecoder().decode(xml!.bytes);
    for (const figure of ['11.40', '1.40', '60.00', '20.00', '92.80']) expect(said).toContain(figure);
  });

  it('a part of nothing is none, and one without a rate is of what the invoice charged without tax', async () => {
    const one = { net1: 6000, tax1: 1140, taxRate1: 1900, net2: 0, tax2: 0, taxRate2: 700, net3: 1000, tax3: 0, taxRate3: null };
    expect(await why(ownCredit(one, 8140, THREE_SORTS))).toEqual([]);
    const text = await page(ask(ownCredit(one, 8140, THREE_SORTS), { ...as, original: undefined } as never));
    expect(text).toContain('§ 4 Nr. 21 UStG');
    expect(text).not.toContain('USt. 7 %');
    // Nothing on the invoice says why there would be no tax.
    expect(await why(ownCredit({ ...one, net1: 60_000, tax1: 11_400 }, 72_400))).toEqual(['line-tax']);
  });

  it('is held back where the figures do not come to the note, or a tax not to its rate', async () => {
    expect(await why(ownCredit(FIGURES, 9281))).toEqual(['total']);
    expect(await why(ownCredit({ ...FIGURES, tax1: 700, tax2: 580 }, 9280))).toEqual(['tax']);
    expect(await why(ownCredit({ net1: 6000, tax1: 1140, taxRate1: null }, 7140))).toContain('tax');
    // Beside an ordinary PDF too: no form makes up for a wrong sum.
    const drawn = await provider.render(ask(ownCredit(FIGURES, 9281), { ...as, original: { others: [{ kind: 'invoice', format: 'pdf', profile: null, number: 'INV-0042' }] } }));
    expect(drawn).toMatchObject({ code: 'HELD', reasons: [{ code: 'total' }] });
  });

  it('is never drawn with wrong figures, e-invoices or not, and says so before it is issued', async () => {
    const off = (one: ReturnType<typeof ownCredit>) => ({ ...ask(one, { ...as, original: undefined } as never), settings: {} });
    const said = async (one: ReturnType<typeof ownCredit>) => {
      const [drawn, asked] = [await provider.render(off(one)), await provider.check(off(one))];
      return Array.isArray(drawn) ? asked.map(({ code }) => code) : [(drawn as { code: string }).code, ...asked.map(({ code }) => code)];
    };
    expect(await said(ownCredit(FIGURES, 9280))).toEqual([]);
    expect(await said(ownCredit({ net1: 8000, tax1: 1280, taxRate1: 1600 }, 9981))).toEqual(['HELD', 'total']);
    // A shop without e-invoices is not told that one is missing.
    expect(await provider.render(off(ownCredit(FIGURES, 9281)))).toMatchObject({ detail: 'Subtotal and tax do not add up to the total.', says: { 'de-DE': 'Zwischensumme und Steuer ergeben nicht den Gesamtbetrag.' } });
    // Less than one whole euro off, and still no tax of that rate.
    for (const [net1, tax1, taxRate1] of [[200, 100, 1900], [6000, 1200, 1900], [2000, 80, 700], [6000, 1144, 1900]] as const) expect(await said(ownCredit({ net1, tax1, taxRate1 }, net1 + tax1)), `${net1} ${tax1}`).toEqual(['HELD', 'tax']);
    // A tax that nothing on it gives a rate for, and one on what is not taxed at all.
    expect(await said(ownCredit({ net1: 1000, tax1: 1, taxRate1: null }, 1001))).toEqual(['HELD', 'tax']);
    expect(await said(ownCredit({ net1: 1000, tax1: 190, taxRate1: 1900 }, 1190, { ...TWO_RATES, figures: { ...TWO_RATES.figures, taxNote: 'exempt' } }))).toEqual(['HELD', 'tax']);
  });

  it('may be off by the coins of rounding: one for each line at that rate, one for each other note', () => {
    const wrong = (net: number, tax: number, rate: number, lines: (number | null)[] = [rate], others: number | null = 0) => wrongIn([{ line: `sales.${rate}`, net, tax }], { amount: net + tax, untaxed: false, lineRates: lines, others });
    expect(wrong(6000, 1141, 1900)).toEqual([]);
    expect(wrong(6000, 1142, 1900)).toEqual(['tax']);
    expect(wrong(6000, 1142, 1900, [1900, 1900, 700])).toEqual([]);
    expect(wrong(6000, 1143, 1900, [1900, 1900, 700])).toEqual(['tax']);
    expect(wrong(6000, 1142, 1900, [1900], 1)).toEqual([]);
    expect(wrong(6000, 1142, 1900, [1900], null)).toEqual([]);
    // 8.875 % is handed over as 8.88 %: 10,000.00 with 887.50.
    expect(wrong(1_000_000, 88_750, 888)).toEqual([]);
    expect(wrong(-6000, -1140, 1900)).toEqual([]);
    expect(wrong(-6000, 1140, 1900)).toEqual(['tax']);
  });

  it('is no other note to itself, where its list holds it', async () => {
    const itself = { number: 'CN-0001', issuedOn: '2027-01-14', amount: 7142 };
    const codes = async (tax1: number, credits: typeof itself[]) => {
      const one = ownCredit({ net1: 6000, tax1, taxRate1: 1900 }, 6000 + tax1);
      const outcome = await provider.check!(ask({ ...one, collections: { ...one.collections, credits } }, { kind: 'credit-note', original: { others: [{ kind: 'invoice', format: 'zugferd', profile: 'en16931', number: 'INV-0042' }] } }));
      return outcome.filter((reason) => reason.hint !== true).map((reason) => reason.code);
    };
    expect(await codes(1141, [itself])).toEqual([]);
    expect(await codes(1142, [itself])).toEqual(['tax']);
    expect(await codes(1142, [itself, { ...itself, number: 'CN-0002' }])).toEqual([]);
  });

  it('counts by any of its slots, and one that says nothing of its part is refused, never read as the whole', async () => {
    const second = ownCredit({ net2: 6000, tax2: 1140, taxRate2: 1900 }, 7140);
    expect(await why(second)).toEqual([]);
    expect(await page(ask(second, { ...as, original: undefined } as never))).toContain('USt. 19 % auf 60,00 € 11,40 €');
    const none = ownCredit({}, 2140);
    const without = (...gone: string[]) => ({ ...none, fields: Object.fromEntries(Object.entries(none.fields).filter(([id]) => !gone.includes(id))) });
    const half = [none, without('customerCountry'), without('referenceDate')];
    for (const one of half) {
      for (const original of [as.original, undefined]) {
        for (const settings of [ask(none).settings, {}]) {
          const input = { ...ask(one as never, { ...as, original } as never), settings } as never;
          expect(await provider.render(input)).toMatchObject({ code: 'MISSING_SLOT', detail: expect.stringContaining("map 'credits'") });
        }
      }
    }
    for (const one of half) for (const settings of [ask(none).settings, {}]) expect((await provider.check({ ...ask(one as never, as), settings } as never)).map((reason) => reason.code)).toEqual(['undrawn']);
    // The note of an older shape says its amount and nothing of the invoice: that stays as it is.
    expect(await page(ask({ ...without('customerCountry', 'referenceDate', 'subtotal', 'tax', 'total'), collections: {} } as never, { ...as, original: undefined } as never))).toContain('21,40 €');
  });

  it('that leaves them all empty is divided as the invoice is, if it knows the other notes', async () => {
    const empty = { net1: null, tax1: null, taxRate1: null };
    const [mapped, plain] = await Promise.all([partCredit(0, NOTES, TWO_RATES, empty), partCredit(0)].map((one) => page(ask(one, { ...as, original: undefined } as never))));
    expect(mapped).toBe(plain);
    // Without them it says its amount, and no rate it can't know.
    const alone = await page(ask(ownCredit(empty, 9280), { ...as, original: undefined } as never));
    expect(alone).toContain('92,80 €');
    expect(alone).not.toContain('USt. 19 %');
  });
});

it('says every slot of BY_RATE as the shape stores it', () => {
  expect(BY_RATE.figures['subtotal']).toBe(BY_RATE.lines.reduce((sum, one) => sum + Number(one['amount']), 0));
});
