/**
 * The printed copy of a document built on one of this add-on's shapes — what
 * a client, a bookkeeper and a tax office read.
 *
 * Every subject here is shaped the way Adminium hands one over for a shape's
 * profile: money in minor units of the DOCUMENT's currency, rates in basis
 * points, the stored figures mapped, the letterhead in `business`. The pages
 * are read back as text and the assertions are on what a person sees.
 */

import { isDocumentError, type DocumentSubject, type RenderedDocument } from '@adminium/add-on-host/contracts';
import { describe, expect, it } from 'vitest';

import provider from '../server.ts';
import { BREAKFAST, folioSubject, PARKING, ROOM, STAY } from '../testing/app-documents.ts';

const UTF8 = new TextDecoder();
const LATIN1 = new TextDecoder('latin1');

const NOW = { iso: '2026-07-31T09:15:00.000Z', timezone: 'Europe/London' };

const BUSINESS = {
  name: 'Outline Studio',
  lines: ['12 Bell Street', 'Leeds LS1 4AB'],
  taxNumber: 'GB 123 4567 89',
  paymentInstructions: 'Bank transfer to Outline Studio\nSort code 12-34-56 · Account 12345678',
  footer: 'Thank you for working with us.',
};

type Fields = Record<string, unknown>;

function invoiceSubject(fields: Fields = {}, collections: Record<string, Fields[]> = {}): DocumentSubject {
  return {
    now: NOW,
    locale: 'en-US',
    currency: 'EUR',
    business: BUSINESS as DocumentSubject['business'],
    entity: null,
    number: 'INV-0042',
    fields: {
      customerName: 'Hearth & Loaf',
      customerContact: 'Amara Okafor',
      customerLines: ['3 Mill Lane', 'York YO1 7HH'],
      customerTaxNumber: 'GB 987 6543 21',
      title: 'Bakehouse rebrand — stage one',
      issuedAt: '2026-07-12',
      dueAt: '2026-07-26',
      terms: 'net14',
      currency: 'EUR',
      taxName: 'VAT',
      taxRate: 2000,
      subtotal: 109_900,
      tax: 21_980,
      total: 131_880,
      paid: 50_000,
      balance: 81_880,
      status: 'sent',
      ...fields,
    },
    collections: {
      items: [
        { desc: 'Brand strategy', qty: 1, rate: 60_000, discountKind: 'amount', discount: 0, amount: 60_000 },
        // Stored as 2 × 250.00 less 1.00. The page prints the STORED 499.00.
        { desc: 'Logo suite', qty: 2, rate: 25_000, discountKind: 'amount', discount: 1, amount: 49_900 },
      ],
      payments: [
        { number: 'REC-0018', paidOn: '2026-07-20', method: 'bank-transfer', amount: 50_000, voided: 'false' },
        { number: 'REC-0019', paidOn: '2026-07-21', method: 'card', amount: 9_999, voided: 'true' },
      ],
      ...collections,
    },
  };
}

async function render(
  kind: string,
  subject: DocumentSubject,
  formats: readonly ('html' | 'pdf')[] = ['html', 'pdf'],
  settings: Record<string, unknown> = { tax_name: 'VAT' },
): Promise<readonly RenderedDocument[]> {
  const outcome = await provider.render({ kind, subject, formats, paper: 'a4', settings });
  if (isDocumentError(outcome)) throw new Error(JSON.stringify(outcome));
  return outcome;
}

const page = (documents: readonly RenderedDocument[]) => UTF8.decode(documents.find((d) => d.format === 'html')!.bytes);
const pdf = (documents: readonly RenderedDocument[]) => LATIN1.decode(documents.find((d) => d.format === 'pdf')!.bytes);

