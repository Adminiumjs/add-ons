/**
 * An e-invoice written as UN/CEFACT Cross Industry Invoice: ZUGFeRD 2 and
 * Factur-X in all their profiles, and XRechnung.
 */
import { first, said, type ReadChange, type ReadInvoice, type ReadLine, type ReadPaper, type ReadParty, type ReadPayment, type ReadTax, Taker, type Fact, type Trait } from './model.ts';
import type { XmlElement } from './xml.ts';

export const CII = 'urn:un:unece:uncefact:data:standard:';

type At = XmlElement | null;

/** `VAT` is what the tax is called wherever it stands; another word there is left for the rest. */
function vat(take: Taker, tax: At): void {
  const code = take.one(tax, 'TypeCode');
  if (code !== null && code.text === 'VAT') code.read = true;
}

function party(take: Taker, one: XmlElement): ReadParty {
  const contact = take.one(one, 'DefinedTradeContact');
  const address = take.one(one, 'PostalTradeAddress');
  const legal = take.one(one, 'SpecifiedLegalOrganization');
  let vatId = '';
  let taxNumber = '';
  for (const registered of take.all(one, 'SpecifiedTaxRegistration')) {
    const id = take.one(registered, 'ID');
    const value = take.id(id);
    if (take.attribute(id, 'schemeID') === 'VA' && vatId === '') vatId = value;
    else if (taxNumber === '') taxNumber = value;
    else if (id !== null) id.read = false;
  }
  return {
    name: take.text(one, 'Name'),
    otherName: take.text(legal, 'TradingBusinessName'),
    ids: [...take.all(one, 'ID'), ...take.all(one, 'GlobalID')].map((id) => take.id(id)).filter((id) => id !== ''),
    legalId: take.id(legal, 'ID'),
    legalForm: take.text(one, 'Description'),
    vatId,
    taxNumber,
    contact: [take.text(contact, 'PersonName'), take.text(contact, 'DepartmentName')].filter((name) => name !== '').join(', '),
    phone: take.id(contact, 'TelephoneUniversalCommunication', 'CompleteNumber'),
    email: take.id(contact, 'EmailURIUniversalCommunication', 'URIID'),
    endpoint: take.id(one, 'URIUniversalCommunication', 'URIID'),
    street: ['LineOne', 'LineTwo', 'LineThree'].map((name) => take.text(address, name)).filter((line) => line !== ''),
    postcode: take.id(address, 'PostcodeCode'),
    city: take.text(address, 'CityName'),
    region: take.text(address, 'CountrySubDivisionName'),
    country: take.id(address, 'CountryID'),
  };
}

const partyAt = (take: Taker, from: At, name: string): ReadParty | null => {
  const one = take.one(from, name);
  return one === null ? null : party(take, one);
};

const NOBODY: ReadParty = { name: '', otherName: '', ids: [], legalId: '', legalForm: '', vatId: '', taxNumber: '', contact: '', phone: '', email: '', endpoint: '', street: [], postcode: '', city: '', region: '', country: '' };

const date = (take: Taker, from: At, name: string): string => {
  const at = take.one(from, name);
  return take.day(at, take.one(at, 'DateTimeString') === null ? 'DateString' : 'DateTimeString');
};

function changes(take: Taker, from: At, name = 'SpecifiedTradeAllowanceCharge'): ReadChange[] {
  const listed = take.all(from, name).map((one) => {
    const tax = take.one(one, 'CategoryTradeTax');
    vat(take, tax);
    return {
      added: take.put(one, 'ChargeIndicator', 'Indicator'),
      amount: take.figure(one, 'ActualAmount'),
      percent: take.figure(one, 'CalculationPercent'),
      of: take.figure(one, 'BasisAmount'),
      reason: take.text(one, 'Reason'),
      code: take.id(one, 'ReasonCode'),
      category: take.id(tax, 'CategoryCode'),
      rate: take.figure(tax, 'RateApplicablePercent'),
    };
  });
  // What the way to the customer costs has an element of its own in the profile EXTENDED, and belongs to the extra charges.
  for (const one of take.all(from, 'SpecifiedLogisticsServiceCharge')) {
    const tax = take.one(one, 'AppliedTradeTax');
    vat(take, tax);
    listed.push({
      added: true,
      amount: take.figure(one, 'AppliedAmount'),
      percent: '',
      of: '',
      reason: take.text(one, 'Description'),
      code: '',
      category: take.id(tax, 'CategoryCode'),
      rate: take.figure(tax, 'RateApplicablePercent'),
    });
  }
  return listed;
}

