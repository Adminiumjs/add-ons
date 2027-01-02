/**
 * The contract's own checks over the built file, and the worked postings.
 *
 * `posting-rows@1` ships a conformance suite: the answer has the contract's
 * shape, writes only the tables and columns the ledger lets it, says the same
 * twice and under another clock, answers a look ahead as it answers the save.
 * Every worked posting below runs through it, against the file an install
 * would run, in the bare context a save runs it in.
 */
import { postingRowsConformance, type PostingRowsCase } from '@adminium/add-on-contracts/testing';
import type { PlannedRow, PostingInput, PostingScalar } from '@adminium/add-on-contracts';
import { describe, expect, it } from 'vitest';

import manifest from '../manifest.json' with { type: 'json' };
import { correctionOf, doubled, ELLA, hugosSale, KOFI, memberMonthClose, memberShare, moneyEvent, payoutOf, statementOf } from './cases.ts';
import { plusDays } from './rows.ts';
import { buildForReal } from './testing/build.ts';
import { builtProvider, builtServer } from './testing/vm.ts';

buildForReal();
const provider = builtProvider();
const ledger = manifest.addOn.ledgers[0] as unknown as { id: string; writes: Record<string, { insert?: string[]; update?: { by: string[]; set: string[] } }> };

const lines = (rows: readonly PlannedRow[]) => rows.map((row) => (row.op === 'insert' ? row.values : row.set));

/** As Adminium hands a payout over whose row names no currency. */
const unnamed = (input: PostingInput): PostingInput => ({ ...input, lines: input.lines.map((one) => ({ ...one, inputs: { ...one.inputs, currency: null } })) });