describe('an invoice built on the shape', () => {
  it('prints the stored figures as stored, never a second computation of them', async () => {
    const html = page(await render('invoice', invoiceSubject()));
    expect(html).toContain('€1,099.00'); // subtotal
    expect(html).toContain('VAT 20%');
    expect(html).toContain('€219.80');
    expect(html).toContain('€1,318.80'); // total
    expect(html).toContain('€499.00'); // the stored line, not 2 × 250.00
    expect(html).toContain('less €1.00 discount');
  });

  it('draws the letterhead: name, lines, and the tax name with the tax number', async () => {
    const html = page(await render('invoice', invoiceSubject()));
    expect(html).toContain('Outline Studio');
    expect(html).toContain('12 Bell Street');
    expect(html).toContain('VAT GB 123 4567 89');
  });

  it('draws both parties: the client’s contact, address and tax number', async () => {
    const html = page(await render('invoice', invoiceSubject()));
    expect(html).toContain('Invoice to');
    expect(html).toContain('Hearth &amp; Loaf');
    expect(html).toContain('Amara Okafor');
    expect(html).toContain('York YO1 7HH');
    expect(html).toContain('Tax number GB 987 6543 21');
  });

  it('prints the issued number, the days and the terms in the document’s words', async () => {
    const html = page(await render('invoice', invoiceSubject()));
    expect(html).toContain('INV-0042');
    expect(html).toContain('Jul 12, 2026');
    expect(html).toContain('Jul 26, 2026');
    expect(html).toContain('Net 14');
    expect(html).toContain('Bakehouse rebrand — stage one');
  });

  it('says how to pay, with the number as the reference', async () => {
    const html = page(await render('invoice', invoiceSubject()));
    expect(html).toContain('How to pay');
    expect(html).toContain('Sort code 12-34-56');
    expect(html).toContain('Reference: INV-0042');
    expect(html).toContain('Thank you for working with us.');
  });

  it('lists the payments so far and the amount due in bold — a voided payment left off', async () => {
    const html = page(await render('invoice', invoiceSubject()));
    expect(html).toContain('Payments so far');
    expect(html).toContain('Jul 20, 2026');
    expect(html).toContain('Bank transfer');
    expect(html).toContain('€500.00');
    expect(html).toMatch(/<div class="due"><span>Amount due<\/span><span class="fig">€818\.80<\/span><\/div>/);
    expect(html).not.toContain('€99.99');
  });

  it('prints only the amount due when the business turned the payments list off', async () => {
    const html = page(await render('invoice', invoiceSubject(), ['html'], { show_payment_ledger: false }));
    expect(html).not.toContain('Payments so far');
    expect(html).toContain('Amount due');
    expect(html).toContain('€818.80');
  });

  it('puts the same words in the PDF', async () => {
    const text = pdf(await render('invoice', invoiceSubject()));
    // Small headings are drawn in capitals, as the page sets them in CSS.
    for (const word of ['(PAYMENTS SO FAR)', '(Amount due)', '(Reference: INV-0042)', '(HOW TO PAY)', '(Hearth & Loaf)']) {
      expect(text).toContain(word);
    }
  });

  it('draws the same subject to the same bytes twice', async () => {
    const first = await render('invoice', invoiceSubject());
    const second = await render('invoice', invoiceSubject());
    expect(second.map((d) => Array.from(d.bytes))).toEqual(first.map((d) => Array.from(d.bytes)));
  });
});

describe('the currency’s own decimals and sign', () => {
  it('prints yen with no decimals — ¥4,373, not ¥43.73', async () => {
    const subject = invoiceSubject(
      { currency: 'JPY', subtotal: 4049, tax: 324, total: 4373, taxRate: 800, paid: null, balance: 4373 },
      {
        items: [
          { desc: 'Three hours, a rate off', qty: 3, rate: 1200, discountKind: 'percent', discount: 12.5, amount: 3150 },
          { desc: 'One piece', qty: 1, rate: 999, discountKind: 'amount', discount: 100, amount: 899 },
        ],
        payments: [],
      },
    );
    const html = page(await render('invoice', subject));
    expect(html).toContain('¥4,049');
    expect(html).toContain('¥324');
    expect(html).toContain('¥4,373');
    expect(html).toContain('¥1,200');
    expect(html).toContain('less 12.5% discount');
    expect(html).toContain('less ¥100 discount');
    expect(html).not.toMatch(/¥[\d,]+\.\d/);
    // And the PDF draws it: ¥ is in the writer's fonts.
    expect(pdf(await render('invoice', subject))).toContain('4,373');
  });

  it('prints dinars with three decimals', async () => {
    const subject = invoiceSubject(
      { currency: 'KWD', subtotal: 11_505, tax: 575, total: 12_080, taxRate: 500, paid: null, balance: 12_080 },
      {
        items: [
          { desc: 'Two', qty: 2, rate: 1250, discountKind: 'amount', discount: 0, amount: 2500 },
          { desc: 'One, a rate off', qty: 1, rate: 10_005, discountKind: 'percent', discount: 10, amount: 9005 },
        ],
        payments: [],
      },
    );
    const html = page(await render('invoice', subject));
    expect(html).toMatch(/KWD\s11\.505/);
    expect(html).toMatch(/KWD\s0\.575/);
    expect(html).toMatch(/KWD\s12\.080/);
    expect(html).toMatch(/KWD\s9\.005/);
  });

  it('writes the sign the document’s language writes: 1.318,80 € in German', async () => {
    const html = page(await render('invoice', { ...invoiceSubject(), locale: 'de-DE' }));
    expect(html).toMatch(/1\.318,80\s€/);
    expect(html).toContain('Rechnung an');
    expect(html).toContain('So bezahlen Sie');
  });

  it('draws a French PDF, whose figures use a narrow no-break space', async () => {
    const documents = await render('invoice', { ...invoiceSubject(), locale: 'fr-FR' });
    expect(documents.map((d) => d.format)).toEqual(['html', 'pdf']);
    expect(page(documents)).toMatch(/1 318,80\s€/);
  });

  it('prints the code where the PDF cannot draw the sign, on the page and the PDF alike', async () => {
    const subject = invoiceSubject({ currency: 'INR' });
    const documents = await render('invoice', subject);
    expect(documents.map((d) => d.format)).toEqual(['html', 'pdf']);
    expect(page(documents)).toMatch(/INR\s1,318\.80/);
    expect(page(documents)).not.toContain('₹');
    expect(pdf(documents)).toContain('INR');
  });
});

