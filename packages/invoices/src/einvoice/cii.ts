/**
 * The invoice's data written as the XML an e-invoice carries: the UN/CEFACT
 * Cross Industry Invoice, in the profile that is the European standard itself
 * (EN 16931) and that ZUGFeRD and Factur-X share.
 *
 * The order of the elements is the schema's, not a choice: a reader checks
 * it. Every element without a value is left out rather than written empty,
 * which the standard refuses.
 *
 * Text is written here and nowhere else (`el`), so nothing somebody typed can
 * reach the file unescaped, and a character XML cannot hold is left out.
 */
import type { DataCharge, DataLine, DataTax, InvoiceData, Party } from './model.ts';

/** The rules the data follows, as every reader looks for them. */
export const GUIDELINE = 'urn:cen.eu:en16931:2017';

const NAMESPACES: readonly (readonly [string, string])[] = [
  ['rsm', 'urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100'],
  ['qdt', 'urn:un:unece:uncefact:data:standard:QualifiedDataType:100'],
  ['ram', 'urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100'],
  ['udt', 'urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100'],
];

const ENTITIES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

/** A value as XML holds it: escaped, and without the control characters XML 1.0 has no way to say. */
function escaped(value: string): string {
  let out = '';
  for (const character of value.replace(/\r\n?/g, '\n')) {
    const code = character.codePointAt(0)!;
    const held = code === 0x9 || code === 0xa || (code >= 0x20 && code < 0xd800) || (code >= 0xe000 && code < 0xfffe) || code > 0xffff;
    if (held) out += ENTITIES[character] ?? character;
  }
  return out;
}

/** One element holding text, or nothing at all when there is none. */
function el(name: string, value: string, attributes = ''): string {
  const text = escaped(value).trim();
  return text === '' ? '' : `<ram:${name}${attributes}>${text}</ram:${name}>`;
}

/** An element holding others, or nothing at all when they are all empty. */
function group(name: string, ...inside: readonly string[]): string {
  const body = inside.join('');
  return body === '' ? '' : `<ram:${name}>${body}</ram:${name}>`;
}

/** A day (`YYYY-MM-DD`) as the format writes one. */
function day(name: string, value: string, prefix: 'udt' | 'qdt' = 'udt'): string {
  return value === '' ? '' : `<ram:${name}><${prefix}:DateTimeString format="102">${escaped(value.replace(/-/g, ''))}</${prefix}:DateTimeString></ram:${name}>`;
}

function address(party: Party): string {
  const [one = '', two = '', three = ''] = party.street;
  return group('PostalTradeAddress', el('PostcodeCode', party.postcode), el('LineOne', one), el('LineTwo', two), el('LineThree', three), el('CityName', party.city), el('CountryID', party.country));
}

function party(name: string, one: Party): string {
  return group(
    name,
    // The standard asks for one identifier a customer can tell the business by: the VAT ID below, or here the tax number of one that has none.
    el('ID', one.vatId === '' ? one.taxNumber : ''),
    el('Name', one.name),
    group(
      'DefinedTradeContact',
      el('PersonName', one.contact),
      group('TelephoneUniversalCommunication', el('CompleteNumber', one.phone)),
      one.contact === '' && one.phone === '' ? '' : group('EmailURIUniversalCommunication', el('URIID', one.email)),
    ),
    address(one),
    group('URIUniversalCommunication', el('URIID', one.email, ' schemeID="EM"')),
    group('SpecifiedTaxRegistration', el('ID', one.taxNumber, ' schemeID="FC"')),
    group('SpecifiedTaxRegistration', el('ID', one.vatId, ' schemeID="VA"')),
  );
}

const period = (from: string, to: string): string => group('BillingSpecifiedPeriod', day('StartDateTime', from), day('EndDateTime', to));

function lineOf(line: DataLine, at: number): string {
  return group(
    'IncludedSupplyChainTradeLineItem',
    group('AssociatedDocumentLineDocument', el('LineID', String(at + 1))),
    group('SpecifiedTradeProduct', el('Name', line.name), el('Description', line.note)),
    group('SpecifiedLineTradeAgreement', group('NetPriceProductTradePrice', el('ChargeAmount', line.price))),
    group('SpecifiedLineTradeDelivery', el('BilledQuantity', line.quantity, ` unitCode="${line.unit}"`)),
    group(
      'SpecifiedLineTradeSettlement',
      group('ApplicableTradeTax', el('TypeCode', 'VAT'), el('CategoryCode', line.category), el('RateApplicablePercent', line.rate)),
      period(line.day, line.day),
      // 95 is "discount" in the list the standard names (UNTDID 5189).
      line.off === null ? '' : group('SpecifiedTradeAllowanceCharge', '<ram:ChargeIndicator><udt:Indicator>false</udt:Indicator></ram:ChargeIndicator>', el('ActualAmount', line.off), el('ReasonCode', '95')),
      group('SpecifiedTradeSettlementLineMonetarySummation', el('LineTotalAmount', line.amount)),
    ),
  );
}

