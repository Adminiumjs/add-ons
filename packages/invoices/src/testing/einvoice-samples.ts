/**
 * Invoices an e-invoice is made of, one for each way an invoice can be: the
 * tests read them, and so do the official checkers (`scripts/check-einvoices.sh`).
 * Everybody in them is made up.
 */
import type { DocumentSubject, RenderInput } from '@adminium/add-on-host/contracts';

type Fields = Record<string, unknown>;

export const SELLER: Readonly<Record<string, unknown>> = {
  business_name: 'Studio Nordlicht',
  business_lines: ['Hafenstraße 12', '20457 Hamburg'],
  tax_name: 'USt.',
  tax_number: '48/123/45678',
  payment_instructions: 'Bitte überweisen Sie den Betrag ohne Abzug.',
  footer: 'Vielen Dank für Ihren Auftrag.',
  seller_street: 'Hafenstraße 12',
  seller_postcode: '20457',
  seller_city: 'Hamburg',
  seller_country: 'DE',
  vat_id: 'DE123456788',
  iban: 'DE89 3704 0044 0532 0130 00',
  bic: 'COBADEFFXXX',
  account_holder: 'Studio Nordlicht',
  contact_name: 'Jule Brandt',
  contact_phone: '+49 40 555 0100',
  contact_email: 'rechnung@nordlicht.example',
  einvoices_from: '2027-01-01',
};

export function subject(fields: Fields = {}, collections: Record<string, Fields[]> = {}, over: Partial<DocumentSubject> = {}): DocumentSubject {
  return {
    now: { iso: '2027-01-12T09:15:00.000Z', timezone: 'Europe/Berlin' },
    locale: 'de-DE',
    currency: 'EUR',
    business: { name: 'Studio Nordlicht', lines: ['Hafenstraße 12', '20457 Hamburg'] },
    entity: null,
    number: 'INV-0042',
    fields: {
      // Adminium fills this slot for every document, whether or not the app maps it.
      number: over.number === undefined ? 'INV-0042' : (over.number ?? undefined),
      customerName: 'Bäckerei Löwe & Söhne GmbH',
      customerContact: 'Amara Okafor',
      customerEmail: 'buchhaltung@loewe.example',
      customerLines: ['Mühlenweg 3'],
      customerPostcode: '50667',
      customerCity: 'Köln',
      customerCountry: 'DE',
      customerPrivate: false,
      customerVatId: null,
      customerTaxNumber: null,
      title: 'Neuer Auftritt, erste Stufe',
      issuedAt: '2027-01-12',
      dueAt: '2027-01-26',
      serviceFrom: '2026-12-01',
      serviceTo: '2026-12-31',
      terms: 'net14',
      currency: 'EUR',
      taxName: 'USt.',
      taxRate: 1900,
      subtotal: 109_900,
      tax: 20_881,
      total: 130_781,
      paid: 0,
      balance: 130_781,
      status: 'sent',
      ...fields,
    },
    collections: {
      items: [
        { desc: 'Markenstrategie', qty: 1, rate: 60_000, discountKind: 'amount', discount: 0, amount: 60_000 },
        { desc: 'Logo und Schriften', qty: 2, rate: 25_000, discountKind: 'amount', discount: 1, amount: 49_900 },
      ],
      payments: [],
      ...collections,
    },
    ...over,
  };
}

export function ask(one: DocumentSubject, over: Partial<RenderInput> = {}, settings: Fields = {}): RenderInput {
  return { kind: 'invoice', subject: one, formats: ['html', 'pdf'], paper: 'a4', settings: { ...SELLER, ...settings }, original: { others: [] }, ...over };
}

const CANCELS: Fields = { status: undefined, dueAt: undefined, terms: undefined, paid: undefined, balance: undefined, references: 'INV-0042', referenceDate: '2027-01-12', issuedAt: '2027-01-20' };
const cancelled = (fields: Fields = {}): DocumentSubject => subject({ ...CANCELS, ...fields }, {}, { now: { iso: '2027-01-20T09:15:00.000Z', timezone: 'Europe/Berlin' } });
/** The same of an app whose invoices have no number of their own: Adminium counts. */
export const COUNTED: DocumentSubject = subject(CANCELS, {}, { number: '7', now: { iso: '2027-01-20T09:15:00.000Z', timezone: 'Europe/Berlin' } });
const OF_AN_EINVOICE = { others: [{ kind: 'invoice', format: 'zugferd', profile: 'en16931', number: 'INV-0042' }] };