describe('a void document', () => {
  const voided = () =>
    invoiceSubject({
      status: 'void',
      voidedOn: '2026-07-30',
      // Nothing maps the reason — but were a column of that name ever to
      // reach a subject, it would still not reach the page.
      voidReason: 'Client went bust',
      void_reason: 'Client went bust',
    });

  it('carries VOID across the sheet and the day it was voided — never the reason', async () => {
    const documents = await render('invoice', voided());
    const html = page(documents);
    expect(html).toContain('<div class="void" aria-hidden="true"><span>VOID</span></div>');
    expect(html).toContain('<span class="k">Void</span>');
    expect(html).toContain('Voided on Jul 30, 2026. The number is kept so the sequence has no gaps. Nothing is owed on it.');
    expect(html).not.toContain('went bust');
    const text = pdf(documents);
    expect(text).toContain('(VOID)');
    expect(text).not.toContain('went bust');
  });

  it('asks nobody to pay it and lists no payments', async () => {
    const html = page(await render('invoice', voided()));
    expect(html).not.toContain('How to pay');
    expect(html).not.toContain('Payments so far');
    expect(html).toContain('INV-0042');
  });

  it('marks a voided payment’s receipt too', async () => {
    const html = page(await render('receipt', receiptSubject({ voided: 'true', voidedOn: '2026-07-22' })));
    expect(html).toContain('<span>VOID</span>');
    expect(html).toContain('Jul 22, 2026');
  });
});

describe('the print copy in every language', () => {
  it('draws an Arabic invoice right to left, in HTML, and says to print it as a PDF', async () => {
    const documents = await render('invoice', { ...invoiceSubject(), locale: 'ar-EG' });
    expect(documents.map((d) => d.format)).toEqual(['html']);
    expect(documents[0]!.warnings).toEqual(['لهذه اللغة، استخدم الطباعة واختر الحفظ بصيغة PDF.']);
    const html = page(documents);
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('lang="ar-EG"');
    expect(html).toContain('فاتورة إلى');
    expect(html).toContain('طريقة الدفع');
    expect(html).toContain('المدفوعات حتى الآن');
    // Figures are isolated, so the digits of a total keep their order.
    expect(html).toMatch(/<span class="fig">[^<]*١٬٣١٨٫٨٠[^<]*<\/span>/);
    // …and read left to right, or the page's direction turns the amount around its currency.
    expect(html).toMatch(/\.fig \{[^}]*direction: ltr;[^}]*unicode-bidi: isolate;/);
  });

  it.each(['zh-CN', 'zh-TW'])('draws a %s invoice as the print copy only', async (locale) => {
    const documents = await render('invoice', { ...invoiceSubject(), locale });
    expect(documents.map((d) => d.format)).toEqual(['html']);
    expect(documents[0]!.warnings[0]).toContain('PDF');
  });

  it('refuses the PDF alone for Arabic, naming the glyphs, as the contract says', async () => {
    const outcome = await provider.render({
      kind: 'invoice',
      subject: { ...invoiceSubject(), locale: 'ar-EG' },
      formats: ['pdf'],
      paper: 'a4',
      settings: {},
    });
    if (!isDocumentError(outcome)) throw new Error('expected a refusal');
    expect(outcome.code).toBe('LATIN_ONLY');
    expect(outcome.dropped?.length).toBeGreaterThan(0);
  });

  it.each(['en-US', 'de-DE', 'fr-FR', 'da-DK', 'cs-CZ'])('draws a %s invoice as a PDF too', async (locale) => {
    const documents = await render('invoice', { ...invoiceSubject(), locale });
    expect(documents.map((d) => d.format)).toEqual(['html', 'pdf']);
    expect(documents.find((d) => d.format === 'pdf')!.warnings).toEqual([]);
  });

  it('draws Czech in the PDF, the letters WinAnsi lacks in the second face', async () => {
    const text = pdf(await render('invoice', { ...invoiceSubject(), locale: 'cs-CZ' }));
    expect(text).toContain('/F3 ');
    // "ODBĚRATEL", the label set in capitals: the Ě is the only letter the
    // second (bold) face draws, and the word carries on in the first.
    expect(text).toMatch(/\(ODB\) Tj\n\/F4 [\d.]+ Tf\n\(.\) Tj\n\/F2 [\d.]+ Tf\n\(RATEL\) Tj/);
  });
});

