/**
 * An e-invoice written as UBL 2.1, an invoice or a credit note: XRechnung and
 * what comes over Peppol.
 */
import { said, type Fact, type ReadChange, type ReadInvoice, type ReadLine, type ReadPaper, type ReadParty, type ReadPayment, type ReadTax, Taker, type Trait } from './model.ts';
import type { XmlElement } from './xml.ts';

export const UBL = 'urn:oasis:names:specification:ubl:schema:xsd:';

type At = XmlElement | null;

/** What the tax is called; another word than `VAT` is left for the rest. */
function scheme(take: Taker, tax: At): string {
  const id = take.one(tax, 'TaxScheme', 'ID');
  if (id !== null && id.text === 'VAT') id.read = true;
  return id?.text ?? '';
}

function address(take: Taker, one: At): Pick<ReadParty, 'street' | 'postcode' | 'city' | 'region' | 'country'> {
  return {
    street: [take.text(one, 'StreetName'), take.text(one, 'AdditionalStreetName'), ...take.texts(one, 'AddressLine', 'Line')].filter((line) => line !== ''),
    postcode: take.id(one, 'PostalZone'),
    city: take.text(one, 'CityName'),
    region: take.text(one, 'CountrySubentity'),
    country: take.id(one, 'Country', 'IdentificationCode'),
  };
}

function party(take: Taker, one: At): ReadParty {
  const legal = take.one(one, 'PartyLegalEntity');
  const contact = take.one(one, 'Contact');
  const registered = take.text(legal, 'RegistrationName');
  const trading = take.text(one, 'PartyName', 'Name');
  let vatId = '';
  let taxNumber = '';
  for (const tax of take.all(one, 'PartyTaxScheme')) {
    const id = take.one(tax, 'CompanyID');
    const value = take.id(id);
    const kind = take.one(tax, 'TaxScheme', 'ID');
    if (scheme(take, tax) === 'VAT' && vatId === '') vatId = value;
    else if (taxNumber === '') {
      taxNumber = value;
      if (kind !== null) kind.read = true;
    } else if (id !== null) id.read = false;
  }
  return {
    name: registered !== '' ? registered : trading,
    otherName: registered !== '' && trading !== registered ? trading : '',
    ids: take.all(one, 'PartyIdentification').map((id) => take.id(id, 'ID')).filter((id) => id !== ''),
    legalId: take.id(legal, 'CompanyID'),
    legalForm: take.text(legal, 'CompanyLegalForm'),
    vatId,
    taxNumber,
    contact: take.text(contact, 'Name'),
    phone: take.id(contact, 'Telephone'),
    email: take.id(contact, 'ElectronicMail'),
    endpoint: take.id(one, 'EndpointID'),
    ...address(take, take.one(one, 'PostalAddress')),
  };
}

function changes(take: Taker, from: At): ReadChange[] {
  return take.all(from, 'AllowanceCharge').map((one) => {
    const tax = take.one(one, 'TaxCategory');
    scheme(take, tax);
    return {
      added: /^(?:true|1)$/i.test(take.id(one, 'ChargeIndicator')),
      amount: take.figure(one, 'Amount'),
      percent: take.figure(one, 'MultiplierFactorNumeric'),
      of: take.figure(one, 'BaseAmount'),
      reason: take.text(one, 'AllowanceChargeReason'),
      code: take.id(one, 'AllowanceChargeReasonCode'),
      category: take.id(tax, 'ID'),
      rate: take.figure(tax, 'Percent'),
    };
  });
}

