import { describe, expect, it } from 'vitest';

import { RICH_UBL } from '../testing/foreign-invoices.ts';
import { check, type Finding, type FindingCode } from './check.ts';
import { openInvoice } from './open.ts';

const findings = (xml: string): readonly Finding[] => check(openInvoice(new TextEncoder().encode(xml)).found[0]!.invoice);
const changed = (...pairs: readonly (readonly [string | RegExp, string])[]): string =>
  pairs.reduce((xml, [from, to]) => {
    const next = xml.replace(from, to);
    if (next === xml) throw new Error(`nothing to change: ${String(from)}`);
    return next;
  }, RICH_UBL);

const AE = /<cbc:ID>S<\/cbc:ID><cbc:Percent>7<\/cbc:Percent>/g;
const LINES = /<cac:InvoiceLine>[\s\S]*<\/cac:InvoiceLine>/;

/** One thing wrong with a good invoice, and everything that is said about it. */
const CASES: readonly (readonly [string, readonly (readonly [string | RegExp, string])[], readonly Finding[]])[] = [
  ['no number', [['<cbc:ID>RE-2027-118</cbc:ID>', '']], [{ code: 'no-number', tone: 'wrong', values: {} }]],
  ['no date', [['<cbc:IssueDate>2027-02-03</cbc:IssueDate>', '']], [{ code: 'no-issued', tone: 'wrong', values: {} }]],
  ['a kind that is no invoice', [['>380<', '>310<']], [{ code: 'type', tone: 'look', values: { value: '310' } }]],
  ['no name of the seller', [['<cac:PartyName><cbc:Name>Werkstatt Ost</cbc:Name></cac:PartyName>', ''], ['<cbc:RegistrationName>Werkstatt Ost GmbH</cbc:RegistrationName>', '']], [{ code: 'no-seller', tone: 'wrong', values: {} }]],
  ['no town of the seller', [['<cbc:CityName>Leipzig</cbc:CityName>', '']], [{ code: 'no-seller-address', tone: 'wrong', values: {} }]],
  ['no tax ID of the seller', [[/<cac:PartyTaxScheme>[\s\S]*?<\/cac:PartyTaxScheme>\s*<cac:PartyTaxScheme>[\s\S]*?<\/cac:PartyTaxScheme>/, '']], [{ code: 'no-seller-tax', tone: 'wrong', values: {} }]],
  ['no name of the buyer', [['<cbc:RegistrationName>Bauamt Erfurt</cbc:RegistrationName>', '']], [{ code: 'no-buyer', tone: 'wrong', values: {} }]],
  ['no street of the buyer, who may have a postcode of its own', [['<cbc:StreetName>Rathausplatz 1</cbc:StreetName>', '']], [{ code: 'no-buyer-address', tone: 'look', values: {} }]],
  [
    'no day of the work',
    [[/<cac:InvoicePeriod><cbc:StartDate>2027-01-01.*?<\/cac:InvoicePeriod>/, ''], ['<cbc:ActualDeliveryDate>2027-01-29</cbc:ActualDeliveryDate>', '']],
    [{ code: 'no-service', tone: 'look', values: {} }],
  ],
  ['a line without a name', [['<cbc:Name>Fachbuch</cbc:Name>', '']], [{ code: 'no-line-text', tone: 'wrong', values: {} }]],
  ['no lines', [[LINES, '']], [{ code: 'no-lines', tone: 'wrong', values: {} }]],
  ['nothing to pay named', [[/<cbc:PayableAmount.*?<\/cbc:PayableAmount>/, '']], [{ code: 'no-total', tone: 'wrong', values: {} }]],
  ['a line that is no product of its figures', [['>80.00<', '>81.00<']], [{ code: 'sum-line', tone: 'wrong', values: { lines: '1' } }]],
  ['what is to pay is too much', [['>1113.42<', '>1413.42<']], [{ code: 'sum-due', tone: 'wrong', values: { is: '1413.42', should: '1113.42' } }]],
  ['a tax of another rate', [['>182.88<', '>192.88<'], ['>200.42<', '>210.42<'], ['>1413.42<', '>1423.42<'], ['>1113.42<', '>1123.42<']], [{ code: 'sum-tax', tone: 'wrong', values: { is: '192.88', should: '182.875', rate: '19' } }]],
  ['taxes that do not come to the tax', [['>17.54<', '>17.55<']], [{ code: 'sum-taxes', tone: 'wrong', values: { is: '200.42', should: '200.43' } }]],
  ['a total that is no sum', [['>1413.42<', '>1413.52<'], ['>1113.42<', '>1113.52<']], [{ code: 'sum-gross', tone: 'wrong', values: { is: '1413.52', should: '1413.42' } }]],
  ['tax from other amounts', [['>250.50</cbc:TaxableAmount>', '>250.60</cbc:TaxableAmount>']], [{ code: 'sum-bases', tone: 'wrong', values: { is: '1213.00', should: '1213.10' } }]],
  [
    'lines that come to something else',
    [['>1250.50<', '>1250.40<']],
    [
      { code: 'sum-lines', tone: 'wrong', values: { is: '1250.40', should: '1250.50' } },
      { code: 'sum-net', tone: 'wrong', values: { is: '1213.00', should: '1212.90' } },
    ],
  ],
  [
    'no tax and no reason, though the customer is to pay it, whose VAT ID is missing',
    [[AE, '<cbc:ID>AE</cbc:ID><cbc:Percent>0</cbc:Percent>'], ['>17.54<', '>0.00<'], ['>200.42<', '>182.88<'], ['>1413.42<', '>1395.88<'], ['>1113.42<', '>1095.88<']],
    [
      { code: 'no-reason', tone: 'wrong', values: {} },
      { code: 'both-vat', tone: 'wrong', values: {} },
    ],
  ],
  ['a VAT ID of no country’s form', [['>DE234567891<', '>DE23456789<']], [{ code: 'vat-form', tone: 'look', values: { value: 'DE23456789' } }]],
  ['an IBAN with a digit mistyped', [['>DE89370400440532013000<', '>DE89370400440532013001<']], [{ code: 'iban-form', tone: 'wrong', values: { value: 'DE89370400440532013001' } }]],
  ['due before it was written', [['<cbc:DueDate>2027-03-05', '<cbc:DueDate>2027-01-05']], [{ code: 'due-before', tone: 'look', values: {} }]],
  ['one amount in dollars', [['<cbc:PrepaidAmount currencyID="EUR">', '<cbc:PrepaidAmount currencyID="USD">']], [{ code: 'currency-mix', tone: 'wrong', values: { value: 'USD' } }]],
];