function receiptSubject(fields: Fields = {}): DocumentSubject {
  return {
    now: NOW,
    locale: 'en-US',
    currency: 'EUR',
    business: BUSINESS as DocumentSubject['business'],
    entity: null,
    number: 'REC-0018',
    fields: {
      issuedAt: '2026-07-20',
      currency: 'EUR',
      amount: 50_000,
      paidWith: 'bank-transfer',
      invoiceNumber: 'INV-0042',
      invoiceTotal: 131_880,
      balanceAfter: 81_880,
      voided: 'false',
      ...fields,
    },
    collections: {},
  };
}

describe('the receipt of one payment', () => {
  it('names the payment, the invoice it pays and the balance left after it', async () => {
    const html = page(await render('receipt', receiptSubject()));
    expect(html).toContain('Receipt REC-0018 · for INV-0042');
    expect(html).toContain('Payment against INV-0042');
    expect(html).toContain('Invoice total');
    expect(html).toContain('Received Jul 20, 2026');
    expect(html).toContain('Balance left');
    expect(html).toContain('€818.80');
    expect(html).toContain('Bank transfer');
    expect(html).toContain('Thank you');
    expect(html).toContain('This receipt confirms money received. It is not a new invoice.');
  });

  it('prints on a till roll too', async () => {
    const outcome = await provider.render({ kind: 'receipt', subject: receiptSubject(), formats: ['html', 'pdf'], paper: 'receipt-80mm', settings: {} });
    if (isDocumentError(outcome)) throw new Error(JSON.stringify(outcome));
    expect(page(outcome)).toContain('80mm auto');
    expect(pdf(outcome)).toContain('(THANK YOU)');
  });
});

function statementSubject(): DocumentSubject {
  return {
    now: NOW,
    locale: 'en-US',
    currency: 'EUR',
    business: BUSINESS as DocumentSubject['business'],
    entity: null,
    number: null,
    fields: {
      customerName: 'Hearth & Loaf',
      currency: 'EUR',
      issuedAt: '2026-07-31',
      periodFrom: '2026-01-01',
      periodTo: '2026-07-31',
      openingBalance: 20_000,
      documentsTotal: 131_880,
      paymentsTotal: 70_000,
      closingBalance: 81_880,
    },
    collections: {
      entries: [
        { date: '2026-07-12', kind: 'document', number: 'INV-0042', amount: 131_880, balance: 151_880 },
        { date: '2026-07-15', kind: 'payment', number: 'REC-0017', amount: 20_000, balance: 131_880 },
        { date: '2026-07-20', kind: 'payment', number: 'REC-0018', amount: 50_000, balance: 81_880 },
      ],
    },
  };
}

