/**
 * Worked postings: what each action is handed, the way Adminium hands it, and
 * what it must write. The figures are the learning platform's comps where
 * they draw one (P5-O6, P9-C2, T18's affiliate rules).
 */
import type { PostingInput, PostingLine, PostingScalar } from '@adminium/add-on-contracts';

type Row = Record<string, PostingScalar | null>;

export const NOW = '2026-10-13T08:20:00.000Z';
export const TODAY = '2026-10-13';
export const SETTINGS: Row = { id: 1, statement_prefix: 'SB-', statement_start: 1, hold_days: 30, referral_percent: '20.00' };

/** The learning platform's payments table and its money events, by their stored names. */
export const PAYMENTS = 'app_lp_payments';
export const EVENTS = 'app_lp_money_events';
export const COURSES = 'app_lp_courses';

export const KOFI: Row = { id: 1, name: 'Kofi Mensah', kind: 'instructor', code: null, tax_country: 'PT', tax_number: 'PT123456789', active: true };
export const ELLA: Row = { id: 2, name: 'Ella Fischer', kind: 'affiliate', code: 'AF-7K2Q', tax_country: 'DE', tax_number: null, active: true };
export const GONE: Row = { id: 3, name: 'Former teacher', kind: 'instructor', code: null, tax_number: 'X', active: false };

/** Kofi takes 50 % of the price less VAT and the service's fee on Pronunciation Lab (course 7). */
export const KOFI_RULE: Row = { id: 11, payee_id: 1, kind: 'sale', applies_table: COURSES, applies_row: '7', percent: '50.00', base: 'net-less-fee', hold_days: null, from_on: '2026-01-01', to_on: null };
/** A rule for every course of the table, for a teacher who left: never paid again. */
export const GONE_RULE: Row = { id: 12, payee_id: 3, kind: 'sale', applies_table: COURSES, applies_row: null, percent: '10.00', base: 'net', hold_days: 0, from_on: null, to_on: null };
/** A rule that ended before the sale. */
export const OLD_RULE: Row = { id: 13, payee_id: 1, kind: 'sale', applies_table: COURSES, applies_row: '7', percent: '70.00', base: 'net', hold_days: null, from_on: '2025-01-01', to_on: '2025-12-31' };

function base(action: string, source: { table: string; row: string }, inputs: PostingLine['inputs'], reads: PostingInput['reads'] = {}): PostingInput {
  return {
    contract: 'posting-rows@1',
    ledger: 'earnings',
    action,
    posting: action,
    phase: 'post',
    mode: 'save',
    origin: 'system',
    now: NOW,
    today: TODAY,
    zone: 'Europe/Lisbon',
    // Adminium hands over none, whatever its own is.
    currency: null,
    source,
    lines: [{ line: '', lineTable: '', inputs, multipliers: {}, round: 2 }],
    reads,
    settings: SETTINGS,
    written: {},
    version: '1.0.47',
  };
}

/** Hugo pays €72.57 for Pronunciation Lab (VAT 23 % in it, €1.50 fee), through Ella's link. */
export function hugosSale(extra: Partial<Record<string, PostingScalar | { table: string; row: string } | null>> = {}): PostingInput {
  return base(
    'sale',
    { table: PAYMENTS, row: '41' },
    { amount: '72.57', vat: '13.57', fee: '1.50', currency: 'EUR', on: '2026-09-18', what: { table: COURSES, row: '7' }, label: 'Pronunciation Lab: English sounds', code: 'AF-7K2Q', ...extra },
    { rules: [KOFI_RULE, GONE_RULE, OLD_RULE], referrer: [ELLA], referral_rules: [], payees: [KOFI, GONE] },
  );
}

