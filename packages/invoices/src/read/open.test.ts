import { describe, expect, it } from 'vitest';

import { COMPLETE } from '../testing/einvoice-samples.ts';
import provider from '../server.ts';
import { CREDIT_UBL, FOREIGN, RICH_CII, RICH_UBL } from '../testing/foreign-invoices.ts';
import { joined, pdfWith } from '../testing/pdf-with-files.ts';
import { answer } from './answer.ts';
import { check } from './check.ts';
import type { ReadInvoice } from './model.ts';
import { openInvoice } from './open.ts';

const pdfOf = async (name: keyof typeof COMPLETE): Promise<Uint8Array> => {
  const files = await provider.render(COMPLETE[name]!);
  if (!Array.isArray(files)) throw new Error(String(name));
  return files.find((file) => (file as { original?: unknown }).original !== undefined)!.bytes as Uint8Array;
};

describe('the e-invoices this add-on makes', () => {
  it.each(Object.keys(COMPLETE))('%s is read out of its PDF, with nothing left over and nothing to find', async (name) => {
    const opened = openInvoice(await pdfOf(name));
    expect(opened.from).toBe('pdf');
    expect(opened.repaired).toBe(false);
    expect(opened.others).toEqual([]);
    expect(opened.found.map((one) => one.name)).toEqual(['factur-x.xml']);
    const { invoice } = opened.found[0]!;
    expect(invoice.rest).toEqual([]);
    expect(invoice.doubts).toEqual([]);
    expect(check(invoice).filter((one) => one.code !== 'account')).toEqual([]);
  });
});

const read = (xml: string): ReadInvoice => openInvoice(new TextEncoder().encode(xml)).found[0]!.invoice;
const many = (count: number, one: (at: number) => string): string => Array.from({ length: count }, (_, at) => one(at)).join('');

describe('the e-invoices other programs make', () => {
  it.each(Object.entries(FOREIGN))('%s: nothing is left over', (_name, xml) => {
    expect(read(xml).rest).toEqual([]);
    expect(read(xml).doubts).toEqual([]);
  });

  it('every way to pay is read, not only the first', () => {
    const second = '</cac:PaymentMeans><cac:PaymentMeans><cbc:PaymentMeansCode>58</cbc:PaymentMeansCode><cac:PayeeFinancialAccount><cbc:ID>DE02120300000000202051</cbc:ID></cac:PayeeFinancialAccount></cac:PaymentMeans>';
    expect(read(RICH_UBL.replace('</cac:PaymentMeans>', second)).payments.map((one) => one.iban)).toEqual(['DE89370400440532013000', 'DE02120300000000202051']);
    const cii = '<SpecifiedTradeSettlementPaymentMeans><TypeCode>58</TypeCode><PayeePartyCreditorFinancialAccount><IBANID>DE89370400440532013000</IBANID></PayeePartyCreditorFinancialAccount></SpecifiedTradeSettlementPaymentMeans>';
    expect(read(RICH_CII.replace('<ApplicableTradeTax><CalculatedAmount>', `${cii}<ApplicableTradeTax><CalculatedAmount>`)).payments.map((one) => one.iban)).toEqual(['', 'DE89370400440532013000']);
  });

  it('a second account within one way to pay is not dropped in silence', () => {
    const { rest, doubts } = read(RICH_UBL.replace('</cac:PayeeFinancialAccount>', '</cac:PayeeFinancialAccount><cac:PayeeFinancialAccount><cbc:ID>DE02120300000000202051</cbc:ID></cac:PayeeFinancialAccount>'));
    expect(rest.map((one) => one.value)).toEqual(['DE02120300000000202051']);
    expect(doubts.map((one) => one.what)).toEqual(['twice']);
  });

  it('the tax in the second currency stands beside the tax, and never in its place', () => {
    expect(read(RICH_CII).taxElsewhere).toEqual({ currency: 'CZK', amount: '2921.25' });
    expect(read(RICH_CII).totals.tax).toBe('116.85');
    const ubl = RICH_UBL.replace('</cbc:DocumentCurrencyCode>', '</cbc:DocumentCurrencyCode><cbc:TaxCurrencyCode>CZK</cbc:TaxCurrencyCode>').replace('<cac:TaxTotal>', '<cac:TaxTotal><cbc:TaxAmount currencyID="CZK">5010.50</cbc:TaxAmount></cac:TaxTotal><cac:TaxTotal>');
    expect(read(ubl).taxElsewhere).toEqual({ currency: 'CZK', amount: '5010.50' });
    expect(read(ubl).totals.tax).toBe('200.42');
    expect(read(ubl).currencies).toEqual(['EUR']);
  });

  it('a second total of the tax that is no such thing is said', () => {
    const ubl = read(RICH_UBL.replace('<cac:LegalMonetaryTotal>', '<cac:TaxTotal><cbc:TaxAmount currencyID="EUR">999.00</cbc:TaxAmount></cac:TaxTotal><cac:LegalMonetaryTotal>'));
    const cii = read(RICH_CII.replace('<TaxTotalAmount currencyID="CZK">2921.25', '<TaxTotalAmount currencyID="EUR">2921.25'));
    for (const invoice of [ubl, cii]) {
      expect(invoice.rest.length).toBeGreaterThan(0);
      expect(invoice.doubts.map((one) => one.what)).toContain('twice');
    }
  });

  it('rounding, and whether a change is put on or taken off, are read in both languages', () => {
    expect(read(RICH_CII).totals.rounding).toBe('0.05');
    expect(read(RICH_UBL.replace('<cbc:PayableAmount', '<cbc:PayableRoundingAmount currencyID="EUR">0.02</cbc:PayableRoundingAmount><cbc:PayableAmount')).totals.rounding).toBe('0.02');
    expect(read(RICH_UBL).changes.map((one) => [one.reason, one.added])).toEqual([['Treuerabatt', false], ['Fracht', true]]);
    expect(read(RICH_CII).lines[0]!.changes.map((one) => [one.reason, one.added])).toEqual([['Aufbau', true]]);
    expect(read(RICH_UBL).lines[1]!.changes.map((one) => [one.reason, one.added])).toEqual([['Mengenrabatt', false]]);
    expect([RICH_UBL, RICH_CII].map((xml) => read(xml).lines.at(-1)!.priceUp)).toEqual([false, false]);
    expect(read(RICH_CII.replace('<u:Indicator>false', '<u:Indicator>true')).lines[0]!.priceUp).toBe(true);
    expect(read(RICH_UBL.replace(/(<cac:Price>.*<cbc:ChargeIndicator>)false/, '$1true')).lines[1]!.priceUp).toBe(true);
  });

  it('what has no field is kept, and a long one says that it goes on', () => {
    const { rest } = read(RICH_UBL.replace('</ubl:Invoice>', `<cbc:UUID>${'a'.repeat(400)}</cbc:UUID><cbc:Odd>b</cbc:Odd></ubl:Invoice>`));
    expect(rest).toEqual([
      { where: 'Invoice › UUID', value: 'a'.repeat(300), cut: true },
      { where: 'Invoice › Odd', value: 'b', cut: false },
    ]);
  });
});

