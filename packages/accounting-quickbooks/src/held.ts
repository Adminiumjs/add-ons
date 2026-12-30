/**
 * WHAT QUICKBOOKS HOLDS, IN THE WORDS OF THE CONTRACT. Null: a row that cannot
 * be read for what it is.
 */
import { decimalsOf } from './amounts.ts';
import type { DocumentKind, Held } from './contract.ts';
import { RECEIVED, saidBy } from './reference.ts';
import { amountOf, dayOf, idOf, inside, isId, refOf, rowsOf, textOf, type Entity, type Json } from './wire.ts';

const NUMBER_MAX = 64;
/** Money given back is an invoice there, and only its note says so. */
export const kindOf = (entity: Entity, row: Json): DocumentKind =>
  entity === 'SalesReceipt' ? 'takings' : entity === 'CreditMemo' ? 'credit' : entity === 'Payment' ? 'payment' : saidBy(textOf(row['PrivateNote'], 4000)).sort === 'refund' ? 'refund' : 'invoice';

/** A day holds both its sides and comes to zero: what was sold is what its other lines come to. */
function soldOn(row: Json, decimals: number, tax: number): { total: number; empty: boolean } | null {
  const lines = rowsOf(row['Line']);
  if (lines === null) return null;
  let [net, empty] = [0, true];
  for (const line of lines) {
    // Its own line of the sum.
    if (textOf(line['DetailType'], 60) === 'SubTotalLineDetail') continue;
    const amount = amountOf(line, 'Amount', decimals) ?? (line['Amount'] === undefined ? 0 : null);
    if (amount === null) return null;
    if (amount !== 0) empty = false;
    if (!(textOf(line['Description'], 4000) ?? '').startsWith(RECEIVED.trim())) net += amount;
  }
  return { total: net + tax, empty };
}

/** `home`: the company's own currency, for an answer that names none. `kind`: what it was sent as, where that is known: its note may have been rewritten there. */
export function heldOf(entity: Entity, row: Json, home: string | null, kind: DocumentKind = kindOf(entity, row)): Held | null {
  const [id, day, currency] = [row['Id'], dayOf(row['TxnDate']), refOf(row, 'CurrencyRef') ?? home];
  if (!isId(id) || day === null || currency === null || !/^[A-Z]{3}$/.test(currency)) return null;
  const decimals = decimalsOf(currency);
  const said = saidBy(textOf(row['PrivateNote'], 4000));
  const total = amountOf(row, 'TotalAmt', decimals);
  // Where tax is not set up there is no word of it.
  const tax = amountOf(inside(row, 'TxnTaxDetail'), 'TotalTax', decimals) ?? 0;
  const sold = kind === 'takings' ? soldOn(row, decimals, tax) : null;
  if (total === null || (kind === 'takings' && sold === null)) return null;
  const number = textOf(row[entity === 'Payment' ? 'PaymentRefNum' : 'DocNumber'], NUMBER_MAX);
  return {
    id: idOf(entity, id),
    kind,
    // Somebody typed one in without a number.
    number: number ?? id,
    day,
    currency,
    total: sold?.total ?? total,
    tax: kind === 'payment' || kind === 'refund' ? null : tax,
    // Voiding sets every amount to nought and says so in the note.
    state: said.voided && total === 0 && (sold?.empty ?? true) ? 'void' : 'live',
    mark: said.mark,
    party: kind === 'takings' ? null : textOf(inside(row, 'CustomerRef')['name'], 512),
    version: textOf(`${String(row['SyncToken'] ?? '')} ${String(inside(row, 'MetaData')['LastUpdatedTime'] ?? '')}`, 191),
  };
}
