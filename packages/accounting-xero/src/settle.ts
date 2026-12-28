/**
 * WHAT A CREDIT NOTE PAYS OFF: the invoice it belongs to, and the money that
 * was given back for that invoice and is owed again. Xero wants a call of its
 * own for each, after the document is there, so any of them can go missing.
 * Everything is worked out from what Xero holds, so it can be begun again.
 */
import { decimalsOf, minorOf, written } from './amounts.ts';
import { keyFrom, turned, type Client } from './client.ts';
import type { Answer, BooksDocument, DocumentKind } from './contract.ts';
import { inside } from './held.ts';
import { saidBy } from './reference.ts';
import { refused } from './refusal.ts';
import { isGuid, textOf, type Json } from './wire.ts';

type Rows = Answer<{ rows: Json[] }>;
const amountOf = (row: Json, name: string, decimals: number): number => minorOf(row[name] ?? row['Total'], decimals) ?? 0;
export const hasCredit = (row: Json): boolean => row['Status'] === 'AUTHORISED' && Number(row['RemainingCredit']) > 0;

/** What is still open there: the invoice itself, then the money given back for it. */
export async function stillOwed(client: Client, company: string, contact: string, about: string): Promise<Rows> {
  const open = await client.all('Invoices', company, { ContactIDs: contact, Statuses: 'AUTHORISED' });
  if (refused(open)) return open;
  const said = open.rows.map((row) => ({ row, ...saidBy(textOf(row['Reference'])) }));
  return { rows: [...said.filter((one) => one.sort === 'invoice' && one.row['InvoiceNumber'] === about), ...said.filter((one) => one.sort === 'refund' && one.about === about)].map((one) => one.row) };
}
/** The credit notes of an invoice of which something is left. */
export async function creditFor(client: Client, company: string, contact: string, about: string): Promise<Rows> {
  const notes = await client.all('CreditNotes', company, { where: `Type=="ACCRECCREDIT" AND Contact.ContactID==guid("${contact}")` });
  return refused(notes) ? notes : { rows: notes.rows.filter((row) => { const said = saidBy(textOf(row['Reference'])); return said.sort === 'credit' && said.about === about && hasCredit(row); }) };
}

/** `more`: asked only where something is left after the first ones. What Xero does not want set against each other stays as it is: the customer's credit. */
export async function settle(client: Client, company: string, notes: readonly Json[], owed: readonly Json[], decimals: number, more?: () => Promise<Rows>): Promise<Answer<{ done: true }>> {
  const left = notes.map((row) => ({ id: String(row['CreditNoteID']), amount: amountOf(row, 'RemainingCredit', decimals) }));
  const seen = new Set<unknown>();
  const against = async (rows: readonly Json[]): Promise<Answer<{ done: true }>> => {
    for (const row of rows) {
      const id = row['InvoiceID'];
      if (!isGuid(id) || seen.has(id)) continue;
      seen.add(id);
      let due = amountOf(row, 'AmountDue', decimals);
      for (const note of left) {
        const amount = Math.min(note.amount, due);
        const Amount = amount <= 0 ? null : written(amount, decimals);
        if (Amount === null) continue;
        const said = await client.create(`CreditNotes/${note.id}/Allocations`, 'Allocations', company, { Amount, Invoice: { InvoiceID: id } }, await keyFrom('settle', note.id, id, String(note.amount), String(due)));
        if (turned(said)) continue;
        if (refused(said)) return said;
        note.amount -= amount;
        due -= amount;
      }
    }
    return { done: true };
  };
  const first = await against(owed);
  if (refused(first) || more === undefined || left.every((one) => one.amount <= 0)) return first;
  const rest = await more();
  return refused(rest) ? rest : against(rest.rows);
}

/**
 * A document of ours that a look finds and that has not paid off what it
 * belongs to: the answer to it, or to what follows it, was lost.
 */
export async function goOn(client: Client, company: string, row: Json): Promise<Answer<{ done: true }>> {
  const { mark, sort, about } = saidBy(textOf(row['Reference']));
  const contact = inside(row, 'Contact')['ContactID'];
  const decimals = decimalsOf(textOf(row['CurrencyCode'], 3) ?? '');
  if (mark === null || about === '' || !isGuid(contact) || row['Status'] !== 'AUTHORISED') return { done: true };
  if (sort === 'credit' && hasCredit(row)) return settle(client, company, [row], [], decimals, () => stillOwed(client, company, contact, about));
  if (sort !== 'refund') return { done: true };
  const notes = await creditFor(client, company, contact, about);
  return refused(notes) ? notes : settle(client, company, notes.rows, [row], decimals);
}

/**
 * Credit notes and money back whose `put` was asked for and not answered, for
 * as long as this server runs. Until there is an answer they are not sent, and
 * only the sender looks for such a one, and never while sending is paused.
 */
const open = new Set<string>();
const MOST = 1_000;
const keyOf = (company: string, kind: DocumentKind, number: string): string => `${company} ${kind} ${number}`;
export const halfway = {
  said(company: string, { kind, number }: Pick<BooksDocument, 'kind' | 'number'>, answer: Answer<unknown>): void {
    if (kind !== 'credit' && kind !== 'refund') return;
    if (!refused(answer)) open.delete(keyOf(company, kind, number));
    else if (answer.accountingError === 'UNAVAILABLE' && open.size < MOST) open.add(keyOf(company, kind, number));
  },
  has: (company: string, kind: DocumentKind, number: string): boolean => open.has(keyOf(company, kind, number)),
  done: (company: string, kind: DocumentKind, number: string): void => void open.delete(keyOf(company, kind, number)),
};
