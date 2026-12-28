/**
 * WRITING ONE DOCUMENT.
 *
 *   an invoice    a sales invoice, approved, with our own tax on every line
 *   a day         one sales invoice to "Daily sales" that comes to zero: what
 *                 was sold, and as minus lines the accounts the money went to
 *   a credit note a credit note, set against its invoice as far as that is unpaid
 *   a payment     a payment on its invoice
 *   money back    paid out of the credit note where one is left over; else the
 *                 customer owes it again: a sales invoice whose one line is the
 *                 account the money left
 */
import { minorOf, written } from './amounts.ts';
import { keyFrom, turned, type Client } from './client.ts';
import type { Answer, BooksDocument, Held, PutInput } from './contract.ts';
import { heldCredit, heldInvoice, heldPayment, inside } from './held.ts';
import { contactFor } from './people.ts';
import { RECEIVED, paymentReferenceOf, referenceOf, saidBy, wayOf } from './reference.ts';
import { refuse, refused } from './refusal.ts';
import { why } from './why.ts';
import { isGuid, textOf, type Json } from './wire.ts';

/** Xero takes printable ASCII; a quote mark could not be looked for again. */
export const goesAsNumber = (number: string): boolean => /^[\x20-\x7e]+$/.test(number) && !/["\\]/.test(number) && number === number.trim();
/** What stands for "no tax" on a line. */
const noTaxIn = (version: string | null): string => (version === 'AU' ? 'BASEXCLUDED' : 'NONE');

interface Row {
  text: string;
  account: string;
  taxCode: string;
  net: number;
  tax: number;
}
/** Null: an amount Xero cannot hold. */
function linesOf(rows: readonly Row[], decimals: number): Json[] | null {
  const out: Json[] = [];
  for (const one of rows) {
    const [net, tax] = [written(one.net, decimals), written(one.tax, decimals)];
    if (net === null || tax === null) return null;
    out.push({ Description: one.text, Quantity: 1, UnitAmount: net, LineAmount: net, AccountCode: one.account, TaxType: one.taxCode, TaxAmount: tax });
  }
  return out;
}

export async function put(client: Client, { company, mark, repeatKey, document }: PutInput): Promise<Answer<{ saved: Held }>> {
  if (!isGuid(company)) return refuse('COMPANY_MISSING');
  if (!goesAsNumber(document.number)) return refuse('REFUSED');
  const about = await client.about(company);
  if (refused(about)) return about;
  const { version, currency: base } = about.organisation;
  const noTax = noTaxIn(version);
  const { decimals, number, day } = document;
  const key = await keyFrom(company, repeatKey);
  const saved = (held: Held | null): Answer<{ saved: Held }> => (held === null ? refuse('UNAVAILABLE') : { saved: held });

  const sold = (text: (one: BooksDocument['lines'][number]) => string): Row[] => document.lines.map((one) => ({ text: text(one), account: one.account, taxCode: one.taxCode ?? noTax, net: one.net, tax: one.tax }));
  async function invoice(contact: string, reference: string, rows: readonly Row[]): Promise<Answer<{ saved: Held }>> {
    const LineItems = linesOf(rows, decimals);
    if (LineItems === null) return refuse('REFUSED');
    const DueDate = document.due !== null && document.due > day ? document.due : day;
    const made = await client.create('Invoices', 'Invoices', company, { Type: 'ACCREC', Status: 'AUTHORISED', InvoiceNumber: number, Reference: reference, Contact: { ContactID: contact }, Date: day, DueDate, CurrencyCode: document.currency, LineAmountTypes: 'Exclusive', LineItems }, key);
    return turned(made) ? why(client, company, document, made.sentences) : refused(made) ? made : saved(heldInvoice(made.row));
  }
  async function pay(on: Json): Promise<Answer<{ saved: Held }>> {
    const [money, ...others] = document.money;
    const Amount = written(document.total, decimals);
    if (money === undefined || others.length > 0 || Amount === null) return refuse('REFUSED');
    const made = await client.create('Payments', 'Payments', company, { ...on, Account: { Code: money.account }, Date: day, Amount, Reference: paymentReferenceOf(number, mark) }, key);
    return turned(made) ? why(client, company, document, made.sentences) : refused(made) ? made : saved(heldPayment(made.row, base ?? document.currency));
  }

  switch (document.kind) {
    case 'invoice': {
      const contact = await contactFor(client, company, document.party, key);
      return refused(contact) ? contact : invoice(contact.contact, referenceOf(mark, 'invoice'), sold((one) => one.text));
    }
    case 'takings': {
      const contact = await contactFor(client, company, null, key);
      if (refused(contact)) return contact;
      // A line that was sold may not begin like one that says how it was paid.
      const said = (text: string) => (text.startsWith(RECEIVED.trim()) ? `· ${text}` : text);
      return invoice(contact.contact, referenceOf(mark, 'day'), [...sold((one) => said(one.text)), ...document.money.map((one) => ({ text: `${RECEIVED}${wayOf(one.line)}`, account: one.account, taxCode: noTax, net: -one.amount, tax: 0 }))]);
    }
    case 'payment':
      return isGuid(document.on) ? pay({ Invoice: { InvoiceID: document.on } }) : refuse('TARGET_MISSING');
    case 'credit': {
      let [contact, about, due]: [string | null, string, number] = [null, '', 0];
      if (document.on !== null) {
        const target = isGuid(document.on) ? await client.one('Invoices', company, document.on) : { row: null };
        if (refused(target)) return target;
        const id = target.row === null ? null : inside(target.row, 'Contact')['ContactID'];
        if (target.row === null || !isGuid(id) || ['VOIDED', 'DELETED'].includes(String(target.row['Status']))) return refuse('TARGET_MISSING');
        [contact, about, due] = [id, textOf(target.row['InvoiceNumber']) ?? '', minorOf(target.row['AmountDue'], decimals) ?? 0];
      }
      if (contact === null) {
        const made = await contactFor(client, company, document.party, key);
        if (refused(made)) return made;
        contact = made.contact;
      }
      const LineItems = linesOf(sold((one) => one.text), decimals);
      if (LineItems === null) return refuse('REFUSED');
      const made = await client.create('CreditNotes', 'CreditNotes', company, { Type: 'ACCRECCREDIT', Status: 'AUTHORISED', CreditNoteNumber: number, Reference: referenceOf(mark, 'credit', about), Contact: { ContactID: contact }, Date: day, CurrencyCode: document.currency, LineAmountTypes: 'Exclusive', LineItems }, key);
      if (turned(made)) return why(client, company, document, made.sentences);
      if (refused(made)) return made;
      const held = heldCredit(made.row);
      // It is saved, whatever becomes of this: what is not set against anything stays the customer's credit.
      if (held !== null && document.on !== null) await settle(client, company, { credit: held.id, amount: held.total, decimals, invoice: document.on, about, due, contact, key });
      return saved(held);
    }
    case 'refund': {
      const [money, ...others] = document.money;
      if (money === undefined || others.length > 0) return refuse('REFUSED');
      const from = await belongs(client, company, document);
      if (refused(from)) return from;
      if (from.credit !== null) return pay({ CreditNote: { CreditNoteID: from.credit } });
      return invoice(from.contact, referenceOf(mark, 'refund', from.about), [{ text: `Money back${from.about === '' ? '' : ` for ${from.about}`}`, account: money.account, taxCode: noTax, net: document.total, tax: 0 }]);
    }
  }
}

/** A credit note pays off its invoice; where that is paid, the money that was given back for it and is owed again. */
async function settle(client: Client, company: string, of: { credit: string; amount: number; decimals: number; invoice: string; about: string; due: number; contact: string; key: string }): Promise<void> {
  const targets = [{ id: of.invoice, due: of.due }];
  if (of.due <= 0) {
    const open = await client.all('Invoices', company, { ContactIDs: of.contact, Statuses: 'AUTHORISED' });
    if (refused(open)) return;
    for (const row of open.rows) {
      const said = saidBy(textOf(row['Reference']));
      if (said.sort === 'refund' && said.about === of.about && isGuid(row['InvoiceID'])) targets.push({ id: row['InvoiceID'], due: minorOf(row['AmountDue'], of.decimals) ?? 0 });
    }
  }
  let left = of.amount;
  for (const target of targets) {
    const amount = Math.min(left, target.due);
    const Amount = amount <= 0 ? null : written(amount, of.decimals);
    if (Amount === null) continue;
    const done = await client.create(`CreditNotes/${of.credit}/Allocations`, 'Allocations', company, { Amount, Invoice: { InvoiceID: target.id } }, await keyFrom(of.key, target.id));
    if (turned(done) || refused(done)) return;
    left -= amount;
  }
}

/** What money back belongs to: a payment, an invoice or a credit note. With the credit note it can be paid out of, if one has enough left. */
async function belongs(client: Client, company: string, document: BooksDocument): Promise<Answer<{ contact: string; about: string; credit: string | null }>> {
  const gone = refuse('TARGET_MISSING');
  if (!isGuid(document.on)) return gone;
  const enough = (row: Json) => row['Status'] === 'AUTHORISED' && row['CurrencyCode'] === document.currency && (minorOf(row['RemainingCredit'], document.decimals) ?? 0) >= document.total;
  const contactOf = (row: Json) => { const id = inside(row, 'Contact')['ContactID']; return isGuid(id) ? id : null; };

  const payment = await client.one('Payments', company, document.on);
  if (refused(payment)) return payment;
  if (payment.row?.['Status'] === 'DELETED') return gone;
  const on = payment.row === null ? document.on : inside(payment.row, 'Invoice')['InvoiceID'];
  if (!isGuid(on)) return gone;
  const invoice = await client.one('Invoices', company, on);
  if (refused(invoice)) return invoice;
  if (invoice.row === null) {
    const note = await client.one('CreditNotes', company, on);
    if (refused(note)) return note;
    const contact = note.row === null ? null : contactOf(note.row);
    if (note.row === null || contact === null || ['VOIDED', 'DELETED'].includes(String(note.row['Status']))) return gone;
    return { contact, about: saidBy(textOf(note.row['Reference'])).about, credit: enough(note.row) ? on : null };
  }
  const [contact, about] = [contactOf(invoice.row), textOf(invoice.row['InvoiceNumber']) ?? ''];
  if (contact === null || ['VOIDED', 'DELETED'].includes(String(invoice.row['Status']))) return gone;
  const notes = await client.all('CreditNotes', company, { where: `Type=="ACCRECCREDIT" AND Contact.ContactID==guid("${contact}")` });
  if (refused(notes)) return notes;
  const note = notes.rows.find((row) => { const said = saidBy(textOf(row['Reference'])); return said.sort === 'credit' && said.about === about && enough(row); });
  return { contact, about, credit: isGuid(note?.['CreditNoteID']) ? note['CreditNoteID'] : null };
}
