/** LOOKING: by number, by id, and by when it was made. A look that could not be finished is an error, never a short answer. */
import type { Client, List } from './client.ts';
import type { Answer, DocumentKind, Held, Refused } from './contract.ts';
import { heldCredit, heldInvoice, heldPayment, kindOfPayment } from './held.ts';
import { goesAsNumber } from './put.ts';
import { kindOfInvoice, paymentSaidBy, saidBy } from './reference.ts';
import { STOPPED, refuse, refused } from './refusal.ts';
import { goOn, halfway } from './settle.ts';
import { isGuid, textOf, type Json } from './wire.ts';

const MARKED_MAX = 500;
type Rows = Answer<{ rows: Json[] }>;
const either = (said: readonly string[]): string => said.join(' OR ');
const sales = (row: Json): boolean => row['Type'] === 'ACCREC';
const credits = (row: Json): boolean => row['Type'] === 'ACCRECCREDIT';

/** Xero answers "not found" to an address that is too long: 2,577 characters were, 1,913 were not. This is the part that varies. */
const ADDRESS_MAX = 1_840;
/** What is asked for, in as many looks as the address allows. */
async function inParts<T>(terms: readonly T[], said: (part: readonly T[]) => string, ask: (part: readonly T[]) => Promise<Rows>): Promise<Rows> {
  const rows: Json[] = [];
  for (let from = 0; from < terms.length; ) {
    let to = from + 1;
    while (to < terms.length && encodeURIComponent(said(terms.slice(from, to + 1))).length <= ADDRESS_MAX) to += 1;
    const answer = await ask(terms.slice(from, to));
    if (refused(answer)) return answer;
    rows.push(...answer.rows);
    from = to;
  }
  return { rows };
}

/** How a number begins, up to the first sign a firewall could stumble over. */
const plainStart = (number: string): string => /^[A-Za-z0-9._-]*/.exec(number)![0];
interface Way {
  list: List;
  /** Always true of what is looked for. Xero refuses `StartsWith` on a field that is empty in one of its rows, so that is asked first. */
  only: string;
  exact: (number: string) => string;
  begins: (start: string) => string;
}
const INVOICES: Way = { list: 'Invoices', only: 'Type=="ACCREC" AND InvoiceNumber!=null', exact: (one) => `InvoiceNumber=="${one}"`, begins: (one) => `InvoiceNumber.StartsWith("${one}")` };
const NOTES: Way = { list: 'CreditNotes', only: 'Type=="ACCRECCREDIT" AND CreditNoteNumber!=null', exact: (one) => `CreditNoteNumber=="${one}"`, begins: (one) => `CreditNoteNumber.StartsWith("${one}")` };
const PAYMENTS: Way = { list: 'Payments', only: 'Reference!=null', exact: (one) => `Reference.StartsWith("${one} ")`, begins: (one) => `Reference.StartsWith("${one}")` };
/** Those numbers; and where the firewall before Xero stops the look, a wider one by how they begin. What comes too much is left out by the caller. */
function numbered(client: Client, company: string, { list, only, exact, begins }: Way, numbers: readonly string[], short?: (part: readonly string[]) => Record<string, string>): Promise<Rows> {
  const any = (terms: readonly string[]) => `${only} AND (${either(terms)})`;
  const asked = (part: readonly string[]) => short?.(part) ?? { where: any(part.map(exact)) };
  return inParts(numbers, (part) => Object.values(asked(part)).join(''), async (part) => {
    const said = await client.all(list, company, asked(part));
    if (said !== STOPPED) return said;
    const starts = [...new Set(part.map(plainStart))];
    // Nothing plain to ask for: it was not looked for, and that is said.
    if (starts.includes('')) return STOPPED;
    const rows = new Map<unknown, Json>();
    for (const start of starts) {
      const more = await client.all(list, company, { where: any([begins(start)]) });
      if (refused(more)) return more;
      for (const row of more.rows) rows.set(row['InvoiceID'] ?? row['CreditNoteID'] ?? row['PaymentID'], row);
    }
    return { rows: [...rows.values()] };
  });
}

