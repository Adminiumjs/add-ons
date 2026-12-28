/** LOOKING: by number, by id, and by when it was made. A look that could not be finished is an error, never a short answer. */
import type { Client } from './client.ts';
import type { Answer, DocumentKind, Held } from './contract.ts';
import { heldOf, kindOf } from './held.ts';
import { saidBy } from './reference.ts';
import { refuse, refused } from './refusal.ts';
import { goOn } from './settle.ts';
import { ENTITIES, entityOf, idOf, textOf, type Entity, type Json, type Rules } from './wire.ts';

const MARKED_MAX = 500;
const PLACES: Readonly<Record<DocumentKind, Entity>> = { invoice: 'Invoice', refund: 'Invoice', takings: 'SalesReceipt', credit: 'CreditMemo', payment: 'Payment' };
/** Plain signs only: a company in the United States keeps no others, and a backslash could not be asked for. */
export const goesAsNumber = (number: string): boolean => /^[\x20-\x7e]{1,21}$/.test(number) && !number.includes('\\') && number === number.trim();

/** Every one of them read, or no answer. */
function heldAll(entity: Entity, rows: readonly Json[], home: string | null, sentAs?: (id: string) => DocumentKind | undefined): Answer<{ documents: Held[] }> {
  const documents = rows.map((row) => heldOf(entity, row, home, sentAs?.(idOf(entity, String(row['Id'])))));
  return documents.every((one) => one !== null) ? { documents } : refuse('UNAVAILABLE');
}
const homeOf = async (client: Client, company: string): Promise<Answer<{ home: string | null; rules: Rules }>> => {
  const about = await client.about(company);
  return refused(about) ? about : { home: about.rules.home, rules: about.rules };
};

export async function byNumber(client: Client, company: string, kind: DocumentKind, asked: readonly string[]): Promise<Answer<{ rows: Json[] }>> {
  const entity = PLACES[kind];
  const wanted = new Set(asked.filter(goesAsNumber));
  if (wanted.size === 0) return { rows: [] };
  const field = entity === 'Payment' ? 'PaymentRefNum' : 'DocNumber';
  const said = await client.among(company, entity, field, [...wanted]);
  // Capitals and small letters are the same to it, and not to us.
  return refused(said) ? said : { rows: said.rows.filter((row) => wanted.has(textOf(row[field], 64) ?? '') && kindOf(entity, row) === kind) };
}
export async function find(client: Client, company: string, kind: DocumentKind, asked: readonly string[], afterPut: boolean): Promise<Answer<{ found: Held[] }>> {
  // Also where no number could be there: it still says so where the company is gone.
  const about = await homeOf(client, company);
  if (refused(about)) return about;
  const rows = await byNumber(client, company, kind, asked);
  if (refused(rows)) return rows;
  // The sender asks what became of the one it sent without an answer: what that pays off may be still to do. Any other look writes nothing.
  for (const row of afterPut && asked.length === 1 ? rows.rows : []) {
    const more = await goOn(client, company, about.rules, row);
    if (more !== null) return more;
  }
  const said = heldAll(PLACES[kind], rows.rows, about.home);
  return refused(said) ? said : { found: said.documents };
}

export async function read(client: Client, company: string, asked: readonly { kind: DocumentKind; id: string }[]): Promise<Answer<{ documents: Held[] }>> {
  const about = await homeOf(client, company);
  if (refused(about)) return about;
  const documents: Held[] = [];
  for (const entity of ENTITIES) {
    const ids = asked.flatMap((one) => { const said = entityOf(one.id); return said?.entity === entity ? [said.id] : []; });
    const rows = await client.some(company, entity, ids);
    if (refused(rows)) return rows;
    // Somebody rewrote the note of money that was given back: it is still the document with this id.
    const said = heldAll(entity, rows.rows, about.home, (id) => asked.find((one) => one.id === id)?.kind);
    if (refused(said)) return said;
    documents.push(...said.documents);
  }
  return { documents };
}

export async function marked(client: Client, company: string, mark: string, since: string): Promise<Answer<{ documents: Held[] }>> {
  const at = new Date(since);
  if (!/^[A-Z0-9]{4,32}$/.test(mark) || Number.isNaN(at.getTime())) return refuse('REFUSED');
  const about = await homeOf(client, company);
  if (refused(about)) return about;
  const documents: Held[] = [];
  for (const entity of ENTITIES) {
    const rows = await client.all(company, entity, `MetaData.LastUpdatedTime >= '${at.toISOString().slice(0, 19)}Z'`);
    if (refused(rows)) return rows;
    const said = heldAll(entity, rows.rows.filter((row) => saidBy(textOf(row['PrivateNote'], 4000)).mark?.startsWith(mark) === true), about.home);
    if (refused(said)) return said;
    documents.push(...said.documents);
  }
  return documents.length > MARKED_MAX ? refuse('UNAVAILABLE') : { documents };
}