describe('a statement', () => {
  it('lists every entry with the balance after it, then what is still open', async () => {
    const html = page(await render('statement', statementSubject()));
    expect(html).toContain('Statement of account');
    expect(html).toContain('Statement for');
    expect(html).toContain('Jan 1, 2026 – Jul 31, 2026');
    expect(html).toContain('Owed at the start');
    expect(html).toContain('Invoice INV-0042');
    expect(html).toContain('Payment REC-0018');
    expect(html).toContain('-€500.00');
    expect(html).toContain('€1,518.80');
    expect(html).toMatch(/<div class="row total"><span class="k">Balance<\/span><span class="fig">€818\.80<\/span><\/div>/);
    expect(html).toContain('Reference: the invoice number');
  });

  it('with nothing open it does not say how to pay, whatever it was made of, and says so while something is', async () => {
    const at = async (closingBalance: number | null, last: number | null = 0): Promise<string> => {
      const subject = statementSubject();
      const entries = subject.collections.entries!;
      return page(await render('statement', { ...subject, fields: { ...subject.fields, closingBalance }, collections: { entries: last === null ? [] : [...entries.slice(0, -1), { ...entries.at(-1)!, balance: last }] } }));
    };
    // Nothing open, more paid than owed, and the last entry's balance where no figure is stored.
    for (const [closing, last] of [[0, 0], [-1_500, -1_500], [null, 0]] as const) {
      const html = await at(closing, last);
      expect(html, String(closing)).not.toMatch(/How to pay|Reference: the invoice number|Sort code/);
      expect(html).toContain('Balance');
    }
    for (const [closing, last] of [[1, 0], [null, 81_880], [null, null]] as const) expect(await at(closing, last), String(closing)).toContain('How to pay');
  });

  it('is named by the day it runs to, and draws to the same bytes twice', async () => {
    const first = await render('statement', statementSubject());
    const second = await render('statement', statementSubject());
    expect(first.map((d) => d.filename)).toEqual(['statement-2026-07-31.html', 'statement-2026-07-31.pdf']);
    expect(second.map((d) => Array.from(d.bytes))).toEqual(first.map((d) => Array.from(d.bytes)));
  });
});

describe('a quote', () => {
  it('shows the days, the scope, the split and the acceptance', async () => {
    const subject: DocumentSubject = {
      ...invoiceSubject({
        sentOn: '2026-07-01',
        validUntil: '2026-07-31',
        status: 'accepted',
        scope: ['Marks, a type pairing and signage.', 'Two rounds of changes.'],
        paymentSplit: ['50 % to start', '50 % on delivery'],
        signedName: 'Cleo Nkemdi',
        signedOn: '2026-07-05',
        termsVersion: 'v3',
        fingerprint: '9f2c4a7e11b0c3d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9',
        paid: null,
        balance: null,
      }),
      number: 'QUO-0007',
    };
    const html = page(await render('quote', subject));
    expect(html).toContain('Quote for');
    expect(html).toContain('Valid until');
    expect(html).toContain('Marks, a type pairing and signage.');
    expect(html).toContain('How it gets paid');
    expect(html).toContain('50 % on delivery');
    expect(html).toContain('Accepted and signed');
    expect(html).toContain('Cleo Nkemdi');
    expect(html).toContain('terms v3 · fingerprint 9f2c…c8d9');
    expect(html).not.toContain('Payments so far');
  });
});

describe('what an authored template decides still stands', () => {
  it('keeps a template’s own symbol when nothing maps a currency', async () => {
    const outcome = await provider.render({
      kind: 'invoice',
      subject: { ...invoiceSubject(), fields: { customerName: 'Somebody' }, collections: { items: [{ desc: 'One', qty: 1, rate: 1000 }] } },
      formats: ['html'],
      paper: 'a4',
      settings: {},
      body: { currency: '£', title: 'INVOICE' },
    });
    if (isDocumentError(outcome)) throw new Error(JSON.stringify(outcome));
    expect(page(outcome)).toContain('£10.00');
  });

  it('draws a letterhead image in HTML only when it is a raster data URI', async () => {
    const png = 'data:image/png;base64,iVBORw0KGgo=';
    const withImage = await render('invoice', { ...invoiceSubject(), business: { ...BUSINESS, logoDataUrl: png } as DocumentSubject['business'] });
    expect(page(withImage)).toContain(`<img class="mark-image" alt="" src="${png}">`);
    expect(withImage.find((d) => d.format === 'pdf')!.warnings).toEqual(['the letterhead image is drawn in HTML only']);

    const script = await render('invoice', { ...invoiceSubject(), business: { ...BUSINESS, logoDataUrl: 'javascript:alert(1)' } as DocumentSubject['business'] });
    expect(page(script)).not.toContain('javascript:');
    expect(page(script)).toContain('<span class="mark" aria-hidden="true">O</span>');
  });

  it('falls back to the settings for a letterhead an older server does not send', async () => {
    const subject = { ...invoiceSubject(), business: { name: 'Outline Studio', lines: [] } };
    const html = page(await render('invoice', subject, ['html'], { tax_number: 'GB 1', payment_instructions: 'Pay by cheque', footer: 'Kind regards' }));
    expect(html).toContain('Tax number GB 1');
    expect(html).toContain('Pay by cheque');
    expect(html).toContain('Kind regards');
  });
});

