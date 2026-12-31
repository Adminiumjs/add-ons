/**
 * What the codes and parts of an invoice are called: every sentence that is
 * chosen by something in the file, written out, so that no key is ever put
 * together while the page runs.
 */
import { profileOf, TYPES, wayOf, type Finding, type Missing } from '../read/check.ts';
import type { Fact, ReadInvoice, Trait } from '../read/model.ts';
import type { Refusal } from '../read/refused.ts';
import type { Figures } from './figures.ts';
import { t } from './messages.ts';

export function typeName(code: string): string {
  switch (TYPES.get(code)) {
    case 'credit':
      return t('read.type.credit', 'Credit note');
    case 'corrected':
      return t('read.type.corrected', 'Corrected invoice');
    case 'part':
      return t('read.type.part', 'Part invoice');
    case 'deposit':
      return t('read.type.deposit', 'Invoice for a deposit');
    case 'self':
      return t('read.type.self', 'Invoice written by the customer');
    case 'self-credit':
      return t('read.type.selfCredit', 'Credit note written by the customer');
    case 'invoice':
      return t('read.type.invoice', 'Invoice');
    default:
      return t('read.type.other', 'Document of the kind {code}', { code: code === '' ? '?' : code });
  }
}

/** What the last figure is to whoever was sent the file: a credit note asks for nothing. */
export function dueName(type: string): string {
  switch (wayOf(type)) {
    case 'pay':
      return t('read.sum.due', 'To pay');
    case 'back':
      return t('read.sum.back', 'You get back');
    case 'paid':
      return t('read.sum.youGet', 'You are paid');
    case 'return':
      return t('read.sum.payBack', 'To pay back');
  }
}

/** What the file follows, by the names people know. */
export function formatName(invoice: ReadInvoice, from: 'xml' | 'pdf'): string {
  const language = invoice.language === 'cii' ? 'CII' : 'UBL';
  const follows = { xrechnung: 'XRechnung', peppol: 'Peppol BIS', en16931: 'EN 16931', extended: 'EXTENDED', basic: 'BASIC', 'basic-wl': 'BASIC WL', minimum: 'MINIMUM', other: '' }[profileOf(invoice.guideline)];
  if (from === 'pdf') return ['ZUGFeRD / Factur-X', follows].filter((part) => part !== '').join(' · ');
  return follows === '' ? language : `${follows} (${language})`;
}

export function refusalText(why: Refusal): { readonly title: string; readonly body: string } {
  switch (why) {
    case 'kind':
      return { title: t('read.refused.kind', 'This is neither a PDF nor an XML file'), body: t('read.refused.kind.body', 'An e-invoice comes as one of the two. Look in the email for another attachment.') };
    case 'big':
      return { title: t('read.refused.big', 'This file is larger than 30 MB'), body: t('read.refused.big.body', 'No larger file is opened here. Ask the sender for the invoice without its attachments.') };
    case 'heavy':
      return { title: t('read.refused.heavy', 'This file is not opened'), body: t('read.refused.heavy.body', 'It holds far more, or takes far longer to read, than an invoice does. That can be a fault, or a file made to do harm. Ask the sender before you open it anywhere else.') };
    case 'broken':
      return { title: t('read.refused.broken', 'This file is damaged'), body: t('read.refused.broken.body', 'It ends too early or is not written correctly. Save it from the email once more, or ask the sender to send it again.') };
    case 'doctype':
      return { title: t('read.refused.doctype', 'This file is not opened'), body: t('read.refused.doctype.body', 'It could make a program load other files. An e-invoice never needs that. Ask the sender before you open it anywhere else.') };
    case 'letters':
      return { title: t('read.refused.letters', 'The letters in this file cannot be read'), body: t('read.refused.letters.body', 'It is written in another character set than it says. Ask the sender to send it again as UTF-8.') };
    case 'locked':
      return { title: t('read.refused.locked', 'This PDF is locked'), body: t('read.refused.locked.body', 'What is attached to it can only be read with its password. Ask the sender for a copy that is not locked: an e-invoice must not be.') };
    case 'plain-pdf':
      return { title: t('read.refused.plain', 'There is no e-invoice in this PDF'), body: t('read.refused.plain.body', 'It is an ordinary PDF, without the invoice as data. You can read it in any PDF program. If you need an e-invoice, ask the sender for one.') };
    case 'zugferd-1':
      return { title: t('read.refused.old', 'This is a ZUGFeRD file of version 1'), body: t('read.refused.old.body', 'That format is from 2014 and no longer counts as an e-invoice. Ask the sender for version 2 or an XRechnung.') };
    case 'not-invoice':
      return { title: t('read.refused.other', 'This XML file is no e-invoice'), body: t('read.refused.other.body', 'It holds something else, or an invoice in a format of another country. This page reads ZUGFeRD 2, Factur-X, XRechnung and Peppol.') };
  }
}