const CASES: PostingRowsCase[] = [
  {
    name: 'a sale: the business’s own lines, the instructor’s share and the referrer’s',
    input: hugosSale(),
    expect: {
      rows: [
        { op: 'insert', table: 'lines', values: { payee_id: null, kind: 'sale', amount: '72.57', on: '2026-09-18', ref: 'app_lp_payments:41:sale' } },
        { op: 'insert', table: 'lines', values: { payee_id: null, kind: 'vat', amount: '-13.57' } },
        { op: 'insert', table: 'lines', values: { payee_id: null, kind: 'fee', amount: '-1.50' } },
        // 50 % of the price less VAT and the fee: (72.57 − 13.57 − 1.50) × 50 %.
        { op: 'insert', table: 'lines', values: { payee_id: 1, kind: 'share', basis: '57.50', amount: '28.75', rule_id: 11, payable_on: '2026-10-18' } },
        // The business's 20 % of the price less VAT: Ella's €11.80 (T18).
        { op: 'insert', table: 'lines', values: { payee_id: 2, kind: 'referral', basis: '59.00', amount: '11.80', payable_on: '2026-10-18' } },
      ],
    },
  },
  {
    name: 'a call of two lines: a sale of each, both with the call’s source, each line’s key in its refs',
    input: memberMonthClose(),
    expect: {
      rows: [
        { op: 'insert', table: 'lines', values: { payee_id: null, kind: 'sale', amount: '12.67', source_table: 'app_lp_member_months', source_row: '5', ref: 'app_lp_member_months:5:21:sale' } },
        { op: 'insert', table: 'lines', values: { payee_id: null, kind: 'vat', amount: '-2.37', ref: 'app_lp_member_months:5:21:vat' } },
        // Kofi's rule names course 7: 50 % of the slice less VAT (no fee).
        { op: 'insert', table: 'lines', values: { payee_id: 1, kind: 'share', basis: '10.30', amount: '5.15', ref: 'app_lp_member_months:5:21:share:11' } },
        { op: 'insert', table: 'lines', values: { payee_id: null, kind: 'sale', amount: '6.33', source_table: 'app_lp_member_months', source_row: '5', ref: 'app_lp_member_months:5:22:sale' } },
        { op: 'insert', table: 'lines', values: { payee_id: null, kind: 'vat', amount: '-1.18', ref: 'app_lp_member_months:5:22:vat' } },
      ],
    },
  },
  {
    name: 'a full refund inside the hold: given back on every line, the payees’ refused',
    input: moneyEvent('refund', '72.57', '2026-10-02'),
    expect: {
      rows: [
        { values: { payee_id: null, kind: 'refund', amount: '-72.57', on: '2026-10-02', ref: 'app_lp_money_events:9:101' } },
        { values: { payee_id: null, kind: 'vat', amount: '13.57' } },
        { values: { payee_id: 1, kind: 'refused', amount: '-28.75' } },
        { values: { payee_id: 2, kind: 'refused', amount: '-11.80' } },
      ],
    },
  },
  {
    name: 'a part refund after the hold: in proportion, as refunds',
    input: moneyEvent('refund', '29.03', '2026-10-20'),
    expect: {
      rows: [
        { values: { kind: 'refund', amount: '-29.03' } },
        { values: { kind: 'vat', amount: '5.43' } },
        { values: { payee_id: 1, kind: 'refund', amount: '-11.50' } },
        { values: { payee_id: 2, kind: 'refund', amount: '-4.72' } },
      ],
    },
  },
  {
    name: 'a refund undone: restored on every line',
    input: moneyEvent('refund_undone', '72.57', '2026-10-25'),
    expect: {
      rows: [
        { values: { kind: 'restore', amount: '72.57' } },
        { values: { kind: 'vat', amount: '-13.57' } },
        { values: { payee_id: 1, kind: 'restore', amount: '28.75' } },
        { values: { payee_id: 2, kind: 'restore', amount: '11.80' } },
      ],
    },
  },
  { name: 'a dispute opened: flagged, no money', input: moneyEvent('dispute_opened', '72.57', '2026-10-21'), expect: { rows: [{ values: { kind: 'flag', amount: '0.00', why: 'dispute_opened' } }] } },
  {
    name: 'a dispute lost: given back as a dispute',
    input: moneyEvent('dispute_lost', '72.57', '2026-11-01'),
    expect: { rows: [{ values: { kind: 'dispute', amount: '-72.57' } }, { values: { kind: 'vat', amount: '13.57' } }, { values: { payee_id: 1, kind: 'dispute' } }, { values: { payee_id: 2, kind: 'dispute' } }] },
  },
  { name: 'a member’s share credited by code', input: memberShare('KOFI', '2.98'), expect: { rows: [{ values: { payee_id: 1, kind: 'share', amount: '2.98', label: 'Member 4 · September', payable_on: '2026-10-30' } }] } },
  { name: 'a payout recorded: a payout line naming the statement', input: payoutOf(KOFI, '87.64', '2026-10-13'), expect: { rows: [{ values: { payee_id: 1, kind: 'payout', amount: '-87.64', label: 'SB-0004' } }] } },
  { name: 'a payout refused without tax details', input: payoutOf(ELLA, '9.59', '2026-10-13'), expect: { refusals: [{ reason: 'not-allowed', item: 'tax_number' }] } },
  { name: 'a payout refused on a day after today', input: payoutOf(KOFI, '87.64', '2026-10-14'), expect: { refusals: [{ reason: 'not-valid', item: 'on' }] } },
  { name: 'a correction: one line, with why', input: correctionOf('-2.00', 'Counted twice'), expect: { rows: [{ values: { payee_id: 1, kind: 'correction', amount: '-2.00', why: 'Counted twice' } }] } },
  {
    name: 'a statement files the open lines up to its last day',
    input: statementOf('2026-09-30', [
      { id: 104, payee_id: 1, on: '2026-09-18', kind: 'share', amount: '28.75', filed: false },
      { id: 120, payee_id: 1, on: '2026-10-02', kind: 'refused', amount: '-28.75', filed: false },
    ]),
    expect: { rows: [{ op: 'update', table: 'lines', key: { id: 104 }, set: { statement_id: 4, filed: true } }] },
  },
  {
    name: 'a statement leaves out the payout of the one before, which is taken off there',
    input: statementOf('2026-10-31', [
      { id: 130, payee_id: 1, on: '2026-10-05', kind: 'payout', label: 'SB-0003', amount: '-87.64', filed: false },
      { id: 131, payee_id: 1, on: '2026-10-09', kind: 'share', label: 'Pronunciation Lab: English sounds', amount: '28.75', filed: false },
    ]),
    expect: { rows: [{ op: 'update', table: 'lines', key: { id: 131 }, set: { statement_id: 4, filed: true } }] },
  },
  {
    name: 'a statement takes off an advance, which names no statement',
    input: statementOf('2026-10-31', [
      { id: 132, payee_id: 1, on: '2026-10-05', kind: 'payout', label: null, amount: '-10.00', filed: false },
      { id: 133, payee_id: 1, on: '2026-10-09', kind: 'share', label: 'Pronunciation Lab: English sounds', amount: '28.75', filed: false },
    ]),
    expect: { rows: [{ key: { id: 132 } }, { key: { id: 133 } }] },
  },
  { name: 'a statement of nothing but a payout taken off elsewhere is refused', input: statementOf('2026-10-31', [{ id: 130, payee_id: 1, on: '2026-10-05', kind: 'payout', label: 'SB-0003', amount: '-87.64', filed: false }]), expect: { refusals: [{ reason: 'empty' }] } },
  {
    name: 'a statement files the lines in its own currency, and leaves the others for one of their own',
    input: statementOf('2026-10-31', [
      { id: 140, payee_id: 1, on: '2026-10-05', kind: 'share', amount: '28.75', currency: 'EUR', filed: false },
      { id: 141, payee_id: 1, on: '2026-10-09', kind: 'share', amount: '40.00', currency: 'USD', filed: false },
    ], { currency: 'USD' }),
    expect: { rows: [{ key: { id: 141 }, set: { statement_id: 4, filed: true } }] },
  },
  { name: 'dollars are never put on a statement in euros, even where nothing else is open', input: statementOf('2026-10-31', [{ id: 141, payee_id: 1, on: '2026-10-09', kind: 'share', amount: '40.00', currency: 'USD', filed: false }], { currency: 'EUR' }), expect: { refusals: [{ reason: 'not-valid', item: 'currency' }] } },
  {
    name: 'a statement in a currency nothing was earned in is refused, where there are two others',
    input: statementOf('2026-10-31', [
      { id: 140, payee_id: 1, on: '2026-10-05', kind: 'share', amount: '28.75', currency: 'EUR', filed: false },
      { id: 141, payee_id: 1, on: '2026-10-09', kind: 'share', amount: '40.00', currency: 'USD', filed: false },
    ], { currency: 'GBP' }),
    expect: { refusals: [{ reason: 'not-valid', item: 'currency' }] },
  },
  ...([
    ['none of the lines names one, as from an app that says none', [[140, null]], { currency: 'EUR' }, [140]],
    ['a line from before Adminium had a currency goes with the others', [[140, 'EUR'], [141, null]], { currency: 'EUR' }, [140, 141]],
    ['the statement names none: the one currency its lines name', [[140, 'EUR'], [141, null]], {}, [140, 141]],
    ['nobody names any', [[140, null]], {}, [140]],
    ['small letters are the same currency', [[140, 'eur']], { currency: 'EUR' }, [140]],
    ['two currencies, and a statement that says neither', [[140, 'EUR'], [141, 'USD'], [142, null]], {}, null],
  ] as [string, [number, string | null][], Record<string, string>, number[] | null][]).map(([name, lines, made, ids]) => ({
    name: `a statement’s currency: ${name}`,
    input: statementOf('2026-10-31', lines.map(([id, currency]) => ({ id, payee_id: 1, on: '2026-10-05', kind: 'share', amount: '10.00', currency, filed: false })), made),
    expect: ids === null ? { refusals: [{ reason: 'not-valid' as const, item: 'currency' }] } : { rows: ids.map((id) => ({ key: { id }, set: { statement_id: 4, filed: true } })) },
  })),
  { name: 'a payout that names no currency is in its statement’s', input: unnamed(payoutOf(KOFI, '87.64', '2026-10-13', { currency: 'JPY' })), expect: { rows: [{ values: { kind: 'payout', amount: '-88', currency: 'JPY' } }] } },
  {
    name: 'payouts of earlier statements leave the one they lowered a second time; an advance stays, and a share',
    input: doubled([
      { id: 150, payee_id: 1, kind: 'payout', label: 'SB-0003', amount: '-87.64', filed: true, statement_id: 4 },
      { id: 151, payee_id: 1, kind: 'payout', label: null, amount: '-10.00', filed: true, statement_id: 4 },
    ]),
    expect: { rows: [{ op: 'update', table: 'lines', key: { id: 150 }, set: { statement_id: null, filed: false } }] },
  },
  { name: 'a statement with none of them says so', input: doubled([{ id: 151, payee_id: 1, kind: 'payout', label: null, amount: '-10.00', filed: true, statement_id: 4 }]), expect: { refusals: [{ reason: 'empty' }] } },
  { name: 'a payout on somebody else’s statement is refused', input: payoutOf(KOFI, '87.64', '2026-10-13', { payee_id: 2 }), expect: { refusals: [{ reason: 'not-valid', item: 'statement_id' }] } },
  { name: 'a payout on the payee’s own statement, in its currency', input: payoutOf(KOFI, '87.64', '2026-10-13', { payee_id: 1, currency: 'EUR' }), expect: { rows: [{ values: { kind: 'payout', amount: '-87.64', label: 'SB-0004' } }] } },
  { name: 'a payout in another currency than its statement is refused', input: payoutOf(KOFI, '87.64', '2026-10-13', { currency: 'USD' }), expect: { refusals: [{ reason: 'not-valid', item: 'currency' }] } },
  { name: 'a statement with nothing open is refused', input: statementOf('2026-09-30', []), expect: { refusals: [{ reason: 'empty' }] } },
];