/*
 * ── AN INVOICE FOR SEVERAL DAYS: ONE LINE PER DAY, THE PERIOD, A REFERENCE ─
 *
 * A guest house's folio, shaped the way Adminium hands one over for the
 * house's profile: one line per night (its day, the room's name, the night's
 * price), then the extras, then any charge the desk added, then the stored
 * figures. The figures are the released house's own: a loft at 215 a night,
 * 25 more on a Friday or Saturday night and 20 more in August; breakfast at 16
 * a guest a night and a parking space at 14 a night; 9 % tax.
 */

/** The item table's rows, each as its cells' text. */
function tableRows(html: string): string[][] {
  const body = /<tbody>(.*?)<\/tbody>/s.exec(html)?.[1] ?? '';
  return [...body.matchAll(/<tr>(.*?)<\/tr>/gs)].map((row) =>
    [...row[1]!.matchAll(/<td[^>]*>(?:<span class="fig"[^>]*>|<bdi>)(.*?)(?:<\/span>|<\/bdi>)/g)].map((cell) => cell[1]!),
  );
}

describe('an invoice for several days — a guest house’s folio', () => {
  it('works from the house’s own prices: five nights of a loft come to $1,125', () => {
    expect(STAY.map((night) => night.rate / 100)).toEqual([215, 240, 240, 215, 215]);
    expect([ROOM, BREAKFAST, PARKING]).toEqual([1_125_00, 240_00, 70_00]);
  });

  it('prints the period of service and the reference beside the number', async () => {
    const html = page(await render('invoice', folioSubject()));
    const meta = /<div class="meta">(.*?)<\/div>/s.exec(html)?.[1] ?? '';
    const rows = [...meta.matchAll(/<span class="k">(.*?)<\/span><span class="v"><span class="fig">(.*?)<\/span><\/span>/g)].map((m) => [m[1], m[2]]);
    expect(rows).toEqual([
      ['Invoice', 'WH-3283'],
      ['Reference', '301'],
      ['Issued', 'Jul 28, 2026'],
      ['Period of service', 'Jul 23, 2026 – Jul 28, 2026'],
    ]);
  });

  it('leads each line with its day, one line per night, then the extras with none', async () => {
    const html = page(await render('invoice', folioSubject()));
    expect(html).toContain('<thead><tr><th>Date</th><th>Description</th><th class="right">Qty</th>');
    expect(tableRows(html)).toEqual([
      ['Jul 23, 2026', 'Loft suite', '1', '$215.00', '$215.00'],
      ['Jul 24, 2026', 'Loft suite', '1', '$240.00', '$240.00'],
      ['Jul 25, 2026', 'Loft suite', '1', '$240.00', '$240.00'],
      ['Jul 26, 2026', 'Loft suite', '1', '$215.00', '$215.00'],
      ['Jul 27, 2026', 'Loft suite', '1', '$215.00', '$215.00'],
      // The extras store their amount and no count, so the profile maps the
      // amount as the line's rate and the line counts one.
      ['', 'Breakfast in the morning', '1', '$240.00', '$240.00'],
      ['', 'A space in the yard', '1', '$70.00', '$70.00'],
    ]);
  });

  it('prints the stored figures, the payment and what is still owed', async () => {
    const html = page(await render('invoice', folioSubject()));
    expect(html).toContain('<div class="row"><span class="k">Subtotal</span><span class="fig">$1,435.00</span></div>');
    expect(html).toContain('<div class="row"><span class="k">Taxes and city levy 9%</span><span class="fig">$129.15</span></div>');
    expect(html).toContain('<div class="row total"><span class="k">Total</span><span class="fig">$1,564.15</span></div>');
    expect(html).toContain('Payments so far');
    expect(html).toMatch(/<div class="due"><span>Amount due<\/span><span class="fig">\$1,064\.15<\/span><\/div>/);

    const short = page(await render('invoice', folioSubject(), ['html'], { show_payment_ledger: false }));
    expect(short).toContain('<div class="row"><span class="k">Paid</span><span class="fig">$500.00</span></div>');
    expect(short).toContain('<div class="row total"><span class="k">Amount due</span><span class="fig">$1,064.15</span></div>');
  });

  it('puts a charge the desk added after the extras, with its day', async () => {
    const html = page(await render('invoice', folioSubject({}, [{ desc: 'House red, a bottle', date: '2026-07-26', qty: 1, rate: 32_00, amount: 32_00 }])));
    expect(tableRows(html).at(-1)).toEqual(['Jul 26, 2026', 'House red, a bottle', '1', '$32.00', '$32.00']);
    expect(html).toContain('<span class="fig">$1,599.03</span>');
    expect(html).toMatch(/Amount due<\/span><span class="fig">\$1,099\.03</);
  });

  it('draws the same in the PDF, on A4 and on Letter', async () => {
    for (const paper of ['a4', 'letter'] as const) {
      const outcome = await provider.render({ kind: 'invoice', subject: folioSubject(), formats: ['pdf'], paper, settings: {} });
      if (isDocumentError(outcome)) throw new Error(JSON.stringify(outcome));
      const text = LATIN1.decode(outcome[0]!.bytes);
      for (const shown of ['(DATE)', '(DESCRIPTION)', '(Reference)', '(301)', '(Period of service)', '(Jul 23, 2026)', '(Jul 27, 2026)', '(Loft suite)', '(Breakfast in the morning)', '($1,564.15)', '($1,064.15)']) {
        expect(text, `${paper} ${shown}`).toContain(shown);
      }
      // The span is drawn with an en dash, which the PDF's font has.
      expect(text).toContain('(Jul 23, 2026 – Jul 28, 2026)');
      // Each day sits in the column before the description, on the line's own baseline.
      const day = /1 0 0 1 ([\d.]+) ([\d.]+) Tm\n\(Jul 24, 2026\)/.exec(text);
      const name = [...text.matchAll(/1 0 0 1 ([\d.]+) ([\d.]+) Tm\n\(Loft suite\)/g)][1];
      expect(day, paper).not.toBeNull();
      expect(Number(day![1])).toBeLessThan(Number(name![1]));
      expect(day![2]).toBe(name![2]);
    }
  });

  it('draws the same folio to the same bytes twice', async () => {
    const first = await render('invoice', folioSubject());
    const second = await render('invoice', folioSubject());
    expect(second.map((d) => Array.from(d.bytes))).toEqual(first.map((d) => Array.from(d.bytes)));
  });

  it('prints the period under the term the language has for it', async () => {
    expect(page(await render('invoice', { ...folioSubject(), locale: 'de-DE' }))).toContain('<span class="k">Leistungszeitraum</span>');
    expect(page(await render('invoice', { ...folioSubject(), locale: 'fr-FR' }))).toContain('<span class="k">Période de prestation</span>');
    const arabic = await render('invoice', { ...folioSubject(), locale: 'ar-EG' });
    expect(page(arabic)).toContain('<span class="k">فترة الخدمة</span>');
  });

  it('prints one day alone when only one end of the period is mapped', async () => {
    const html = page(await render('invoice', folioSubject({ serviceTo: null }), ['html']));
    expect(html).toContain('<span class="k">Period of service</span><span class="v"><span class="fig">Jul 23, 2026</span></span>');
  });

  it('prints neither the period, the reference nor a column of days when none is mapped', async () => {
    const plain = folioSubject({ serviceFrom: null, serviceTo: undefined, reference: '' });
    const html = page(await render('invoice', { ...plain, collections: { ...plain.collections, items: plain.collections.items!.map(({ date: _, ...line }) => line) } }));
    expect(html).not.toContain('Period of service');
    expect(html).not.toContain('>Reference<');
    expect(html).not.toContain('<th>Date</th>');
    expect(html).toContain('<thead><tr><th>Description</th>');
  });
});

