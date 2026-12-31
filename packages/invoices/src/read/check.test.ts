import { describe, expect, it } from 'vitest';

import { CREDIT_UBL, RICH_CII, RICH_UBL } from '../testing/foreign-invoices.ts';
import { check, wayOf, type Finding, type FindingCode } from './check.ts';
import { openInvoice } from './open.ts';

const findings = (xml: string): readonly Finding[] => check(openInvoice(new TextEncoder().encode(xml)).found[0]!.invoice);
type Pair = readonly [string | RegExp, string];
const made = (base: string, ...pairs: readonly Pair[]): string =>
  pairs.reduce((xml, [from, to]) => {
    const next = typeof from === 'string' ? xml.replaceAll(from, to) : xml.replace(from, to);
    if (next === xml) throw new Error(`nothing to change: ${String(from)}`);
    return next;
  }, base);
const changed = (...pairs: readonly Pair[]): string => made(RICH_UBL, ...pairs);
const without = (name: string): Pair => [new RegExp(`<cbc:${name}.*?</cbc:${name}>`), ''];
/** What is said of one, but for the advice every invoice with an account gets. */
const said = (xml: string): readonly (readonly [string, Finding['values']])[] =>
  findings(xml)
    .filter((one) => one.code !== 'account')
    .map((one) => {
      // These may be right; everything else said here is wrong, and so is the verdict.
      expect(one.tone, one.code).toBe(['line-unit', 'own-account', 'no-seller-id'].includes(one.code) ? 'look' : 'wrong');
      return [one.code, one.values];
    });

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

  it.each([
    ['net amount and total, with any sum to pay', [without('TaxExclusiveAmount'), without('TaxInclusiveAmount'), ['>1113.42<', '>9999.00<']], 'net gross'],
    ['total, with any sum to pay', [without('TaxInclusiveAmount'), ['>1113.42<', '>9999.00<']], 'gross'],
    ['sum of the lines', [[/<cac:LegalMonetaryTotal><cbc:LineExtensionAmount.*?<\/cbc:LineExtensionAmount>/, '<cac:LegalMonetaryTotal>']], 'lines'],
    ['sum of the reductions', [without('AllowanceTotalAmount')], 'less'],
    ['sum of the extra charges', [without('ChargeTotalAmount')], 'more'],
    ['tax breakdown', [[/<cac:TaxSubtotal>[\s\S]*<\/cac:TaxSubtotal>/, '']], 'taxes'],
    ['tax altogether', [[/<cac:TaxTotal>[\s\S]*?<\/cac:TaxTotal>/, '']], 'taxes'],
    ['amount a tax is worked out from', [[/<cbc:TaxableAmount currencyID="EUR">250.50<\/cbc:TaxableAmount>/, '']], 'taxes'],
    ['tax in all', [['<cbc:TaxAmount currencyID="EUR">200.42</cbc:TaxAmount>', '']], 'tax'],
    ['kind of tax on a line', [[/(Fachbuch[\s\S]*?<cac:ClassifiedTaxCategory>)<cbc:ID>S<\/cbc:ID>/, '$1']], 'kinds'],
  ] as readonly (readonly [string, readonly Pair[], string])[])('is never content where the %s is missing', (_name, pairs, missing) => {
    const all = findings(changed(...pairs));
    expect(all.find((one) => one.code === 'no-sums')).toEqual({ code: 'no-sums', tone: 'wrong', values: { missing } });
  });

  it('holds both sums of the changes against the changes', () => {
    expect(said(changed([/(<cbc:AllowanceTotalAmount currencyID="EUR">)50.00/, '$1500.00']))).toEqual([['sum-less', { is: '500.00', should: '50.00' }]]);
    expect(said(changed([/(<cbc:ChargeTotalAmount currencyID="EUR">)12.50/, '$1912.50']))).toEqual([['sum-more', { is: '912.50', should: '12.50' }]]);
  });

  it('notices goods taxed at a rate that is not theirs', () => {
    const all19 = '<cac:TaxSubtotal><cbc:TaxableAmount currencyID="EUR">1213.00</cbc:TaxableAmount><cbc:TaxAmount currencyID="EUR">230.47</cbc:TaxAmount><cac:TaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent></cac:TaxCategory></cac:TaxSubtotal>';
    expect(said(changed([/<cac:TaxSubtotal>[\s\S]*<\/cac:TaxSubtotal>/, all19], ['>200.42<', '>230.47<'], ['>1413.42<', '>1443.47<'], ['>1113.42<', '>1143.47<']))).toEqual([
      ['sum-group', { category: 'S', rate: '19', should: '962.50', is: '1213.00' }],
      ['sum-group', { category: 'S', rate: '7', should: '250.50', is: '0.00' }],
    ]);
  });

  it('notices a rate that is missing, and a tax where there is none', () => {
    const rateless: Pair = ['<cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent>', '<cbc:ID>S</cbc:ID>'];
    expect(said(changed(rateless, ['>182.88<', '>582.88<'], ['>200.42<', '>600.42<'], ['>1413.42<', '>1813.42<'], ['>1113.42<', '>1513.42<']))).toEqual([['no-rate', {}]]);
    // The room of one whole unit is for rounding, and of nothing there is nothing to round.
    const cents = made(CREDIT_UBL, ['<b:TaxAmount currencyID="EUR">0.00<', '<b:TaxAmount currencyID="EUR">0.99<'], [/(TaxInclusiveAmount currencyID="EUR">)40.00/, '$140.99'], [/(PayableAmount currencyID="EUR">)40.00/, '$140.99']);
    expect(said(cents)).toEqual([['tax-on-none', { is: '0.99', rate: '0', category: 'AE' }]]);
    const charged = made(CREDIT_UBL, ['<b:Percent>0</b:Percent>', '<b:Percent>19</b:Percent>'], ['<b:TaxAmount currencyID="EUR">0.00<', '<b:TaxAmount currencyID="EUR">7.60<'], [/(TaxInclusiveAmount currencyID="EUR">)40.00/, '$147.60'], [/(PayableAmount currencyID="EUR">)40.00/, '$147.60']);
    expect(said(charged)).toEqual([['tax-on-none', { is: '7.60', rate: '19', category: 'AE' }]]);
  });

  it('says of a line that cannot be worked out again why', () => {
    expect(said(changed(['<cbc:InvoicedQuantity unitCode="HUR">12.5</cbc:InvoicedQuantity>', '']))).toEqual([['line-gap', { lines: '1' }]]);
    expect(said(changed(['<cbc:BaseQuantity unitCode="H87">100', '<cbc:BaseQuantity unitCode="KGM">100']))).toEqual([['line-unit', { lines: '2' }]]);
  });

  it('counts what was put on a line, and what rounding came to', () => {
    expect(said(RICH_CII)).toEqual([]);
    expect(said(made(RICH_CII, ['<ActualAmount>15.00', '<ActualAmount>25.00']))).toEqual([['sum-line', { lines: '1' }]]);
    expect(said(made(RICH_CII, ['<RoundingAmount>0.05', '<RoundingAmount>0.10']))).toEqual([['sum-due', { is: '731.90', should: '731.95' }]]);
    const rounded = changed(['<cbc:PayableAmount currencyID="EUR">1113.42', '<cbc:PayableRoundingAmount currencyID="EUR">-0.02</cbc:PayableRoundingAmount><cbc:PayableAmount currencyID="EUR">1113.40']);
    expect(said(rounded)).toEqual([]);
  });

  it('counts the way to the customer among the extra charges', () => {
    const freight = '<SpecifiedLogisticsServiceCharge><Description>Versand</Description><AppliedAmount>10.00</AppliedAmount><AppliedTradeTax><TypeCode>VAT</TypeCode><CategoryCode>S</CategoryCode><RateApplicablePercent>19</RateApplicablePercent></AppliedTradeTax></SpecifiedLogisticsServiceCharge>';
    const sent = made(RICH_CII, ['<SpecifiedTradePaymentTerms>', `${freight}<SpecifiedTradePaymentTerms>`], ['<TaxBasisTotalAmount>615.00', '<ChargeTotalAmount>10.00</ChargeTotalAmount><TaxBasisTotalAmount>625.00'], ['<BasisAmount>615.00', '<BasisAmount>625.00'], ['116.85', '118.75'], ['>731.85<', '>743.75<'], ['>731.90<', '>743.80<']);
    expect(said(sent)).toEqual([]);
  });

  it('lets an address abroad be written as it is there', () => {
    const [post, country]: readonly Pair[] = [['<cbc:PostalZone>04109</cbc:PostalZone>', ''], ['<cbc:PostalZone>04109</cbc:PostalZone><cac:AddressLine><cbc:Line>Tor B</cbc:Line></cac:AddressLine><cac:Country><cbc:IdentificationCode>DE<', '<cac:AddressLine><cbc:Line>Tor B</cbc:Line></cac:AddressLine><cac:Country><cbc:IdentificationCode>HK<']];
    const tone = (xml: string): readonly string[] => findings(xml).filter((one) => one.code === 'no-seller-address').map((one) => one.tone);
    expect(tone(changed(post!))).toEqual(['wrong']);
    expect(tone(changed(country!))).toEqual(['look']);
    expect(tone(changed([country![0], country![1].replace('>HK<', '>IE<')]))).toEqual(['look']);
    // One without a country is one nobody can deliver to.
    expect(tone(changed([country![0], country![1].replace('>HK<', '><')]))).toEqual(['wrong']);
  });

  it('gives the profile EXTENDED a cent for every line, reduction and charge, and no other', () => {
    // Two lines, two changes. The sums that follow are each worked out from the one in the file.
    const extended: Pair = [/urn:cen\.eu:en16931:2017[^<]*/, 'urn:cen.eu:en16931:2017#conformant#urn:factur-x.eu:1p0:extended'];
    const codes = (...pairs: readonly Pair[]): readonly string[] => said(changed(...pairs)).map(([code]) => code);
    const [two, three]: readonly Pair[] = [['>1250.50<', '>1250.52<'], ['>1250.50<', '>1250.53<']];
    expect(codes(two!)).toEqual(['sum-lines', 'sum-net']);
    expect(codes(extended, two!)).toEqual([]);
    expect(codes(extended, three!)).toEqual(['sum-lines']);
    expect(codes(extended, ['>1250.50<', '>1250.55<'])).toEqual(['sum-lines', 'sum-net']);
    // One reduction, one charge: a cent each.
    const less = (value: string): Pair => ['<cbc:AllowanceTotalAmount currencyID="EUR">50.00', `<cbc:AllowanceTotalAmount currencyID="EUR">${value}`];
    expect([codes(less('50.01')), codes(extended, less('50.01')), codes(extended, less('50.02'))]).toEqual([['sum-less'], [], ['sum-less']]);
    const more = (value: string): Pair => ['<cbc:ChargeTotalAmount currencyID="EUR">12.50', `<cbc:ChargeTotalAmount currencyID="EUR">${value}`];
    expect([codes(more('12.51')), codes(extended, more('12.51')), codes(extended, more('12.52'))]).toEqual([['sum-more'], [], ['sum-more']]);
    const gross = (value: string, due: string): readonly Pair[] => [['>1413.42<', `>${value}<`], ['>1113.42<', `>${due}<`]];
    expect([codes(...gross('1413.46', '1113.46')), codes(extended, ...gross('1413.46', '1113.46')), codes(extended, ...gross('1413.47', '1113.47'))]).toEqual([['sum-gross'], [], ['sum-gross']]);
    // What is left to pay is exact for all.
    expect(codes(extended, ['>1113.42<', '>1113.43<'])).toEqual(['sum-due']);
  });

  it('counts what is collected for somebody else into the amount to pay, and into nothing else', () => {
    const fee = '<SpecifiedFinancialAdjustment><ReasonCode>ZZZ</ReasonCode><Reason>Pfand</Reason><ActualAmount>3.10</ActualAmount></SpecifiedFinancialAdjustment>';
    const settled: Pair = ['</SpecifiedTradeSettlementHeaderMonetarySummation>', `</SpecifiedTradeSettlementHeaderMonetarySummation>${fee}`];
    expect(said(made(RICH_CII, settled, ['>731.90<', '>735.00<']))).toEqual([]);
    expect(said(made(RICH_CII, settled))).toEqual([['sum-due', { is: '731.90', should: '735.00' }]]);
  });

  it('lets the rates of the Canaries, Ceuta and Melilla be zero, and no other', () => {
    const at = (category: string, rate = '<cbc:Percent>0</cbc:Percent>'): string =>
      changed([AE, `<cbc:ID>${category}</cbc:ID>${rate}`], ['>17.54<', '>0.00<'], ['>200.42<', '>182.88<'], ['>1413.42<', '>1395.88<'], ['>1113.42<', '>1095.88<']);
    expect([said(at('L')), said(at('M'))]).toEqual([[], []]);
    expect(said(at('S'))).toEqual([['no-rate', {}]]);
    expect(said(at('L', '')).map(([code]) => code)).toEqual(['no-rate']);
  });

  it('asks for the numbers each kind without tax needs, and for no others', () => {
    const buyerVat: Pair = [/<a:PartyTaxScheme><b:CompanyID>DE345678912.*?<\/a:PartyTaxScheme>/, ''];
    const eu: readonly Pair[] = [['<b:ID>AE</b:ID>', '<b:ID>K</b:ID>'], ['VATEX-EU-AE', 'VATEX-EU-IC']];
    // Reverse charge: a tax number and a number in a register will do (BR-AE-02).
    const numbers = made(CREDIT_UBL, ['<b:CompanyID>ATU12345678</b:CompanyID><a:TaxScheme><b:ID>VAT</b:ID>', '<b:CompanyID>12/345</b:CompanyID><a:TaxScheme><b:ID>FC</b:ID>'], buyerVat, ['Studio Ring</b:RegistrationName>', 'Studio Ring</b:RegistrationName><b:CompanyID>HRB 1</b:CompanyID>']);
    // The tax number is no name for a program (BR-CO-26); a number in a register is one, or the customer's for its supplier.
    expect(said(numbers)).toEqual([['no-seller-id', {}]]);
    const known = (id: string): string => made(numbers, ['<a:AccountingSupplierParty><a:Party>', `<a:AccountingSupplierParty><a:Party><a:PartyIdentification><b:ID>${id}</b:ID></a:PartyIdentification>`]);
    expect([said(known('L-77')), said(known('KD12345678'))]).toEqual([[], []]);
    expect(said(made(numbers, ['Donau Papier KG</b:RegistrationName>', 'Donau Papier KG</b:RegistrationName><b:CompanyID>FN 1</b:CompanyID>']))).toEqual([]);
    // The number it takes direct debits with is none.
    expect(said(known('DE98ZZZ09999999999'))).toEqual([['no-seller-id', {}]]);
    expect(said(made(CREDIT_UBL, buyerVat))).toEqual([['both-vat', {}]]);
    // Inside the EU nothing but both VAT IDs does (BR-IC-02).
    expect(said(made(CREDIT_UBL, ...eu))).toEqual([]);
    expect(said(made(numbers, ...eu)).map(([code]) => code)).toEqual(['eu-vat', 'no-seller-id']);
  });

  it('is not taken in by a letter that only looks like one of an account number', () => {
    expect(said(changed(['>DE89370400440532013000<', '>D\u041589370400440532013000<']))).toEqual([['iban-letter', { value: 'D\u041589370400440532013000' }]]);
  });

  it('takes the second currency for the tax alone', () => {
    const inDollars: readonly Pair[] = [['<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>', '<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode><cbc:TaxCurrencyCode>USD</cbc:TaxCurrencyCode>'], ['<cac:LegalMonetaryTotal>', '<cac:TaxTotal><cbc:TaxAmount currencyID="USD">210.00</cbc:TaxAmount></cac:TaxTotal><cac:LegalMonetaryTotal>']];
    expect(said(changed(...inDollars))).toEqual([]);
    expect(said(changed(...inDollars, ['<cbc:PayableAmount currencyID="EUR">', '<cbc:PayableAmount currencyID="USD">']))).toEqual([['currency-mix', { value: 'USD' }]]);
  });

  it('knows which way the money goes', () => {
    const paid = '<a:PaymentMeans><b:PaymentMeansCode>58</b:PaymentMeansCode><a:PayeeFinancialAccount><b:ID>DE89370400440532013000</b:ID></a:PayeeFinancialAccount></a:PaymentMeans><a:TaxTotal>';
    // Nobody pays a credit note, so there is no account to compare.
    expect(findings(made(CREDIT_UBL, ['<a:TaxTotal>', paid]))).toEqual([]);
    expect(findings(changed(['>380<', '>389<'])).map((one) => one.code)).toEqual(['own-account']);
    expect(findings(changed(['>380<', '>261<']))).toEqual([]);
    expect(['380', '381', '389', '261', '?'].map(wayOf)).toEqual(['pay', 'back', 'paid', 'return', 'pay']);
    // Whoever writes about themself is the customer: a name missing there is the writer's.
    expect(said(changed(['>380<', '>389<'], ['<cbc:RegistrationName>Bauamt Erfurt</cbc:RegistrationName>', ''])).map(([code]) => code)).toEqual(['no-seller', 'own-account']);
  });

  it('asks nobody to compare an account when nothing is to pay', () => {
    expect(findings(changed(['>300.00<', '>1413.42<'], ['>1113.42<', '>0.00<']))).toEqual([]);
  });
});
