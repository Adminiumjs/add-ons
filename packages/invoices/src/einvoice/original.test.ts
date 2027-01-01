/**
 * An invoice's original: when there is one, what is inside it, and every
 * reason it is held back.
 *
 * Whether the files are what the standard asks for is not judged here but by
 * the official checkers (`scripts/check-einvoices.sh`); these tests hold what
 * the checkers cannot know: that the data says what the page says, and that
 * nothing is sent where something is missing.
 */
import { readFileSync } from 'node:fs';

import type { DocumentError, DocumentSubject, RenderInput, RenderedDocument } from '@adminium/add-on-host/contracts';
import { isDocumentError } from '@adminium/add-on-host/contracts';
import { describe, expect, it } from 'vitest';

import manifest from '../../manifest.json' with { type: 'json' };
import provider, { renderSync } from '../server.ts';
import { ask, COMPLETE, COUNTED, subject } from '../testing/einvoice-samples.ts';
import { DEFAULT_SETTING_VALUES } from '../settings.ts';
import { wordsFor } from '../render/words.ts';
import { REASON_CODES, reasonOf } from './reasons.ts';

const text = (file: RenderedDocument | undefined): string => new TextDecoder('latin1').decode(file!.bytes);

async function draw(input: RenderInput): Promise<readonly RenderedDocument[]> {
  const files = await provider.render(input);
  if (isDocumentError(files)) throw new Error(files.detail);
  return files;
}
const pdfOf = (files: readonly RenderedDocument[]) => files.find((file) => file.format === 'pdf');
async function xmlOf(input: RenderInput): Promise<string> {
  const bytes = pdfOf(await draw(input))!.bytes;
  const all = text({ bytes } as RenderedDocument);
  return new TextDecoder().decode(bytes.subarray(all.indexOf('<?xml version'), all.indexOf('</rsm:CrossIndustryInvoice>') + 27));
}
/** What the check says holds it back; a hint does not. */
const stops = async (input: RenderInput) => (await provider.check!(input)).filter((reason) => reason.hint !== true);
const codesOf = (outcome: DocumentError | readonly RenderedDocument[]): string[] => (isDocumentError(outcome) ? (outcome.reasons ?? []).map((reason) => reason.code) : []);
const heldFor = async (input: RenderInput): Promise<string[]> => {
  const outcome = await provider.render(input);
  expect(isDocumentError(outcome) && outcome.code).toBe('HELD');
  // The closing sentence of an issued invoice has tests of its own.
  return codesOf(outcome).filter((code) => code !== 'issued-wrong');
};

describe('which rows have an original', () => {
  it('says which kinds, and when', () => {
    expect(provider.originals!().map(({ kind, when }) => ({ kind, when }))).toEqual([
      { kind: 'invoice', when: 'issued' },
      { kind: 'credit-note', when: 'void' },
      { kind: 'credit-note', when: 'credited' },
    ]);
  });

  it('asks before a number is given, but for what cancels an invoice: that is the way out', () => {
    expect(provider.originals!().map(({ kind, when, askFirst }) => [kind, when, askFirst])).toEqual([['invoice', 'issued', true], ['credit-note', 'void', undefined], ['credit-note', 'credited', true]]);
    const [invoice] = provider.originals!();
    const known = new Set(provider.describe('invoice').slots.map((slot) => slot.id));
    expect(invoice!.fill!.filter((name) => !known.has(name))).toEqual([]);
    // Nothing that a figure follows from.
    for (const name of ['taxNote', 'taxRate', 'taxBy', 'currency', 'total', 'customerPrivate']) expect(invoice!.fill).not.toContain(name);
    // Every detail of the customer that can be asked for.
    expect(invoice!.fill).toEqual(expect.arrayContaining([...invoice!.together!.slots!.flat(), 'serviceFrom', 'dueAt']));
  });

  it('says which of their values are one whole, by names there are, each address with the name it belongs to', () => {
    for (const { kind, together } of provider.originals!()) {
      const slots = together!.slots!.flat();
      const settings = together!.settings!.flat();
      const known = new Set(provider.describe(kind).slots.map((slot) => slot.id));
      expect(slots.filter((name) => !known.has(name)), kind).toEqual([]);
      expect(settings.filter((name) => !(name in DEFAULT_SETTING_VALUES)), kind).toEqual([]);
      // Only a name is in two groups: with its address, and with its VAT ID.
      const twice = (names: readonly string[]) => names.filter((name, at) => names.indexOf(name) !== at);
      expect([twice(slots), twice(settings)], kind).toEqual([['customerName'], ['business_name']]);
      expect(together!.slots![0]).toEqual(expect.arrayContaining(['customerName', 'customerLines', 'customerCity']));
      expect(together!.settings![0]).toEqual(expect.arrayContaining(['business_name', 'business_lines', 'seller_city']));
    }
  });

  it.each<[string, RenderInput]>([
    ['e-invoices are off', ask(subject(), {}, { einvoices_from: '' })],
    ['the day they begin is no day', ask(subject(), {}, { einvoices_from: 'soon' })],
    ['the invoice is older than that day', ask(subject({ issuedAt: '2026-12-31' }))],
    ['the business is not in Germany', ask(subject(), {}, { seller_country: 'AT' })],
    ['the app is not ready: it maps no country', ask(subject({ customerCountry: undefined }))],
    ['a credit note of the ordinary kind', ask(subject({ number: 'CN-1' }), { kind: 'credit-note' })],
    ['another kind', ask(subject(), { kind: 'receipt' })],
  ])('has none, and draws nothing, when %s', async (_, input) => {
    expect(await provider.render(input)).toEqual([]);
    expect(await provider.check!(input)).toEqual([]);
  });

  it('leaves every document alone that nobody asks an original of', async () => {
    const { original: _, ...plain } = ask(subject());
    const files = await draw(plain);
    expect(text(pdfOf(files)).startsWith('%PDF-1.4\n')).toBe(true);
    expect(files.every((file) => file.original === undefined)).toBe(true);
  });
});

describe('a complete invoice', () => {
  it.each(Object.entries(COMPLETE))('%s becomes an e-invoice, marked on the PDF alone', async (_, input) => {
    const files = await draw(input);
    expect(pdfOf(files)!.original).toEqual({ format: 'zugferd', profile: 'en16931' });
    expect(files.filter((file) => file.original !== undefined)).toHaveLength(1);
    expect(await stops(input)).toEqual([]);
  });

  it('is the same bytes every time', async () => {
    expect(pdfOf(await draw(COMPLETE.usual!))!.bytes).toEqual(pdfOf(await draw(COMPLETE.usual!))!.bytes);
  });

  it('is made for a private person and for a customer abroad too', async () => {
    expect(pdfOf(await draw(ask(subject({ customerPrivate: true }))))!.original!.format).toBe('zugferd');
    expect(pdfOf(await draw(ask(subject({ customerCountry: 'FR' }))))!.original!.format).toBe('zugferd');
  });

  it('shows the invoice as it was issued, whatever happened since', async () => {
    const later = subject({ status: 'void', voidedOn: '2027-02-01', paid: 130_781, balance: 0 }, { payments: [{ number: 'PAY-1', paidOn: '2027-01-20', method: 'Karte', amount: 130_781, voided: false }] }, { now: { iso: '2027-02-02T09:00:00.000Z', timezone: 'Europe/Berlin' } });
    const page = (files: readonly RenderedDocument[]) => new TextDecoder().decode(files.find((file) => file.format === 'html')!.bytes);
    expect(page(await draw(ask(later)))).toBe(page(await draw(ask(subject()))));
  });
});