describe('what the new values do when an app hands over something odd', () => {
  const pdfOf = async (subject: DocumentSubject, paper: 'a4' | 'receipt-80mm' = 'a4', kind = 'invoice'): Promise<string> => {
    const outcome = await provider.render({ kind, subject, formats: ['pdf'], paper, settings: {} });
    if (isDocumentError(outcome)) throw new Error(JSON.stringify(outcome));
    return LATIN1.decode(outcome[0]!.bytes);
  };

  it('keeps a "day" that is really a sentence inside a quarter of the line, in the PDF and the page', async () => {
    const sentence = 'Thursday the twenty-third of July through the morning of Friday';
    const base = folioSubject();
    const subject = { ...base, collections: { ...base.collections, items: [{ desc: 'Loft suite', date: sentence, qty: 1, rate: 215_00 }] } };
    const text = await pdfOf(subject);
    // The description is drawn whole, and starts within a quarter of A4's line (48 pt margin, 499 pt wide).
    const at = /1 0 0 1 ([\d.]+) [\d.]+ Tm\n\(Loft suite\)/.exec(text);
    expect(at).not.toBeNull();
    expect(Number(at![1])).toBeLessThanOrEqual(48 + 499 * 0.25);
    // The sentence wraps inside its column rather than overlapping anything.
    expect(text).toContain('(Thursday the twenty-third)');
    const html = page(await render('invoice', subject, ['html']));
    expect(html).toContain(`<td style="overflow-wrap: anywhere;"><span class="fig" style="white-space: normal;">${sentence}</span></td>`);
  });

  it('prints a day the calendar does not have as given, never a thrown error or a rolled-over day', async () => {
    const base = folioSubject({ serviceFrom: '2026-02-30', serviceTo: '2026-07-32', issuedAt: '2026-13-01' });
    const subject = { ...base, collections: { ...base.collections, items: [{ desc: 'Loft suite', date: '2026-13-01', qty: 1, rate: 215_00 }, { desc: 'Loft suite', date: '2026-02-30', qty: 1, rate: 215_00 }] } };
    const html = page(await render('invoice', subject));
    expect(html).toContain('<span class="fig">2026-02-30 – 2026-07-32</span>');
    expect(html).toContain('<span class="fig">2026-13-01</span>');
    expect(tableRows(html).map((row) => row[0])).toEqual(['2026-13-01', '2026-02-30']);
    expect(html).not.toContain('Mar 2, 2026');
    expect(await pdfOf(subject)).toContain('(2026-02-30)');
  });

  it('prints one day for a period that starts and ends on it, and a reversed period as stored', async () => {
    const same = page(await render('invoice', folioSubject({ serviceTo: '2026-07-23' }), ['html']));
    expect(same).toContain('<span class="k">Period of service</span><span class="v"><span class="fig">Jul 23, 2026</span></span>');
    const reversed = page(await render('invoice', folioSubject({ serviceFrom: '2026-07-28', serviceTo: '2026-07-23' }), ['html']));
    expect(reversed).toContain('<span class="fig">Jul 28, 2026 – Jul 23, 2026</span>');
  });

  it('prints no names for a flag mapped as the choices, and none of the flags in a list', async () => {
    const base = folioSubject();
    const subject = { ...base, collections: { ...base.collections, items: [{ desc: 'Loft suite', qty: 1, rate: 215_00, options: true }, { desc: 'Cot', qty: 1, rate: 0, options: [false, 'For a baby', true] }] } };
    const html = page(await render('invoice', subject, ['html']));
    expect(html).not.toMatch(/>(true|false)</);
    expect(html).toContain('<td><bdi>Loft suite</bdi></td>');
    expect(html).toContain('<td><bdi>Cot</bdi><span class="note">For a baby</span></td>');
  });

  it('draws a line with 2,000 names on a till roll and on A4: the first 40, then how many more', async () => {
    const names = Array.from({ length: 2000 }, (_, at) => `Choice ${String(at + 1)}`);
    const subject = { ...folioSubject(), collections: { items: [{ desc: 'Build your own', qty: 1, rate: 12_00, options: names }] } };
    for (const paper of ['a4', 'receipt-80mm'] as const) {
      const kind = paper === 'a4' ? 'invoice' : 'receipt';
      const outcome = await provider.render({ kind, subject, formats: ['html', 'pdf'], paper, settings: {} });
      if (isDocumentError(outcome)) throw new Error(JSON.stringify(outcome));
      const html = page(outcome);
      expect(html, paper).toContain('Choice 40 · +1,960 more</span>');
      expect(html, paper).not.toContain('Choice 41');
      expect(pdf(outcome), paper).toContain('+1,960 more)');
    }
    const german = page(await render('invoice', { ...subject, locale: 'de-DE' }, ['html']));
    expect(german).toContain('Choice 40 · +1.960 weitere</span>');
  });
});