function line(take: Taker, one: XmlElement, quantityName: string): ReadLine {
  const item = take.one(one, 'Item');
  const price = take.one(one, 'Price');
  const quantity = take.one(one, quantityName);
  const tax = take.one(item, 'ClassifiedTaxCategory');
  scheme(take, tax);
  const period = take.one(one, 'InvoicePeriod');
  const traits: { what: Trait | string; value: string }[] = said<Trait>([
    ['seller-id', take.id(item, 'SellersItemIdentification', 'ID')],
    ['buyer-id', take.id(item, 'BuyersItemIdentification', 'ID')],
    ['standard-id', take.id(item, 'StandardItemIdentification', 'ID')],
    ['origin', take.id(item, 'OriginCountry', 'IdentificationCode')],
    ['order-line', take.id(one, 'OrderLineReference', 'LineID')],
    ['account', take.id(one, 'AccountingCost')],
  ]);
  for (const kind of take.all(item, 'CommodityClassification')) traits.push(...said<Trait>([['class', take.id(kind, 'ItemClassificationCode')]]));
  for (const object of take.all(one, 'DocumentReference')) {
    traits.push(...said<Trait>([['object', take.id(object, 'ID')]]));
    const kind = take.one(object, 'DocumentTypeCode');
    if (kind?.text === '130') kind.read = true;
  }
  for (const trait of take.all(item, 'AdditionalItemProperty')) {
    const [what, value] = [take.text(trait, 'Name'), take.text(trait, 'Value')];
    if (what !== '' || value !== '') traits.push({ what: `: ${what}`, value });
  }
  const reduction = take.one(price, 'AllowanceCharge');
  const added = take.one(reduction, 'ChargeIndicator');
  if (added?.text === 'false') added.read = true;
  return {
    id: take.id(one, 'ID'),
    name: take.text(item, 'Name'),
    about: take.text(item, 'Description'),
    notes: take.texts(one, 'Note'),
    traits,
    from: take.day(period, 'StartDate'),
    to: take.day(period, 'EndDate'),
    quantity: take.figure(quantity),
    unit: take.attribute(quantity, 'unitCode'),
    price: take.figure(price, 'PriceAmount'),
    per: take.figure(price, 'BaseQuantity'),
    fullPrice: take.figure(reduction, 'BaseAmount'),
    priceOff: take.figure(reduction, 'Amount'),
    changes: changes(take, one),
    amount: take.figure(one, 'LineExtensionAmount'),
    category: take.id(tax, 'ID'),
    rate: take.figure(tax, 'Percent'),
    apart: false,
  };
}

function paper(take: Taker, one: XmlElement): ReadPaper {
  const attached = take.one(one, 'Attachment');
  const object = take.one(attached, 'EmbeddedDocumentBinaryObject');
  if (object !== null) object.read = true;
  return {
    id: take.id(one, 'ID'),
    about: take.text(one, 'DocumentDescription'),
    name: take.attribute(object, 'filename'),
    type: take.attribute(object, 'mimeCode'),
    data: object?.text ?? '',
    address: take.id(attached, 'ExternalReference', 'URI'),
  };
}