const vat3 = (note: string, lines: Fields[], figures: Fields): DocumentSubject => subject({ taxRate: null, taxNote: note === '' ? null : note, ...figures }, { items: lines });

/** Two rates, each worked out once from all its lines: by line it would come to 18.99 and 0.75. */
export const BY_RATE: { lines: Fields[]; figures: Fields } = {
  lines: [
    ...Array.from({ length: 3 }, (_, at) => ({ desc: `Gestaltung, Teil ${String(at + 1)}`, qty: 1, rate: 3333, amount: 3333, taxRate: 1900, tax: 633 })),
    ...Array.from({ length: 3 }, (_, at) => ({ desc: `Heft ${String(at + 1)}`, qty: 1, rate: 350, amount: 350, taxRate: 700, tax: 25 })),
  ],
  figures: { taxBy: 'rate', subtotal: 11_049, tax: 1974, total: 13_023 },
};

/** An order sent to the door, with one rate for the goods and the way. */
export const DELIVERED: { lines: Fields[]; figures: Fields } = {
  lines: [{ desc: '500 × Visitenkarten', rate: 7096, amount: 7096 }],
  figures: { taxRate: 1900, subtotal: 7096, delivery: 650, tax: 1472, total: 9218 },
};

/** An invoice of 226.00 in two rates, and the notes on it. */
export const TWO_RATES: { lines: Fields[]; figures: Fields } = {
  lines: [
    { desc: 'Gestaltung', qty: 1, rate: 10_000, amount: 10_000, taxRate: 1900, tax: 1900 },
    { desc: 'Buch', qty: 1, rate: 10_000, amount: 10_000, taxRate: 700, tax: 700 },
  ],
  figures: { taxBy: 'rate', subtotal: 20_000, tax: 2600, total: 22_600 },
};
/** The same sent to the door for 6.50, at 19 %. */
export const DELIVERED_TWO_RATES: Fields = { taxBy: 'rate', subtotal: 20_000, delivery: 650, deliveryTaxRate: 1900, tax: 2724, total: 23_374 };
export const NOTES: Fields[] = [
  { number: 'CN-0001', issuedOn: '2027-01-14', amount: 5000 },
  { number: 'CN-0002', issuedOn: '2027-01-15', amount: 3570, taxRate: 1900 },
  { number: 'CN-0003', issuedOn: '2027-01-20', amount: 14_030 },
];

/** A credit note on a part of an invoice, as `invoice@4` maps one: a row of its own, all else read from its invoice. */
export function partCredit(at: number, notes: Fields[] = NOTES, of: { lines: Fields[]; figures: Fields } = TWO_RATES, fields: Fields = {}, over: Partial<DocumentSubject> = {}): DocumentSubject {
  const note = notes[at]!;
  return subject(
    { ...CANCELS, taxRate: null, ...of.figures, issuedAt: note['issuedOn'], amount: note['amount'], reason: 'Eine Stunde weniger', ...fields },
    { items: of.lines, credits: notes },
    { number: String(note['number']), now: { iso: `${String(note['issuedOn'])}T09:15:00.000Z`, timezone: 'Europe/Berlin' }, ...over },
  );
}

/** The same invoice with a third line that is without tax. */
export const THREE_SORTS: { lines: Fields[]; figures: Fields } = {
  lines: [...TWO_RATES.lines, { desc: 'Unterricht', qty: 1, rate: 4000, amount: 4000, taxRate: null, exemptReason: '§ 4 Nr. 21 UStG', tax: 0 }],
  figures: { taxBy: 'rate', subtotal: 24_000, tax: 2600, total: 26_600 },
};

