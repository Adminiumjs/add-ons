/**
 * WHAT PAYS WHAT OFF. The credit memos about one invoice are set against that
 * invoice as far as it is unpaid, and against the money that was given back for
 * it: one payment of nothing that names both sides.
 *
 * That is a second call after the document itself. Where it got lost the
 * document stands there and pays for nothing, so the sender is not told that
 * all is done; the sender's own look (`afterPut`) goes on from there (`goOn`).
 * The same where QuickBooks does not want it: the document waits until it is
 * taken, or until somebody has set the two off there by hand.
 */
import { decimalsOf, written } from './amounts.ts';
import { keyFrom, quoted, turned, type Client } from './client.ts';
import type { Refused } from './contract.ts';
import { saidBy } from './reference.ts';
import { refuse, refused } from './refusal.ts';
import { amountOf, dayOf, refOf, textOf, type Json, type Rules } from './wire.ts';

export interface Settling {
  customer: string;
  /** The number of the invoice it is all about. */
  of: string;
  /**
   * That invoice, to be paid off as well: by its id, or `of` where only the
   * number is known. Then it is ours, or else the only one of that number: it
   * may have been typed there, or its memo written anew. Null: not that one.
   */
  invoice: { id: string } | 'of' | null;
  /** The day and the currency. */
  head: Json;
  decimals: number;
}
const noted = (row: Json) => saidBy(textOf(row['PrivateNote'], 4000));
/** The document is there, so no word may say that it was refused. */
const later = (said: Refused): Refused => (['RATE_LIMITED', 'UNAUTHORIZED', 'PERMISSION_MISSING', 'COMPANY_MISSING'].includes(said.accountingError) ? said : refuse('UNAVAILABLE'));

/** Null: done, or nothing to do. QuickBooks may have done so by itself, and an earlier try may have worked, so what is open is read anew. */
export async function settle(client: Client, company: string, { customer, of, invoice, head, decimals }: Settling): Promise<Refused | null> {
  const mine = `CustomerRef = ${quoted(customer)!}`;
  const credits = await client.all(company, 'CreditMemo', mine);
  if (refused(credits)) return later(credits);
  const invoices = await client.all(company, 'Invoice', mine);
  if (refused(invoices)) return later(invoices);
  const left = (row: Json, name: string) => Math.max(0, amountOf(row, name, decimals) ?? 0);
  const currency = refOf(head, 'CurrencyRef');
  const same = (row: Json, sort: 'credit' | 'refund') => { const said = noted(row); return said.sort === sort && said.about === of && (currency === null || refOf(row, 'CurrencyRef') === currency); };
  const numbered = invoice !== 'of' ? [] : invoices.rows.filter((row) => { const said = noted(row); return said.sort === 'plain' && !said.voided && textOf(row['DocNumber'], 64) === of; });
  const marked = numbered.filter((row) => noted(row).mark !== null);
  const known = marked.length > 0 ? marked : numbered;
  const itself = (row: Json): boolean => (invoice === 'of' ? known.includes(row) : invoice !== null && row['Id'] === invoice.id);
  const from = credits.rows.filter((row) => same(row, 'credit')).map((row) => ({ TxnType: 'CreditMemo', TxnId: String(row['Id']), open: left(row, row['RemainingCredit'] === undefined ? 'Balance' : 'RemainingCredit') }));
  const to = invoices.rows.filter((row) => itself(row) || same(row, 'refund')).sort((a, b) => Number(itself(b)) - Number(itself(a))).map((row) => ({ TxnType: 'Invoice', TxnId: String(row['Id']), open: left(row, 'Balance') }));
  // Two of one number, both typed there: only a person knows which.
  if (known.length > 1 && known.some((row) => left(row, 'Balance') > 0) && from.some((one) => one.open > 0)) return refuse('UNAVAILABLE');
  const amount = Math.min(...[from, to].map((side) => side.reduce((sum, one) => sum + one.open, 0)));
  if (amount <= 0) return null;
  const take = (side: typeof from): Json[] => {
    let rest = amount;
    return side.flatMap(({ open, ...link }) => {
      const part = Math.min(rest, open);
      rest -= part;
      return part <= 0 ? [] : [{ Amount: written(part, decimals), LinkedTxn: [link] }];
    });
  };
  const Line = [...take(to), ...take(from)];
  const made = await client.create(company, 'Payment', { ...head, CustomerRef: { value: customer }, TotalAmt: 0, PrivateNote: `Sets off credit${of === '' ? '' : ` for ${of}`}`, Line }, await keyFrom(company, 'settle', String(head['TxnDate']), JSON.stringify(Line)));
  return turned(made) ? refuse('UNAVAILABLE') : refused(made) ? later(made) : null;
}

/** A document of ours that is there, and whose answer may have been lost: what it pays off, or is paid off by, is done now. `on`: what it belongs to, where that is known. */
export async function goOn(client: Client, company: string, rules: Rules, row: Json, on: { entity: string; id: string } | null = null): Promise<Refused | null> {
  const { sort, about, voided } = noted(row);
  const [customer, day, currency] = [refOf(row, 'CustomerRef'), dayOf(row['TxnDate']), refOf(row, 'CurrencyRef') ?? rules.home];
  if (voided || customer === null || day === null || currency === null || (sort !== 'refund' && (sort !== 'credit' || about === ''))) return null;
  const abroad = currency === rules.home ? {} : { ExchangeRate: row['ExchangeRate'] };
  return settle(client, company, { customer, of: about, invoice: sort !== 'credit' ? null : on?.entity === 'Invoice' ? { id: on.id } : 'of', head: { TxnDate: day, ...(rules.currencies ? { CurrencyRef: { value: currency }, ...abroad } : {}) }, decimals: decimalsOf(currency) });
}
