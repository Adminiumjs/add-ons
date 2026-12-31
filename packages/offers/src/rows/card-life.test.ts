/** Random lives of a gift card, against the row rules alone. `CARD_LIVES` leads more of them, `CARD_SEED` others. */
import { describe, expect, it } from 'vitest';

import type { PostingInput, PostingOutput } from '@adminium/add-on-contracts';

import { call, line } from '../cases/rows.cases.ts';
import { dice, liveOn, type CardWorld } from '../testing/card-life.ts';
import { rows } from './index.ts';

type Scalar = string | number | boolean | null;
type Row = Record<string, Scalar>;
const [LIVES, SEED] = [Number(process.env['CARD_LIVES'] ?? 4000), Number(process.env['CARD_SEED'] ?? 1)];
const money = (cents: number): string => (cents / 100).toFixed(2);
const cents = (text: unknown): number => Math.round(Number(text) * 100);
const [SALES, PAID, BACK, GIVEN] = ['shop:gift_lines', 'shop:payments', 'shop:gift_refunds', 'shop:refunds'];

/** A card just sold for 50.00, and what Adminium does with the answers: writes the rows, reads them again for the next call. */
function cardWorld(): CardWorld<Row[], { sale: string; amount: number; rows: Row[] }> {
  const ledger: Row[] = [];
  const card: Row = { id: 31, kind: 'card', status: 'inactive', balance: '0.00', expires_on: null, remind_on: null, send_on: null, notify: null, recipient_email: 'mira@daybreak.example', void_reason: null, refunded_out: false, mail_round: null };
  let acts = 0;
  const asked = (action: string, phase: PostingInput['phase'], lines: PostingInput['lines'], reads: Record<string, Row[]>, mine: Row[] = []): { mine: Row[]; out: PostingOutput } => {
    const out = rows(call({ action, phase, lines, reads: { card: [{ ...card }], ...reads }, written: mine.length === 0 ? {} : { card_ledger: mine } }));
    const wrote: Row[] = [];
    if ((out.refusals ?? []).length > 0) return { mine: wrote, out };
    for (const row of out.rows) {
      if (row.op === 'insert') {
        const added: Row = { id: ledger.length + 1, against_id: null, ...(row.values as Row) };
        ledger.push(added);
        wrote.push(added);
        card['balance'] = money(cents(card['balance']) - cents(added['taken']));
        if (cents(added['balance_after']) !== cents(card['balance'])) throw new Error('a row says another balance than the card has');
      } else Object.assign(card, row.set);
    }
    return { mine: wrote, out };
  };
  const against = (ids: Row[]): Row[] => ledger.filter((row) => ids.some((one) => one['id'] === row['against_id']));
  const next = (kind: string): string => `${kind}${String((acts += 1))}`;
  const load = (key: string, amount: number): boolean => asked('issue', 'post', [line(key, { card: 31, amount: money(amount) }, SALES)], { made: [], mine: [], given: [] }).mine.length > 0;
  const soldBy = (key: string, kinds: string[]): Record<string, Row[]> => {
    const sold = ledger.filter((row) => row['source_table'] === SALES && row['source_row'] === key && kinds.includes(String(row['kind'])));
    return { sold, given: against(sold), history: [...ledger] };
  };
  const both = ['issue', 'top_up'];
  const refundLine = (sale: string, amount: number, key: string) => [line(key, { sale: { table: SALES, row: sale }, amount: money(amount) }, BACK)];
  const close = (status: 'void' | 'expired'): Promise<void> => {
    card['status'] = status;
    asked(status === 'void' ? 'void' : 'expire', 'post', [line('31', { card: { table: 'offers:gift_cards', row: '31' } }, 'offers:gift_cards')], {});
    return Promise.resolve();
  };
  load('first', 5000);
  const of = (which: (row: Row) => boolean): number => ledger.filter(which).reduce((total, row) => total + cents(row['taken']), 0);
  const closings = (): Row[] => ledger.filter((row) => ['void', 'expire', 'write_off'].includes(String(row['kind'])));
  const from = new Map<Row[], { paid: Row[]; amount: number; key: string }>();
  const backLine = (paid: Row[], amount: number, key: string) => line(key, { against_table: PAID, against_row: String(paid[0]!['source_row']), amount: money(amount) }, GIVEN);
  return {
    topUp: (amount) => Promise.resolve(load('second', amount)),
    bonus: (amount) => Promise.resolve(asked('card-action', 'post', [line(next('a'), { card: 31, action: 'top_up', amount: money(amount), reason: 'Sorry', paid_by: null }, 'offers:card_actions')], {}).mine.length > 0),
    pay: (amount) => {
      const { mine } = asked('spend', 'post', [line(next('p'), { card: 31, due: money(amount), ask: money(amount) }, PAID)], { mine: [], given: [] });
      return Promise.resolve(mine.length === 0 ? null : mine);
    },
    callOff: (mine) => {
      asked('spend', 'reverse', [line(String(mine[0]!['source_row']), { card: 31 }, PAID)], { mine, given: against(mine) }, mine);
      return Promise.resolve();
    },
    giveBack: (paid, amount) => {
      const key = next('g');
      const { mine } = asked('refund', 'post', [backLine(paid, amount, key)], { spend: paid, given: against(paid), closings: closings() });
      if (mine.length === 0) throw new Error('money given back was refused');
      from.set(mine, { paid, amount, key });
      return Promise.resolve(mine);
    },
    takeAgain: (mine) => {
      const { paid, amount, key } = from.get(mine)!;
      asked('refund', 'reverse', [backLine(paid, amount, key)], { spend: paid, given: against(paid), closings: closings() }, mine);
      return Promise.resolve();
    },
    undoTopUp: () => {
      const mine = ledger.filter((row) => row['source_row'] === 'second' && row['kind'] === 'top_up');
      asked('issue', 'reverse', [line('second', { card: 31, amount: '25.00' }, SALES)], { made: [], mine, given: against(mine), closings: closings() }, mine);
      return Promise.resolve();
    },
    refund: (sale, amount) => {
      const { mine, out } = asked('recall', 'post', refundLine(sale, amount, next('r')), soldBy(sale, both));
      const no = out.refusals?.[0];
      return Promise.resolve(no === undefined ? { ref: { sale, amount, rows: mine } } : { left: cents(no.left) });
    },
    fail: (one) => {
      // Nothing was taken: there is nothing of its round to hand over.
      asked('recall', 'reverse', refundLine(one.sale, one.amount, next('r')), soldBy(one.sale, both), one.rows);
      return Promise.resolve();
    },
    succeed: (one) => {
      const { mine, out } = asked('recall', 'post', refundLine(one.sale, one.amount, next('r')), soldBy(one.sale, both));
      if ((out.refusals ?? []).length > 0) return Promise.resolve(false);
      one.rows = mine;
      return Promise.resolve(true);
    },
    cancelSale: () => {
      const { out } = asked('recall', 'post', [line('first', { sale: { table: SALES, row: 'first' } }, SALES)], soldBy('first', ['issue']));
      return Promise.resolve((out.refusals ?? []).length === 0);
    },
    cancelCard: () => close('void'),
    expire: () => close('expired'),
    look: () => Promise.resolve({ status: String(card['status']), balance: cents(card['balance']), rows: -ledger.reduce((total, row) => total + cents(row['taken']), 0), told: -of((row) => row['books_way'] !== 'app'), apps: -of((row) => row['books_way'] === 'app'), ended: of((row) => row['books_way'] === 'ended'), notify: card['notify'] as string | null }),
  };
}

