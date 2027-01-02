/**
 * WHICH LINES A POSTING WRITES.
 *
 * Adminium calls `rows(input)` inside the save that fired the posting, with
 * what the action read first, and writes what comes back itself. Nothing here
 * reads, writes or keeps a clock: the same input always gives the same lines.
 *
 * A line is never changed and never removed. What a later event does to money
 * already written is a new line: a refund gives back, in proportion, on every line
 * the payment made; a correction adds; a payout takes off. The one column a
 * line gains later is the statement it was filed on (`statement`). Every
 * action posts and is never given back by Adminium: a payment's money that
 * goes back arrives as its own dated event, and a mistake is a correction.
 *
 *   sale        a payment taken: the business's own lines (sale, VAT, fee),
 *               each payee's share by their rules, and a referrer's line
 *   event       a dated money event about a payment: a refund or a lost
 *               dispute gives back, a refund undone restores, an opened or won
 *               dispute is flagged with no money
 *   credit      an app's own row credits a payee by code (a member's share)
 *   payout      money paid to a payee outside Adminium, recorded
 *   correction  finance adds a line, plus or minus, with why
 *   statement   files a payee's open lines on a statement
 *
 * A code no payee has is never dropped in silence: a line of no money says
 * which code it was and what was not credited (`noPayee`).
 *
 * Money never moves here: a payout is a record of money sent another way.
 */
import type { PlannedRow, PostingInput, PostingOutput, PostingScalar } from '@adminium/add-on-contracts';

import { add, decimalsOf, div, isPositive, isZero, less, mul, neg, percentOf, ratio, sub, text } from './decimals.ts';

type Row = Record<string, PostingScalar | null>;
type Values = Record<string, PostingScalar | null>;

const NONE: PostingOutput = { rows: [] };

