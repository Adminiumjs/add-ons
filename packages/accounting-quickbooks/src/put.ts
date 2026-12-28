/**
 * WRITING ONE DOCUMENT.
 *
 *   an invoice    an invoice, with our own tax
 *   a day         one sales receipt to "Daily sales" that comes to zero: what
 *                 was sold, and as minus lines the accounts the money went to
 *   a credit note a credit memo, set against its invoice as far as that is unpaid
 *   a payment     a payment on its invoice
 *   money back    the customer owes it again: an invoice whose one line is the
 *                 account the money left, set against their credit memo where
 *                 there is one. A refund receipt would take the sale out of
 *                 the books a second time beside a credit memo.
 *
 * Everything that can be wrong is looked at before anything is written.
 */
import { written } from './amounts.ts';
import { keyFrom, quoted, turned, type Client } from './client.ts';
import type { Answer, BooksDocument, Held, PutInput } from './contract.ts';
import { heldOf } from './held.ts';
import { accountsFor, itemsFor } from './items.ts';
import { byNumber, goesAsNumber } from './look.ts';
import { customerFor } from './people.ts';
import { RECEIVED, noteOf, saidBy, wayOf } from './reference.ts';
import { meaningOf, refuse, refused } from './refusal.ts';
import { taxOf } from './tax.ts';
import { accountOf, amountOf, entityOf, isId, refOf, rowsOf, textOf, type Entity, type Json, type Rules } from './wire.ts';

const ENTITY: Readonly<Record<BooksDocument['kind'], Entity>> = { invoice: 'Invoice', refund: 'Invoice', takings: 'SalesReceipt', credit: 'CreditMemo', payment: 'Payment' };
const gone = refuse('TARGET_MISSING');

type Row = BooksDocument['lines'][number];
/** A line that is only about money. */
const moneyRow = (text: string, account: string, net: number): Row => ({ text, account, net, tax: 0, taxCode: null });