/** A credit note of an app that says itself what it takes back at each rate, and knows no other notes. */
export function ownCredit(figures: Fields, amount: number, of: { lines: Fields[]; figures: Fields } = TWO_RATES): DocumentSubject {
  const one = partCredit(0, [{ number: 'CN-0001', issuedOn: '2027-01-14', amount }], of, figures);
  const { credits: _, ...collections } = one.collections;
  return { ...one, collections };
}

/** Every one is complete: it becomes an e-invoice, and the checkers have to pass it. */
export const COMPLETE: Readonly<Record<string, RenderInput>> = {
  usual: ask(subject()),
  english: ask(subject({}, {}, { locale: 'en-US' })),
  czech: ask(subject({ customerName: 'Pekárna Žižkov Příbram s.r.o.' }, {}, { locale: 'cs-CZ' })),
  turkish: ask(subject({ customerName: 'Yıldız Işık Mağazacılık GmbH', customerContact: 'İpek Doğan' }, { items: [{ desc: 'Beratung, ≥ 5 Stunden', qty: 1, rate: 109_900, amount: 109_900 }] })),
  // Letters in two pieces, a space of no width, a thin one, a mark of direction: as text comes out of a file's name or a web page.
  pasted: ask(subject({ customerName: 'Ba\u0308ckerei\u2009Lo\u0308we\u200b & So\u0308hne GmbH\u200e', title: '\ufeffNeuer Auf\u00adtritt' })),
  'one-day': ask(subject({ serviceFrom: '2026-12-10', serviceTo: '2026-12-10' })),
  'days-on-lines': ask(
    subject(
      { serviceFrom: null, serviceTo: null },
      { items: [ { desc: 'Beratung', qty: 6, rate: 10_000, amount: 60_000, date: '2026-12-03' }, { desc: 'Workshop', qty: 1, rate: 49_900, amount: 49_900, date: '2026-12-10', options: ['Raum', 'Getränke & Imbiss'] } ] },
    ),
  ),
  'two-rates': ask(
    vat3(
      '',
      [ { desc: 'Gestaltung', qty: 3, rate: 3333, amount: 9999, taxRate: 1900, tax: 1900 }, { desc: 'Buch', qty: 7, rate: 1999, amount: 13_993, taxRate: 700, tax: 980 }, { desc: 'Druck', qty: 1.25, rate: 8001, amount: 10_001, taxRate: 1900, tax: 1900 } ],
      { subtotal: 33_993, tax: 4780, total: 38_773 },
    ),
  ),
  'part-exempt': ask(
    vat3(
      '',
      [ { desc: 'Gestaltung', qty: 1, rate: 40_000, amount: 40_000, taxRate: 1900, tax: 7600 }, { desc: 'Kurs', qty: 1, rate: 10_000, amount: 10_000, taxRate: 0, tax: 0, exemptReason: 'Steuerfrei nach § 4 Nr. 21 UStG' } ],
      { subtotal: 50_000, tax: 7600, total: 57_600 },
    ),
  ),
  'reverse-charge': ask(
    subject({ customerName: 'Atelier Lumière SARL', customerLines: ['5 rue des Lilas'], customerPostcode: '75011', customerCity: 'Paris', customerCountry: 'FR', customerVatId: 'FR 40 303 265 045', taxNote: 'reverse-charge', taxNoteText: '§ 13b UStG', taxRate: 0, tax: 0, total: 109_900 }, {}, { locale: 'fr-FR' }),
  ),
  exempt: ask(subject({ taxNote: 'exempt', taxNoteText: '§ 4 Nr. 21 UStG', taxRate: 0, tax: 0, total: 109_900 })),
  // Germany's 0 % for a small solar system: a rate, so no exemption.
  'solar-zero-rate': ask(subject({ taxNote: 'solar-zero-rate', taxRate: 0, tax: 0, total: 109_900 }, { items: [{ desc: 'Photovoltaikanlage 9,8 kWp', qty: 1, rate: 109_900, amount: 109_900 }] })),
  'cancellation-solar-zero-rate': ask(cancelled({ taxNote: 'solar-zero-rate', taxRate: 0, tax: 0, total: 109_900 }), { kind: 'credit-note', original: OF_AN_EINVOICE }),
  'small-business': ask(subject({ taxRate: 0, tax: 0, total: 109_900 }), {}, { small_business: true, vat_id: '' }),
  // Issued while the business was a small one, taken back after it stopped being one: whole, and in part.
  'cancellation-was-a-small-business': ask(cancelled({ taxRate: 0, tax: 0, total: 109_900, poNumber: '4500012345' }), { kind: 'credit-note', original: OF_AN_EINVOICE }),
  'credit-was-a-small-business': ask(partCredit(0, [{ number: 'CN-0001', issuedOn: '2027-01-14', amount: 20_000 }], { lines: [{ desc: 'Gestaltung', qty: 1, rate: 109_900, amount: 109_900 }], figures: { taxRate: 0, subtotal: 109_900, tax: 0, total: 109_900 } }), { kind: 'credit-note', original: OF_AN_EINVOICE }),
  'less-than-nothing-on-a-line': ask(
    subject({ subtotal: 50_000, tax: 9500, total: 59_500 }, { items: [ { desc: 'Gestaltung', qty: 1, rate: 60_000, amount: 60_000 }, { desc: 'Anzahlung', qty: 1, rate: -10_000, amount: -10_000 } ] }),
  ),
  'share-of-a-quote': ask(subject({ subtotal: 120_000, tax: 22_800, total: 142_800 }, { items: [{ desc: 'Angebot QUO-0007, Beginn', qty: 1, rate: 240_000, share: 50, amount: 120_000 }] })),
  'no-iban': ask(subject(), {}, { iban: '', bic: '' }),
  'on-receipt': ask(subject({ dueAt: null, terms: 'on-receipt' })),
  'nothing-optional': ask(subject({ customerContact: null, customerEmail: null, title: null }), {}, { contact_name: '', contact_phone: '', contact_email: '', vat_id: '', iban: '', bic: '', account_holder: '' }),
  units: ask(
    subject(
      { subtotal: 34_150, tax: 6489, total: 40_639 },
      { items: [ { desc: 'Beratung', qty: 2.5, unit: 'Std.', rate: 10_000, amount: 25_000 }, { desc: 'Hafermilch', qty: 12, unit: 'l', rate: 250, amount: 3000 }, { desc: 'Boden schleifen', qty: 4, unit: 'm²', rate: 1500, amount: 6000 }, { desc: 'Anfahrt', qty: 1, rate: 150, amount: 150 } ] },
    ),
  ),
  yen: ask(subject({ currency: 'JPY', subtotal: 110_000, tax: 20_900, total: 130_900 }, { items: [{ desc: 'Gestaltung', qty: 3, rate: 40_000, discountKind: 'percent', discount: 8.333, amount: 110_000 }] })),
  'letters-xml-has-a-word-for': ask(subject({ customerName: 'A < B & "C" > D', title: 'Zeile 1\nZeile 2' })),
  'four-address-lines': ask(subject({ customerLines: ['Haus 4', 'Hof 2', 'Mühlenweg 3', '3. Etage'] })),
  'a-hundred-lines': ask(
    subject({ subtotal: 1_000_000, tax: 190_000, total: 1_190_000 }, { items: Array.from({ length: 100 }, (_, at) => ({ desc: `Leistung ${String(at + 1)} mit einer Beschreibung, die über mehr als eine Zeile geht, damit der Umbruch vorkommt`, qty: 1, rate: 10_000, amount: 10_000 })) }),
  ),
  cancellation: ask(cancelled(), { kind: 'credit-note', original: OF_AN_EINVOICE }),
  'cancellation-reverse-charge': ask(cancelled({ customerCountry: 'AT', customerVatId: 'ATU12345678', customerPostcode: '1010', customerCity: 'Wien', taxNote: 'reverse-charge', taxRate: 0, tax: 0, total: 109_900 }), { kind: 'credit-note', original: OF_AN_EINVOICE }),
  // An order sent to the door: 70.96 of print, 6.50 of delivery, one rate for both.
  delivery: ask(subject(DELIVERED.figures, { items: DELIVERED.lines })),
  'delivery-at-a-rate-of-its-own': ask(subject({ subtotal: 10_000, delivery: 650, taxRate: 700, deliveryTaxRate: 1900, tax: 824, total: 11_474 }, { items: [{ desc: 'Bücher', qty: 4, rate: 2500, amount: 10_000 }] })),
  'delivery-among-two-rates': ask(vat3('', TWO_RATES.lines, DELIVERED_TWO_RATES)),
  'delivery-among-two-rates-by-line': ask(vat3('', TWO_RATES.lines, { ...DELIVERED_TWO_RATES, taxBy: undefined })),
  'delivery-exempt': ask(subject({ taxNote: 'exempt', taxNoteText: '§ 4 Nr. 21 UStG', taxRate: 0, delivery: 650, tax: 0, total: 110_550 })),
  'delivery-exempt-by-line': ask(vat3('', [{ desc: 'Lehrheft', qty: 1, rate: 4000, amount: 4000, exemptReason: '§ 4 Nr. 21 UStG', tax: 0 }], { subtotal: 4000, delivery: 650, tax: 0, total: 4650 })),
  'delivery-reverse-charge': ask(subject({ customerCountry: 'AT', customerVatId: 'ATU12345678', customerPostcode: '1010', customerCity: 'Wien', taxNote: 'reverse-charge', taxRate: 0, delivery: 1900, tax: 0, total: 111_800 })),
  'delivery-below-nothing': ask(subject({ delivery: -500, tax: 20_786, total: 130_186 })),
  'cancellation-with-delivery': ask(subject({ ...CANCELS, ...DELIVERED.figures }, { items: DELIVERED.lines }, { now: { iso: '2027-01-20T09:15:00.000Z', timezone: 'Europe/Berlin' } }), { kind: 'credit-note', original: OF_AN_EINVOICE }),
  'credit-with-delivery': ask(partCredit(0, [{ number: 'CN-0001', issuedOn: '2027-01-14', amount: 23_374 }], { lines: TWO_RATES.lines, figures: DELIVERED_TWO_RATES }), { kind: 'credit-note', original: OF_AN_EINVOICE }),
  'exempt-with-a-reason-on-a-line': ask(subject({ taxNote: 'exempt', taxNoteText: '§ 4 Nr. 21 UStG', taxRate: 0, tax: 0, total: 109_900 }, { items: [{ desc: 'Kurs', qty: 1, rate: 60_000, amount: 60_000 }, { desc: 'Beratung im Heim', qty: 1, rate: 49_900, amount: 49_900, exemptReason: '§ 4 Nr. 16 UStG' }] })),
  // 26 at 36.20 with the tax in it: 30.4202 each without, and 26 of those are half a cent more than the line.
  'price-without-its-tax': ask(subject({ subtotal: 79_092, tax: 15_027, total: 94_119 }, { items: [{ desc: 'Schulung', qty: 26, rate: 3042, price: '30.4202', amount: 79_092 }] })),
  'price-of-a-great-many': ask(subject({ subtotal: 3_529_383, tax: 670_583, total: 4_199_966 }, { items: [{ desc: 'Aufkleber', qty: 100_000, rate: 35, price: '0.3529', amount: 3_529_383 }] })),
  'tax-by-rate': ask(vat3('', BY_RATE.lines, BY_RATE.figures)),
  'price-of-four-places': ask(
    vat3('', [{ desc: 'Diesel', qty: 1000, unit: 'l', rate: 153, price: '1.5290', amount: 152_900, taxRate: 1900, tax: 29_051 }], { taxBy: 'rate', subtotal: 152_900, tax: 29_051, total: 181_951 }),
  ),
  // Priced with tax, 1300 at 0.42: the price without it is kept to four places, and 1300 at that is five cents short.
  'price-rounded-to-four-places': ask(
    vat3('', [{ desc: 'Silikonöl', qty: 1300, unit: 'ml', rate: 35, price: '0.3529', amount: 45_882, taxRate: 1900, tax: 8718 }], { subtotal: 45_882, tax: 8718, total: 54_600 }),
  ),
  'buyer-reference': ask(subject({ buyerReference: '04011000-1234512345-35', poNumber: '4500012345' })),
  'credit-of-a-part': ask(partCredit(0), { kind: 'credit-note', original: OF_AN_EINVOICE }),
  'credit-of-one-rate': ask(partCredit(1), { kind: 'credit-note', original: OF_AN_EINVOICE }),
  'credit-of-the-rest': ask(partCredit(2), { kind: 'credit-note', original: OF_AN_EINVOICE }),
  // The app says itself what it takes back, two rates and a part without tax: 60.00 + 11.40, 20.00 + 1.40, 10.00.
  'credit-by-own-figures': ask(ownCredit({ net1: 6000, tax1: 1140, taxRate1: 1900, net2: 2000, tax2: 140, taxRate2: 700 }, 9280), { kind: 'credit-note', original: OF_AN_EINVOICE }),
  'credit-by-own-figures-untaxed': ask(ownCredit({ net1: 6000, tax1: 1140, taxRate1: 1900, net2: 0, tax2: 0, taxRate2: 700, net3: 1000, tax3: 0, taxRate3: null }, 8140, THREE_SORTS), { kind: 'credit-note', original: OF_AN_EINVOICE }),
  'credit-reverse-charge': ask(
    partCredit(0, [{ number: 'CN-0001', issuedOn: '2027-01-14', amount: 5000 }], { lines: [{ desc: 'Gestaltung', qty: 1, rate: 109_900, amount: 109_900, taxRate: 1900, tax: 20_881 }], figures: { taxBy: 'rate', taxNote: 'reverse-charge', subtotal: 109_900, tax: 0, total: 109_900 } }, { customerCountry: 'AT', customerVatId: 'ATU12345678', customerPostcode: '1010', customerCity: 'Wien' }),
    { kind: 'credit-note', original: OF_AN_EINVOICE },
  ),
  'credit-of-an-exempt-line': ask(
    partCredit(0, [{ number: 'CN-0001', issuedOn: '2027-01-14', amount: 5000 }], { lines: [{ desc: 'Unterricht', qty: 1, rate: 109_900, amount: 109_900, taxRate: null, exemptReason: '§ 4 Nr. 21 UStG', tax: 0 }], figures: { taxBy: 'rate', subtotal: 109_900, tax: 0, total: 109_900 } }),
    { kind: 'credit-note', original: OF_AN_EINVOICE },
  ),
  'reverse-charge-and-an-exempt-line': ask(
    vat3('reverse-charge', [{ desc: 'Gestaltung', qty: 1, rate: 60_000, amount: 60_000, taxRate: 1900, tax: 0 }, { desc: 'Unterricht', qty: 1, rate: 49_900, amount: 49_900, taxRate: null, exemptReason: '§ 4 Nr. 21 UStG', tax: 0 }], { taxBy: 'rate', subtotal: 109_900, tax: 0, total: 109_900, customerCountry: 'AT', customerTaxNumber: 'ATU12345678', customerPostcode: '1010', customerCity: 'Wien' }),
  ),
  // Letters the PDF has none for: spelt on the page, kept in the data.
  greek: ask(subject({ customerName: 'Καφέ Ουρανός ΑΕ', customerContact: 'Γιώργος Παπαδόπουλος', customerLines: ['Οδός Ερμού 12'] })),
  cyrillic: ask(subject({ customerName: 'Щедрий Борщ ЮГ GmbH', customerCity: 'Львів' }, {}, { locale: 'en-US' })),
  chinese: ask(subject({ customerName: '上海贸易有限公司', title: 'Montage ✓ → Köln 🦁' })),
  'credit-with-any-letter': ask(partCredit(0, NOTES, TWO_RATES, { reason: '✓ ж → 退款 👩‍🔧 zurück' }), { kind: 'credit-note', original: OF_AN_EINVOICE }),
  'pays-tax-on-a-cent': ask(subject({ subtotal: 30_001, tax: 5700, total: 35_701 }, { items: [{ desc: 'Gestaltung', qty: 1, rate: 30_001, amount: 30_001 }] })),
};