describe('the short check', () => {
  it('finds nothing in a good invoice but the account to compare', () => {
    expect(findings(RICH_UBL)).toEqual([{ code: 'account', tone: 'look', values: {} }]);
  });

  it.each(CASES)('says of %s only that', (_name, pairs, said) => {
    expect(findings(changed(...pairs)).filter((one) => one.code !== 'account')).toEqual(said);
  });

  it('says once that the short profiles are no e-invoice, and nothing of the lines they cannot have', () => {
    const codes = findings(changed([LINES, ''], [/<cbc:CustomizationID>.*?<\/cbc:CustomizationID>/, '<cbc:CustomizationID>urn:factur-x.eu:1p0:minimum</cbc:CustomizationID>'])).map((one) => one.code);
    expect(codes).toContain('short-profile');
    expect(codes).not.toContain('no-lines');
    expect(codes).not.toContain('no-service');
  });

  it('names a currency that is none', () => {
    expect(findings(RICH_UBL.replaceAll('EUR', 'EURO')).map((one) => one.code)).toContain('no-currency');
  });

  it.each([
    ['figure', '>1113.42<', '>1.113,42<', '1.113,42'],
    ['day', '<cbc:IssueDate>2027-02-03', '<cbc:IssueDate>03.02.2027', '03.02.2027'],
    ['twice', '<cbc:ID>RE-2027-118</cbc:ID>', '<cbc:ID>RE-2027-118</cbc:ID><cbc:ID>RE-9</cbc:ID>', 'RE-9'],
    ['hidden', 'Bauamt Erfurt', 'Bauamt\u202e Erfurt', ''],
    ['long', '30 Tage netto', 'x'.repeat(60_000), ''],
  ] as const)('passes on what the reading found odd: %s', (code: FindingCode, from, to, named) => {
    const found = findings(changed([from, to])).find((one) => one.code === code);
    expect(found?.tone).toBe(code === 'long' ? 'look' : 'wrong');
    expect(found?.values['value']).toContain(named);
  });

  it('asks nobody to compare an account when nothing is to pay', () => {
    expect(findings(changed(['>300.00<', '>1413.42<'], ['>1113.42<', '>0.00<']))).toEqual([]);
  });
});
