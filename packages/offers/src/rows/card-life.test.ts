/** Random lives of a gift card, against the row rules alone. `CARD_LIVES` leads more of them, `CARD_SEED` others. */
import { readFileSync } from 'node:fs';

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

interface Read {
  as: string;
  table: string;
  by: { column: string; from: string | string[] }[];
  where?: { column: string; eq?: Scalar; in?: Scalar[] }[];
}
const VALUE = (JSON.parse(readFileSync(new URL('../../manifest.json', import.meta.url), 'utf8')) as { addOn: { ledgers: { id: string; actions: Record<string, { reads: Read[] }> }[] } }).addOn.ledgers.find((one) => one.id === 'value')!.actions;
/** What Adminium reads for an action, as the manifest asks for it: nothing is handed over that a shop would not hand over. */
function readsFor(action: string, lines: PostingInput['lines'], receipt: string, tables: Readonly<Record<string, Row[]>>): Record<string, Row[]> {
  const out: Record<string, Row[]> = {};
  const valuesOf = (from: string): Scalar[] => {
    const [what, name, part] = from.split('.') as [string, string, string | undefined];
    if (from === 'receipt.id') return [receipt];
    if (what === 'input') return lines.map((one) => (part === undefined ? one.inputs[name] : (one.inputs[name] as Row | null | undefined)?.[part]) as Scalar);
    if (out[what] === undefined) throw new Error(`${action} reads ${from}, which this world does not know`);
    return out[what].map((row) => row[name] ?? null);
  };
  for (const one of VALUE[action]!.reads) {
    const keys = one.by.map(({ column, from }) => ({ column, among: new Set([from].flat().flatMap(valuesOf).filter((value) => value !== null && value !== undefined).map(String)) }));
    out[one.as] = tables[one.table]!.filter((row) => keys.every(({ column, among }) => row[column] !== null && row[column] !== undefined && among.has(String(row[column]))) && (one.where ?? []).every((must) => (must.in ?? [must.eq]).includes(row[must.column] as never)));
  }
  return out;
}