/** `YYYY-MM-DD` plus some days, on the calendar alone. */
export function plusDays(day: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  if (match === null) return day;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  // Days since 1970-01-01 (proleptic Gregorian), and back: no Date, which the runner takes away.
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  const jdn = d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045 + days;
  const b = jdn + 32044;
  const c = Math.floor((4 * b + 3) / 146097);
  const e = b - Math.floor((146097 * c) / 4);
  const f = Math.floor((4 * e + 3) / 1461);
  const g = e - Math.floor((1461 * f) / 4);
  const h = Math.floor((5 * g + 2) / 153);
  const day2 = g - Math.floor((153 * h + 2) / 5) + 1;
  const month = h + 3 - 12 * Math.floor(h / 10);
  const year = 100 * c + f - 4800 + Math.floor(h / 10);
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day2).padStart(2, '0')}`;
}

/** The day of a value. Adminium hands a date on the business's own calendar; nothing here can turn an instant into one (no time zones reach this code). */
const dayOf = (value: unknown, fallback: string): string => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : fallback);
const textOf = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value.trim() : typeof value === 'number' ? String(value) : null);
/** A currency's code as everybody writes it. */
const codeOf = (value: unknown): string | null => textOf(value)?.toUpperCase() ?? null;
const flag = (value: unknown): boolean => value === true || value === 1 || value === '1' || value === 'true';
const keyOf = (value: unknown): PostingScalar | null => (typeof value === 'number' ? value : typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : typeof value === 'string' ? value : null);
const intOf = (value: unknown, fallback: number): number => {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN;
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
};

/** A rule counts on a day between its first and last, both kept. */
const inForce = (rule: Row, on: string): boolean => {
  const from = textOf(rule['from_on']);
  const to = textOf(rule['to_on']);
  return (from === null || from.slice(0, 10) <= on) && (to === null || on <= to.slice(0, 10));
};

/** The one place a line is shaped: every insert goes to `lines`. */
function line(at: string, values: Values): PlannedRow {
  return { op: 'insert', table: 'lines', line: at, values };
}

/**
 * A code no payee has. Whoever saved the row is told at once (the note), and
 * the owner finds it on the Lines page whoever saved it, a timer included: a
 * flag, with no money, that names the code in `why` and what the payee's part
 * would have been worked out from in `basis`.
 */
function noPayee(input: PostingInput, at: PostingInput['lines'][number], code: string, values: Values, part = ''): Required<Pick<PostingOutput, 'rows' | 'notes'>> {
  const source = { source_table: input.source.table, source_row: input.source.row };
  // Named by the rule and its round: a row that posts twice with the wrong code is flagged twice.
  const ref = `${input.source.table}:${input.source.row}${part}:no-payee:${input.posting}:${at.round}`;
  return {
    rows: [line(at.line, { ...source, ...values, payee_id: null, kind: 'flag', why: `no payee: ${code}`.slice(0, 300), ref: ref.slice(-120) })],
    notes: [{ line: at.line, note: 'not-linked', item: code.slice(0, 200) }],
  };
}

function sale(input: PostingInput): PostingOutput {
  // One sale per line the call hands over: a row's own posting is one line; a parent's lines (a member month's courses)
  // are each their own sale, all with the parent as their source, each line's key in its refs.
  if (input.lines.length > 1) {
    const each = input.lines.map((at) => saleOf(input, at, `:${at.line}`));
    const notes = each.flatMap((one) => one.notes ?? []);
    return { rows: each.flatMap((one) => one.rows), ...(notes.length === 0 ? {} : { notes }) };
  }
  return saleOf(input, input.lines[0]!, '');
}

function saleOf(input: PostingInput, at: PostingInput['lines'][number], part: string): PostingOutput {
  const i = at.inputs;
  const currency = textOf(i['currency']) ?? input.currency;
  const scale = decimalsOf(currency);
  const on = dayOf(i['on'], input.today);
  const what = i['what'] !== null && typeof i['what'] === 'object' ? i['what'] : null;
  const label = textOf(i['label']);
  const base = `${input.source.table}:${input.source.row}${part}`;
  const common = { on, label, source_table: input.source.table, source_row: input.source.row, currency };
  const amount = ratio(i['amount']);
  const vat = ratio(i['vat']);
  const fee = ratio(i['fee']);
  const out: PlannedRow[] = [];
  // The business's own: what was taken, the VAT in it, and the service's fee.
  out.push(line(at.line, { ...common, payee_id: null, kind: 'sale', basis: text(amount, scale), amount: text(amount, scale), ref: `${base}:sale` }));
  if (isPositive(vat)) out.push(line(at.line, { ...common, payee_id: null, kind: 'vat', basis: text(amount, scale), amount: text(neg(vat), scale), ref: `${base}:vat` }));
  if (isPositive(fee)) out.push(line(at.line, { ...common, payee_id: null, kind: 'fee', basis: text(amount, scale), amount: text(neg(fee), scale), ref: `${base}:fee` }));

  const net = sub(amount, vat);
  const baseOf = (kind: unknown): ReturnType<typeof ratio> => (kind === 'gross' ? amount : kind === 'net-less-fee' ? sub(net, fee) : net);
  const settingsHold = intOf(input.settings['hold_days'], 14);
  const payees = new Map((input.reads['payees'] ?? []).map((payee) => [String(payee['id']), payee]));
  // Each payee's share of what was sold, by the rules that name it and are in force that day.
  for (const rule of input.reads['rules'] ?? []) {
    if (rule['kind'] !== 'sale' || what === null) continue;
    const row = textOf(rule['applies_row']);
    if (row !== null && row !== what.row) continue;
    if (!inForce(rule, on)) continue;
    const payee = payees.get(String(rule['payee_id']));
    if (payee === undefined || !flag(payee['active'])) continue;
    const basis = baseOf(rule['base']);
    const share = percentOf(basis, ratio(rule['percent']));
    if (!isPositive(ratio(text(share, scale)))) continue;
    out.push(
      line(at.line, {
        ...common,
        payee_id: keyOf(rule['payee_id']),
        kind: 'share',
        basis: text(basis, scale),
        amount: text(share, scale),
        rule_id: keyOf(rule['id']),
        payable_on: plusDays(on, intOf(rule['hold_days'], settingsHold)),
        ref: `${base}:share:${String(rule['id'])}`,
      }),
    );
  }
  // A referrer's line: their own rule, else the business's rate; never payable before 14 days.
  const referrer = (input.reads['referrer'] ?? [])[0];
  const code = textOf(i['code']);
  if (referrer === undefined && code !== null) {
    const unknown = noPayee(input, at, code, { ...common, basis: text(net, scale), amount: text(ratio('0'), scale) }, part);
    return { rows: [...out, ...unknown.rows], notes: unknown.notes };
  }
  if (referrer !== undefined && flag(referrer['active']) && code !== null) {
    const rule = (input.reads['referral_rules'] ?? []).find((one) => one['kind'] === 'referral' && inForce(one, on));
    const percent = rule === undefined ? ratio(input.settings['referral_percent']) : ratio(rule['percent']);
    const basis = rule === undefined ? net : baseOf(rule['base']);
    const share = percentOf(basis, percent);
    if (isPositive(ratio(text(share, scale)))) {
      out.push(
        line(at.line, {
          ...common,
          payee_id: keyOf(referrer['id']),
          kind: 'referral',
          basis: text(basis, scale),
          amount: text(share, scale),
          rule_id: rule === undefined ? null : keyOf(rule['id']),
          payable_on: plusDays(on, Math.max(14, intOf(rule?.['hold_days'], settingsHold))),
          ref: `${base}:referral`,
        }),
      );
    }
  }
  return { rows: out };
}

const MONEY_LINES = new Set(['sale', 'vat', 'share', 'referral']);

function event(input: PostingInput): PostingOutput {
  const at = input.lines[0]!;
  const i = at.inputs;
  const kind = textOf(i['kind']);
  const on = dayOf(i['at'], input.today);
  const base = `${input.source.table}:${input.source.row}`;
  const made = (input.reads['made'] ?? []).filter((row) => MONEY_LINES.has(String(row['kind'])));
  const sold = made.find((row) => row['kind'] === 'sale' && row['payee_id'] === null);
  // A payment that wrote nothing here (taken before Earnings, or a test one): nothing to give back.
  if (sold === undefined) return NONE;
  const currency = textOf(sold['currency']) ?? input.currency;
  const scale = decimalsOf(currency);
  const common = { on, source_table: input.source.table, source_row: input.source.row, currency };
  if (kind === 'dispute_opened' || kind === 'dispute_won') {
    return { rows: [line(at.line, { ...common, payee_id: null, kind: 'flag', amount: text(ratio('0'), scale), label: textOf(sold['label']), why: kind, ref: `${base}:flag` })] };
  }
  const back = kind === 'refund' || kind === 'dispute_lost';
  const again = kind === 'refund_undone';
  if (!back && !again) return NONE;
  // What was taken: every sale of the business's the source wrote (a member month's close writes one per course).
  const taken = made.filter((row) => row['kind'] === 'sale' && row['payee_id'] === null).reduce((sum, row) => add(sum, ratio(row['amount'])), ratio('0'));
  let part = div(ratio(i['amount']), taken);
  if (less({ n: 1n, d: 1n }, part)) part = { n: 1n, d: 1n };
  const out: PlannedRow[] = [];
  for (const row of made) {
    const amount = ratio(row['amount']);
    const moved = mul(amount, part);
    if (isZero(ratio(text(moved, scale)))) continue;
    const payee = row['payee_id'];
    const label = textOf(row['label']);
    if (payee === null) {
      // The business's own: the money back, and the VAT in it no longer owed.
      const what = row['kind'] === 'sale' ? (again ? 'restore' : kind === 'dispute_lost' ? 'dispute' : 'refund') : 'vat';
      out.push(line(at.line, { ...common, payee_id: null, kind: what, label, basis: text(amount, scale), amount: text(again ? moved : neg(moved), scale), ref: `${base}:${String(row['id'])}` }));
      continue;
    }
    // A payee's line given back: refused while it was still held, a refund (or a dispute) once it was payable.
    const held = textOf(row['payable_on']);
    const what = again ? 'restore' : held !== null && on < held.slice(0, 10) ? 'refused' : kind === 'dispute_lost' ? 'dispute' : 'refund';
    out.push(
      line(at.line, {
        ...common,
        payee_id: keyOf(payee),
        kind: what,
        label,
        basis: text(amount, scale),
        amount: text(again ? moved : neg(moved), scale),
        rule_id: keyOf(row['rule_id']),
        payable_on: textOf(row['payable_on']),
        ref: `${base}:${String(row['id'])}`,
      }),
    );
  }
  return { rows: out };
}

function credit(input: PostingInput): PostingOutput {
  const at = input.lines[0]!;
  const i = at.inputs;
  const payee = (input.reads['payee'] ?? [])[0];
  const currency = textOf(i['currency']) ?? input.currency;
  const scale = decimalsOf(currency);
  const on = dayOf(i['on'], input.today);
  if (payee === undefined) {
    const code = textOf(i['code']);
    if (code === null) return { rows: [], notes: [{ line: at.line, note: 'not-linked' }] };
    return noPayee(input, at, code, { on, label: textOf(i['label']), basis: text(ratio(i['amount']), scale), amount: text(ratio('0'), scale), currency });
  }
  const kind = ['share', 'referral', 'correction'].includes(String(i['kind'])) ? String(i['kind']) : 'share';
  return {
    rows: [
      line(at.line, {
        payee_id: keyOf(payee['id']),
        on,
        kind,
        label: textOf(i['label']),
        why: textOf(i['why']),
        source_table: input.source.table,
        source_row: input.source.row,
        amount: text(ratio(i['amount']), scale),
        currency,
        payable_on: plusDays(on, intOf(input.settings['hold_days'], 14)),
        ref: `${input.source.table}:${input.source.row}:credit`,
      }),
    ],
  };
}

function payout(input: PostingInput): PostingOutput {
  const at = input.lines[0]!;
  const i = at.inputs;
  const payee = (input.reads['payee'] ?? [])[0];
  if (payee === undefined) return { rows: [], refusals: [{ line: at.line, reason: 'not-valid' }] };
  // No payout before the payee's tax details are in, and none dated after today.
  if (textOf(payee['tax_number']) === null) return { rows: [], refusals: [{ line: at.line, reason: 'not-allowed', item: 'tax_number' }] };
  const on = dayOf(i['on'], input.today);
  if (on > input.today) return { rows: [], refusals: [{ line: at.line, reason: 'not-valid', item: 'on' }] };
  const statement = (input.reads['statement'] ?? [])[0];
  const owes = codeOf(statement?.['currency']);
  // A payout that names no currency is made in its statement's.
  const currency = codeOf(i['currency']) ?? owes ?? codeOf(input.currency);
  const scale = decimalsOf(currency);
  // Nobody's statement is paid by money sent to somebody else.
  if (statement !== undefined && textOf(statement['payee_id']) !== null && String(statement['payee_id']) !== String(payee['id'])) return { rows: [], refusals: [{ line: at.line, reason: 'not-valid', item: 'statement_id' }] };
  // Dollars never pay a statement in euros: the two would be taken off one another as if they were one money.
  if (owes !== null && owes !== currency) return { rows: [], refusals: [{ line: at.line, reason: 'not-valid', item: 'currency' }] };
  return {
    rows: [
      line(at.line, {
        payee_id: keyOf(payee['id']),
        on,
        kind: 'payout',
        label: statement === undefined ? null : textOf(statement['number']),
        source_table: input.source.table,
        source_row: input.source.row,
        amount: text(neg(ratio(i['amount'])), scale),
        currency,
        ref: `${input.source.table}:${input.source.row}:payout`,
      }),
    ],
  };
}

function correction(input: PostingInput): PostingOutput {
  const at = input.lines[0]!;
  const i = at.inputs;
  const payee = (input.reads['payee'] ?? [])[0];
  if (payee === undefined) return { rows: [], refusals: [{ line: at.line, reason: 'not-valid' }] };
  const currency = textOf(i['currency']) ?? input.currency;
  return {
    rows: [
      line(at.line, {
        payee_id: keyOf(payee['id']),
        on: dayOf(i['on'], input.today),
        kind: 'correction',
        why: textOf(i['why']),
        source_table: input.source.table,
        source_row: input.source.row,
        amount: text(ratio(i['amount']), decimalsOf(currency)),
        currency,
        ref: `${input.source.table}:${input.source.row}:correction`,
      }),
    ],
  };
}

/** A payout that names its statement (its label) is taken off there already, by `paid`. One that names none is an advance, and the next statement takes it off. */
const paidElsewhere = (row: Record<string, unknown>): boolean => row['kind'] === 'payout' && textOf(row['label'] as never) !== null;

function statement(input: PostingInput): PostingOutput {
  const at = input.lines[0]!;
  const to = dayOf(at.inputs['to'], input.today);
  const due = (input.reads['open'] ?? []).filter((row) => !flag(row['filed']) && !paidElsewhere(row) && String(row['on']).slice(0, 10) <= to);
  if (due.length === 0) return { rows: [], refusals: [{ line: at.line, reason: 'empty' }] };
  // One statement, one currency: lines in another wait for a statement of their own. A line that names none (an app need
  // not say one, and none is known before Adminium has one) belongs to the statement's. The add-on is not told Adminium's
  // currency: a statement made without one gets it as the row is saved. Without that, the one its lines name will do.
  const made = (input.reads['statement'] ?? [])[0];
  const named = new Set(due.map((row) => codeOf(row['currency'])).filter((one) => one !== null));
  const wanted = codeOf(made?.['currency']) ?? codeOf(input.currency) ?? (named.size === 1 ? [...named][0]! : null);
  // Two currencies and none asked for: nobody can say which.
  const open = named.size > 0 && wanted === null ? [] : due.filter((row) => (codeOf(row['currency']) ?? wanted) === wanted);
  if (open.length === 0) return { rows: [], refusals: [{ line: at.line, reason: 'not-valid', item: 'currency' }] };
  // The statement as the action read it (a line may name only a row the call was shown), else the row that fired.
  const filed = keyOf(made?.['id'] ?? input.source.row);
  return {
    rows: open
      .slice()
      .sort((a, b) => (Number(a['id']) < Number(b['id']) ? -1 : 1))
      .map((row): PlannedRow => ({ op: 'update', table: 'lines', line: at.line, key: { id: keyOf(row['id'])! }, set: { statement_id: filed, filed: true } })),
  };
}

/**
 * A statement made before 1.0.71 had the payouts of the ones before it on it,
 * taken off there already: it came out too low by them. Asked for by an
 * administrator, on that one statement (its `undo_double`), they leave it
 * again, and its total is what was earned. Nothing does this by itself: it
 * changes the sum of a statement somebody may hold in their hands.
 */
function undoDouble(input: PostingInput): PostingOutput {
  const at = input.lines[0]!;
  const twice = (input.reads['filed'] ?? []).filter((row) => flag(row['filed']) && paidElsewhere(row));
  if (twice.length === 0) return { rows: [], refusals: [{ line: at.line, reason: 'empty' }] };
  return { rows: twice.map((row): PlannedRow => ({ op: 'update', table: 'lines', line: at.line, key: { id: keyOf(row['id'])! }, set: { statement_id: null, filed: false } })) };
}

export function rows(input: PostingInput): PostingOutput {
  if (input.ledger !== 'earnings' || input.lines.length === 0) return NONE;
  if (input.phase !== 'post') return NONE;
  switch (input.action) {
    case 'sale':
      return sale(input);
    case 'event':
      return event(input);
    case 'credit':
      return credit(input);
    case 'payout':
      return payout(input);
    case 'correction':
      return correction(input);
    case 'statement':
      return statement(input);
    case 'undo-double':
      return undoDouble(input);
    default:
      return NONE;
  }
}

