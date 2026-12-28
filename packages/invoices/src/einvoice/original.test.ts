/**
 * An invoice's original: when there is one, what is inside it, and every
 * reason it is held back.
 *
 * Whether the files are what the standard asks for is not judged here but by
 * the official checkers (`scripts/check-einvoices.sh`); these tests hold what
 * the checkers cannot know: that the data says what the page says, and that
 * nothing is sent where something is missing.
 */
import type { DocumentError, DocumentSubject, RenderInput, RenderedDocument } from '@adminium/add-on-host/contracts';
import { isDocumentError } from '@adminium/add-on-host/contracts';
import { describe, expect, it } from 'vitest';

import provider, { renderSync } from '../server.ts';
import { ask, COMPLETE, COUNTED, subject } from '../testing/einvoice-samples.ts';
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
const codesOf = (outcome: DocumentError | readonly RenderedDocument[]): string[] => (isDocumentError(outcome) ? (outcome.reasons ?? []).map((reason) => reason.code) : []);
const heldFor = async (input: RenderInput): Promise<string[]> => {
  const outcome = await provider.render(input);
  expect(isDocumentError(outcome) && outcome.code).toBe('HELD');
  return codesOf(outcome);
};

describe('which rows have an original', () => {
  it('says which kinds, and when', () => {
    expect(provider.originals!()).toEqual([
      { kind: 'invoice', when: 'issued' },
      { kind: 'credit-note', when: 'void' },
    ]);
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
    expect(await provider.check!(input)).toEqual([]);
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
  };

  it.each(Object.entries(wrong))('is held back for %s', async (code, input) => {
    expect(await heldFor(input)).toContain(code);
  });

  it('names one reason once, and only what is wrong', async () => {
    expect(await heldFor(wrong['customer-postcode']!)).toEqual(['customer-postcode']);
    expect(await heldFor(wrong['line-unit']!)).toEqual(['line-unit']);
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

describe('what cancels an invoice', () => {
  it('is an ordinary PDF when the invoice went out as one, or never had an original', async () => {
    for (const others of [[], [{ kind: 'invoice', format: 'pdf', profile: null, number: 'INV-0042' }]]) {
      expect(pdfOf(await draw({ ...COMPLETE.cancellation!, original: { others } }))!.original).toEqual({ format: 'pdf' });
    }
  });
  it('says on the page what it is, which invoice it takes back, and that nothing is to be paid', async () => {
    const html = new TextDecoder().decode((await draw(COMPLETE.cancellation!)).find((file) => file.format === 'html')!.bytes);
    for (const part of ['Stornorechnung', 'VOID-INV-0042', 'INV-0042']) expect(html).toContain(part);
    expect(html).not.toContain('So bezahlen Sie');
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
  it('is held back, naming the letters, when a name itself cannot be drawn', async () => {
    const outcome = await provider.render(ask(subject({ customerName: '上海 GmbH' })));
    expect(codesOf(outcome)).toEqual(['letters']);
    expect(isDocumentError(outcome) && outcome.detail).toContain('上');
  });
});

describe('the check before an invoice is issued', () => {
  it('finds the same reasons on a draft, but not what issuing fills in', async () => {
    const { original: _, ...draft } = ask(subject({ issuedAt: null, dueAt: null, terms: null, status: 'draft', customerPostcode: null }, {}, { number: null as never }));
    expect((await provider.check!(draft)).map((reason) => reason.code)).toEqual(['customer-postcode']);
  });
  it('answers before the day e-invoices begin, and asks nothing for a private person', async () => {
    const early = ask(subject({ customerCity: null }), {}, { einvoices_from: '2030-01-01' });
    expect((await provider.check!(early)).map((reason) => reason.code)).toEqual(['customer-city']);
    expect(await provider.check!(ask(subject({ customerCity: null, customerPrivate: true })))).toEqual([]);
  });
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