/** A card just sold for 50.00, and what Adminium does with the answers: writes the rows, reads them again for the next call. */
function cardWorld(): CardWorld<Row[], { sale: string; amount: number; rows: Row[] }> & { ledger: Row[]; staffTold(): boolean } {
  const ledger: Row[] = [];
  const card: Row = { id: 31, kind: 'card', status: 'inactive', balance: '0.00', expires_on: null, remind_on: null, send_on: null, notify: null, recipient_email: 'mira@daybreak.example', void_reason: null, refunded_out: false, mail_round: null };
  let acts = 0;
  let cancel: Row[] = [];
  /** Whether the last answer told staff to look. */
  let toCheck = false;
  const asked = (action: string, phase: PostingInput['phase'], lines: PostingInput['lines'], mine: Row[] = []): { mine: Row[]; out: PostingOutput } => {
    const receipt = `${action} ${lines[0]!.lineTable} ${lines[0]!.line}`;
    const out = rows(call({ action, phase, lines, reads: readsFor(action, lines, receipt, { card_ledger: ledger, gift_cards: [{ ...card }] }), written: mine.length === 0 ? {} : { card_ledger: mine } }));
    toCheck = (out.notes ?? []).some((one) => one.note === 'to-check');
    const wrote: Row[] = [];
    if ((out.refusals ?? []).length > 0) return { mine: wrote, out };
    for (const row of out.rows) {
      if (row.op === 'insert') {
        const added: Row = { id: ledger.length + 1, receipt_id: receipt, against_id: null, ...(row.values as Row) };
        ledger.push(added);
        wrote.push(added);
        card['balance'] = money(cents(card['balance']) - cents(added['taken']));
        if (cents(added['balance_after']) !== cents(card['balance'])) throw new Error('a row says another balance than the card has');
      } else Object.assign(card, row.set);
    }
    return { mine: wrote, out };
  };
  const next = (kind: string): string => `${kind}${String((acts += 1))}`;
  const load = (key: string, amount: number): boolean => asked('issue', 'post', [line(key, { card: 31, amount: money(amount) }, SALES)]).mine.length > 0;
  const refundLine = (sale: string, amount: number, key: string) => [line(key, { sale: { table: SALES, row: sale }, amount: money(amount) }, BACK)];
  const close = (status: 'void' | 'expired'): Promise<void> => {
    card['status'] = status;
    asked(status === 'void' ? 'void' : 'expire', 'post', [line('31', { card: { table: 'offers:gift_cards', row: '31' } }, 'offers:gift_cards')]);
    return Promise.resolve();
  };
  load('first', 5000);
  const of = (which: (row: Row) => boolean): number => ledger.filter(which).reduce((total, row) => total + cents(row['taken']), 0);
  const from = new Map<Row[], { paid: Row[]; amount: number; key: string }>();
  const backLine = (paid: Row[], amount: number, key: string) => line(key, { against_table: PAID, against_row: String(paid[0]!['source_row']), amount: money(amount) }, GIVEN);
  return {
    ledger,
    staffTold: () => toCheck,
    topUp: (amount) => Promise.resolve(load('second', amount)),
    bonus: (amount) => Promise.resolve(asked('card-action', 'post', [line(next('a'), { card: 31, action: 'top_up', amount: money(amount), reason: 'Sorry', paid_by: null }, 'offers:card_actions')]).mine.length > 0),
    pay: (amount) => {
      const { mine } = asked('spend', 'post', [line(next('p'), { card: 31, due: money(amount), ask: money(amount) }, PAID)]);
      return Promise.resolve(mine.length === 0 ? null : mine);
    },
    callOff: (mine) => {
      asked('spend', 'reverse', [line(String(mine[0]!['source_row']), { card: 31 }, PAID)], mine);
      return Promise.resolve();
    },
    giveBack: (paid, amount) => {
      const key = next('g');
      const { mine } = asked('refund', 'post', [backLine(paid, amount, key)]);
      if (mine.length === 0) throw new Error('money given back was refused');
      from.set(mine, { paid, amount, key });
      return Promise.resolve(mine);
    },
    takeAgain: (mine) => {
      const { paid, amount, key } = from.get(mine)!;
      asked('refund', 'reverse', [backLine(paid, amount, key)], mine);
      return Promise.resolve();
    },
    undoTopUp: () => {
      const mine = ledger.filter((row) => row['source_row'] === 'second' && row['kind'] === 'top_up');
      asked('issue', 'reverse', [line('second', { card: 31, amount: '25.00' }, SALES)], mine);
      return Promise.resolve();
    },
    refund: (sale, amount) => {
      const { mine, out } = asked('recall', 'post', refundLine(sale, amount, next('r')));
      const no = out.refusals?.[0];
      return Promise.resolve(no === undefined ? { ref: { sale, amount, rows: mine } } : { left: cents(no.left) });
    },
    fail: (one) => {
      // Nothing was taken: there is nothing of its round to hand over.
      asked('recall', 'reverse', refundLine(one.sale, one.amount, next('r')), one.rows);
      return Promise.resolve();
    },
    succeed: (one) => {
      const { mine, out } = asked('recall', 'post', refundLine(one.sale, one.amount, next('r')));
      if ((out.refusals ?? []).length > 0) return Promise.resolve(false);
      one.rows = mine;
      return Promise.resolve(true);
    },
    cancelSale: () => {
      const { mine, out } = asked('recall', 'post', [line('first', { sale: { table: SALES, row: 'first' } }, SALES)]);
      cancel = mine;
      return Promise.resolve((out.refusals ?? []).length === 0);
    },
    uncancelSale: () => {
      asked('recall', 'reverse', [line('first', { sale: { table: SALES, row: 'first' } }, SALES)], cancel);
      return Promise.resolve();
    },
    cancelCard: () => close('void'),
    expire: () => close('expired'),
    look: () => Promise.resolve({ status: String(card['status']), balance: cents(card['balance']), rows: -ledger.reduce((total, row) => total + cents(row['taken']), 0), told: -of((row) => row['books_way'] !== 'app'), apps: -of((row) => row['books_way'] === 'app'), ended: of((row) => row['books_way'] === 'ended'), notify: card['notify'] as string | null }),
  };
}

/** The rows after the first so many, short: kind, what was taken, whose it is in the books. */
const told = (ledger: readonly Row[], since: number): string[] => ledger.slice(since).map((row) => `${String(row['kind'])} ${String(row['taken'])} ${String(row['books_way'])}`);

describe('the cancel of a whole sale taken back', () => {
  /** Fifty by the sale, twenty by a ticket, and the sale cancelled as a whole. */
  const cancelled = async () => {
    const world = cardWorld();
    await world.topUp(2000);
    expect(await world.cancelSale()).toBe(true);
    expect(told(world.ledger, 2)).toEqual(['void 50.00 app', 'void 20.00 ended']);
    // What was not the sale's is this add-on's own row, whoever asked for it.
    expect(world.ledger[3]).toMatchObject({ source_table: 'offers:gift_cards', source_row: '31' });
    return world;
  };
  const stands = async (world: ReturnType<typeof cardWorld>): Promise<[string, number]> => [(await world.look()).status, (await world.look()).balance];

  it('gives the card what still stands written off, and not what a ticket undone in between took of it', async () => {
    const world = await cancelled();
    await world.undoTopUp();
    expect(told(world.ledger, 4)).toEqual(['write_off -20.00 ended', 'adjust 20.00 app']);
    expect(world.staffTold()).toBe(false);
    await world.uncancelSale();
    expect(await stands(world)).toEqual(['active', 5000]);
  });

  it('leaves no write-off behind for a ticket undone later: what was spent is missing, and staff are told', async () => {
    const world = await cancelled();
    await world.uncancelSale();
    expect(await stands(world)).toEqual(['active', 7000]);
    await world.pay(6000);
    await world.undoTopUp();
    expect(await stands(world)).toEqual(['active', 0]);
    expect(told(world.ledger, 7)).toEqual(['adjust 10.00 app']);
    expect(world.staffTold()).toBe(true);
  });

  it('is not written off again by a refund of that ticket which fails after it', async () => {
    for (const amount of [1283, 2000]) {
      const world = await cancelled();
      const { ref } = await world.refund('second', amount);
      await world.uncancelSale();
      expect(await stands(world)).toEqual(['active', 7000 - amount]);
      await world.fail(ref!);
      expect(await stands(world)).toEqual(['active', 7000]);
    }
  });

  it('brings back what a failed refund had left with the sale', async () => {
    const world = cardWorld();
    const { ref } = await world.refund('first', 1000);
    await world.cancelSale();
    await world.fail(ref!);
    expect(await stands(world)).toEqual(['void', 0]);
    await world.uncancelSale();
    expect(await stands(world)).toEqual(['active', 5000]);
  });
});

