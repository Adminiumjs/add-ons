/**
 * What an `invoice@3` document prints (CR-INV-1, CR-INV-2): VAT by rate from
 * the stored lines, an exempt line with its reason, reverse charge with the
 * buyer's VAT number, the credit notes issued on a paid invoice, a credit
 * note of its own, and a self-billed statement.
 */
import { isDocumentError, type DocumentSubject, type RenderedDocument } from '@adminium/add-on-host/contracts';
import { describe, expect, it } from 'vitest';

import provider from '../server.ts';

const UTF8 = new TextDecoder();
const NOW = { iso: '2026-10-13T09:20:00.000Z', timezone: 'Europe/Lisbon' };
const LOCALES = ['en-US', 'de-DE', 'fr-FR', 'cs-CZ', 'da-DK', 'zh-CN', 'zh-TW', 'ar-EG'] as const;

type Fields = Record<string, unknown>;
type Row = Record<string, unknown>;

function subject(fields: Fields, collections: Record<string, Row[]> = {}, locale = 'en-US'): DocumentSubject {
  return {
    now: NOW,
    locale,
    currency: 'EUR',
    business: { name: 'Tessera Languages', lines: ['Rua do Ouro 1', '1100-060 Lisboa'] },
    entity: null,
    number: null,
    fields: { currency: 'EUR', issuedAt: '2026-10-01', ...fields },
    collections,
  };
}

async function html(kind: string, of: DocumentSubject): Promise<string> {
  const outcome = await provider.render({ kind, subject: of, formats: ['html', 'pdf'], paper: 'a4', settings: {} });
  if (isDocumentError(outcome)) throw new Error(JSON.stringify(outcome));
  const documents = outcome as readonly RenderedDocument[];
  // A PDF is drawn for the Latin-script languages only (the rest print from the HTML).
  expect(documents.map((d) => d.format)).toEqual(/^(en|de|fr|da|cs)/.test(of.locale) ? ['html', 'pdf'] : ['html']);
  return UTF8.decode(documents.find((d) => d.format === 'html')!.bytes).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
}

/** The comp's three lines: a course fee at 23 %, a workbook at 6 %, an exam fee exempt. */
const MIXED = {
  items: [
    { desc: 'Course fee', qty: 1, rate: 36_000, amount: 36_000, taxRate: 2_300, tax: 8_280 },
    { desc: 'Printed workbook', qty: 1, rate: 1_500, amount: 1_500, taxRate: 600, tax: 90 },
    { desc: 'Exam fee', qty: 1, rate: 4_000, amount: 4_000, taxRate: 2_300, tax: 0, exemptReason: 'Art. 9(1)(e) CIVA' },
  ],
};
const MIXED_FIELDS = { number: 'TSR-2026-0150', customerName: 'Maya Costa', taxName: 'IVA', subtotal: 41_500, tax: 8_370, total: 49_870 };

describe('several rates and an exemption on one invoice', () => {
  it('prints each rate on its net and the exempt line with its reason, adding up to the stored tax', async () => {
    const text = await html('invoice', subject(MIXED_FIELDS, MIXED));
    expect(text).toContain('IVA 23% on €360.00');
    expect(text).toContain('€82.80');
    expect(text).toContain('IVA 6% on €15.00');
    expect(text).toContain('€0.90');
    expect(text).toContain('Exempt: Art. 9(1)(e) CIVA');
    expect(text).toContain('€498.70');
    // The exempt line's rate is never a group of its own.
    expect(text).not.toContain('IVA 23% on €400.00');
  });

  it('prints the one rate as before when no line carries its own', async () => {
    const items = MIXED.items.map(({ taxRate: _r, tax: _t, exemptReason: _e, ...rest }) => rest);
    const text = await html('invoice', subject({ ...MIXED_FIELDS, taxRate: 2_300, tax: 9_545, total: 51_045 }, { items }));
    expect(text).toContain('IVA 23%');
    expect(text).not.toContain(' on €');
  });
});