export async function put(client: Client, { company, mark, repeatKey, document }: PutInput): Promise<Answer<{ saved: Held }>> {
  const about = await client.about(company);
  if (refused(about)) return about;
  const { rules } = about;
  const { kind, number, day, decimals, currency } = document;
  const entity = ENTITY[kind];
  if (!goesAsNumber(number)) return refuse('REFUSED');
  // Without this setting QuickBooks counts by itself, and nothing could be found again.
  if (kind !== 'payment' && !rules.ownNumbers) return refuse('SETTING_NEEDED');
  if (rules.closedUntil !== null && day <= rules.closedUntil) return refuse('CLOSED');
  const rate = await rateOf(client, company, rules, currency, day);
  if (refused(rate)) return rate;

  // The company may allow a number twice, so it is looked for once more.
  const there = await byNumber(client, company, kind, [number]);
  if (refused(there)) return there;
  for (const row of there.rows) {
    const held = heldOf(entity, row, rules.home);
    if (held === null) return refuse('UNAVAILABLE');
    if (held.state === 'void') continue;
    // Ours, and the very same: an earlier answer was lost.
    const same = held.mark === mark && held.day === day && held.total === document.total && (held.tax === null || held.tax === document.tax);
    return same ? { saved: held } : refuse('NUMBER_TAKEN');
  }

  const key = await keyFrom(company, repeatKey);
  const head: Json = { TxnDate: day, ...rate.fields };
  async function write(body: Json): Promise<Answer<{ saved: Held }>> {
    const made = await client.create(company, entity, { ...head, ...body }, key);
    if (turned(made)) return meaningOf(made.codes, kind === 'payment' ? 'moves money' : 'document');
    if (refused(made)) return made;
    const saved = heldOf(entity, made.row, rules.home);
    return saved === null ? refuse('UNAVAILABLE') : { saved };
  }
  async function form(rows: readonly Row[], note: string, customer: () => Promise<Answer<{ customer: string }>>, more: Json = {}): Promise<Answer<{ saved: Held }>> {
    const taxed = await taxOf(client, company, rules, document, rows);
    if (refused(taxed)) return taxed;
    const items = await itemsFor(client, company, rows.map((one) => one.account));
    if (refused(items)) return items;
    const Line = rows.map((one, at) => ({ DetailType: 'SalesItemLineDetail', Amount: written(one.net, decimals), Description: one.text.slice(0, 4000), SalesItemLineDetail: { ItemRef: { value: items.items.get(one.account)! }, ...(taxed.lines[at] ? { TaxCodeRef: { value: taxed.lines[at] } } : {}) } }));
    if (Line.some((one) => one.Amount === null)) return refuse('REFUSED');
    const who = await customer();
    if (refused(who)) return who;
    return write({ DocNumber: number, PrivateNote: note, CustomerRef: { value: who.customer }, Line, ...taxed.whole, ...more });
  }
  // QuickBooks sends a new invoice by itself where somebody could pay it there.
  const quiet = rules.country === 'US' ? { AllowOnlineCreditCardPayment: false, AllowOnlineACHPayment: false } : {};

  switch (kind) {
    case 'invoice':
      return form(document.lines, noteOf(mark, 'plain'), () => customerFor(client, company, rules, document.party, currency), { DueDate: document.due !== null && document.due > day ? document.due : day, ...quiet });
    case 'takings': {
      // A line that was sold may not begin like one that says how it was paid.
      const sold = document.lines.map((one) => (one.text.startsWith(RECEIVED.trim()) ? { ...one, text: `- ${one.text}` } : one));
      const money = document.money.map((one) => moneyRow(`${RECEIVED}${wayOf(one.line)}`, one.account, -one.amount));
      return form([...sold, ...money], noteOf(mark, 'day'), () => customerFor(client, company, rules, null, currency));
    }
    case 'payment': {
      const on = entityOf(document.on);
      const [money, ...others] = document.money;
      if (on?.entity !== 'Invoice') return gone;
      const target = await one(client, company, 'Invoice', on.id);
      if (refused(target)) return target;
      const customer = target.row === null ? null : refOf(target.row, 'CustomerRef');
      if (target.row === null || customer === null || (amountOf(target.row, 'Balance', decimals) ?? 0) < document.total) return gone;
      const Amount = written(document.total, decimals);
      if (money === undefined || others.length > 0 || Amount === null || Amount <= 0) return refuse('REFUSED');
      const accounts = await accountsFor(client, company, [money.account]);
      if (refused(accounts)) return accounts;
      // Money can only go to an account it can lie on.
      if (accountOf(accounts.accounts.get(money.account)!)?.use !== 'money') return refuse('NOT_MATCHED', { part: 'account', ref: money.account });
      return write({ CustomerRef: { value: customer }, TotalAmt: Amount, PaymentRefNum: number, PrivateNote: noteOf(mark, 'plain'), DepositToAccountRef: { value: money.account }, Line: [{ Amount, LinkedTxn: [{ TxnId: on.id, TxnType: 'Invoice' }] }] });
    }
    case 'credit': {
      const on = entityOf(document.on);
      const target = document.on === null ? { row: null } : on?.entity === 'Invoice' ? await one(client, company, 'Invoice', on.id) : gone;
      if (refused(target)) return target;
      const customer = target.row === null ? null : refOf(target.row, 'CustomerRef');
      if (document.on !== null && (target.row === null || customer === null || heldOf('Invoice', target.row, rules.home)?.state !== 'live')) return gone;
      const of = target.row === null ? '' : (textOf(target.row['DocNumber'], 64) ?? '');
      const made = await form(document.lines, noteOf(mark, 'credit', of), () => (customer === null ? customerFor(client, company, rules, document.party, currency) : Promise.resolve({ customer })));
      if (refused(made)) return made;
      // It is saved, whatever becomes of this: what is not set against anything stays the customer's credit.
      if (on !== null && customer !== null) await settle(client, company, { customer, of, invoice: on.id, head, decimals, key });
      return made;
    }
    case 'refund': {
      const from = await belongs(client, company, document.on);
      if (refused(from)) return from;
      const [money, ...others] = document.money;
      if (money === undefined || others.length > 0) return refuse('REFUSED');
      const made = await form([moneyRow(`Money back${from.of === '' ? '' : ` for ${from.of}`}`, money.account, document.total)], noteOf(mark, 'refund', from.of), () => Promise.resolve({ customer: from.customer }), { DueDate: day, ...quiet });
      if (refused(made)) return made;
      await settle(client, company, { customer: from.customer, of: from.of, invoice: null, head, decimals, key });
      return made;
    }
  }
}

async function one(client: Client, company: string, entity: Entity, id: string): Promise<Answer<{ row: Json | null }>> {
  const said = await client.some(company, entity, [id]);
  return refused(said) ? said : { row: said.rows[0] ?? null };
}