export function factName(what: Fact): string {
  switch (what) {
    case 'buyer-reference':
      return t('read.fact.buyerReference', 'Your reference');
    case 'order':
      return t('read.fact.order', 'Your order');
    case 'sales-order':
      return t('read.fact.salesOrder', 'Their order number');
    case 'contract':
      return t('read.fact.contract', 'Contract');
    case 'project':
      return t('read.fact.project', 'Project');
    case 'tender':
      return t('read.fact.tender', 'Tender or lot');
    case 'object':
      return t('read.fact.object', 'Object');
    case 'despatch':
      return t('read.fact.despatch', 'Delivery note');
    case 'receipt':
      return t('read.fact.receipt', 'Goods receipt');
    case 'account':
      return t('read.fact.account', 'Your account');
    case 'process':
      return t('read.fact.process', 'Business case');
    case 'tax-point':
      return t('read.fact.taxPoint', 'Tax date');
    case 'tax-point-code':
      return t('read.fact.taxPointCode', 'Tax date, by code');
    case 'creditor':
      return t('read.fact.creditor', 'Creditor ID');
    case 'title':
      return t('read.fact.title', 'Title');
  }
}

export function traitName(what: Trait | string): string {
  switch (what) {
    case 'seller-id':
      return t('read.trait.sellerId', 'Item number');
    case 'buyer-id':
      return t('read.trait.buyerId', 'Your item number');
    case 'standard-id':
      return t('read.trait.standardId', 'GTIN or other standard number');
    case 'origin':
      return t('read.trait.origin', 'Made in');
    case 'class':
      return t('read.trait.class', 'Class');
    case 'order-line':
      return t('read.trait.orderLine', 'Line of your order');
    case 'object':
      return t('read.trait.object', 'Object');
    case 'account':
      return t('read.trait.account', 'Your account');
    default:
      // A trait the sender named: `: Colour`.
      return what.slice(2);
  }
}

export function categoryName(code: string): string {
  switch (code) {
    case 'S':
    case '':
      return '';
    case 'Z':
      return t('read.tax.zero', 'rate of 0 %');
    case 'E':
      return t('read.tax.exempt', 'exempt');
    case 'AE':
      return t('read.tax.reverse', 'the customer owes the tax');
    case 'K':
      return t('read.tax.eu', 'delivery inside the EU');
    case 'G':
      return t('read.tax.export', 'export');
    case 'O':
      return t('read.tax.none', 'not taxed');
    default:
      return code;
  }
}

/** The way to pay, by the standard's list of codes (UNTDID 4461); the code itself for the rarer ones. */
export function wayName(code: string): string {
  switch (code) {
    case '30':
    case '31':
    case '42':
    case '58':
      return t('read.pay.transfer', 'Bank transfer');
    case '49':
    case '59':
      return t('read.pay.debit', 'Direct debit');
    case '48':
    case '54':
    case '55':
      return t('read.pay.card', 'Card');
    case '10':
      return t('read.pay.cash', 'Cash');
    case '20':
      return t('read.pay.cheque', 'Cheque');
    case '68':
      return t('read.pay.online', 'Online payment');
    case '':
    case '1':
      return t('read.pay.unsaid', 'Way to pay not named');
    default:
      return t('read.pay.other', 'Way to pay with the code {code}', { code });
  }
}