describe('an invoice made to do harm', () => {
  it.each([
    ['payment IDs', RICH_UBL.replace('<cbc:PaymentID>', `${many(290_000, (at) => `<cbc:PaymentID>${String(at)}</cbc:PaymentID>`)}<cbc:PaymentID>`)],
    ['days to pay by', RICH_UBL.replace('<cac:PaymentMeans>', `${many(60_000, (at) => `<cac:PaymentMeans><cbc:PaymentDueDate>x${String(at)}</cbc:PaymentDueDate></cac:PaymentMeans>`)}<cac:PaymentMeans>`)],
    ['orders', RICH_CII.replace('<SpecifiedProcuringProject>', `${many(98_000, (at) => `<AdditionalReferencedDocument><IssuerAssignedID>O${String(at)}</IssuerAssignedID><TypeCode>130</TypeCode></AdditionalReferencedDocument>`)}<SpecifiedProcuringProject>`)],
    ['lines, each at a rate of its own', RICH_UBL.replace('<cac:InvoiceLine>', `${many(40_000, (at) => `<cac:InvoiceLine><cbc:ID>${String(at)}</cbc:ID><cbc:LineExtensionAmount currencyID="EUR">1.${String(at)}</cbc:LineExtensionAmount><cac:Item><cac:ClassifiedTaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>${String(at + 1)}</cbc:Percent></cac:ClassifiedTaxCategory></cac:Item></cac:InvoiceLine>`)}<cac:InvoiceLine>`)],
  ])('any number of %s is read and checked in time', (_name, xml) => {
    const bytes = new TextEncoder().encode(xml);
    const from = performance.now();
    expect(answer(bytes)).toHaveProperty('opened');
    expect(performance.now() - from).toBeLessThan(8000);
  });
});

describe('a PDF with more than one', () => {
  it('says which file is the invoice by its name when that one cannot be read', () => {
    const opened = openInvoice(pdfWith({ files: [{ name: 'factur-x.xml', text: '<a' }, { name: 'a.xml', text: RICH_UBL }] }));
    expect(opened.found.map((one) => one.name)).toEqual(['a.xml']);
    expect(opened.unread).toBe('factur-x.xml');
    expect(openInvoice(pdfWith({ files: [{ name: 'factur-x.xml', text: RICH_UBL }, { name: 'a.xml', text: '<a' }] })).unread).toBeNull();
  });

  it('shows both that one entry leads to', () => {
    const length = (xml: string): string => String(new TextEncoder().encode(xml).length);
    const pdf = joined(
      `%PDF-1.7\n1 0 obj\n<</Type/Catalog/AF[<</F(factur-x.xml)/UF(factur-x.xml)/EF<</F 2 0 R/UF 3 0 R>>>>]>>\nendobj\n2 0 obj\n<</Length ${length(RICH_UBL)}>>stream\n`,
      new TextEncoder().encode(RICH_UBL),
      `\nendstream\nendobj\n3 0 obj\n<</Length ${length(CREDIT_UBL)}>>stream\n`,
      new TextEncoder().encode(CREDIT_UBL),
      '\nendstream\nendobj\ntrailer<</Root 1 0 R>>',
    );
    expect(openInvoice(pdf).found.map((one) => one.invoice.number)).toEqual(['GS-7', 'RE-2027-118']);
  });
});

it('the one call the page makes says why where there is nothing to show', () => {
  expect(answer(new TextEncoder().encode('hello'))).toEqual({ why: 'kind' });
});