/** The day's own rate for another currency. Without one QuickBooks would take one for one. */
async function rateOf(client: Client, company: string, rules: Rules, currency: string, day: string): Promise<Answer<{ fields: Json }>> {
  const none = refuse('NOT_MATCHED', { part: 'currency' });
  if (!rules.currencies) return currency === rules.home ? { fields: {} } : none;
  if (currency === rules.home) return { fields: { CurrencyRef: { value: currency } } };
  const said = await client.all(company, 'ExchangeRate', `SourceCurrencyCode = ${quoted(currency)!} AND AsOfDate = '${day}'`, '');
  if (refused(said)) return said;
  const Rate = Number(said.rows.find((row) => textOf(row['SourceCurrencyCode'], 3) === currency)?.['Rate']);
  return Number.isFinite(Rate) && Rate > 0 ? { fields: { CurrencyRef: { value: currency }, ExchangeRate: Rate } } : none;
}

/** What money back belongs to: a payment, an invoice or a credit memo. `of`: the number of the invoice it is all about. */
async function belongs(client: Client, company: string, on: string | null): Promise<Answer<{ customer: string; of: string }>> {
  let at = entityOf(on);
  if (at?.entity === 'Payment') {
    const payment = await one(client, company, 'Payment', at.id);
    if (refused(payment)) return payment;
    const paid = payment.row === null || heldOf('Payment', payment.row, 'XXX')?.state === 'void' ? [] : (rowsOf(payment.row['Line']) ?? []).flatMap((line) => rowsOf(line['LinkedTxn']) ?? []);
    const id = paid.find((link) => link['TxnType'] === 'Invoice')?.['TxnId'];
    at = isId(id) ? { entity: 'Invoice', id } : null;
  }
  if (at === null || (at.entity !== 'Invoice' && at.entity !== 'CreditMemo')) return gone;
  const target = await one(client, company, at.entity, at.id);
  if (refused(target)) return target;
  const customer = target.row === null ? null : refOf(target.row, 'CustomerRef');
  if (target.row === null || customer === null || heldOf(at.entity, target.row, 'XXX')?.state === 'void') return gone;
  return { customer, of: at.entity === 'Invoice' ? (textOf(target.row['DocNumber'], 64) ?? '') : saidBy(textOf(target.row['PrivateNote'], 4000)).about };
}

/**
 * Sets the credit memos about one invoice against that invoice as far as it is
 * unpaid, and against the money that was given back for it: one payment of
 * nothing that names both sides. QuickBooks may have done so by itself, so what
 * is open is read anew. What cannot be set off stays open; no figure is wrong
 * by it.
 */
async function settle(client: Client, company: string, about: { customer: string; of: string; invoice: string | null; head: Json; decimals: number; key: string }): Promise<void> {
  const mine = `CustomerRef = ${quoted(about.customer)!}`;
  const [credits, invoices] = [await client.all(company, 'CreditMemo', mine), await client.all(company, 'Invoice', mine)];
  if (refused(credits) || refused(invoices)) return;
  const left = (row: Json, name: string) => Math.max(0, amountOf(row, name, about.decimals) ?? 0);
  const currency = refOf(about.head, 'CurrencyRef');
  const same = (row: Json, sort: 'credit' | 'refund') => { const said = saidBy(textOf(row['PrivateNote'], 4000)); return said.sort === sort && said.about === about.of && (currency === null || refOf(row, 'CurrencyRef') === currency); };
  const from = credits.rows.filter((row) => same(row, 'credit')).map((row) => ({ TxnType: 'CreditMemo', TxnId: String(row['Id']), open: left(row, row['RemainingCredit'] === undefined ? 'Balance' : 'RemainingCredit') }));
  const to = invoices.rows.filter((row) => row['Id'] === about.invoice || same(row, 'refund')).sort((a, b) => Number(b['Id'] === about.invoice) - Number(a['Id'] === about.invoice)).map((row) => ({ TxnType: 'Invoice', TxnId: String(row['Id']), open: left(row, 'Balance') }));
  const amount = Math.min(...[from, to].map((side) => side.reduce((sum, one) => sum + one.open, 0)));
  if (amount <= 0) return;
  const take = (side: typeof from): Json[] => {
    let rest = amount;
    return side.flatMap(({ open, ...link }) => {
      const part = Math.min(rest, open);
      rest -= part;
      return part <= 0 ? [] : [{ Amount: written(part, about.decimals), LinkedTxn: [link] }];
    });
  };
  const Line = [...take(to), ...take(from)];
  await client.create(company, 'Payment', { ...about.head, CustomerRef: { value: about.customer }, TotalAmt: 0, PrivateNote: `Sets off credit${about.of === '' ? '' : ` for ${about.of}`}`, Line }, await keyFrom(about.key, 'settle', JSON.stringify(Line)));
}
