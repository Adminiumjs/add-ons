/**
 * WHAT A GIFT CARD IS WORTH AND WHAT THE BOOKS OWE ON IT.
 *
 * A till sells cards, tops them up and is paid with them, and its days go to
 * Adminium's demo books. Offers tells the same books what it does to a card
 * itself: sold on its own page, put right, closed. Then the cards are closed,
 * and only after that the till takes back what it did: a ticket, a top-up, a
 * refund that did not go through. Adminium holds what is left on all cards
 * against what the books owe on them, and after every night the two agree.
 *
 * Once as it is installed today, and once with every row of the first two days
 * written by the release before (`OFFERS_BEFORE`, its folder, built).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ENGINES, ok, openWorld, PACKAGE, REPO, until, type Row, type World } from './harness.ts';
import { pack, packAddOn } from './pack.ts';

const BEFORE = process.env['OFFERS_BEFORE'] ?? '';
const pk = { ref: 'id', type: 'int', role: 'pk' };
const money = (ref: string): Row => ({ ref, type: 'decimal', scale: 2, default: 0 });
const moment = (ref: string): Row => ({ ref, type: 'timestamptz', nullable: true });
const text = (ref: string, maxLength = 40): Row => ({ ref, type: 'text', maxLength, nullable: true });
const card = { ref: 'card_id', type: 'int', nullable: true, rules: { addOnLink: { addOn: 'offers', table: 'gift_cards' } } };
const method = { ref: 'method', type: 'enum', enum: ['cash', 'card', 'gift_card', 'online'], default: 'cash' };
const into = (action: string): Row => ({ addOn: 'offers', ledger: 'value', action });

/** A till as the books know one: what it sold, what was paid, and what of it went back. */
const till = () => {
  const manifest = {
    kind: 'app',
    manifestVersion: 1,
    key: 'counter',
    name: 'Counter',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.counter.desc', fallback: 'A till that sells gift cards.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: '0.4.22', engines: ['postgres', 'mysql', 'sqlite'] },
    pages: [{ ref: 'counter-orders', template: 'page-crud', title: { key: 'mft.counter.orders', fallback: 'Orders' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'orders' } }],
    frontends: [{ side: 'staff', kind: 'spa' }],
    addOns: { suggests: [{ key: 'offers', range: '>=1.0.0', reason: { 'en-US': 'Gift cards.' } }], features: [{ id: 'offers', label: { 'en-US': 'Offers' }, requires: ['offers'] }] },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'orders', keyField: 'number', columns: [pk, text('number'), { ref: 'status', type: 'enum', enum: ['open', 'paid', 'undone'], default: 'open' }, ...['total', 'net', 'tax', 'cards_sold', 'paid', 'due'].map(money), { ref: 'rate', type: 'decimal', scale: 3, default: 0 }, moment('closed_at')] },
        {
          ref: 'card_lines',
          postings: [{ id: 'load', into: into('issue'), via: 'order_id', post: { on: { column: 'status', in: ['paid'] } }, reverse: { on: { column: 'status', in: ['undone'] } }, map: { card: 'card_id', amount: 'worth' } }],
          columns: [pk, { ref: 'order_id', type: 'fk', references: 'orders' }, card, money('worth')],
        },
        {
          ref: 'order_payments',
          postings: [{ id: 'card', into: into('spend'), via: 'order_id', only: { column: 'card_id', set: true }, post: { on: { create: true } }, map: { card: 'card_id', due: { parent: 'total' }, amount: 'amount', balance_after: 'balance_after' } }],
          columns: [pk, { ref: 'order_id', type: 'fk', references: 'orders', nullable: true }, method, money('amount'), card, { ...money('balance_after'), default: undefined, nullable: true }, { ...text('payment_ref', 64), unique: true }, text('provider'), moment('paid_at')],
        },
        {
          ref: 'order_refunds',
          postings: [{ id: 'card-back', into: into('refund'), only: { column: 'method', eq: 'gift_card' }, post: { on: { create: true } }, reverse: { on: { column: 'state', in: ['called-off'] } }, map: { amount: 'amount', against_table: { value: 'counter:order_payments' }, against_row: 'payment_id' } }],
          columns: [pk, { ref: 'payment_id', type: 'fk', references: 'order_payments' }, method, money('amount'), text('refund_ref', 64), { ref: 'refund_state', type: 'enum', enum: ['asked', 'pending', 'done', 'not-sent'], nullable: true }, { ref: 'state', type: 'enum', enum: ['stands', 'called-off'], default: 'stands' }, moment('made_at')],
        },
      ],
    },
    payments: {
      payables: [
        {
          table: 'orders',
          label: 'number',
          amount: { column: 'total' },
          due: { column: 'due' },
          currency: { connection: true },
          payments: { kind: 'table', table: 'order_payments', link: 'order_id', amount: 'amount', paidAt: 'paid_at', method: { column: 'method', values: { '*': 'online' } }, reference: 'payment_ref', provider: 'provider' },
          refunds: { model: 'rows', table: 'order_refunds', payment: 'payment_id', amount: 'amount', when: [{ column: 'method', eq: 'online' }], providerRef: 'refund_ref', state: 'refund_state' },
          receipt: 'engine',
        },
      ],
    },
    books: {
      takings: [
        {
          id: 'orders',
          table: 'orders',
          number: 'number',
          sold: { when: { column: 'status', in: ['paid', 'undone'] }, at: 'closed_at' },
          none: ['open'],
          total: 'total',
          parts: [{ as: 'sales', net: 'net', tax: 'tax', rate: 'rate' }, { as: 'cards', amount: 'cards_sold' }],
          paid: { column: 'paid', refunds: 'left-in' },
          refunds: { at: 'made_at', way: 'method' },
        },
      ],
    },
  };
  return pack('counter', '1.0.0', { 'package.json': JSON.stringify({ name: '@adminiumjs/app-counter', version: '1.0.0' }), 'manifest.json': JSON.stringify(manifest), 'staff/index.html': '<!doctype html><html><body></body></html>' });
};