describe('the data inside', () => {
  it('says what the customer routes the invoice by, and their order', async () => {
    const xml = await xmlOf(COMPLETE['buyer-reference']!);
    expect(xml).toContain('<ram:BuyerReference>04011000-1234512345-35</ram:BuyerReference>');
    expect(xml).toMatch(/<ram:BuyerOrderReferencedDocument><ram:IssuerAssignedID>4500012345</);
    // Neither is made up where nobody entered one.
    expect(await xmlOf(COMPLETE.usual!)).not.toMatch(/BuyerReference|BuyerOrderReferenced/);
  });

  it('says the price a line comes from where the app keeps it rounded to four places, and refuses any other one', async () => {
    const xml = await xmlOf(COMPLETE['price-rounded-to-four-places']!);
    expect(xml).toContain('<ram:ChargeAmount>0.352938</ram:ChargeAmount>');
    expect(xml).toContain('<ram:LineTotalAmount>458.82</ram:LineTotalAmount>');
    // As it is wherever it comes to the line's amount.
    expect(await xmlOf(COMPLETE['price-of-four-places']!)).toContain('<ram:ChargeAmount>1.529</ram:ChargeAmount>');
    const wrong = (price: string) => ask(subject({ taxRate: null, subtotal: 45_882, tax: 8718, total: 54_600 }, { items: [{ desc: 'Silikonöl', qty: 1300, unit: 'ml', rate: 35, price, amount: 45_882, taxRate: 1900, tax: 8718 }] }));
    for (const price of ['0.3528', '0.3530', '0.4200']) expect(await heldFor(wrong(price)), price).toEqual(['line-sum']);
    // A price whose last places are zeros is one of four places too: 1300 at 0.35002 is 455.03, and 0.3500 is what is kept.
    const even = ask(subject({ taxRate: null, subtotal: 45_503, tax: 8646, total: 54_149 }, { items: [{ desc: 'Silikonöl', qty: 1300, unit: 'ml', rate: 35, price: '0.3500', amount: 45_503, taxRate: 1900, tax: 8646 }] }));
    expect(await xmlOf(even)).toContain('<ram:ChargeAmount>0.350023</ram:ChargeAmount>');
  });

  it('takes a price kept to four places at any quantity, and no other', async () => {
    expect(await xmlOf(COMPLETE['price-without-its-tax']!)).toContain('<ram:ChargeAmount>30.42</ram:ChargeAmount>');
    expect(await xmlOf(COMPLETE['price-of-a-great-many']!)).toContain('<ram:ChargeAmount>0.3529383</ram:ChargeAmount>');
    const of = (qty: number, price: string, amount: number) => ask(subject({ subtotal: amount, tax: Math.round(amount * 0.19), total: amount + Math.round(amount * 0.19) }, { items: [{ desc: 'A', qty, rate: Math.round(Number(price) * 100), price, amount }] }));
    expect(await stops(of(26, '30.4202', 79_093))).toEqual([]);
    for (const input of [of(26, '30.4202', 79_091), of(26, '30.4202', 79_094), of(100_000, '0.3529', 3_529_501)]) expect(await heldFor(input)).toEqual(['line-sum']);
  });

  it('says the reason a line gives for itself on an invoice without tax', async () => {
    expect(await xmlOf(COMPLETE['exempt-with-a-reason-on-a-line']!)).toMatch(/<ram:ExemptionReason>[^<]*§ 4 Nr\. 21 UStG; § 4 Nr\. 16 UStG<\/ram:ExemptionReason>/);
  });

  it('says the one rate a credit note names, and its tax alone', async () => {
    const xml = await xmlOf(COMPLETE['credit-of-one-rate']!);
    expect([...xml.matchAll(/<ram:RateApplicablePercent>([\d.]+)</g)].map(([, rate]) => rate)).toEqual(['19', '19']);
    for (const part of ['<ram:CalculatedAmount>5.70</ram:CalculatedAmount>', '<ram:BasisAmount>30.00</ram:BasisAmount>', '<ram:GrandTotalAmount>35.70</ram:GrandTotalAmount>']) expect(xml).toContain(part);
  });
  it('says why no tax was charged on a credit note as on its invoice', async () => {
    const xml = await xmlOf(COMPLETE['credit-of-an-exempt-line']!);
    expect(xml).toMatch(/<ram:ExemptionReason>§ 4 Nr\. 21 UStG<\/ram:ExemptionReason>/);
    expect(xml).toContain('<ram:CategoryCode>E</ram:CategoryCode>');
    expect(await xmlOf(COMPLETE['credit-reverse-charge']!)).toContain('<ram:ExemptionReason>Steuerschuldnerschaft des Leistungsempfängers</ram:ExemptionReason>');
  });

  it('says what the page says', async () => {
    const xml = await xmlOf(COMPLETE.usual!);
    for (const part of [
      '<ram:ID>INV-0042</ram:ID><ram:TypeCode>380</ram:TypeCode>',
      '<ram:PostcodeCode>50667</ram:PostcodeCode><ram:LineOne>Mühlenweg 3</ram:LineOne><ram:CityName>Köln</ram:CityName><ram:CountryID>DE</ram:CountryID>',
      '<ram:Name>Bäckerei Löwe &amp; Söhne GmbH</ram:Name>',
      '<ram:ID schemeID="VA">DE123456788</ram:ID>',
      '<ram:IBANID>DE89370400440532013000</ram:IBANID>',
      '<ram:GrandTotalAmount>1307.81</ram:GrandTotalAmount>',
      '<ram:DuePayableAmount>1307.81</ram:DuePayableAmount>',
      '<udt:DateTimeString format="102">20261201</udt:DateTimeString>',
      '<udt:DateTimeString format="102">20261231</udt:DateTimeString>',
      '<ram:ActualAmount>1.00</ram:ActualAmount>',
    ]) expect(xml).toContain(part);
  });

  it('keeps the words German law asks for in German on a French invoice', async () => {
    const xml = await xmlOf(COMPLETE['reverse-charge']!);
    expect(xml).toContain('<ram:ExemptionReason>Steuerschuldnerschaft des Leistungsempfängers</ram:ExemptionReason>');
    expect(xml).toContain('<ram:CategoryCode>AE</ram:CategoryCode>');
  });

  it('names the unit of a line by its code, and "one" where there is none', async () => {
    const xml = await xmlOf(COMPLETE.units!);
    expect([...xml.matchAll(/unitCode="(\w+)">([\d.-]+)/g)].map((match) => [match[1], match[2]])).toEqual([['HUR', '2.5'], ['LTR', '12'], ['MTK', '4'], ['C62', '1']]);
  });

  it('gives a tax number to a business without a VAT ID, as what it is told by', async () => {
    const xml = await xmlOf(COMPLETE['nothing-optional']!);
    expect(xml).toContain('<ram:SellerTradeParty><ram:ID>48/123/45678</ram:ID>');
    expect(xml).toContain('<ram:ID schemeID="FC">48/123/45678</ram:ID>');
  });

  it('takes an invoice back with a document of its own that names it', async () => {
    const xml = await xmlOf(COMPLETE.cancellation!);
    expect(xml).toContain('<ram:TypeCode>381</ram:TypeCode>');
    expect(xml).toContain('<ram:ID>VOID-INV-0042</ram:ID>');
    expect(xml).toMatch(/<ram:InvoiceReferencedDocument><ram:IssuerAssignedID>INV-0042<\/ram:IssuerAssignedID>.*20270112/);
    expect(xml).not.toContain('IBANID');
  });
});