describe('a card, whatever becomes of it', () => {
  it(`never gives more than was put on it, over ${String(LIVES)} lives`, async () => {
    const met = new Map<string, number>();
    for (let life = 0; life < LIVES; life += 1) {
      const roll = dice(SEED * 1_000_003 + life);
      for (const one of await liveOn(cardWorld(), roll, 4 + roll(16))) {
        const what = one.replace(/-?\d+\.\d\d/g, 'n');
        met.set(what, (met.get(what) ?? 0) + 1);
      }
    }
    // Every turn a life can take was taken, or the rule was asked of less than it says.
    for (const what of ['spent n', 'the payment of n called off', 'n of the first sale refunded', 'n of the second sale refunded', 'refund of n of the first sale refused, n left', 'the refund of n failed', 'the refund of n went through after all', 'the refund of n could not go through: the card no longer has it', 'topped up by a second sale of n', 'n given on top', 'n of a payment given back to it', 'n given back taken again', 'the top-up undone', 'the first sale cancelled', 'the first sale could not be cancelled', 'cancelled by hand', 'run out']) expect(met.get(what) ?? 0, what).toBeGreaterThan(LIVES / 200);
    // Twice in a row: topped up, then spent past what the first sale brought.
    expect(met.get('the top-up undone, n of it was not there') ?? 0).toBeGreaterThan(LIVES / 1000);
  }, 600_000);

});