interface Proof {
  equal: boolean;
  apps: { app: string; equal: boolean; waiting: { why: string }[]; differ: { connectionId: string; tableName: string; rowKey: string; why: string; seen: string }[]; cards: { left: number; differs: number; say: string; apps: { app: string; cards: number; booked: number; differs: number }[] } | null }[];
}
const DAYS = ['2027-06-01', '2027-06-02', '2027-06-03'] as const;
const SPAN = { from: DAYS[0], to: '2027-06-30' };

const RELEASED = BEFORE !== '' && existsSync(join(BEFORE, 'package.json')) ? (JSON.parse(readFileSync(join(BEFORE, 'package.json'), 'utf8')) as { version: string }).version : null;
const WORLDS = ENGINES.flatMap((engine) => [{ engine, how: 'as it is installed', old: false }, ...(RELEASED === null ? [] : [{ engine, how: `with rows of ${RELEASED}`, old: true }])]);

describe.skipIf(REPO === '').each(WORLDS)('gift cards and the books on $engine, $how', ({ engine, old }) => {
  let w: World;
  let books = '';
  let orders = 0;
  /** Of Offers' own rows, what the release before wrote without a word for the books: a person enters that. */
  let silent = 0;
  const made: Record<string, Row> = {};
  const at = (day: string, time: string): string => `${day}T${time}:00.000Z`;

  const holds = async (id: unknown): Promise<number> => Number((await w.row('offers_gift_cards', id))['balance']);
  const newCard = (): Promise<Row> => w.make('offers_gift_cards', { kind: 'card' });
  /** A ticket that puts so much on a card, paid in cash. */
  const loads = async (name: string, on: Row, worth: string, day: string): Promise<void> => {
    const order = await w.make('counter_orders', { number: `T-${String((orders += 1))}`, total: worth, cards_sold: worth, paid: worth }, { card_lines: [{ card_id: on['id'], worth }] });
    made[name] = order;
    made[`${name}-paid`] = await w.make('counter_order_payments', { order_id: order['id'], method: 'cash', amount: worth, paid_at: at(day, '10:00') });
    await w.set('counter_orders', order['id'], { status: 'paid', closed_at: at(day, '10:00') });
  };
  /** Goods for so much, paid with the card. */
  const spends = async (name: string, from: Row, sum: { net: string; tax: string; total: string }, day: string): Promise<void> => {
    const order = await w.make('counter_orders', { number: `T-${String((orders += 1))}`, rate: '20', paid: sum.total, ...sum });
    made[name] = await w.make('counter_order_payments', { order_id: order['id'], method: 'gift_card', card_id: from['id'], paid_at: at(day, '11:00') });
    expect(Number(made[name]!['amount'])).toBe(Number(sum.total));
    await w.set('counter_orders', order['id'], { status: 'paid', closed_at: at(day, '11:00') });
  };

  const state = async (): Promise<{ id: string; questions: { question: string; about: string | null; needed: string | null }[]; rules: { rule: string; gear: string; words: { app?: string } }[] }> => ok(await w.root.send<{ company: never }>('GET', '/api/v1/books')).company;
  const proof = async (): Promise<Proof> => ok(await w.root.send<Proof>('GET', `${books}/proof?from=${SPAN.from}&to=${SPAN.to}`));
  const ofOffers = async (): Promise<Proof['apps'][number]> => (await proof()).apps.find((one) => one.app.startsWith('Offers'))!;
  const match = async (): Promise<void> => {
    const { lines } = ok(await w.root.send<{ lines: { line: string; group: string; taxed: boolean; rateBp: number | null }[] }>('GET', `${books}/lines`));
    const { taxCodes } = ok(await w.root.send<{ taxCodes: { id: string; rateBp: number | null }[] }>('GET', `${books}/lists`));
    const codeOf = (rate: number | null): string | null => taxCodes.find((one) => one.rateBp === rate)?.id ?? null;
    ok(await w.root.send('PUT', `${books}/lines`, { lines: lines.filter((one) => !one.taxed || codeOf(one.rateBp) !== null).map((one) => ({ line: one.line, account: one.group === 'money' || one.group === 'debts' ? 'acc-cash' : 'acc-sales', taxCode: one.taxed ? codeOf(one.rateBp) : null })) }));
  };
  /** Every switch the books have by now is on, and each question it asks has its answer. */
  const turnOn = async (): Promise<void> => {
    await match();
    const now = await state();
    for (const one of now.questions) if (one.needed !== null) ok(await w.root.send('PUT', `${books}/answers/${encodeURIComponent(one.question)}`, { answer: one.needed, about: one.about }));
    for (const one of now.rules) if (one.rule.startsWith('days:') || one.rule === 'corrections') ok(await w.root.send('PUT', `${books}/switches/${encodeURIComponent(one.rule)}`, { gear: 'self', ...(one.rule === 'corrections' ? {} : { sinceDay: SPAN.from }) }));
  };
  const connect = async (): Promise<void> => {
    const { apps } = ok(await w.root.send<{ apps: { key: string; id?: string; installId?: string }[] }>('GET', '/api/v1/apps'));
    const install = apps.find((one) => one.key === 'counter')!;
    const { accountId } = ok(await w.root.send<{ accountId: string }>('POST', '/api/v1/books/demo', { install: install.installId ?? install.id, company: 'acme', name: 'Acme Ltd' }));
    books = `/api/v1/books/company/${ok(await w.root.send<{ id: string }>('POST', '/api/v1/books/company', { accountId, company: 'acme', name: 'Acme Ltd', startDay: SPAN.from })).id}`;
    await turnOn();
  };
  /** The day is over, and the books are looked after until they hold it. */
  const nightAfter = async (day: string, good: () => Promise<boolean>): Promise<void> => {
    await w.clock(Date.parse(at(day, '03:50')) + 86_400_000);
    await until(async () => {
      await turnOn();
      if (await good()) return true;
      await new Promise((resolve) => setTimeout(resolve, 1500));
      return undefined;
    }, `the night after ${day}`, 120_000).catch(async (error: unknown) => {
      const lists = await Promise.all(['needs-you', 'waiting', 'sent'].map(async (list) => `${list}: ${JSON.stringify((await w.root.send('GET', `${books}/entries?list=${list}&limit=100`)).body).slice(0, 2500)}`));
      throw new Error(`${String(error)}\n${JSON.stringify(await proof()).slice(0, 4000)}\n${lists.join('\n')}`);
    });
  };
  const agrees = async (): Promise<boolean> => (await proof()).equal;

  beforeAll(async () => {
    w = await openWorld({ engine, file: old ? 18 : 17, now: Date.parse(at(DAYS[0], '08:00')), app: till(), ...(old ? { addOn: packAddOn(BEFORE) } : {}) });
    await connect();
  });
  afterAll(async () => {
    const failed = await w?.why();
    await w?.close();
    expect(failed).toBe('[]');
  });

  it('a day of cards sold, topped up, paid with and given back', async () => {
    for (const name of ['whole', 'part', 'back', 'kept', 'topped']) made[name] = await newCard();
    await loads('sale-whole', made['whole']!, '50.00', DAYS[0]);
    await loads('sale-part', made['part']!, '50.00', DAYS[0]);
    await loads('sale-back', made['back']!, '50.00', DAYS[0]);
    await loads('sale-kept', made['kept']!, '50.00', DAYS[0]);
    await loads('sale-topped', made['topped']!, '20.00', DAYS[0]);
    await loads('top-topped', made['topped']!, '30.00', DAYS[0]);
    await spends('spent-part', made['part']!, { net: '12.50', tax: '2.50', total: '15.00' }, DAYS[0]);
    await spends('spent-back', made['back']!, { net: '25.00', tax: '5.00', total: '30.00' }, DAYS[0]);
    made['given'] = await w.make('counter_order_refunds', { payment_id: made['spent-back']!['id'], method: 'gift_card', amount: '12.00', made_at: at(DAYS[0], '12:00') });
    // And one on Offers' own page.
    made['own'] = await newCard();
    await w.make('offers_card_actions', { card_id: made['own']!['id'], action: 'issue', amount: '40.00', reason: 'Sold at the desk', paid_by: 'cash' });
    expect(await Promise.all(['whole', 'part', 'back', 'kept', 'topped', 'own'].map((name) => holds(made[name]!['id'])))).toEqual([50, 35, 32, 50, 50, 40]);
    if (old) await w.clock(Date.parse(at(DAYS[0], '03:50')) + 86_400_000);
    else await nightAfter(DAYS[0], async () => (await ofOffers()).cards?.left === 25_700 && (await agrees()));
  }, 300_000);

  it('the next day four of them are cancelled or run out: what was on them is owed to nobody', async () => {
    for (const name of ['whole', 'back', 'topped']) await w.set('offers_gift_cards', made[name]!['id'], { status: 'void', void_reason: 'Lost' });
    await w.set('offers_gift_cards', made['part']!['id'], { status: 'expired' });
    if (old) {
      // The books hear of all of it only now: the release before did not know them.
      await w.update(packAddOn(PACKAGE, '1.0.99'));
      expect((await state()).rules.some((one) => one.words.app?.startsWith('Offers'))).toBe(true);
    }
    await nightAfter(DAYS[1], async () => (await ofOffers()).cards?.left === 9000 && ((await agrees()) || (await ofOffers()).differ.some((one) => one.why === 'no-way')));
    // Rows older than the word say nothing of how they came about: each is named, and a person who entered it by hand says so.
    const { differ } = await ofOffers();
    const wordless = (await w.rows('offers_card_ledger')).filter((row) => row['books_way'] === null && String(row['source_table']).startsWith('offers:'));
    silent = wordless.reduce((total, row) => total + Math.round(Number(row['taken']) * 100), 0);
    expect(differ.filter((one) => one.why === 'no-way').map((one) => one.rowKey).sort()).toEqual(wordless.map((row) => String(row['id'])).sort());
    if (wordless.length > 0) ok(await w.root.send('POST', `${books}/seen`, { span: SPAN, rows: differ.filter((one) => one.why === 'no-way').map(({ connectionId, tableName, rowKey, seen }) => ({ connectionId, tableName, rowKey, seen })) }));
    expect(await ofOffers()).toMatchObject({ equal: true, differ: [], cards: { left: 9000, differs: 0 } });
  }, 300_000);

  it('and after that the till takes back what it did: the money leaves the books once', async () => {
    const gives = (paid: string, amount: string): Promise<Row> => w.make('counter_order_refunds', { payment_id: made[paid]!['id'], method: 'cash', amount, made_at: at(DAYS[2], '10:00') });
    // A ticket undone and its fifty given back; a top-up of thirty; and of a card partly spent, the thirty-five nobody had used.
    for (const [sale, amount] of [['sale-whole', '50.00'], ['top-topped', '30.00'], ['sale-part', '35.00']] as const) {
      await gives(`${sale}-paid`, amount);
      await w.set('counter_orders', made[sale]!['id'], { status: 'undone' });
    }
    // The twelve given back to a card are taken again.
    for (const values of [{ state: 'called-off' }, { amount: '0.00' }]) await w.set('counter_order_refunds', made['given']!['id'], values);
    expect(await Promise.all(['whole', 'part', 'back', 'kept', 'topped', 'own'].map((name) => holds(made[name]!['id'])))).toEqual([0, 0, 0, 50, 0, 40]);
    // The payment that got its twelve back is put right with the day after.
    await nightAfter(DAYS[2], async () => (await ofOffers()).cards?.differs === 0);
    // What is changed after its day was sent goes with the next one, or with the one after where that was sent before it was seen.
    await nightAfter('2027-06-04', async () => (await agrees()) || (await proof()).apps.every((one) => one.differ.length === 0 && one.waiting.every((row) => row.why === 'next-day')));
    await nightAfter('2027-06-05', agrees);
    const now = await ofOffers();
    expect(now).toMatchObject({ equal: true, differ: [], cards: { left: 9000, differs: 0, say: 'The gift cards agree: the books owe as much on them as is left.' } });
    // Each has booked what it did, and nothing of the other's.
    expect(now.cards!.apps.map((one) => [one.app, one.cards, one.booked, one.differs])).toEqual([['Counter', 9000, 9000, 0], ['Offers & gift cards', 0, silent, 0]]);
  }, 300_000);

  it('a till whose days are entered by hand leaves what this add-on said of its cards right', async () => {
    const { rules } = await state();
    ok(await w.root.send('PUT', `${books}/switches/${encodeURIComponent(rules.find((one) => one.words.app === 'Counter')!.rule)}`, { gear: 'off' }));
    expect(await ofOffers()).toMatchObject({ differ: [], cards: { differs: 0 } });
  }, 60_000);
});
