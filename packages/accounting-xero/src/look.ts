/** LOOKING: by number, by id, and by when it was made. A look that could not be finished is an error, never a short answer. */
import type { Client } from './client.ts';
import type { Answer, DocumentKind, Held } from './contract.ts';
import { heldCredit, heldInvoice, heldPayment, kindOfPayment } from './held.ts';
import { goesAsNumber } from './put.ts';
import { kindOfInvoice, paymentSaidBy, saidBy } from './reference.ts';
import { refuse, refused } from './refusal.ts';
import { isGuid, textOf, type Json } from './wire.ts';

const MARKED_MAX = 500;
type Rows = Answer<{ rows: Json[] }>;
const either = (said: readonly string[]): string => said.join(' OR ');
const sales = (row: Json): boolean => row['Type'] === 'ACCREC';
const credits = (row: Json): boolean => row['Type'] === 'ACCRECCREDIT';

/** Every one of them read, or no answer. */
function heldAll(rows: readonly Json[], held: (row: Json) => Held | null): Answer<{ documents: Held[] }> {
  const documents = rows.map(held);
  return documents.every((one) => one !== null) ? { documents } : refuse('UNAVAILABLE');
}
async function together(parts: readonly (() => Promise<Answer<{ documents: Held[] }>>)[]): Promise<Answer<{ documents: Held[] }>> {
  const documents: Held[] = [];
  for (const part of parts) {
    const said = await part();
    if (refused(said)) return said;
    documents.push(...said.documents);
  }
  return { documents };
}

export async function find(client: Client, company: string, kind: DocumentKind, asked: readonly string[]): Promise<Answer<{ found: Held[] }>> {
  const about = await client.about(company);
  if (refused(about)) return about;
  // Xero never took any other.
  const numbers = asked.filter(goesAsNumber);
  const wanted = new Set(numbers);
  const base = about.organisation.currency;

  const invoices = async () => {
    // The short way takes a list with commas between, so a number with one in it is asked for by itself.
    const [plain, comma] = [numbers.filter((one) => !one.includes(',')), numbers.filter((one) => one.includes(','))];
    const rows: Json[] = [];
    const looks: Rows[] = [];
    if (plain.length > 0) looks.push(await client.all('Invoices', company, { InvoiceNumbers: plain.join(',') }));
    if (comma.length > 0) looks.push(await client.all('Invoices', company, { where: `Type=="ACCREC" AND (${either(comma.map((one) => `InvoiceNumber=="${one}"`))})` }));
    for (const said of looks) {
      if (refused(said)) return said;
      rows.push(...said.rows.filter((row) => sales(row) && wanted.has(textOf(row['InvoiceNumber']) ?? '') && kindOfInvoice(textOf(row['Reference'])) === kind));
    }
    return heldAll(rows, heldInvoice);
  };
  const notes = async () => {
    const said = await client.all('CreditNotes', company, { where: `Type=="ACCRECCREDIT" AND (${either(numbers.map((one) => `CreditNoteNumber=="${one}"`))})` });
    return refused(said) ? said : heldAll(said.rows.filter((row) => credits(row) && wanted.has(textOf(row['CreditNoteNumber']) ?? '')), heldCredit);
  };
  const payments = async () => {
    const said = await client.all('Payments', company, { where: either(numbers.map((one) => `Reference.StartsWith("${one} ")`)) });
    return refused(said) ? said : heldAll(said.rows.filter((row) => kindOfPayment(row) === kind && wanted.has(paymentSaidBy(textOf(row['Reference']))?.number ?? '')), (row) => heldPayment(row, base));
  };
  if (numbers.length === 0) {
    // Still says so where the company is gone.
    const there = await client.organisation(company);
    return refused(there) ? there : { found: [] };
  }
  const said = await together(kind === 'credit' ? [notes] : kind === 'payment' ? [payments] : kind === 'refund' ? [payments, invoices] : [invoices]);
  return refused(said) ? said : { found: said.documents };
}

export async function read(client: Client, company: string, asked: readonly { kind: DocumentKind; id: string }[]): Promise<Answer<{ documents: Held[] }>> {
  const about = await client.about(company);
  if (refused(about)) return about;
  const idsOf = (...kinds: readonly DocumentKind[]) => [...new Set(asked.filter((one) => kinds.includes(one.kind) && isGuid(one.id)).map((one) => one.id))];
  const wanted = new Set(asked.map((one) => `${one.kind}:${one.id.toLowerCase()}`));
  const [invoices, notes, payments] = [idsOf('invoice', 'takings', 'refund'), idsOf('credit'), idsOf('payment', 'refund')];
  const said = await together([
    ...(invoices.length === 0 ? [] : [async () => {
      const rows = await client.all('Invoices', company, { IDs: invoices.join(',') });
      return refused(rows) ? rows : heldAll(rows.rows.filter(sales), heldInvoice);
    }]),
    ...(notes.length === 0 ? [] : [async () => {
      const rows = await client.all('CreditNotes', company, { where: either(notes.map((one) => `CreditNoteID==guid("${one}")`)) });
      return refused(rows) ? rows : heldAll(rows.rows.filter(credits), heldCredit);
    }]),
    ...(payments.length === 0 ? [] : [async () => {
      const rows = await client.all('Payments', company, { where: either(payments.map((one) => `PaymentID==guid("${one}")`)) });
      return refused(rows) ? rows : heldAll(rows.rows.filter((row) => kindOfPayment(row) !== null), (row) => heldPayment(row, about.organisation.currency));
    }]),
  ]);
  if (refused(said)) return said;
  // Somebody rewrote the reference of a day: it is still the document with this id.
  const kindOf = (one: Held): DocumentKind | null => (wanted.has(`${one.kind}:${one.id.toLowerCase()}`) ? one.kind : (asked.find((other) => other.id.toLowerCase() === one.id.toLowerCase())?.kind ?? null));
  return { documents: said.documents.flatMap((one) => { const kind = kindOf(one); return kind === null ? [] : [{ ...one, kind }]; }) };
}

export async function marked(client: Client, company: string, mark: string, since: string): Promise<Answer<{ documents: Held[] }>> {
  const about = await client.about(company);
  if (refused(about)) return about;
  const at = new Date(since);
  if (!/^[A-Z0-9]{4,32}$/.test(mark) || Number.isNaN(at.getTime())) return refuse('REFUSED');
  // To the second, in UTC, as Xero writes it.
  const changed = { 'if-modified-since': at.toISOString().slice(0, 19) };
  const ours = (said: string | null | undefined): boolean => said?.startsWith(mark) === true;
  const said = await together([
    async () => {
      const rows = await client.all('Invoices', company, { where: 'Type=="ACCREC"' }, changed);
      return refused(rows) ? rows : heldAll(rows.rows.filter((row) => sales(row) && ours(saidBy(textOf(row['Reference'])).mark)), heldInvoice);
    },
    async () => {
      const rows = await client.all('CreditNotes', company, { where: 'Type=="ACCRECCREDIT"' }, changed);
      return refused(rows) ? rows : heldAll(rows.rows.filter((row) => credits(row) && ours(saidBy(textOf(row['Reference'])).mark)), heldCredit);
    },
    async () => {
      const rows = await client.all('Payments', company, {}, changed);
      return refused(rows) ? rows : heldAll(rows.rows.filter((row) => kindOfPayment(row) !== null && ours(paymentSaidBy(textOf(row['Reference']))?.mark)), (row) => heldPayment(row, about.organisation.currency));
    },
  ]);
  return refused(said) ? said : said.documents.length > MARKED_MAX ? refuse('UNAVAILABLE') : said;
}