function line(take: Taker, one: XmlElement): ReadLine {
  const document = take.one(one, 'AssociatedDocumentLineDocument');
  const product = take.one(one, 'SpecifiedTradeProduct');
  const agreement = take.one(one, 'SpecifiedLineTradeAgreement');
  const delivery = take.one(one, 'SpecifiedLineTradeDelivery');
  const settlement = take.one(one, 'SpecifiedLineTradeSettlement');
  const net = take.one(agreement, 'NetPriceProductTradePrice');
  const gross = take.one(agreement, 'GrossPriceProductTradePrice');
  const quantity = take.one(delivery, 'BilledQuantity');
  const tax = take.one(settlement, 'ApplicableTradeTax');
  vat(take, tax);
  const period = take.one(settlement, 'BillingSpecifiedPeriod');
  const delivered = date(take, take.one(delivery, 'ActualDeliverySupplyChainEvent'), 'OccurrenceDateTime');
  const from = date(take, period, 'StartDateTime');
  const to = date(take, period, 'EndDateTime');
  const status = take.id(document, 'LineStatusReasonCode');
  const traits: { what: Trait | string; value: string }[] = said<Trait>([
    ['seller-id', take.id(product, 'SellerAssignedID')],
    ['buyer-id', take.id(product, 'BuyerAssignedID')],
    ['standard-id', take.id(product, 'GlobalID')],
    ['origin', take.id(product, 'OriginTradeCountry', 'ID')],
    ['order-line', take.id(agreement, 'BuyerOrderReferencedDocument', 'LineID')],
    ['account', take.id(settlement, 'ReceivableSpecifiedTradeAccountingAccount', 'ID')],
  ]);
  for (const kind of take.all(product, 'DesignatedProductClassification')) traits.push(...said<Trait>([['class', take.id(kind, 'ClassCode')]]));
  for (const object of take.all(settlement, 'AdditionalReferencedDocument')) traits.push(...said<Trait>([['object', take.id(object, 'IssuerAssignedID')]]));
  for (const trait of take.all(product, 'ApplicableProductCharacteristic')) {
    const [what, value] = [take.text(trait, 'Description'), take.text(trait, 'Value')];
    if (what !== '' || value !== '') traits.push({ what: `: ${what}`, value });
  }
  const basis = take.figure(net, 'BasisQuantity');
  const fullPrice = take.figure(gross, 'ChargeAmount');
  const reduction = take.one(gross, 'AppliedTradeAllowanceCharge');
  const priceUp = take.put(reduction, 'ChargeIndicator', 'Indicator');
  const grossBasis = take.one(gross, 'BasisQuantity');
  if (grossBasis !== null && grossBasis.text === take.one(net, 'BasisQuantity')?.text) grossBasis.read = true;
  return {
    id: take.id(document, 'LineID'),
    name: take.text(product, 'Name'),
    about: take.text(product, 'Description'),
    notes: take.texts(document, 'IncludedNote', 'Content'),
    traits,
    from: from !== '' ? from : to !== '' ? '' : delivered,
    to: to !== '' ? to : from !== '' ? '' : delivered,
    quantity: take.figure(quantity),
    unit: take.attribute(quantity, 'unitCode'),
    price: take.figure(net, 'ChargeAmount'),
    per: basis,
    perUnit: take.attribute(take.one(net, 'BasisQuantity'), 'unitCode'),
    fullPrice,
    priceOff: take.figure(reduction, 'ActualAmount'),
    priceUp,
    changes: changes(take, settlement),
    amount: take.figure(settlement, 'SpecifiedTradeSettlementLineMonetarySummation', 'LineTotalAmount'),
    category: take.id(tax, 'CategoryCode'),
    rate: take.figure(tax, 'RateApplicablePercent'),
    apart: status === 'GROUP' || status === 'INFORMATION',
  };
}