describe('a card closed by hand', () => {
  it('and a part of the ticket spent before: the rest is found, and staff are told of what is missing', async () => {
    const world = cardWorld();
    await world.topUp(2000);
    await world.pay(6000);
    await world.cancelCard();
    await world.undoTopUp();
    expect(told(world.ledger, 4)).toEqual(['write_off -10.00 ended', 'adjust 10.00 app']);
    expect(world.staffTold()).toBe(true);
  });

  it('each of two cards closed: a refund that fails is written under its own line', () => {
    const card = (id: number): Row => ({ id, kind: 'card', status: 'void', balance: '0.00', expires_on: null });
    const row = (id: number, card_id: number, values: Row): Row => ({ id, card_id, value: '5.00', source_table: BACK, books_way: 'app', ...values });
    const history = [1, 2].flatMap((n): Row[] => [
      row(n, n, { kind: 'issue', taken: '-5.00', against_id: null, source_table: SALES, source_row: `s${String(n)}` }),
      row(10 + n, n, { kind: 'void', taken: '5.00', against_id: null, source_table: 'offers:gift_cards', source_row: String(n), books_way: 'ended' }),
    ]);
    const written = [1, 2].flatMap((n): Row[] => [
      row(19 + 2 * n, n, { kind: 'write_off', taken: '-5.00', against_id: 10 + n, source_table: 'offers:gift_cards', source_row: String(n), books_way: 'ended' }),
      row(20 + 2 * n, n, { kind: 'recall', taken: '5.00', against_id: n, source_row: `b${String(n)}` }),
    ]);
    const sold = history.filter((one) => one['kind'] === 'issue');
    const lines = [1, 2].map((n) => line(`b${String(n)}`, { sale: { table: SALES, row: `s${String(n)}` }, amount: '5.00' }, BACK));
    const out = rows(call({ action: 'recall', phase: 'reverse', lines, reads: { sold, card: [card(1), card(2)], given: [], history: [...history, ...written] }, written: { card_ledger: written } }));
    expect(out.rows.map((one) => (one.op === 'insert' ? [one.line, one.values['kind'], one.values['taken'], one.values['card_id']] : []))).toEqual([
      ['b2', 'refund', '-5.00', 2],
      ['b2', 'write_off', '5.00', 2],
      ['b1', 'refund', '-5.00', 1],
      ['b1', 'write_off', '5.00', 1],
    ]);
  });

  it('money of three decimals is found to the last of them', () => {
    const load: Row = { id: 1, card_id: 31, kind: 'top_up', taken: '-5', value: '5', against_id: null, source_table: SALES, source_row: 's1', books_way: 'app' };
    const closing: Row = { id: 3, card_id: 31, kind: 'void', taken: '2.495', value: '2.495', against_id: null, source_table: 'offers:gift_cards', source_row: '31', books_way: 'ended' };
    const out = rows(call({ action: 'issue', phase: 'reverse', lines: [line('s1', { card: 31, amount: '5' }, SALES)], reads: { card: [{ id: 31, kind: 'card', status: 'void', balance: '0' }], made: [], mine: [load], given: [], closings: [closing], reopened: [] }, written: { card_ledger: [load] } }));
    expect(out.rows.map((one) => (one.op === 'insert' ? [one.values['kind'], one.values['taken']] : []))).toEqual([['write_off', '-2.495'], ['adjust', '2.495']]);
    expect(out.notes).toEqual([{ line: 's1', note: 'to-check' }]);
  });
});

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
    for (const what of ['spent n', 'the payment of n called off', 'n of the first sale refunded', 'n of the second sale refunded', 'refund of n of the first sale refused, n left', 'the refund of n failed', 'the refund of n went through after all', 'the refund of n could not go through: the card no longer has it', 'topped up by a second sale of n', 'n given on top', 'n of a payment given back to it', 'n given back taken again', 'the top-up undone', 'the first sale cancelled', 'the first sale could not be cancelled', 'that cancel taken back', 'money given back of a payment called off did not go through', 'cancelled by hand', 'run out']) expect(met.get(what) ?? 0, what).toBeGreaterThan(LIVES / 200);
    // Twice in a row: topped up, then spent past what the first sale brought.
    expect(met.get('the top-up undone, n of it was not there') ?? 0).toBeGreaterThan(LIVES / 1000);
  }, 600_000);

});