postingRowsConformance(provider, { ledgers: { [ledger.id]: { writes: ledger.writes } }, cases: CASES, source: builtServer() });

describe('what the conformance suite does not compare', () => {
  it('writes nothing for a teacher who left, nor by a rule out of force, and nothing more than the cases say', () => {
    const out = provider.rows(hugosSale());
    expect(out.rows).toHaveLength(5);
    expect(lines(out.rows).map((values) => values['payee_id'])).toEqual([null, null, null, 1, 2]);
  });

  it('writes only the business’s lines for a sale with no code and nothing a rule names', () => {
    const out = provider.rows(hugosSale({ code: null, what: { table: 'app_lp_bundles', row: '2' } }));
    expect(lines(out.rows).map((values) => values['kind'])).toEqual(['sale', 'vat', 'fee']);
  });

  it('keeps a one-line call’s refs as they were (1.0.49): the source and the kind, no line key', () => {
    expect(lines(provider.rows(hugosSale()).rows).map((values) => values['ref'])).toEqual([
      'app_lp_payments:41:sale',
      'app_lp_payments:41:vat',
      'app_lp_payments:41:fee',
      'app_lp_payments:41:share:11',
      'app_lp_payments:41:referral',
    ]);
  });

  it('gives back both sales of a two-line call on a refund of its source, in proportion', () => {
    const written = lines(provider.rows(memberMonthClose()).rows).map((values, n) => ({ id: 201 + n, ...values }) as Record<string, PostingScalar | null>);
    expect(new Set(written.map((values) => values['ref'])).size).toBe(written.length);
    const event = moneyEvent('refund', '9.50', '2026-10-02');
    const out = provider.rows({ ...event, lines: [{ ...event.lines[0]!, inputs: { ...event.lines[0]!.inputs, payment: { table: 'app_lp_member_months', row: '5' } } }], reads: { made: written, payees: [KOFI] } });
    expect(lines(out.rows).map((values) => [values['payee_id'], values['kind'], values['amount']])).toEqual([
      [null, 'refund', '-6.34'],
      [null, 'vat', '1.19'],
      [1, 'refused', '-2.58'],
      [null, 'refund', '-3.17'],
      [null, 'vat', '0.59'],
    ]);
  });

  it('gives back no more than was taken', () => {
    const out = provider.rows(moneyEvent('refund', '100.00', '2026-10-02'));
    expect(lines(out.rows)[0]).toMatchObject({ amount: '-72.57' });
  });

  it('writes nothing for a money event about a payment that wrote no lines', () => {
    const input = moneyEvent('refund', '10.00', '2026-10-02');
    expect(provider.rows({ ...input, reads: { made: [], payees: [] } }).rows).toEqual([]);
  });

  it('tells whoever saved it and the owner when a share names no payee: a flag with the code, no money', () => {
    const out = provider.rows(memberShare('NOBODY', '1.00'));
    expect(out.notes).toEqual([{ line: '', note: 'not-linked', item: 'NOBODY' }]);
    expect(lines(out.rows)).toEqual([expect.objectContaining({ payee_id: null, kind: 'flag', basis: '1.00', amount: '0.00', why: 'no payee: NOBODY' })]);
  });

  it('flags every round of a row that posts again with the wrong code, each under a ref of its own', () => {
    const input = memberShare('NOBODY', '1.00');
    const again = { ...input, lines: [{ ...input.lines[0]!, round: 3 }] };
    expect(lines(provider.rows(input).rows)[0]!['ref']).not.toBe(lines(provider.rows(again).rows)[0]!['ref']);
  });

  it('writes a sale whole when nobody has its referrer’s code, and flags the code', () => {
    const sold = hugosSale({ code: 'GONE-1' });
    const out = provider.rows({ ...sold, reads: { ...sold.reads, referrer: [] } });
    expect(lines(out.rows).map((values) => [values['kind'], values['payee_id'], values['amount']])).toEqual([
      ['sale', null, '72.57'],
      ['vat', null, '-13.57'],
      ['fee', null, '-1.50'],
      ['share', 1, '28.75'],
      ['flag', null, '0.00'],
    ]);
    expect(lines(out.rows)[4]).toMatchObject({ why: 'no payee: GONE-1', basis: '59.00' });
    expect(out.notes).toEqual([{ line: '', note: 'not-linked', item: 'GONE-1' }]);
  });

  it('writes yen whole and dinars to three places', () => {
    const yen = provider.rows(hugosSale({ currency: 'JPY', amount: '7257', vat: '1357', fee: '150' }));
    expect(lines(yen.rows).map((values) => values['amount'])).toEqual(['7257', '-1357', '-150', '2875', '1180']);
    const dinar = provider.rows(hugosSale({ currency: 'KWD', amount: '7.257', vat: '1.357', fee: '0.150' }));
    expect(lines(dinar.rows).map((values) => values['amount'])).toEqual(['7.257', '-1.357', '-0.150', '2.875', '1.180']);
  });

  it('counts days on the calendar, across months, years and a leap day', () => {
    expect(plusDays('2026-09-18', 30)).toBe('2026-10-18');
    expect(plusDays('2026-12-20', 14)).toBe('2027-01-03');
    expect(plusDays('2028-02-15', 14)).toBe('2028-02-29');
    expect(plusDays('2026-10-13', 0)).toBe('2026-10-13');
  });
});