/** Every one of them read, or no answer. */
function heldAll(rows: readonly Json[], held: (row: Json) => Held | null): Answer<{ documents: Held[] }> {
  const documents = rows.map((row) => held(row));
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

export async function find(client: Client, company: string, kind: DocumentKind, asked: readonly string[], afterPut: boolean): Promise<Answer<{ found: Held[] }>> {
  const about = await client.about(company);
  if (refused(about)) return about;
  // Xero never took any other.
  const numbers = asked.filter(goesAsNumber);
  const wanted = new Set(numbers);
  const base = about.organisation.currency;

  // Only the sender's own look, after an answer that was lost, may finish what that document pays off. Every other one
  // writes nothing: it may come while somebody has paused the sending.
  const goingOn = async (rows: readonly Json[]): Promise<Refused | null> => {
    const [number, ...others] = asked;
    if (number === undefined || others.length > 0 || !(afterPut || halfway.has(company, kind, number))) return null;
    for (const row of rows) {
      const said = await goOn(client, company, row);
      if (refused(said)) return said;
      halfway.done(company, kind, number);
    }
    return null;
  };
  const invoices = async () => {
    // The short way takes a list with commas between, so a number with one in it is asked for by itself.
    const [plain, comma] = [numbers.filter((one) => !one.includes(',')), numbers.filter((one) => one.includes(','))];
    const rows: Json[] = [];
    for (const said of [await numbered(client, company, INVOICES, plain, (part) => ({ InvoiceNumbers: part.join(',') })), await numbered(client, company, INVOICES, comma)]) {
      if (refused(said)) return said;
      rows.push(...said.rows.filter((row) => sales(row) && wanted.has(textOf(row['InvoiceNumber']) ?? '') && kindOfInvoice(textOf(row['Reference'])) === kind));
    }
    return (kind === 'refund' ? await goingOn(rows) : null) ?? heldAll(rows, heldInvoice);
  };
  const notes = async () => {
    const said = await numbered(client, company, NOTES, numbers);
    if (refused(said)) return said;
    const rows = said.rows.filter((row) => credits(row) && wanted.has(textOf(row['CreditNoteNumber']) ?? ''));
    return (await goingOn(rows)) ?? heldAll(rows, heldCredit);
  };
  const payments = async () => {
    const said = await numbered(client, company, PAYMENTS, numbers);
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
      const rows = await inParts(invoices, (part) => part.join(','), (part) => client.all('Invoices', company, { IDs: part.join(',') }));
      // Somebody rewrote the reference of a day: it is still the day with this id, and is read as one.
      const as = (row: Json): DocumentKind => { const kind = kindOfInvoice(textOf(row['Reference'])); const id = String(row['InvoiceID']).toLowerCase(); return wanted.has(`${kind}:${id}`) ? kind : ((['takings', 'refund', 'invoice'] as const).find((one) => wanted.has(`${one}:${id}`)) ?? kind); };
      return refused(rows) ? rows : heldAll(rows.rows.filter(sales), (row) => heldInvoice(row, as(row)));
    }]),
    ...(notes.length === 0 ? [] : [async () => {
      const rows = await inParts(notes.map((one) => `CreditNoteID==guid("${one}")`), either, (part) => client.all('CreditNotes', company, { where: either(part) }));
      return refused(rows) ? rows : heldAll(rows.rows.filter(credits), heldCredit);
    }]),
    ...(payments.length === 0 ? [] : [async () => {
      const rows = await inParts(payments.map((one) => `PaymentID==guid("${one}")`), either, (part) => client.all('Payments', company, { where: either(part) }));
      return refused(rows) ? rows : heldAll(rows.rows.filter((row) => kindOfPayment(row) !== null), (row) => heldPayment(row, about.organisation.currency));
    }]),
  ]);
  if (refused(said)) return said;
  // A payment of money back is one of two sorts there.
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
