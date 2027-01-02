/**
 * THE FOOT OF AN INVOICE, BY WHAT IS STILL OPEN.
 *
 * An invoice nobody has paid says how to pay it. Paid in part, it says what
 * is left first. Paid, it never asks for money again: it says the day it was
 * paid and how, where that is known. A credit note, a cancelled invoice and
 * a total of 0.00 ask for nothing.
 */
import { isDocumentError, type DocumentSubject } from '@adminium/add-on-host/contracts';
import { describe, expect, it } from 'vitest';

import provider from '../server.ts';
import { LOCALES, wordsFor } from './words.ts';

type F = Record<string, unknown>;
const BUSINESS = { name: 'Outline Studio', lines: ['12 Bell Street', 'Leeds LS1 4AB'], paymentInstructions: 'Bank transfer to Outline Studio\nSort code 12-34-56', footer: 'Thank you for working with us.' };
const BANK = { number: 'REC-0018', paidOn: '2026-07-20', method: 'bank-transfer', amount: 80_000, voided: 'false' };
const CARD = { number: 'REC-0019', paidOn: '2026-07-24', method: 'card', amount: 51_880, voided: 'false' };
const invoice = (fields: F = {}, payments: F[] = [], collections: Record<string, F[]> = {}): DocumentSubject => ({
  now: { iso: '2026-07-31T09:15:00.000Z', timezone: 'Europe/London' }, locale: 'en-US', currency: 'EUR', business: BUSINESS as DocumentSubject['business'], entity: null, number: 'INV-0042',
  fields: { customerName: 'Hearth & Loaf', issuedAt: '2026-07-12', dueAt: '2026-07-26', currency: 'EUR', taxRate: 2000, subtotal: 109_900, tax: 21_980, total: 131_880, status: 'sent', ...fields },
  collections: { items: [{ desc: 'Brand strategy', qty: 1, rate: 109_900, amount: 109_900 }], payments, ...collections },
});

async function drawn(subject: DocumentSubject, { kind = 'invoice', settings = {}, locale = 'en-US' }: { kind?: string; settings?: F; locale?: string } = {}): Promise<{ foot: string; html: string; pdf: string }> {
  const out = await provider.render({ kind, subject: { ...subject, locale }, formats: ['html', 'pdf'], paper: 'a4', settings });
  if (isDocumentError(out)) throw new Error(JSON.stringify(out));
  const html = new TextDecoder().decode(out.find((one) => one.format === 'html')!.bytes);
  const pdf = out.find((one) => one.format === 'pdf');
  return { html, foot: (/<section class="foot">.*?<\/section>/s.exec(html)?.[0] ?? '').replace(/<[^>]+>/g, '|').replace(/\|+/g, '|'), pdf: pdf === undefined ? '' : new TextDecoder('latin1').decode(pdf.bytes) };
}