export function readUbl(root: XmlElement): ReadInvoice {
  const credit = root.name === 'CreditNote';
  const take = new Taker(UBL);
  const period = take.one(root, 'InvoicePeriod');
  const sums = take.one(root, 'LegalMonetaryTotal');
  const order = take.one(root, 'OrderReference');
  const delivery = take.one(root, 'Delivery');
  const place = take.one(delivery, 'DeliveryLocation');
  const currency = take.id(root, 'DocumentCurrencyCode');
  const taxCurrency = take.id(root, 'TaxCurrencyCode');

  const papers: ReadPaper[] = [];
  const references: (readonly [Fact, string])[] = [];
  for (const one of take.all(root, 'AdditionalDocumentReference')) {
    const kind = take.one(one, 'DocumentTypeCode');
    if (kind?.text === '130') {
      kind.read = true;
      references.push(['object', take.id(one, 'ID')]);
    } else papers.push(paper(take, one));
  }

  // The tax may stand there twice: in the invoice's currency with its rates, and in the tax office's as one sum.
  let tax = '';
  let taxElsewhere: ReadInvoice['taxElsewhere'] = null;
  const taxes: ReadTax[] = [];
  for (const one of take.all(root, 'TaxTotal')) {
    const its = take.attribute(take.one(one, 'TaxAmount'), 'currencyID');
    if (taxCurrency !== '' && taxCurrency !== currency && its === taxCurrency) {
      taxElsewhere = { currency: its, amount: take.figure(one, 'TaxAmount') };
      continue;
    }
    if (tax === '') tax = take.figure(one, 'TaxAmount');
    else take.doubt('twice', 'TaxTotal');
    for (const part of take.all(one, 'TaxSubtotal')) {
      const category = take.one(part, 'TaxCategory');
      scheme(take, category);
      taxes.push({
        category: take.id(category, 'ID'),
        rate: take.figure(category, 'Percent'),
        net: take.figure(part, 'TaxableAmount'),
        tax: take.figure(part, 'TaxAmount'),
        reason: take.text(category, 'TaxExemptionReason'),
        code: take.id(category, 'TaxExemptionReasonCode'),
      });
    }
  }
  if (taxElsewhere !== null) take.currencies.delete(taxElsewhere.currency);

  const means = take.all(root, 'PaymentMeans');
  const payments = means.map((one): ReadPayment => {
    const account = take.one(one, 'PayeeFinancialAccount');
    const card = take.one(one, 'CardAccount');
    const mandate = take.one(one, 'PaymentMandate');
    const code = take.one(one, 'PaymentMeansCode');
    return {
      code: take.id(code),
      words: take.attribute(code, 'name'),
      iban: take.id(account, 'ID'),
      holder: take.text(account, 'Name'),
      bic: take.id(account, 'FinancialInstitutionBranch', 'ID'),
      card: [take.id(card, 'PrimaryAccountNumberID'), take.id(card, 'NetworkID'), take.text(card, 'HolderName')].filter((part) => part !== '').join(', '),
      mandate: take.id(mandate, 'ID'),
      debited: take.id(mandate, 'PayerFinancialAccount', 'ID'),
    };
  });
  const remembered = means.flatMap((one) => take.all(one, 'PaymentID').map((id) => take.id(id))).filter((id, at, all) => id !== '' && all.indexOf(id) === at);
  const dues = [take.day(root, 'DueDate'), ...means.map((one) => take.day(one, 'PaymentDueDate'))].filter((day, at, all) => day !== '' && all.indexOf(day) === at);

  const shipAddress = take.one(place, 'Address');
  const shipName = take.text(delivery, 'DeliveryParty', 'PartyName', 'Name');
  const shipId = take.id(place, 'ID');
  const payee = take.one(root, 'PayeeParty');
  const agent = take.one(root, 'TaxRepresentativeParty');
  const none = party(take, null);

  const invoice = {
    language: 'ubl' as const,
    guideline: take.id(root, 'CustomizationID'),
    type: take.id(root, credit ? 'CreditNoteTypeCode' : 'InvoiceTypeCode') || (credit ? '381' : ''),
    number: take.id(root, 'ID'),
    issued: take.day(root, 'IssueDate'),
    due: dues[0] ?? '',
    from: take.day(period, 'StartDate'),
    to: take.day(period, 'EndDate'),
    delivered: take.day(delivery, 'ActualDeliveryDate'),
    currency,
    facts: said<Fact>([
      ['buyer-reference', take.id(root, 'BuyerReference')],
      ['order', take.id(order, 'ID')],
      ['sales-order', take.id(order, 'SalesOrderID')],
      ['contract', take.id(root, 'ContractDocumentReference', 'ID')],
      ['project', take.id(root, 'ProjectReference', 'ID')],
      ['tender', take.id(root, 'OriginatorDocumentReference', 'ID')],
      ...references,
      ['despatch', take.id(root, 'DespatchDocumentReference', 'ID')],
      ['receipt', take.id(root, 'ReceiptDocumentReference', 'ID')],
      ['account', take.id(root, 'AccountingCost')],
      ['tax-point', take.day(root, 'TaxPointDate')],
      ['tax-point-code', take.id(period, 'DescriptionCode')],
      ['process', take.id(root, 'ProfileID')],
    ]),
    notes: take.texts(root, 'Note').map((text) => {
      // XRechnung writes the subject before the text, between two signs.
      const subject = /^#([A-Z]{3})#/.exec(text);
      return subject === null ? { code: '', text } : { code: subject[1]!, text: text.slice(5).trim() };
    }),
    before: take.all(root, 'BillingReference').map((one) => {
      // What a correction corrects may be a credit note, too.
      const document = take.one(one, 'InvoiceDocumentReference') ?? take.one(one, 'CreditNoteDocumentReference');
      return { number: take.id(document, 'ID'), issued: take.day(document, 'IssueDate') };
    }),
    seller: party(take, take.one(root, 'AccountingSupplierParty', 'Party')),
    buyer: party(take, take.one(root, 'AccountingCustomerParty', 'Party')),
    payee: payee === null ? null : party(take, payee),
    agent: agent === null ? null : party(take, agent),
    shipTo: shipAddress === null && shipName === '' && shipId === '' ? null : { ...none, name: shipName, ids: shipId === '' ? [] : [shipId], ...address(take, shipAddress) },
    payments,
    reference: remembered.join(', '),
    terms: [...take.texts(root, 'PaymentTerms', 'Note'), ...dues.slice(1)],
    lines: take.all(root, credit ? 'CreditNoteLine' : 'InvoiceLine').map((one) => line(take, one, credit ? 'CreditedQuantity' : 'InvoicedQuantity')),
    changes: changes(take, root),
    taxes,
    totals: {
      lines: take.figure(sums, 'LineExtensionAmount'),
      less: take.figure(sums, 'AllowanceTotalAmount'),
      more: take.figure(sums, 'ChargeTotalAmount'),
      net: take.figure(sums, 'TaxExclusiveAmount'),
      tax,
      gross: take.figure(sums, 'TaxInclusiveAmount'),
      paid: take.figure(sums, 'PrepaidAmount'),
      rounding: take.figure(sums, 'PayableRoundingAmount'),
      due: take.figure(sums, 'PayableAmount'),
    },
    taxElsewhere,
    papers,
  };
  return { ...invoice, currencies: [...take.currencies], doubts: take.doubts, rest: take.rest(root) };
}