describe('reverse charge', () => {
  const fields = { number: 'TSR-2026-0151', customerName: 'Obra Social Madrid S.L.', customerTaxNumber: 'ESB00000000', taxNote: 'reverse-charge', taxNoteText: 'Art. 196 Directive 2006/112/EC', subtotal: 120_000, tax: 0, total: 120_000 };
  const lines = { items: [{ desc: 'Work English seat', qty: 8, rate: 15_000, amount: 120_000, taxRate: 2_300, tax: 27_600 }] };

  it('prints the buyer’s VAT number, no tax row, the mention and its basis', async () => {
    const text = await html('invoice', subject(fields, lines));
    expect(text).toContain('VAT ID ESB00000000');
    expect(text).toContain('Reverse charge: the customer accounts for the tax.');
    expect(text).toContain('Art. 196 Directive 2006/112/EC');
    expect(text).not.toContain('23% on');
    expect(text).toContain('€1,200.00');
  });

  it.each(LOCALES)('says it in the document’s language: %s', async (locale) => {
    const text = await html('invoice', subject(fields, lines, locale));
    const mention: Record<string, string> = {
      'en-US': 'Reverse charge',
      'de-DE': 'Steuerschuldnerschaft des Leistungsempfängers',
      'fr-FR': 'Autoliquidation',
      'cs-CZ': 'Daň odvede zákazník',
      'da-DK': 'Omvendt betalingspligt',
      'zh-CN': '反向征收',
      'zh-TW': '反向課徵',
      'ar-EG': 'احتساب عكسي',
    };
    expect(text).toContain(mention[locale]);
  });
});

describe('CR-INV-1: a paid invoice with a credit note', () => {
  const fields = { number: 'TSR-2026-0142', customerName: 'Maya Costa', taxRate: 0, subtotal: 36_000, tax: 0, total: 36_000, paid: 36_000, balance: 0, refunded: 12_000, credited: 12_000 };
  const collections = {
    items: [{ desc: 'Teen B1 · Term 1', qty: 1, rate: 36_000, amount: 36_000 }],
    payments: [{ number: 'REC-0031', paidOn: '2026-09-18', method: 'bank-transfer', amount: 36_000, voided: false }],
    credits: [{ number: 'CN-0001', issuedOn: '2026-10-02', amount: 12_000, reason: 'Moved to the evening group' }],
  };

  it('stays paid, with nothing due, and lists the note under it', async () => {
    const text = await html('invoice', subject(fields, collections));
    expect(text).toContain('Credit notes issued');
    expect(text).toContain('CN-0001 · Moved to the evening group');
    expect(text).toContain('Credited €120.00');
    // Nothing reopens: what is due stays nought.
    expect(text).toContain('€0.00');
    expect(text).not.toContain('€240.00');
  });

  it('draws the note itself: the invoice it corrects, what it credits, and why', async () => {
    const text = await html('credit-note', subject({ number: 'CN-0001', issuedAt: '2026-10-02', amount: 12_000, references: 'TSR-2026-0142', reason: 'Moved to the evening group' }));
    expect(text).toContain('Credit note CN-0001');
    expect(text).toContain('Credit for invoice TSR-2026-0142');
    expect(text).toContain('Amount credited €120.00');
    expect(text).toContain('Why Moved to the evening group');
  });

  it('calls a correcting note a Rechnungskorrektur in German, never a Gutschrift (D-INV-1)', async () => {
    const text = await html('credit-note', subject({ number: 'CN-0001', amount: 12_000, references: 'TSR-2026-0142' }, {}, 'de-DE'));
    expect(text).toContain('Rechnungskorrektur');
    expect(text).not.toContain('Gutschrift');
  });
});

describe('a self-billed statement (Earnings, through the credit-note kind)', () => {
  const fields = {
    number: 'TSR-SB-2026-0009',
    issuedAt: '2026-10-01',
    selfBilled: true,
    payeeName: 'Kofi Mensah',
    payeeLines: ['Rua Augusta 12', '1100-053 Lisboa'],
    payeeTaxNumber: 'PT123456789',
    subtotal: 8_764,
    tax: 0,
    total: 8_764,
  };
  const items = { items: [{ desc: 'Pronunciation Lab: September', qty: 1, rate: 8_764, amount: 8_764 }] };

  it('is titled, made out and marked as self-billed', async () => {
    const text = await html('credit-note', subject(fields, items));
    expect(text).toContain('Self-billed statement TSR-SB-2026-0009');
    expect(text).toContain('Issued for');
    expect(text).toContain('Kofi Mensah');
    expect(text).toContain('VAT ID PT123456789');
    expect(text).toContain('Self-billed: issued by the customer on the supplier’s behalf, as agreed.');
    expect(text).toContain('€87.64');
  });

  it('never says that the payee is a small business because the business that writes it is one', async () => {
    const outcome = await provider.render({ kind: 'credit-note', subject: subject(fields, items), formats: ['html'], paper: 'a4', settings: { small_business: true } });
    if (isDocumentError(outcome)) throw new Error(JSON.stringify(outcome));
    const page = UTF8.decode((outcome as readonly RenderedDocument[])[0]!.bytes);
    expect(page).toContain('Kofi Mensah');
    expect(page).not.toContain('§ 19 UStG');
  });

  it('is a Gutschrift in German', async () => {
    const text = await html('credit-note', subject(fields, items, 'de-DE'));
    expect(text).toContain('Gutschrift TSR-SB-2026-0009');
  });
});