describe('the foot of an invoice', () => {
  it('nothing paid: how to pay, and the number to quote', async () => {
    const { foot } = await drawn(invoice({ paid: null, balance: 131_880 }));
    expect(foot).toBe('|How to pay|Bank transfer to Outline Studio|Sort code 12-34-56|Reference: INV-0042|Terms|Thank you for working with us.|');
  });

  it('paid in part: what is left, then how to pay it', async () => {
    const { foot } = await drawn(invoice({ paid: 80_000, balance: 51_880 }, [BANK]));
    expect(foot).toContain('|How to pay|Still to pay: €518.80|Bank transfer to Outline Studio|');
    expect(foot).toContain('Reference: INV-0042');
    expect(foot).not.toContain('Paid on');
  });

  it('paid: the day of the last payment and each way it was paid, and never how to pay', async () => {
    const { foot, pdf } = await drawn(invoice({ paid: 131_880, balance: 0 }, [CARD, BANK, { ...BANK, number: 'REC-0020' }]));
    expect(foot).toBe('|Paid|Paid on Jul 24, 2026|Card · Bank transfer|Terms|Thank you for working with us.|');
    // The printed file says the same.
    expect(pdf).toContain('Paid on Jul 24, 2026');
    for (const gone of ['How to pay', 'HOW TO PAY', 'Sort code', 'Reference: INV']) expect(pdf).not.toContain(gone);
  });

  it('paid says the same with the payments listed or not', async () => {
    for (const show_payment_ledger of [true, false]) expect((await drawn(invoice({ paid: 131_880, balance: 0 }, [BANK, CARD]), { settings: { show_payment_ledger } })).foot, String(show_payment_ledger)).toContain('Paid on Jul 24, 2026');
  });

  it('worked out from the payments where the app stores neither what is paid nor what is open; a voided one counts for nothing', async () => {
    expect((await drawn(invoice({}, [BANK, CARD]))).foot).toContain('Paid on Jul 24, 2026');
    expect((await drawn(invoice({}, [BANK, { ...CARD, voided: 'true' }]))).foot).toContain('Still to pay: €518.80');
    expect((await drawn(invoice({}, [{ ...BANK, voided: 'true' }]))).foot).toContain('|How to pay|Bank transfer');
  });

  it('a payment that does not say how leaves the way out, one that does not say when says paid in full, and paid too much is paid', async () => {
    expect((await drawn(invoice({}, [{ paidOn: '2026-07-20T08:30:00.000Z', amount: 131_880 }]))).foot).toContain('|Paid|Paid on Jul 20, 2026|');
    expect((await drawn(invoice({ paid: 131_880, balance: 0 }))).foot).toContain('|Paid|Paid in full|');
    expect((await drawn(invoice({ status: 'paid' }))).foot).toContain('|Paid|Paid in full|');
    expect((await drawn(invoice({ paid: 140_000, balance: -8_120 }, [{ ...BANK, amount: 140_000 }]))).foot).toContain('|Paid on Jul 20, 2026|Bank transfer|');
  });

  it('the figures stand over the status an app stores', async () => {
    expect((await drawn(invoice({ status: 'paid', paid: 80_000, balance: 51_880 }, [BANK]))).foot).toContain('Still to pay: €518.80');
  });

  it('a total of 0.00, and one settled without a payment, ask for nothing and claim no payment', async () => {
    const nothing = await drawn(invoice({ subtotal: 0, tax: 0, total: 0, paid: null, balance: 0 }));
    expect(nothing.foot).toBe('|Terms|Thank you for working with us.|');
    expect((await drawn(invoice({ subtotal: 0, tax: 0, total: 0, status: 'paid' }))).foot).toBe('|Terms|Thank you for working with us.|');
    expect((await drawn(invoice({ paid: 0, balance: 0 }))).foot).toBe('|Terms|Thank you for working with us.|');
  });

  it('a cancelled invoice says neither, paid or not', async () => {
    for (const payments of [[], [BANK, CARD]]) {
      const { foot } = await drawn(invoice({ status: 'void', voidedOn: '2026-07-30', paid: payments.length === 0 ? null : 131_880, balance: payments.length === 0 ? 131_880 : 0 }, payments));
      expect(foot).not.toContain('How to pay');
      expect(foot).not.toContain('Paid');
    }
  });

  it('a credit note never says how to pay; an invoice with money given back stays paid', async () => {
    const note = await drawn({ ...invoice({ references: 'INV-0041', status: undefined }), number: 'CN-0003' }, { kind: 'credit-note' });
    expect(note.html).not.toContain('How to pay');
    expect(note.foot).toContain('Thank you for working with us.');
    const credited = await drawn(invoice({ paid: 131_880, balance: 0, credited: 131_880, refunded: 131_880 }, [BANK, CARD], { credits: [{ number: 'CN-0003', issuedOn: '2026-07-28', amount: 131_880, reason: '' }] }));
    expect(credited.foot).toContain('Paid on Jul 24, 2026');
    expect(credited.html).toContain('CN-0003');
  });

  it('a pay link is printed while something is open, and not once it is paid from the payments alone', async () => {
    const link = { payUrl: 'https://pay.example.com/i/42' };
    expect((await drawn(invoice({ ...link }, [BANK]))).foot).toContain('pay.example.com');
    expect((await drawn(invoice({ ...link }, [BANK, CARD]))).foot).not.toContain('pay.example.com');
  });

  it.each(LOCALES)('says it in %s', async (locale) => {
    const words = wordsFor(locale);
    const english = wordsFor('en-US');
    if (locale !== 'en-US') for (const key of ['paidOn', 'paidInFull', 'stillOpenLine'] as const) expect(words[key], key).not.toBe(english[key]);
    const paid = await drawn(invoice({ paid: 131_880, balance: 0 }, [CARD]), { locale });
    expect(paid.foot).toContain(words.paidOn.split('{date}')[0]!.trim());
    expect(paid.foot).toContain(words.methodCard);
    expect(paid.html).not.toContain(words.howToPay);
    expect((await drawn(invoice({ paid: 80_000, balance: 51_880 }, [BANK]), { locale })).foot).toContain(words.stillOpenLine.split('{amount}')[0]!.trim());
  });
});