function paper(take: Taker, one: XmlElement): ReadPaper {
  const object = take.one(one, 'AttachmentBinaryObject');
  if (object !== null) object.read = true;
  return {
    id: take.id(one, 'IssuerAssignedID'),
    about: take.text(one, 'Name'),
    name: take.attribute(object, 'filename'),
    type: take.attribute(object, 'mimeCode'),
    data: object?.text ?? '',
    address: take.id(one, 'URIID'),
  };
}

export function readCii(root: XmlElement): ReadInvoice {
  const take = new Taker(CII);
  const context = take.one(root, 'ExchangedDocumentContext');
  const document = take.one(root, 'ExchangedDocument');
  const transaction = take.one(root, 'SupplyChainTradeTransaction');
  const agreement = take.one(transaction, 'ApplicableHeaderTradeAgreement');
  const delivery = take.one(transaction, 'ApplicableHeaderTradeDelivery');
  const settlement = take.one(transaction, 'ApplicableHeaderTradeSettlement');
  const sums = take.one(settlement, 'SpecifiedTradeSettlementHeaderMonetarySummation');
  const period = take.one(settlement, 'BillingSpecifiedPeriod');
  const project = take.one(agreement, 'SpecifiedProcuringProject');
  const currency = take.id(settlement, 'InvoiceCurrencyCode');
  const taxCurrency = take.id(settlement, 'TaxCurrencyCode');

  const papers: ReadPaper[] = [];
  const references: (readonly [Fact, string])[] = [];
  for (const one of take.all(agreement, 'AdditionalReferencedDocument')) {
    const kind = take.id(one, 'TypeCode');
    if (kind === '50') references.push(['tender', take.id(one, 'IssuerAssignedID')]);
    else if (kind === '130') references.push(['object', take.id(one, 'IssuerAssignedID')]);
    else papers.push(paper(take, one));
  }

  const taxes: ReadTax[] = [];
  const points: (readonly [Fact, string])[] = [];
  for (const one of take.all(settlement, 'ApplicableTradeTax')) {
    vat(take, one);
    taxes.push({
      category: take.id(one, 'CategoryCode'),
      rate: take.figure(one, 'RateApplicablePercent'),
      net: take.figure(one, 'BasisAmount'),
      tax: take.figure(one, 'CalculatedAmount'),
      reason: take.text(one, 'ExemptionReason'),
      code: take.id(one, 'ExemptionReasonCode'),
    });
    points.push(['tax-point', date(take, one, 'TaxPointDate')], ['tax-point-code', take.id(one, 'DueDateTypeCode')]);
  }

  // The tax may stand there twice: in the invoice's currency and in the tax office's.
  let tax = '';
  let taxElsewhere: ReadInvoice['taxElsewhere'] = null;
  const totals = take.all(sums, 'TaxTotalAmount');
  for (const one of totals) {
    const its = take.attribute(one, 'currencyID');
    if (taxCurrency !== '' && taxCurrency !== currency && its === taxCurrency) taxElsewhere = { currency: its, amount: take.figureElsewhere(one, its) };
    else if (tax === '') tax = take.figure(one);
    else take.doubt('twice', 'TaxTotalAmount');
  }

  const payments: ReadPayment[] = [];
  const terms = take.all(settlement, 'SpecifiedTradePaymentTerms');
  const mandates = terms.map((one) => take.id(one, 'DirectDebitMandateID')).filter((id) => id !== '');
  for (const one of take.all(settlement, 'SpecifiedTradeSettlementPaymentMeans')) {
    const account = take.one(one, 'PayeePartyCreditorFinancialAccount');
    const card = take.one(one, 'ApplicableTradeSettlementFinancialCard');
    payments.push({
      code: take.id(one, 'TypeCode'),
      words: take.text(one, 'Information'),
      iban: take.id(account, 'IBANID') || take.id(account, 'ProprietaryID'),
      holder: take.text(account, 'AccountName'),
      bic: take.id(one, 'PayeeSpecifiedCreditorFinancialInstitution', 'BICID'),
      card: [take.id(card, 'ID'), take.text(card, 'CardholderName')].filter((part) => part !== '').join(', '),
      mandate: payments.length === 0 ? mandates.join(', ') : '',
      debited: take.id(one, 'PayerPartyDebtorFinancialAccount', 'IBANID'),
    });
  }
  if (payments.length === 0 && mandates.length > 0) payments.push({ code: '', words: '', iban: '', holder: '', bic: '', card: '', mandate: mandates.join(', '), debited: '' });
  const dues = terms.map((one) => date(take, one, 'DueDateDateTime')).filter((day) => day !== '');

  const invoice = {
    language: 'cii' as const,
    guideline: take.id(context, 'GuidelineSpecifiedDocumentContextParameter', 'ID'),
    type: take.id(document, 'TypeCode'),
    number: take.id(document, 'ID'),
    issued: date(take, document, 'IssueDateTime'),
    due: dues[0] ?? '',
    from: date(take, period, 'StartDateTime'),
    to: date(take, period, 'EndDateTime'),
    delivered: date(take, take.one(delivery, 'ActualDeliverySupplyChainEvent'), 'OccurrenceDateTime'),
    currency,
    facts: said<Fact>([
      ['title', take.text(document, 'Name')],
      ['buyer-reference', take.id(agreement, 'BuyerReference')],
      ['order', take.id(agreement, 'BuyerOrderReferencedDocument', 'IssuerAssignedID')],
      ['sales-order', take.id(agreement, 'SellerOrderReferencedDocument', 'IssuerAssignedID')],
      ['contract', take.id(agreement, 'ContractReferencedDocument', 'IssuerAssignedID')],
      ['project', [take.id(project, 'ID'), take.text(project, 'Name')].filter((part, at, all) => part !== '' && all.indexOf(part) === at).join(' ')],
      ...references,
      ['despatch', take.id(delivery, 'DespatchAdviceReferencedDocument', 'IssuerAssignedID')],
      ['receipt', take.id(delivery, 'ReceivingAdviceReferencedDocument', 'IssuerAssignedID')],
      ['account', take.id(settlement, 'ReceivableSpecifiedTradeAccountingAccount', 'ID')],
      ['creditor', take.id(settlement, 'CreditorReferenceID')],
      ...points,
      ['process', take.id(context, 'BusinessProcessSpecifiedDocumentContextParameter', 'ID')],
    ]).filter(first((one) => `${one.what} ${one.value}`)),
    notes: take.all(document, 'IncludedNote').map((one) => ({ code: take.id(one, 'SubjectCode'), text: take.text(one, 'Content') })).filter((one) => one.text !== ''),
    before: take.all(settlement, 'InvoiceReferencedDocument').map((one) => ({ number: take.id(one, 'IssuerAssignedID'), issued: date(take, one, 'FormattedIssueDateTime') })),
    seller: partyAt(take, agreement, 'SellerTradeParty') ?? NOBODY,
    buyer: partyAt(take, agreement, 'BuyerTradeParty') ?? NOBODY,
    payee: partyAt(take, settlement, 'PayeeTradeParty'),
    agent: partyAt(take, agreement, 'SellerTaxRepresentativeTradeParty'),
    shipTo: partyAt(take, delivery, 'ShipToTradeParty'),
    payments,
    reference: take.id(settlement, 'PaymentReference'),
    terms: [...terms.map((one) => take.text(one, 'Description')).filter((text) => text !== ''), ...dues.slice(1)],
    lines: take.all(transaction, 'IncludedSupplyChainTradeLineItem').map((one) => line(take, one)),
    changes: changes(take, settlement),
    taxes,
    totals: {
      lines: take.figure(sums, 'LineTotalAmount'),
      less: take.figure(sums, 'AllowanceTotalAmount'),
      more: take.figure(sums, 'ChargeTotalAmount'),
      net: take.figure(sums, 'TaxBasisTotalAmount'),
      tax,
      gross: take.figure(sums, 'GrandTotalAmount'),
      paid: take.figure(sums, 'TotalPrepaidAmount'),
      rounding: take.figure(sums, 'RoundingAmount'),
      due: take.figure(sums, 'DuePayableAmount'),
    },
    collected: take.all(settlement, 'SpecifiedFinancialAdjustment').map((one) => ({ reason: take.text(one, 'Reason') || take.id(one, 'ReasonCode'), amount: take.figure(one, 'ActualAmount') })),
    taxElsewhere,
    papers,
  };
  return { ...invoice, currencies: [...take.currencies], doubts: take.doubts, rest: take.rest(root) };
}