describe('the figures', () => {
  /** What the PDF itself draws, read out of its pages: one line for each run of text. */
  const drawnBy = (file: RenderedDocument): string[] => {
    const all = text(file);
    const pages = [...all.matchAll(/stream\n(q\n[\s\S]*?)\nendstream/g)].map((match) => match[1]!);
    return pages.flatMap((page) => [...page.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((match) => match[1]!.replace(/\\(.)/g, '$1').replace(/\u0080/g, '€').replace(/\u00a0/g, ' ')));
  };
  it.each(Object.entries(COMPLETE))('of %s are the same in the data, on the print page and in the PDF', async (_, input) => {
    const files = await draw(input);
    const xml = await xmlOf(input);
    const digits = input.subject.fields.currency === 'JPY' ? 0 : 2;
    const format = new Intl.NumberFormat(input.subject.locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
    const spaced = (value: string): string => value.replace(/[\u00a0\u202f]/g, ' ');
    const said = (name: string): string[] => [...xml.matchAll(new RegExp(`<ram:${name}(?: [^>]*)?>(-?[\\d.]+)<`, 'g'))].map((match) => spaced(format.format(Math.abs(Number(match[1])))));
    // The page prints the tax by its rate, as the data does under each.
    const beside = [...said('ChargeTotalAmount'), ...said('AllowanceTotalAmount')];
    // The page has the lines' sum and the delivery each by itself, and the sum of the two in neither.
    const figures = [...said('GrandTotalAmount'), ...beside, ...(beside.length > 0 ? [] : said('TaxBasisTotalAmount')), ...said('CalculatedAmount').filter((tax) => Number(tax.replace(/\D/g, '')) > 0), ...said('LineTotalAmount')];
    expect(figures.length).toBeGreaterThan(3);
    const pdf = drawnBy(pdfOf(files)!).join('\n');
    const page = spaced(new TextDecoder().decode(files.find((file) => file.format === 'html')!.bytes));
    for (const figure of figures) {
      expect(pdf).toContain(figure);
      expect(page).toContain(figure);
    }
  });
});

describe('an incomplete invoice', () => {
  const wrong: Readonly<Record<string, RenderInput>> = {
    'seller-street': ask(subject(), {}, { seller_street: '' }),
    'seller-postcode': ask(subject(), {}, { seller_postcode: '' }),
    'seller-city': ask(subject(), {}, { seller_city: '' }),
    'seller-address': ask(subject(), {}, { seller_city: 'Berlin' }),
    'seller-tax': ask(subject(), {}, { vat_id: '', tax_number: '' }),
    'seller-vat-form': ask(subject(), {}, { vat_id: 'DE12' }),
    'seller-vat-needed': ask(subject({ taxNote: 'reverse-charge', taxRate: 0, tax: 0, total: 109_900, customerVatId: 'DE987654321' }), {}, { vat_id: '' }),
    iban: ask(subject(), {}, { iban: 'DE89370400440532013001' }),
    'iban-differs': ask(subject(), {}, { payment_instructions: 'Bitte auf DE02 1203 0000 0000 2020 51 überweisen.' }),
    'customer-name': ask(subject({ customerName: '' })),
    'customer-street': ask(subject({ customerLines: [] })),
    'customer-postcode': ask(subject({ customerPostcode: null })),
    'customer-city': ask(subject({ customerCity: null })),
    'customer-country': ask(subject({ customerCountry: null })),
    'customer-vat-form': ask(subject({ customerVatId: '12345' })),
    'customer-vat-needed': ask(subject({ taxNote: 'reverse-charge', taxRate: 0, tax: 0, total: 109_900 })),
    service: ask(subject({ serviceFrom: null, serviceTo: null })),
    'service-order': ask(subject({ serviceFrom: '2026-12-31', serviceTo: '2026-12-01' })),
    due: ask(subject({ dueAt: null, terms: null })),
    lines: ask(subject({}, { items: [] })),
    'line-text': ask(subject({ subtotal: 60_000, tax: 11_400, total: 71_400 }, { items: [{ desc: '', qty: 1, rate: 60_000, amount: 60_000 }] })),
    'line-sum': ask(subject({ subtotal: 60_000, tax: 11_400, total: 71_400 }, { items: [{ desc: 'A', qty: 1, rate: 50_000, amount: 60_000 }] })),
    'line-unit': ask(subject({ subtotal: 60_000, tax: 11_400, total: 71_400 }, { items: [{ desc: 'A', qty: 1, unit: 'set of 4', rate: 60_000, amount: 60_000 }] })),
    sum: ask(subject({ subtotal: 109_800 })),
    total: ask(subject({ total: 130_782 })),
    tax: ask(subject({ tax: 21_881, total: 131_781 })),
    'tax-reason': ask(subject({ taxRate: 0, tax: 0, total: 109_900 })),
    'line-tax': ask(subject({ subtotal: 60_000, tax: 5700, total: 65_700 }, { items: [{ desc: 'A', qty: 1, rate: 30_000, amount: 30_000, taxRate: 1900, tax: 5700 }, { desc: 'Porto', qty: 1, rate: 30_000, amount: 30_000 }] })),
  };

  it.each(Object.entries(wrong))('is held back for %s', async (code, input) => {
    expect(await heldFor(input)).toContain(code);
  });

  it('names one reason once, and only what is wrong', async () => {
    expect(await heldFor(wrong['customer-postcode']!)).toEqual(['customer-postcode']);
    expect(await heldFor(wrong['line-unit']!)).toEqual(['line-unit']);
  });

  it('names the line that has no rate among others that have one', async () => {
    const outcome = await provider.render(wrong['line-tax']!);
    expect(codesOf(outcome)).toEqual(['line-tax', 'issued-wrong']);
    expect(isDocumentError(outcome) && outcome.says!['de-DE']).toContain('Porto');
  });

  it('names the unit nobody knows', async () => {
    const outcome = await provider.render(wrong['line-unit']!);
    expect(isDocumentError(outcome) && outcome.says!['de-DE']).toContain('set of 4');
  });

  it('says every reason in every language, and hands no file over', async () => {
    const outcome = (await provider.render(ask(subject({ customerPostcode: null, customerCity: null })))) as DocumentError;
    expect(outcome.reasons).toHaveLength(2);
    expect(outcome.detail).toBe(outcome.says!['en-US']);
    for (const line of Object.values(outcome.says!)) expect(line!.length).toBeGreaterThan(10);
  });

  it.each<[string, RenderInput]>([
    ['a private person', ask(subject({ customerPrivate: true, customerPostcode: null }))],
    ['a customer abroad', ask(subject({ customerCountry: 'CH', customerPostcode: null }))],
    ['a small amount', ask(subject({ customerPostcode: null, subtotal: 21_000, tax: 3990, total: 24_990 }, { items: [{ desc: 'A', qty: 1, rate: 21_000, amount: 21_000 }] }))],
    ['a supply exempt from tax', ask(subject({ customerPostcode: null, taxNote: 'exempt', taxRate: 0, tax: 0, total: 109_900 }))],
    ['a small business', ask(subject({ customerPostcode: null, taxRate: 0, tax: 0, total: 109_900 }), {}, { small_business: true })],
  ])('stays an ordinary PDF, kept as the original, for %s', async (_, input) => {
    const file = pdfOf(await draw(input))!;
    expect(file.original).toEqual({ format: 'pdf' });
    expect(text(file).startsWith('%PDF-1.4\n')).toBe(true);
    expect(await provider.check!(input)).toEqual([]);
  });

  it('counts exactly 250.00 as a small amount, and a cent more not', async () => {
    const of = (net: number, tax: number) => ask(subject({ customerPostcode: null, subtotal: net, tax, total: net + tax }, { items: [{ desc: 'A', qty: 1, rate: net, amount: net }] }));
    expect(pdfOf(await draw(of(21_008, 3992)))!.original).toEqual({ format: 'pdf' });
    expect(await heldFor(of(21_009, 3992))).toContain('customer-postcode');
  });

  it('never makes an e-invoice for a customer abroad whose reason for no tax it cannot say', async () => {
    const files = await draw(ask(subject({ customerCountry: 'CH', taxNote: 'reverse-charge', taxRate: 0, tax: 0, total: 109_900 })));
    expect(pdfOf(files)!.original).toEqual({ format: 'pdf' });
  });
});

describe('the rate of 0 % for a small solar system', () => {
  it('is a rate and no exemption in the data, and named on the page', async () => {
    const input = COMPLETE['solar-zero-rate']!;
    const xml = await xmlOf(input);
    expect(xml).toContain('<ram:CategoryCode>Z</ram:CategoryCode>');
    expect(xml).not.toContain('<ram:CategoryCode>E</ram:CategoryCode>');
    expect(xml).not.toContain('ExemptionReason');
    expect(xml).toContain('Steuersatz 0 % nach § 12 Abs. 3 UStG.');
    const html = new TextDecoder().decode((await draw(input)).find((file) => file.format === 'html')!.bytes);
    expect(html).toContain('Steuersatz 0 % nach § 12 Abs. 3 UStG.');
    expect(html).toMatch(/0\s?%<\/[^>]+>\s*<[^>]+>0,00/);
  });
  it('is held where tax was charged all the same, or the law asks for more', async () => {
    expect(await heldFor(ask(subject({ taxNote: 'solar-zero-rate' })))).toContain('tax');
    expect(await heldFor(ask(subject({ taxNote: 'solar-zero-rate', taxRate: 0, tax: 0, total: 109_900, customerCity: null })))).toEqual(['customer-city']);
  });
});

describe('what cancels an invoice', () => {
  it('is an ordinary PDF when the invoice went out as one, or never had an original', async () => {
    for (const others of [[], [{ kind: 'invoice', format: 'pdf', profile: null, number: 'INV-0042' }]]) {
      expect(pdfOf(await draw({ ...COMPLETE.cancellation!, original: { others } }))!.original).toEqual({ format: 'pdf' });
    }
  });
  it('takes the form of the invoice also where e-invoices were turned off since, or begin on a later day', async () => {
    const { cancellation } = COMPLETE;
    const others = [{ kind: 'invoice', format: 'zugferd', profile: 'en16931', number: 'INV-0042' }];
    for (const einvoices_from of ['', '2099-01-01']) {
      const settings = { ...cancellation!.settings, einvoices_from };
      expect(pdfOf(await draw({ ...cancellation!, settings, original: { others } }))!.original).toEqual({ format: 'zugferd', profile: 'en16931' });
      expect(pdfOf(await draw({ ...cancellation!, settings, original: { others: [{ ...others[0]!, format: 'pdf', profile: null }] } }))!.original).toEqual({ format: 'pdf' });
      // Of an invoice nothing was kept of, nothing is kept either; an invoice itself asks the switch alone.
      expect(await provider.render({ ...cancellation!, settings, original: { others: [] } })).toEqual([]);
      expect(await provider.render(ask(subject(), {}, { einvoices_from }))).toEqual([]);
    }
  });
  it('says on the page what it is, which invoice it takes back, and that nothing is to be paid', async () => {
    const html = new TextDecoder().decode((await draw(COMPLETE.cancellation!)).find((file) => file.format === 'html')!.bytes);
    for (const part of ['Stornorechnung', 'VOID-INV-0042', 'INV-0042']) expect(html).toContain(part);
    expect(html).not.toContain('So bezahlen Sie');
  });
});

describe('a cancellation mapped by half', () => {
  const half = (gone: string[], more: Record<string, unknown> = {}) => {
    const one = COMPLETE.cancellation!.subject;
    const fields = Object.fromEntries(Object.entries({ ...one.fields, ...more }).filter(([name]) => !gone.includes(name)));
    return { ...COMPLETE.cancellation!, original: undefined, subject: { ...one, fields, collections: gone.includes('items') ? {} : one.collections } } as unknown as RenderInput;
  };
  const FIGURES = ['subtotal', 'tax', 'total', 'items'];
  it('is refused where it would be a credit note over nothing under the invoice’s number, and says what to map', async () => {
    expect(await provider.render(half(['referenceDate', ...FIGURES]))).toEqual({ code: 'MISSING_SLOT', detail: "a cancellation says all of what it takes back, and this one is mapped by half: map 'referenceDate', 'subtotal', 'tax', 'total', 'items'" });
    expect(await provider.render(half(['referenceDate', 'customerCountry', ...FIGURES], { total: 0 }))).toMatchObject({ code: 'MISSING_SLOT' });
  });
  it('is refused also where it could be an original, for each part of what it takes back that is left out', async () => {
    for (const gone of [['items', 'subtotal', 'tax', 'total'], ['subtotal', 'tax', 'total'], ['items'], ['tax']]) {
      for (const original of [undefined, { others: [] }]) {
        expect(await provider.render({ ...half(gone), original } as RenderInput), gone.join()).toMatchObject({ code: 'MISSING_SLOT', detail: expect.stringContaining(`'${gone.at(-1)!}'`) });
      }
    }
    // A column that is mapped and empty is no mistake of the mapping.
    expect(isDocumentError(await provider.render(half([], { subtotal: null })))).toBe(false);
  });
  it('is drawn as it always was where it has an amount, or a number of its own', async () => {
    expect(isDocumentError(await provider.render(half(['referenceDate'])))).toBe(false);
    expect(isDocumentError(await provider.render(half(['referenceDate', ...FIGURES], { references: 'INV-0041' })))).toBe(false);
  });
  it('is whole in the README, by the names of the shape’s columns', () => {
    const readme = readFileSync(new URL('../../README.md', import.meta.url), 'utf8');
    const entry = JSON.parse(/```json\n(\{\n {2}"kind": "credit-note"[\s\S]*?)```/.exec(readme)![1]!) as { mapping: Record<string, { column?: string; collection?: { columns: Record<string, string> } }> };
    const shape = (manifest.addOn.shapes as unknown as { version: number; name: string; parts: Record<string, { columns: { ref: string }[] }>; documentProfiles: { kind: string; mapping: Record<string, unknown> }[] }[]).find((one) => one.name === 'invoice' && one.version === 4)!;
    const refs = (part: string) => shape.parts[part]!.columns.map((column) => column.ref);
    const { items, customerName, ...fields } = entry.mapping;
    expect(customerName).toBeDefined();
    expect(Object.values(fields).map((one) => one.column!).filter((ref) => !refs('document').includes(ref))).toEqual([]);
    expect(Object.values(items!.collection!.columns).filter((ref) => !refs('lines').includes(ref))).toEqual([]);
    // All the invoice maps, but for what is of the invoice alone.
    const invoice = Object.keys(shape.documentProfiles.find((one) => one.kind === 'invoice')!.mapping);
    const alone = ['number', 'poNumber', 'dueAt', 'terms', 'paid', 'balance', 'status', 'voidedOn', 'payments', 'refunded', 'credited', 'credits'];
    expect(invoice.filter((slot) => !alone.includes(slot) && !(slot in entry.mapping))).toEqual([]);
    const known = new Set(provider.describe('credit-note').slots.map((slot) => slot.id));
    expect(Object.keys(entry.mapping).filter((slot) => !known.has(slot))).toEqual([]);
  });
});

describe('the number of a cancellation', () => {
  const numberOf = async (one: DocumentSubject, settings = {}) => /VOID-[\w-]+|ST-[\w-]+/.exec(new TextDecoder().decode((await draw(ask(one, { kind: 'credit-note' }, settings))).find((file) => file.format === 'html')!.bytes))?.[0];
  it('is a count of its own where the invoices have no number', async () => {
    expect(await numberOf(COUNTED)).toBe('VOID-7');
  });
  it('is never the number of the invoice, not even with the prefix emptied', async () => {
    const own = COMPLETE.cancellation!.subject;
    expect(await numberOf(own, { prefix_cancellation: 'ST-' })).toBe('ST-INV-0042');
    expect(await numberOf(own, { prefix_cancellation: '' })).toBe('VOID-INV-0042');
  });
});

describe('the number the host is told', () => {
  const told = async (input: RenderInput) => [...new Set((await draw(input)).map((file) => file.number))];
  const own = COMPLETE.cancellation!.subject;
  const plain = { kind: 'credit-note', original: undefined };
  it('is what a cancellation printed: on the original, on an ordinary draw and on a copy', async () => {
    expect(await told(COMPLETE.cancellation!)).toEqual(['VOID-INV-0042']);
    expect(await told(ask(own, plain))).toEqual(['VOID-INV-0042']);
    expect(await told(ask(COUNTED, plain))).toEqual(['VOID-7']);
  });
  it('is not said where the host handed over that very number, which is printed as it is', async () => {
    const copy = await draw(ask({ ...own, number: 'VOID-INV-0042' }, { ...plain, copy: true }, { prefix_cancellation: 'ST-' }));
    expect(copy.map((file) => file.number)).toEqual([undefined, undefined]);
    const page = new TextDecoder().decode(copy.find((file) => file.format === 'html')!.bytes);
    expect(page).toContain('VOID-INV-0042');
    expect(page).not.toContain('ST-');
  });
  it('is not said of any other document', async () => {
    expect(await told(COMPLETE.usual!)).toEqual([undefined]);
    expect(await told(ask({ ...own, fields: { ...own.fields, referenceDate: undefined } }, plain))).toEqual([undefined]);
  });
});

describe('languages the PDF has no letters for', () => {
  it('is drawn in German where the law asks for the PDF', async () => {
    const files = await draw(ask(subject({}, {}, { locale: 'ar-EG' })));
    expect(pdfOf(files)!.original!.format).toBe('zugferd');
  });
  it('is the print page, kept as the original, where it does not', async () => {
    const files = await draw(ask(subject({ customerPrivate: true }, {}, { locale: 'ar-EG' })));
    expect(files.map((file) => [file.format, file.original])).toEqual([['html', { format: 'html' }]]);
  });
  it('is drawn all the same when a name itself cannot be, and the page says so, not the web page', async () => {
    const input = ask(subject({ customerName: '上海 GmbH' }));
    expect(await stops(input)).toEqual([]);
    const files = await draw(input);
    expect(pdfOf(files)!.original!.format).toBe('zugferd');
    expect(await xmlOf(input)).toContain('<ram:Name>上海 GmbH</ram:Name>');
    const html = new TextDecoder().decode(files.find((file) => file.format === 'html')!.bytes);
    expect(html).toContain('上海 GmbH');
    expect(html).not.toContain(wordsFor('de-DE').lettersReplaced);
  });
  it('stays in its own language where only a name is the trouble', async () => {
    const html = async (locale: string) => new TextDecoder().decode((await draw(ask(subject({ customerName: 'Кафе' }, {}, { locale })))).find((file) => file.format === 'html')!.bytes);
    expect(await html('fr-FR')).toContain(wordsFor('fr-FR').invoiceTo);
    expect(await html('zh-CN')).toContain(wordsFor('de-DE').invoiceTo);
  });
});

describe('the check before an invoice is issued', () => {
  it('finds the same reasons on a draft, but not what issuing fills in', async () => {
    const { original: _, ...draft } = ask(subject({ issuedAt: null, dueAt: null, status: 'draft', customerPostcode: null }, {}, { number: null as never }));
    expect((await provider.check!(draft)).map((reason) => reason.code)).toEqual(['customer-postcode']);
  });
  it('asks a draft for its terms: without them it would go out with no day due', async () => {
    const { original: _, ...draft } = ask(subject({ issuedAt: null, dueAt: null, terms: null, status: 'draft' }, {}, { number: null as never }));
    expect((await provider.check!(draft)).map((reason) => reason.code)).toEqual(['due']);
  });
  it('says that a customer has no name also where no e-invoice is asked for: nothing could be drawn', async () => {
    const nobody = ask(subject({ customerName: '', customerPrivate: true }));
    expect((await provider.check!(nobody)).map((reason) => reason.code)).toEqual(['customer-name']);
    expect(isDocumentError(await provider.render(nobody))).toBe(true);
  });
  it('answers before the day e-invoices begin, and asks nothing for a private person', async () => {
    const early = (fields: Record<string, unknown>) => ask(subject({ customerCity: null, ...fields }), {}, { einvoices_from: '2030-01-01' });
    expect((await provider.check!(early({ issuedAt: null, status: 'draft' }))).map((reason) => reason.code)).toEqual(['customer-city']);
    // One that went out before that day has no original, and lacks nothing.
    expect(await provider.check!(early({}))).toEqual([]);
    expect(await provider.check!(ask(subject({ customerCity: null, customerPrivate: true })))).toEqual([]);
  });
});

describe('an invoice whose original is gone', () => {
  // Nothing was kept of it: an older backup of the host's own data was put back.
  const gone = async (input: RenderInput, notBefore = '2027-01-12', others: NonNullable<RenderInput['original']>['others'] = []) => provider.check!({ ...input, original: { others, missing: { notBefore } } });
  const codes = async (...args: Parameters<typeof gone>) => (await gone(...args)).map((reason) => reason.code);

  it('is named with its number, by one reason alone', async () => {
    const reasons = await gone(ask(subject()));
    expect(reasons.map((reason) => [reason.code, reason.about])).toEqual([['original-missing', 'invoice']]);
    expect(reasons[0]!.text['en-US']).toBe('INV-0042 was issued while e-invoices were on, but its e-invoice is not here. This can happen when an older backup was put back. What opens now is newly drawn. If your customer already received an invoice, that one counts: take it from your sent mail.');
    for (const text of Object.values(reasons[0]!.text)) expect(text).toContain('INV-0042');
  });
  it('is missing too where the law asks for one that today’s details do not carry; no other reason is given', async () => {
    expect(await codes(ask(subject({ customerCity: null, customerVatId: 'DE12' })))).toEqual(['original-missing']);
  });
  it('is not one that would be an ordinary PDF', async () => {
    expect(await codes(ask(subject({ customerPrivate: true, customerCity: null })))).toEqual([]);
  });
  it('is never one from before e-invoices began, nor from that very day', async () => {
    for (const issuedAt of ['2026-06-30', '2026-12-31', '2027-01-01']) expect(await codes(ask(subject({ issuedAt })), '2027-01-12')).toEqual([]);
    expect(await codes(ask(subject({ issuedAt: '2027-01-02' })), '2027-01-02')).toEqual(['original-missing']);
  });
  it('is never one that may have gone out before that, dated later', async () => {
    for (const notBefore of ['2026-06-30', '2026-12-31', '2027-01-01']) expect(await codes(ask(subject()), notBefore)).toEqual([]);
  });
  it('is not asked for while e-invoices are off, elsewhere than in Germany, of a draft, or without a number', async () => {
    expect(await codes(ask(subject(), {}, { einvoices_from: '' }))).toEqual([]);
    expect(await codes(ask(subject(), {}, { seller_country: 'AT' }))).toEqual([]);
    expect(await codes(ask(subject({ status: 'draft' })))).toEqual([]);
    expect(await codes(ask(subject({}, {}, { number: null as never })))).toEqual([]);
    expect(await codes(ask(subject({ customerCountry: undefined })))).toEqual([]);
  });
  it('of a cancellation is known by the invoice’s own: an e-invoice, or it can’t be told', async () => {
    const own = COMPLETE.cancellation!;
    const made = { kind: 'invoice', format: 'zugferd', profile: 'en16931', number: 'INV-0042' };
    const reasons = await gone(own, '2027-01-12', [made]);
    expect(reasons.map((reason) => reason.code)).toEqual(['original-missing']);
    expect(reasons[0]!.text['de-DE']).toMatch(/^VOID-INV-0042 /);
    expect(await codes(own)).toEqual([]);
    expect(await codes(own, '2027-01-12', [{ ...made, format: 'pdf', profile: null }])).toEqual([]);
    expect(await codes(own, '2027-01-01', [made])).toEqual([]);
    expect(await codes({ ...own, settings: { ...own.settings, einvoices_from: '2027-01-20' } }, '2027-01-21', [made])).toEqual([]);
    expect(await codes({ ...own, settings: { ...own.settings, einvoices_from: '' } }, '2027-01-12', [made])).toEqual([]);
  });
});

describe('asked by the very save that issues it', () => {
  it('says what is wrong, and nothing of a void: it can still be put right on the invoice', async () => {
    const bad = ask(subject({ customerVatId: 'DE12', customerPostcode: null }));
    expect((await provider.check!({ ...bad, original: { others: [], first: true } })).map((reason) => reason.code)).toEqual(['customer-postcode', 'customer-vat-form']);
    expect((await provider.check!(bad)).map((reason) => reason.code)).toEqual(['customer-postcode', 'customer-vat-form', 'issued-wrong']);
  });
});

describe('a number that may be a VAT ID or a tax number', () => {
  const page = async (input: RenderInput) => new TextDecoder().decode((await draw(input)).find((file) => file.format === 'html')!.bytes);
  const of = (customerTaxNumber: string, more: Record<string, unknown> = {}) => ask(subject({ customerTaxNumber, taxBy: 'rate', ...more }));
  it('is a VAT ID, on the page as in the data, where it reads as one', async () => {
    expect(await page(of('DE 123 456 788'))).toContain('USt-IdNr. DE 123 456 788');
    expect(await xmlOf(of('DE 123 456 788'))).toMatch(/<ram:BuyerTradeParty>.*<ram:ID schemeID="VA">DE123456788<\/ram:ID>.*<\/ram:BuyerTradeParty>/);
  });
  it('is asked about where it was meant as one and is mistyped', async () => {
    for (const mistyped of ['DE12345678', 'ATU1234567', 'AT12345678', 'HR1234567890', 'ESB1234567', 'FR4073282932', 'XI12345678']) expect(await heldFor(of(mistyped)), mistyped).toEqual(['customer-vat-form']);
  });
  it('is no VAT ID for beginning with the letters of a country', async () => {
    for (const other of ['HRB 12345', 'HR 123456', 'HR-Nr. 123', 'BELEG 5', 'SIRET 732 829 320 00074', 'SIREN 732829320', 'DE-HRB 12345']) {
      expect(await stops(of(other)), other).toEqual([]);
      expect(pdfOf(await draw(of(other)))!.original!.format, other).toBe('zugferd');
      expect(await page(of(other))).toContain(`Steuernummer ${other}`);
    }
  });
  it('is a tax number where it is one, and a VAT ID on every invoice that has one, whatever its rates', async () => {
    expect(await page(of('48/123/45678'))).toContain('Steuernummer 48/123/45678');
    expect(await page(of('DE 123 456 788', { taxBy: null }))).toContain('USt-IdNr. DE 123 456 788');
    expect(await page(of('US 12-3456789'))).toContain('Steuernummer US 12-3456789');
  });
  it('holds no cancellation of an invoice that went out with it', async () => {
    const { cancellation } = COMPLETE;
    const fields = { ...cancellation!.subject.fields, customerTaxNumber: 'DE12345678' };
    expect(pdfOf(await draw({ ...cancellation!, subject: { ...cancellation!.subject, fields } }))!.original!.format).toBe('zugferd');
  });
});

describe('a line without a rate of its own', () => {
  const lines = (own: number | null) => [{ desc: 'Gestaltung', qty: 1, rate: 60_000, amount: 60_000, taxRate: own, tax: own === null ? null : 11_400 }, { desc: 'Porto', qty: 1, rate: 49_900, amount: 49_900 }];
  it('has the invoice’s where no line has one', async () => {
    expect(await xmlOf(ask(subject({}, { items: lines(null) })))).toContain('<ram:RateApplicablePercent>19</ram:RateApplicablePercent>');
  });
  it('is asked about where another line has one: the page shows none for it', async () => {
    expect(await heldFor(ask(subject({ tax: 11_400, total: 121_300 }, { items: lines(1900) })))).toContain('line-tax');
  });
});

describe('what the customer owes the tax of', () => {
  it('has that one reason, not a line’s own beside it', async () => {
    const input = COMPLETE['reverse-charge-and-an-exempt-line']!;
    const html = new TextDecoder().decode((await draw(input)).find((file) => file.format === 'html')!.bytes);
    expect(html).not.toContain('§ 4 Nr. 21');
    expect(await xmlOf(input)).not.toContain('§ 4 Nr. 21');
  });
});

describe('a business that became a small one since', () => {
  it('takes back an e-invoice of before with an e-invoice, tax and all', async () => {
    for (const name of ['cancellation', 'credit-of-a-part']) {
      const input = { ...COMPLETE[name]!, settings: { ...COMPLETE[name]!.settings, small_business: true } };
      expect(pdfOf(await draw(input))!.original, name).toEqual({ format: 'zugferd', profile: 'en16931' });
      expect(await xmlOf(input), name).toContain('<ram:RateApplicablePercent>19</ram:RateApplicablePercent>');
    }
  });
});

describe('what takes back an invoice of a business that was a small one', () => {
  const now = COMPLETE['cancellation-was-a-small-business']!;
  const html = async (input: RenderInput) => new TextDecoder().decode((await draw(input)).find((file) => file.format === 'html')!.bytes);
  it('says that no tax was charged, on the page and in the data, and names no rule it cannot know', async () => {
    for (const name of ['cancellation-was-a-small-business', 'credit-was-a-small-business']) {
      const input = COMPLETE[name]!;
      expect(await html(input), name).toContain('Es wurde keine Umsatzsteuer berechnet, daher wird auch keine berichtigt.');
      expect(await html(input), name).not.toContain('§ 19');
      expect(await xmlOf(input), name).toMatch(/<ram:ExemptionReason>Es wurde keine Umsatzsteuer berechnet, daher wird auch keine berichtigt\.<\/ram:ExemptionReason>/);
    }
  });
  it('says § 19 as long as the business is a small one', async () => {
    const small = { ...now, settings: { ...now.settings, small_business: true } };
    expect(await html(small)).toContain('§ 19 UStG');
    expect(await html(small)).not.toContain('Es wurde keine Umsatzsteuer berechnet');
  });
  it('says it of no invoice, of none that gives its own reason, nor where tax was charged', async () => {
    const sentence = 'Es wurde keine Umsatzsteuer berechnet';
    expect(await html(ask(subject({ taxRate: 0, tax: 0, total: 109_900, customerPrivate: true })))).not.toContain(sentence);
    for (const name of ['cancellation', 'cancellation-reverse-charge', 'cancellation-solar-zero-rate', 'credit-of-a-part', 'credit-reverse-charge', 'credit-of-an-exempt-line']) expect(await html(COMPLETE[name]!), name).not.toContain(sentence);
  });
  it('names the customer’s order number, as the invoice did', async () => {
    expect(await html(now)).toContain('4500012345');
    expect(await xmlOf(now)).toContain('<ram:BuyerOrderReferencedDocument><ram:IssuerAssignedID>4500012345</ram:IssuerAssignedID>');
  });
});

describe('what takes an e-invoice back for a business that became a small one', () => {
  it('is held where something is missing, like anybody’s', async () => {
    const one = COMPLETE.cancellation!;
    const input = { ...one, settings: { ...one.settings, small_business: true }, subject: { ...one.subject, fields: { ...one.subject.fields, customerPostcode: null } } };
    expect(await heldFor(input)).toEqual(['customer-postcode']);
  });
});

describe('a currency', () => {
  it('of three decimals has no e-invoice, on an invoice and on what takes one back', async () => {
    expect(await heldFor(ask(subject({ currency: 'KWD', subtotal: 1_099_000, tax: 208_810, total: 1_307_810 }, { items: [{ desc: 'Gestaltung', qty: 1, rate: 1_099_000, amount: 1_099_000 }] })))).toEqual(['currency']);
    const { cancellation } = COMPLETE;
    expect(await heldFor({ ...cancellation!, subject: { ...cancellation!.subject, fields: { ...cancellation!.subject.fields, currency: 'KWD' } } })).toContain('currency');
  });
});

describe('an invoice that went out and is held back', () => {
  const codes = async (input: RenderInput) => {
    const outcome = await provider.render(input);
    // The check says the same of it, and so does the mail that failed.
    expect(await provider.check!({ ...input, original: undefined })).toEqual(isDocumentError(outcome) ? outcome.reasons : []);
    if (isDocumentError(outcome)) for (const [tag, text] of Object.entries(outcome.says!)) for (const reason of outcome.reasons!) expect(text).toContain(reason.text[tag as keyof typeof reason.text]);
    return codesOf(outcome);
  };
  it('says so where something is there and wrong: it can only be voided and written anew', async () => {
    expect(await codes(ask(subject({ customerVatId: 'DE12' })))).toEqual(['customer-vat-form', 'issued-wrong']);
    expect(await codes(ask(subject({ customerName: 'STRAẞE GmbH' })))).toEqual([]);
    expect(await codes(ask(subject({ customerCity: null }), {}, { iban: 'DE12' }))).toContain('issued-wrong');
  });
  it('does not where something was empty: that can still be filled in', async () => {
    expect(await codes(ask(subject({ customerCity: null, customerPostcode: null }), {}, { seller_street: '' }))).not.toContain('issued-wrong');
  });
  it('says so of an empty value too, once the rest of its address is another one', async () => {
    const input = ask(subject({ customerCity: null, customerPostcode: null }), {}, { seller_city: '' });
    const parted = async (...names: string[]) => codesOf(await provider.render({ ...input, original: { others: [], parted: names } }));
    expect(await parted()).toEqual(['seller-city', 'customer-postcode', 'customer-city']);
    expect(await parted('customerCity')).toEqual(['seller-city', 'customer-postcode', 'customer-city', 'issued-wrong']);
    expect(await parted('seller_city')).toContain('issued-wrong');
    // Parted, and nobody asks for it: no reason of ours.
    expect(await parted('iban', 'customerVatId')).not.toContain('issued-wrong');
    expect((await provider.check!({ ...input, original: { others: [], parted: ['customerCity'] } })).map((reason) => reason.code)).toContain('issued-wrong');
  });
  it('does not of a draft, nor of what cancels an invoice', async () => {
    const draft = ask(subject({ customerVatId: 'DE12', issuedAt: null, status: 'draft' }));
    expect((await provider.check!(draft)).map((reason) => reason.code)).toEqual(['customer-vat-form']);
    const own = COMPLETE.cancellation!;
    const taking = { ...own, subject: { ...own.subject, fields: { ...own.subject.fields, customerCountry: 'GERMANY' } } };
    expect(codesOf(await provider.render(taking))).toEqual([]);
    const lacking = { ...own, subject: { ...own.subject, fields: { ...own.subject.fields, customerPostcode: null, currency: 'KWD' } } };
    expect(codesOf(await provider.render(lacking))).toEqual(['customer-postcode', 'currency']);
    // The VAT ID stays as the invoice went out with it.
    const same = { ...own, subject: { ...own.subject, fields: { ...own.subject.fields, customerVatId: 'ATU1234567' } } };
    expect(await xmlOf(same)).toContain('ATU1234567');
  });
});

describe('text that was pasted', () => {
  const line = (desc: string, more: Record<string, unknown> = {}) => ask(subject({ subtotal: 60_000, tax: 11_400, total: 71_400, ...more }, { items: [{ desc: 'Gestaltung', qty: 1, rate: 30_000, amount: 30_000 }, { desc, qty: 1, rate: 30_000, amount: 30_000 }] }));
  const page = (files: readonly RenderedDocument[]) => new TextDecoder().decode(files.find((file) => file.format === 'html')!.bytes);
  const onDraft = ({ original: _, ...input }: RenderInput) => provider.check!({ ...input, subject: { ...input.subject, fields: { ...input.subject.fields, issuedAt: null, status: 'draft' } } });

  it.each<[string, string, string]>([
    ['letters in two pieces', 'Ba\u0308ckerei Lo\u0308we', 'Bäckerei Löwe'],
    ['a space of no width', 'Bäckerei\u200b Lö\u200bwe', 'Bäckerei Löwe'],
    ['a byte-order mark and a mark of direction', '\ufeffBäckerei Löwe\u200e', 'Bäckerei Löwe'],
    ['a place to break a word', 'Bäcke\u00adrei Löwe', 'Bäckerei Löwe'],
    ['a thin space', 'Bäckerei\u2009Löwe', 'Bäckerei Löwe'],
    ['control characters', 'Bäckerei\u0007 Löwe\u0000', 'Bäckerei Löwe'],
    ['letters cast as one', 'O\ufb03ce Löwe', 'Office Löwe'],
  ])('is put right on the page and in the data alike: %s', async (_, typed, read) => {
    const input = ask(subject({ customerName: typed }));
    expect(await provider.check!(input)).toEqual([]);
    expect(await xmlOf(input)).toContain(`<ram:Name>${read}</ram:Name>`);
    expect(page(await draw(input))).toContain(read);
    expect(pdfOf(await draw(input))!.bytes).toEqual(pdfOf(await draw(ask(subject({ customerName: read }))))!.bytes);
  });

  it('spells a copy as its original does, and leaves every other document as it was given', async () => {
    const { original: _, ...plain } = ask(subject({ customerName: 'Lo\u0308we GmbH' }));
    expect(page(await draw({ ...plain, copy: true }))).toContain('Löwe GmbH');
    expect(page(await draw(plain))).toContain('Lo\u0308we GmbH');
  });

  it('keeps the marks that join letters where a script needs them', async () => {
    const files = await draw(ask(subject({ customerName: 'می\u200cخواهم', customerPrivate: true })));
    expect(page(files)).toContain('می\u200cخواهم');
  });

  it('is no reason to hold anything back, whatever letter it has and wherever it stands', async () => {
    for (const input of [line('Montage → Hamburg'), line('Rabatt\u0336 alt'), ask(subject({ customerCity: 'Köln ✓' })), ask(subject(), {}, { footer: 'Danke ♥' }), ask(subject({ title: 'Teil ①' }))]) {
      expect(await onDraft(input)).toEqual([]);
      expect(pdfOf(await draw(input))!.original!.format).toBe('zugferd');
    }
  });

  it('is worth a look before it is sent where nobody could read whom it is for', async () => {
    const hints = async (fields: Record<string, unknown>) => (await onDraft(ask(subject(fields)))).map(({ code, about, hint, text }) => [code, about, hint, text['en-US'].match(/“(.*)”/)![1]]);
    expect(await hints({ customerName: '株式会社 Müller' })).toEqual([['customer-name-letters', 'customer', true, '???? Müller']]);
    expect(await hints({ customerLines: ['شارع 5'] })).toEqual([['customer-address-letters', 'customer', true, '???? 5, 50667 Köln']]);
    expect(await hints({ customerName: '王', customerCity: '北京' })).toEqual([['customer-name-letters', 'customer', true, '?'], ['customer-address-letters', 'customer', true, 'Mühlenweg 3, 50667 ??']]);
    // Written in Latin letters it can be read, and a question mark of its own is one.
    for (const customerName of ['Кафе Жук', 'Καφέ Αθήνα', 'Wer? Was？ GmbH', 'Łódź ✓']) expect(await hints({ customerName }), customerName).toEqual([]);
    // On an invoice the law asks no PDF for, the page has every letter.
    expect(await hints({ customerName: '王', customerPrivate: true })).toEqual([]);
    // It is made all the same, and what does hold it back is said alone.
    expect(pdfOf(await draw(ask(subject({ customerName: '王' }))))!.original!.format).toBe('zugferd');
    expect((await onDraft(ask(subject({ customerName: '王', customerCity: null })))).map((one) => [one.code, one.hint])).toEqual([['customer-city', undefined]]);
  });

  it('stays within what the host reads, however much is wrong', async () => {
    const items = Array.from({ length: 300 }, (_, at) => ({ desc: `→ ${'Lang '.repeat(60)}${String(at)}`, qty: 1, unit: `unit ${'x'.repeat(50)}${String(at)}`, rate: 100, amount: 7 }));
    const outcome = (await provider.render(ask(subject({ customerName: '', customerLines: [], customerPostcode: null, customerCity: null, customerCountry: null, customerVatId: 'x', serviceFrom: null, serviceTo: null, dueAt: null, terms: null, title: '①', taxNote: 'reverse-charge' }, { items }), {}, { seller_street: '', seller_postcode: '', seller_city: '', vat_id: 'x', tax_number: '', iban: 'x', footer: '♥' }))) as DocumentError;
    expect(outcome.reasons!.length).toBeGreaterThan(12);
    expect(outcome.reasons!.length).toBeLessThanOrEqual(20);
    for (const text of [...Object.values(outcome.says!), ...outcome.reasons!.flatMap((reason) => Object.values(reason.text))]) expect(text!.length).toBeLessThanOrEqual(4000);
  });
});

/*
 * THE RULE ITSELF, not one case of it: an invoice's lines are locked once it is
 * issued, so whatever the check lets through has to be drawable, and whatever
 * the draw refuses has to have been said before.
 */
describe('whatever the check passes can be drawn', () => {
  let seed = 112;
  const roll = (most: number): number => ((seed = (Math.imul(seed, 1_103_515_245) + 12_345) >>> 0) >>> 16) % most;
  const pick = <T,>(from: readonly T[]): T => from[roll(from.length)]!;
  const TEXTS = ['', null, 'Müller & Söhne', 'Montage → Hamburg', 'Lo\u0308we', 'a\u200bb', '上海', 'Işık Ğ', 'x'.repeat(900), '🦁', '≥ 5', 'STRAẞE', 'A\u0301\u0336', ']]> <b>', 'مرحبا', 'Žižkov\tŘ', '\ud800', '①②③', 'U\u202eTF', '\u00a0', 7, true] as const;
  const DAYS = [null, '', '2027-01-12', '2026-12-31', '2027-02-30', 'soon', '2027-01-12T08:00:00Z'] as const;
  const some = (): RenderInput => {
    const items = Array.from({ length: roll(4) }, () => ({ desc: pick(TEXTS), qty: pick([1, 2.5, 0, -1, null, 'x']), unit: pick(['', 'h', 'kg', ...TEXTS]), rate: pick([60_000, 0, -5, 25_000]), amount: pick([60_000, 0, 50_000, null]), discount: pick([null, 0, 10]), discountKind: pick(['percent', 'amount', null]), taxRate: pick([undefined, 1900, 0]), exemptReason: pick([undefined, '', '§ 4 →']), options: pick([undefined, ['Raum', '→']]), date: pick(DAYS), share: pick([null, 50]) }));
    const sound = [{ desc: pick(['Gestaltung', 'Lo\u0308we', 'a → b', '√']), qty: 1, rate: 60_000, amount: 60_000 }];
    // Half of them sound but for a text or two, or almost none would get past the check.
    const fields = roll(2) === 0
      ? { subtotal: 60_000, tax: 11_400, total: 71_400, [pick(['customerName', 'customerCity', 'title', 'poNumber', 'customerContact', 'taxNoteText', 'notes'])]: pick(TEXTS), customerPrivate: pick([true, false]) }
      : { customerName: pick(TEXTS), customerLines: pick([[], ['Weg 1'], ['→ 3']]), customerPostcode: pick(['50667', null, '①']), customerCountry: pick(['DE', 'CH', 'FR', null, 'Deutschland', '→']), customerPrivate: pick([true, false]), customerVatId: pick([null, 'FR40303265045', '→']), currency: pick(['EUR', 'JPY', 'KWD', '€', '₿', null]), taxNote: pick([null, 'exempt', 'reverse-charge', 'solar-zero-rate', '→']), terms: pick([null, 'net14', 'in 9 → Tagen']), dueAt: pick(DAYS), serviceFrom: pick(DAYS), taxRate: pick([1900, 0, null]), tax: pick([0, 20_881, null]), total: pick([130_781, 109_900, 0, null]), title: pick(TEXTS) };
    return ask(subject(fields, { items: 'customerLines' in fields ? items : sound }, { locale: pick(['de-DE', 'en-US', 'cs-CZ', 'ar-EG', 'zh-CN', 'fr-FR']) }), { formats: pick([['html', 'pdf'], ['pdf'], ['html']]) }, { small_business: pick([false, false, true]), footer: pick(['Danke', 'Danke', '♥']), prefix_cancellation: pick(['', 'ST-', '→']) });
  };

  it('over two thousand made-up invoices, good and bad, as drafts and as issued', async () => {
    let passed = 0;
    let stopped = 0;
    for (let at = 0; at < 2000; at += 1) {
      const input = some();
      const { original: _, ...asked } = input;
      const draft = { ...asked, subject: { ...asked.subject, fields: { ...asked.subject.fields, issuedAt: null, status: 'draft' } } };
      const before = await stops(draft);
      expect(before.length).toBeLessThanOrEqual(20);
      const after = await provider.render(input);
      const says = `${String(at)}: ${JSON.stringify(input.subject.fields)} ${JSON.stringify(input.subject.collections['items'])} ${isDocumentError(after) ? after.detail : ''}`;
      expect(before.map((reason) => reason.code), says).toEqual(isDocumentError(after) ? before.length === 0 ? ['a refusal nobody was told of'] : before.map((reason) => reason.code) : []);
      expect(before.map((reason) => reason.code), says).not.toContain('undrawn');
      if (isDocumentError(after)) {
        const codes = (after.reasons ?? []).map((reason) => reason.code);
        if (codes.includes('issued-wrong')) expect(codes.at(-1)).toBe('issued-wrong');
        stopped += 1;
        if (after.code === 'HELD') expect(before, says).toEqual(after.reasons!.filter((reason) => reason.code !== 'issued-wrong'));
      } else if (after.length > 0) passed += 1;
    }
    expect(passed).toBeGreaterThan(400);
    expect(stopped).toBeGreaterThan(150);
  }, 120_000);
});

describe('a copy of an invoice that has an original', () => {
  it('says it is one, and of which day, and stands as the invoice stands today', () => {
    const { original: _, ...plain } = ask(subject({ paid: 130_781, balance: 0, status: 'paid' }));
    const files = renderSync({ ...plain, copy: true }) as readonly RenderedDocument[];
    expect(new TextDecoder().decode(files[0]!.bytes)).toContain('Kopie');
    expect(files[0]!.filename).toContain('-copy.');
  });
});

describe('the reasons', () => {
  it.each([...REASON_CODES])('%s is said in all eight languages, in a sentence of its own', (code) => {
    const { text: said } = reasonOf(code, 'x');
    expect(Object.keys(said)).toHaveLength(8);
    expect(new Set(Object.values(said)).size).toBe(8);
    for (const line of Object.values(said)) {
      expect(line).not.toContain('{');
      expect(line).toMatch(/([.。]|[:：] ?x)$/);
    }
  });
});