describe('money given back', () => {
  const ledgerOf = (html: string) => (/<section class="ledger">.*?<\/section>/s.exec(html)?.[0] ?? '').replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
  const ladderOf = (html: string) => (/<section class="ladder">.*?<\/section>/s.exec(html)?.[0] ?? '').replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
  /** €800.00 came in on €1,318.80, and €100.00 of it went back. */
  const PART: F = { paid: 80_000, refunded: 10_000, balance: 61_880 };

  it('is named under the payments, so that they come to what is still open', async () => {
    const { html, pdf, foot } = await drawn(invoice(PART, [BANK]));
    expect(ledgerOf(html)).toBe('|Payments so far|Jul 20, 2026|Bank transfer|€800.00|Refunded|-€100.00|Amount due|€618.80|');
    expect(pdf).toContain('Refunded');
    expect(foot).toContain('Still to pay: €618.80');
  });

  it.each([
    ['all of an invoice paid in full', { refunded: 131_880 }, [BANK, CARD]],
    ['a part of an invoice paid in full', { refunded: 10_000 }, [BANK, CARD]],
    ['all of what was paid so far', { refunded: 80_000 }, [BANK]],
  ] as [string, F, F[]][])('is not asked for again where the app stores no balance: %s', async (_name, fields, payments) => {
    const { html, foot } = await drawn(invoice(fields, payments));
    expect(html).toContain('Refunded');
    expect(foot).not.toContain('Still to pay');
    expect(foot).not.toContain('How to pay');
  });

  it('is a row of its own where the payments are not listed', async () => {
    const { html } = await drawn(invoice(PART, [BANK]), { settings: { show_payment_ledger: false } });
    expect(ladderOf(html)).toContain('|Paid|€800.00|Refunded|-€100.00|Amount due|€618.80|');
  });

  it('is taken off once where the app keeps what was paid less what went back', async () => {
    const { html } = await drawn(invoice({ ...PART, paid: 70_000 }, [BANK]), { settings: { show_payment_ledger: false } });
    expect(ladderOf(html)).toContain('|Paid|€800.00|Refunded|-€100.00|Amount due|€618.80|');
  });

  it('is not said twice where the app lists it among the payments', async () => {
    const { html } = await drawn(invoice({ ...PART }, [BANK, { ...BANK, number: 'REC-0021', amount: -10_000 }]));
    expect(ledgerOf(html)).not.toContain('Refunded');
  });

  it('is said after all of it went back, and the invoice is open again', async () => {
    const { html, foot } = await drawn(invoice({ paid: 0, refunded: 80_000, balance: 131_880 }, [BANK]));
    expect(ledgerOf(html)).toContain('|€800.00|Refunded|-€800.00|Amount due|€1,318.80|');
    expect(foot).toContain('How to pay');
  });

  it('counts where the app stores no balance', async () => {
    expect((await drawn(invoice({ refunded: 10_000 }, [BANK]))).foot).toContain('Still to pay: €618.80');
  });

  it('is not said of nothing, nor on a cancelled invoice', async () => {
    for (const refunded of [0, null, undefined]) expect((await drawn(invoice({ paid: 80_000, balance: 51_880, refunded }, [BANK]))).html).not.toContain('Refunded');
    expect((await drawn(invoice({ ...PART, status: 'void' }, [BANK]))).html).not.toContain('Refunded');
  });

  it.each(LOCALES)('is said in %s', async (locale) => {
    if (locale !== 'en-US') expect(wordsFor(locale).givenBack).not.toBe(wordsFor('en-US').givenBack);
    expect(ledgerOf((await drawn(invoice(PART, [BANK]), { locale })).html)).toContain(wordsFor(locale).givenBack);
  });
});

describe('an invoice whose currency nobody said', () => {
  const plain = (locale: string) => drawn({ ...invoice({ currency: '', subtotal: 120_050, tax: 0, total: 120_050, paid: null, balance: 120_050 }, [], { items: [{ desc: 'Brand strategy', qty: 1, rate: 120_050, amount: 120_050 }] }), currency: '' }, { locale });

  it('writes plain figures with two decimals, as the paper\'s language does', async () => {
    const german = await plain('de-DE');
    expect(german.html).toContain('1.200,50');
    expect(german.html).not.toContain('1,200.50');
    expect(german.pdf).toContain('1.200,50');
    expect((await plain('en-US')).html).toContain('1,200.50');
  });

  it('and guesses no sign', async () => {
    for (const locale of LOCALES) expect((await plain(locale)).html.replace(/<style>.*?<\/style>/gs, ''), locale).not.toMatch(/[$€£¥]|USD|EUR/);
  });
});