/** The lines Hugo's sale wrote, as `made` reads them back (ids 101–105). */
export const HUGOS_LINES: Row[] = [
  { id: 101, payee_id: null, on: '2026-09-18', kind: 'sale', label: 'Pronunciation Lab: English sounds', amount: '72.57', currency: 'EUR', rule_id: null, payable_on: null },
  { id: 102, payee_id: null, on: '2026-09-18', kind: 'vat', label: 'Pronunciation Lab: English sounds', amount: '-13.57', currency: 'EUR', rule_id: null, payable_on: null },
  { id: 103, payee_id: null, on: '2026-09-18', kind: 'fee', label: 'Pronunciation Lab: English sounds', amount: '-1.50', currency: 'EUR', rule_id: null, payable_on: null },
  { id: 104, payee_id: 1, on: '2026-09-18', kind: 'share', label: 'Pronunciation Lab: English sounds', amount: '28.75', currency: 'EUR', rule_id: 11, payable_on: '2026-10-18' },
  { id: 105, payee_id: 2, on: '2026-09-18', kind: 'referral', label: 'Pronunciation Lab: English sounds', amount: '11.80', currency: 'EUR', rule_id: null, payable_on: '2026-10-18' },
];

/** A member month's close (`app_lp_member_months` 5): two courses' slices of a €19.00 payment, its lines, each a sale. */
export function memberMonthClose(): PostingInput {
  const one = base('sale', { table: 'app_lp_member_months', row: '5' }, { amount: '12.67', vat: '2.37', currency: 'EUR', on: '2026-09-30', what: { table: COURSES, row: '7' }, label: 'Pronunciation Lab: English sounds' }, { rules: [KOFI_RULE], referrer: [], referral_rules: [], payees: [KOFI] });
  const line = (key: string, inputs: PostingLine['inputs']) => ({ line: key, lineTable: 'app_lp_course_months', inputs, multipliers: {}, round: 2 });
  return {
    ...one,
    lines: [
      line('21', one.lines[0]!.inputs),
      line('22', { amount: '6.33', vat: '1.18', currency: 'EUR', on: '2026-09-30', what: { table: COURSES, row: '8' }, label: 'Meetings in English' }),
    ],
  };
}

export function moneyEvent(kind: string, amount: string, at: string, row = '9'): PostingInput {
  return base('event', { table: EVENTS, row }, { kind, amount, at, payment: { table: PAYMENTS, row: '41' } }, { made: HUGOS_LINES, payees: [KOFI, ELLA] });
}

export function memberShare(code: string | null, amount: string): PostingInput {
  return base('credit', { table: 'app_lp_member_shares', row: '3' }, { code, amount, on: '2026-09-30', kind: 'share', label: 'Member 4 · September', currency: 'EUR', why: null }, { payee: code === 'KOFI' ? [{ ...KOFI, code: 'KOFI' }] : [] });
}

export function payoutOf(payee: Row, amount: string, on: string, statement: Row = {}): PostingInput {
  return base('payout', { table: 'earnings_payouts', row: '5' }, { payee: Number(payee['id']), amount, statement: 4, on, currency: 'EUR' }, { payee: [payee], statement: [{ id: 4, number: 'SB-0004', total: '87.64', paid: '0', ...statement }] });
}

export function correctionOf(amount: string, why: string): PostingInput {
  return base('correction', { table: 'earnings_corrections', row: '2' }, { payee: 1, amount, why, on: TODAY, currency: 'EUR' }, { payee: [KOFI] });
}

export function statementOf(to: string, open: Row[], statement: Row = {}): PostingInput {
  return base('statement', { table: 'earnings_statements', row: '4' }, { payee: 1, to }, { payee: [KOFI], statement: [{ id: 4, number: 'SB-0004', ...statement }], open });
}

/** An administrator asks a statement to let go of payouts that were taken off twice. */
export function doubled(filed: Row[]): PostingInput {
  return base('undo-double', { table: 'earnings_statements', row: '4' }, { payee: 1 }, { payee: [KOFI], statement: [{ id: 4, number: 'SB-0004' }], filed });
}