/** Text out of the file inside a sentence of ours: it runs its own way and leaves the words around it alone. */
export const apart = (text: string): string => `\u2068${text}\u2069`;

function missingName(what: Missing): string {
  switch (what) {
    case 'lines':
      return t('read.missing.lines', 'the sum of the lines');
    case 'changes':
      return t('read.missing.changes', 'the amount of a reduction or extra charge');
    case 'less':
      return t('read.missing.less', 'the sum of the reductions');
    case 'more':
      return t('read.missing.more', 'the sum of the extra charges');
    case 'net':
      return t('read.missing.net', 'the net amount');
    case 'taxes':
      return t('read.missing.taxes', 'the tax for each rate');
    case 'kinds':
      return t('read.missing.kinds', 'the kind of tax on a line, a reduction or an extra charge');
    case 'tax':
      return t('read.missing.tax', 'the tax in all');
    case 'gross':
      return t('read.missing.gross', 'the total with tax');
  }
}

export function findingText({ code, values }: Finding, figures: Figures): string {
  const is = values['is'] === undefined ? '' : apart(figures.money(values['is']));
  const should = values['should'] === undefined ? '' : apart(figures.money(values['should']));
  const rate = apart(figures.percent(values['rate'] ?? ''));
  const lines = apart(values['lines'] ?? '');
  const category = categoryName(values['category'] ?? '');
  const value = apart(values['value'] ?? '');
  switch (code) {
    case 'short-profile':
      return t('read.find.shortProfile', 'It is only a short form without the lines. In Germany that does not count as an e-invoice: ask the sender for the full one.');
    case 'type':
      return t('read.find.type', 'It does not say clearly that it is an invoice or a credit note (code “{value}”).', { value });
    case 'no-number':
      return t('read.find.noNumber', 'The invoice number is missing.');
    case 'no-issued':
      return t('read.find.noIssued', 'The date of the invoice is missing.');
    case 'no-currency':
      return t('read.find.noCurrency', 'The currency is missing or no currency.');
    case 'no-lines':
      return t('read.find.noLines', 'It has no lines: nothing says what was delivered.');
    case 'no-total':
      return t('read.find.noTotal', 'The amount to pay is missing.');
    case 'no-seller':
      return t('read.find.noSeller', 'The name of the business that wrote it is missing.');
    case 'no-seller-address':
      return t('read.find.noSellerAddress', 'The address of the business that wrote it is not complete.');
    case 'no-seller-tax':
      return t('read.find.noSellerTax', 'There is neither a VAT ID nor a tax number of the business that is paid.');
    case 'no-seller-id':
      return t('read.find.noSellerId', 'The business that is paid gives only its tax number. The official check also wants a VAT ID, a register number or a supplier number, and refuses the file without one.');
    case 'no-buyer':
      return t('read.find.noBuyer', 'Your name is missing.');
    case 'no-buyer-address':
      return t('read.find.noBuyerAddress', 'Your address on it is not complete.');
    case 'no-service':
      return t('read.find.noService', 'It does not say when the work was done or the goods were delivered. German law asks for that.');
    case 'no-line-text':
      return t('read.find.noLineText', 'A line does not say what it is for.');
    case 'no-reason':
      return t('read.find.noReason', 'No tax is charged, and no reason is given.');
    case 'sum-line':
      return t('read.find.sumLine', 'Quantity times price does not come to the amount on line {lines}.', { lines });
    case 'line-gap':
      return t('read.find.lineGap', 'On line {lines} a quantity, a price or an amount is missing, so the line cannot be worked out again.', { lines });
    case 'line-unit':
      return t('read.find.lineUnit', 'On line {lines} the price is for another unit than the quantity, so the line cannot be worked out again.', { lines });
    case 'no-sums':
      return t('read.find.noSums', 'The sums cannot all be compared. This is missing: {what}.', { what: figures.list((values['missing'] ?? '').split(' ').map((one) => missingName(one as Missing))) });
    case 'sum-lines':
      return t('read.find.sumLines', 'The lines come to {should}, the invoice says {is}.', { is, should });
    case 'sum-less':
      return t('read.find.sumLess', 'The reductions come to {should}, the invoice says {is}.', { is, should });
    case 'sum-more':
      return t('read.find.sumMore', 'The extra charges come to {should}, the invoice says {is}.', { is, should });
    case 'sum-net':
      return t('read.find.sumNet', 'After reductions and extra charges the net amount is {should}, the invoice says {is}.', { is, should });
    case 'sum-bases':
      return t('read.find.sumBases', 'The amounts the tax is worked out from come to {should}, the net amount is {is}.', { is, should });
    case 'sum-group':
      return t('read.find.sumGroup', 'At {rate} the lines, reductions and extra charges come to {should}, the tax is worked out from {is}.', { is, should, rate: category === '' ? rate : `${rate} (${category})` });
    case 'no-rate':
      return t('read.find.noRate', 'Something is marked as taxed, and the tax rate is missing or 0 %.');
    case 'tax-on-none':
      return t('read.find.taxOnNone', 'It says “{category}”, for which no tax is charged, and still charges {is} at {rate}.', { category, is, rate });
    case 'sum-tax':
      return t('read.find.sumTax', 'Tax at {rate} comes to {should}, the invoice says {is}.', { is, should, rate });
    case 'sum-taxes':
      return t('read.find.sumTaxes', 'The taxes come to {should}, the invoice says {is}.', { is, should });
    case 'sum-gross':
      return t('read.find.sumGross', 'Net amount and tax come to {should}, the invoice says {is}.', { is, should });
    case 'sum-due':
      return t('read.find.sumDue', 'What is left to pay comes to {should}, the invoice says {is}.', { is, should });
    case 'vat-form':
      return t('read.find.vatForm', '{value} does not look like a VAT ID.', { value });
    case 'iban-form':
      return t('read.find.ibanForm', 'The IBAN {value} cannot be right: its check digits do not fit.', { value });
    case 'iban-letter':
      return t('read.find.ibanLetter', 'The account number {value} holds a letter that is none of ours and only looks like one. Do not pay before you have asked the sender on a number you know.', { value });
    case 'both-vat':
      return t('read.find.bothVat', 'The customer is to pay the tax. For that both businesses must be named with a VAT ID or another official number, and that is not so here.');
    case 'eu-vat':
      return t('read.find.euVat', 'It is a delivery inside the EU without tax. For that both VAT IDs must be there, and that is not so here.');
    case 'currency-mix':
      return t('read.find.currencyMix', 'Some amounts are in another currency than the invoice: {value}.', { value });
    case 'due-before':
      return t('read.find.dueBefore', 'It is due before the date it was written.');
    case 'figure':
      return t('read.find.figure', 'Here a figure should stand, and it is none: {value}.', { value });
    case 'day':
      return t('read.find.day', 'Here a date should stand, and it is none: {value}.', { value });
    case 'twice':
      return t('read.find.twice', 'The file gives something twice that may stand there once: {value}. Another program may show the other value. All of it is under “Also in the file”.', { value });
    case 'hidden':
      return t('read.find.hidden', 'There were invisible characters in it that can make a text read differently: {value}. They are taken out here.', { value });
    case 'long':
      return t('read.find.long', 'A text is too long for this page and is cut: {value}.', { value });
    case 'account':
      return t('read.find.account', 'Compare the account number with an invoice you know before you pay. No check can tell whose account it is.');
    case 'own-account':
      return t('read.find.ownAccount', 'The money goes to the account in it. Check that it is yours.');
  }
}