function taxOf(tax: DataTax): string {
  return group(
    'ApplicableTradeTax',
    el('CalculatedAmount', tax.tax),
    el('TypeCode', 'VAT'),
    el('ExemptionReason', tax.reason),
    el('BasisAmount', tax.net),
    el('CategoryCode', tax.category),
    el('ExemptionReasonCode', tax.category === 'AE' ? 'VATEX-EU-AE' : ''),
    el('RateApplicablePercent', tax.rate),
  );
}

/** What is charged beside the lines; below nothing, what is taken off. `DL` is "delivery" in the list the standard names (UNTDID 7161). */
function chargeOf({ name, amount, category, rate }: DataCharge): string {
  const off = amount.startsWith('-');
  return group(
    'SpecifiedTradeAllowanceCharge',
    `<ram:ChargeIndicator><udt:Indicator>${String(!off)}</udt:Indicator></ram:ChargeIndicator>`,
    el('ActualAmount', off ? amount.slice(1) : amount),
    el('ReasonCode', off ? '' : 'DL'),
    el('Reason', name),
    group('CategoryTradeTax', el('TypeCode', 'VAT'), el('CategoryCode', category), el('RateApplicablePercent', rate)),
  );
}

/** The whole file, as text. The caller encodes it as UTF-8. */
export function writeCii(data: InvoiceData): string {
  const oneDay = data.service.from === data.service.to;
  const account = data.account;
  // 58 is a SEPA transfer, which only carries euros; 30 any other transfer (UNTDID 4461).
  const means =
    account === null
      ? ''
      : group(
          'SpecifiedTradeSettlementPaymentMeans',
          el('TypeCode', data.currency === 'EUR' ? '58' : '30'),
          group('PayeePartyCreditorFinancialAccount', el('IBANID', account.iban), el('AccountName', account.holder)),
          group('PayeeSpecifiedCreditorFinancialInstitution', el('BICID', account.bic)),
        );
  const transaction = [
    ...data.lines.map(lineOf),
    group(
      'ApplicableHeaderTradeAgreement',
      el('BuyerReference', data.buyerReference),
      party('SellerTradeParty', data.seller),
      party('BuyerTradeParty', data.buyer),
      group('BuyerOrderReferencedDocument', el('IssuerAssignedID', data.order)),
    ),
    // Written even when it is empty: the schema asks for the element itself.
    `<ram:ApplicableHeaderTradeDelivery>${oneDay ? group('ActualDeliverySupplyChainEvent', day('OccurrenceDateTime', data.service.from)) : ''}</ram:ApplicableHeaderTradeDelivery>`,
    group(
      'ApplicableHeaderTradeSettlement',
      el('PaymentReference', data.takesBack === null ? data.number : ''),
      el('InvoiceCurrencyCode', data.currency),
      means,
      ...data.taxes.map(taxOf),
      oneDay ? '' : period(data.service.from, data.service.to),
      data.charge === null ? '' : chargeOf(data.charge),
      group('SpecifiedTradePaymentTerms', el('Description', data.terms), day('DueDateDateTime', data.due)),
      group(
        'SpecifiedTradeSettlementHeaderMonetarySummation',
        el('LineTotalAmount', data.subtotal),
        data.charge === null ? '' : data.charge.amount.startsWith('-') ? el('AllowanceTotalAmount', data.charge.amount.slice(1)) : el('ChargeTotalAmount', data.charge.amount),
        el('TaxBasisTotalAmount', data.net),
        el('TaxTotalAmount', data.tax, ` currencyID="${escaped(data.currency)}"`),
        el('GrandTotalAmount', data.total),
        el('DuePayableAmount', data.total),
      ),
      data.takesBack === null ? '' : group('InvoiceReferencedDocument', el('IssuerAssignedID', data.takesBack.number), day('FormattedIssueDateTime', data.takesBack.issued, 'qdt')),
    ),
  ].join('');

  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    `<rsm:CrossIndustryInvoice ${NAMESPACES.map(([prefix, name]) => `xmlns:${prefix}="${name}"`).join(' ')}>` +
    `<rsm:ExchangedDocumentContext>${group('GuidelineSpecifiedDocumentContextParameter', el('ID', GUIDELINE))}</rsm:ExchangedDocumentContext>` +
    `<rsm:ExchangedDocument>${el('ID', data.number)}${el('TypeCode', data.type)}${day('IssueDateTime', data.issued)}${data.notes.map((note) => group('IncludedNote', el('Content', note))).join('')}</rsm:ExchangedDocument>` +
    `<rsm:SupplyChainTradeTransaction>${transaction}</rsm:SupplyChainTradeTransaction>` +
    '</rsm:CrossIndustryInvoice>\n'
  );
}
