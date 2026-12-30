/**
 * THE BOOKS OF A MADE-UP CAFE, IN MEMORY. The same questions as the server's
 * (`doors.ts`), answered without one: for showing the screens, and for their
 * tests. What a press changes stands there until the page is loaded anew.
 *
 * Every sum here is written down, the way the server would say it. None of it
 * is anybody's: the names, numbers and amounts are made up.
 */
import type { CardsProof, BooksFile, BooksLine, BooksState, Company, Doors, Entry, EntryView, Gear, ListName, Me, Proof, ProvedRow, Question, RightNow, Rule, RowRef, TwoSides, SeenRow, Whole } from '../doors.ts';
import type { BooksKind } from '../service.ts';

/** A refusal as the server sends one: its own sentence, and a reason for the page. */
export type Refuse = (status: number, message: string, reason?: string) => Error;

export interface SampleOptions {
  kind?: BooksKind;
  /** `new`: nothing is connected. `signed-in`: a company is to be chosen. `open`: the books are open. */
  at?: 'new' | 'signed-in' | 'open' | 'handed';
  me?: Partial<Me>;
  /** The day it is. */
  today?: string;
  refuse?: Refuse;
  /** With what a server from 0.4.23 on says as well: an add-on's own gift cards, payments nobody enters, and (from 0.4.25) what changed of a day that was left out. */
  newer?: boolean;
}

const CONNECTION = 'conn-1';
const TABLES: Me['tables'] = [{ connectionId: CONNECTION, table: 'main.orders', slug: 'orders' }, { connectionId: CONNECTION, table: 'main.invoices', slug: 'invoices' }];
const order = (id: number, name: string): RowRef & { label: string } => ({ connectionId: CONNECTION, tableName: 'main.orders', rowKey: String(id), label: name });
const seenOf = (id: string): string => [...id].reduce((out, letter) => `${out}${letter.charCodeAt(0).toString(16)}`, '').padEnd(64, '0').slice(0, 64);
const whole = (rows: readonly ProvedRow[], sums: Whole['sums'] = []): Whole => ({ count: rows.length, sums });

interface Held {
  entry: Entry;
  approvedBy: string | null;
  settledBy: string | null;
  now: RightNow | null;
  sides: EntryView['sides'];
  changed?: EntryView['changed'];
}

export interface Sample extends Doors {
  /** What was asked of it, in order: for a test. */
  asked: { what: string; with: unknown }[];
}

export function sampleBooks({ kind = 'service', at = 'open', me = {}, today = '2027-06-16', refuse = (_status, message) => new Error(message), newer = false }: SampleOptions = {}): Sample {
  const [year, month] = today.split('-') as [string, string, string];
  const day = (of: number): string => `${year}-${month}-${String(of).padStart(2, '0')}`;
  const moment = (of: number, hour = 8): number => new Date(Number(year), Number(month) - 1, of, hour, 10).getTime();
  const service = kind === 'service';
  const asked: Sample['asked'] = [];
  const did = (what: string, wit: unknown): void => void asked.push({ what, with: wit });

  const lines: BooksLine[] = [
    { line: 'till:sales.700', group: 'sales', taxed: true, rateBp: 700, words: { key: 'sales', app: 'Point of Sale' }, account: '8300', taxCode: 't7' },
    { line: 'till:sales.1900', group: 'sales', taxed: true, rateBp: 1900, words: { key: 'sales', app: 'Point of Sale' }, account: '8400', taxCode: 't19' },
    { line: 'tips', group: 'sales', taxed: false, rateBp: null, words: { key: 'tips', app: null }, account: '8950', taxCode: null },
    { line: 'cards', group: 'debts', taxed: false, rateBp: null, words: { key: 'cards', app: null }, account: null, taxCode: null },
    { line: 'open', group: 'debts', taxed: false, rateBp: null, words: { key: 'open', app: null }, account: '1718', taxCode: null },
    { line: 'cash', group: 'money', taxed: false, rateBp: null, words: { key: 'cash', app: null }, account: '1000', taxCode: null },
    { line: 'card', group: 'money', taxed: false, rateBp: null, words: { key: 'card', app: null }, account: '1360', taxCode: null },
    { line: 'online:stripe', group: 'money', taxed: false, rateBp: null, words: { key: 'online', app: null }, account: '1361', taxCode: null },
  ];
  const lists = {
    accounts: [
      ['8300', 'Sales, reduced rate', 'sales'],
      ['8400', 'Sales, full rate', 'sales'],
      ['8950', 'Tips', 'income'],
      ['1718', 'Paid in advance', 'debt'],
      ['1719', 'Gift cards', 'debt'],
      ['1000', 'Cash', 'money'],
      ['1360', 'Card terminal, holding', 'money'],
      ['1361', 'Online payments, holding', 'money'],
    ].map(([id, name, use]) => ({ id: id!, code: id!, name: name!, use: use!, active: true })),
    taxCodes: [
      { id: 't19', name: 'Sales 19%', rateBp: 1900, active: true },
      { id: 't7', name: 'Sales 7%', rateBp: 700, active: true },
      { id: 't0', name: 'No tax', rateBp: 0, active: true },
    ],
  };

  const entry = (id: string, kindOf: string, number: string, of: number, total: number, tax: number | null, state: Entry['state'], more: Partial<Entry> = {}): Entry => ({
    id, kind: kindOf, number, day: day(of), asDay: null, currency: 'EUR', total, tax, state, code: null, part: null, ref: null, there: false, unknown: false,
    how: state === 'sent' ? (service ? 'put' : 'file') : null, sentAt: state === 'sent' ? moment(of + 1, 3) : null, drift: null, reason: null, updatedAt: moment(of + 1, 3), say: null,
    app: kindOf === 'takings' ? 'Point of Sale' : 'Invoices', decimals: 2, customer: null, waitsFor: null, nextAt: null, lookedAt: null, nextLookAt: state === 'sent' && service ? moment(of + 7, 3) : null, link: state === 'sent' && service ? 'https://go.xero.com/' : null, driftAs: null, driftSeen: null, ...more,
  });
  type Sold = readonly (readonly [line: string, account: string | null, taxCode: string | null, net: number, tax: number])[];
  type Paid = readonly (readonly [line: string, account: string | null, amount: number])[];
  const sidesOf = (sold: Sold, paid: Paid, of: 'now' | 'written' = 'now'): TwoSides & { of: 'now' | 'written'; decimals: number } => ({ of, decimals: 2, lines: sold.map(([line, account, taxCode, net, t]) => ({ line, account, taxCode, net, tax: t })), money: paid.map(([line, account, amount]) => ({ line, account, amount })) });
  const ready = (one: Entry): RightNow => ({ ok: true, seen: seenOf(one.id), never: null, lookOnly: false, about: { number: one.number, day: one.day, currency: one.currency, total: one.total, tax: one.tax }, document: null });
  const MISSING = 'Order 1042: the app counts €48.00 as paid, but its payments come to €28.00. Check the payments, or take the order out of the day.';
  const look = entry('look', 'takings', 'BK-270615-4f2a', 15, 144380, 17290, 'prepared');
  const stuck = entry('stuck', 'takings', 'BK-270614-91cd', 14, 98650, 13210, 'needs-you', { code: 'order-paid', say: MISSING });
  const refused = entry('refused', 'invoice', 'INV-0141', 12, 59500, 9500, 'closed-month', { customer: 'Hotel am Markt', code: 'closed-month', say: 'Its month is closed in the books. Send it on a day of an open month, or leave it out.' });
  const HALF = [['till:sales.1900', '8400', 't19', 51300, 9747], ['till:sales.700', '8300', 't7', 22600, 1582]] as const;
  /** A day as it went. Its sums are made up like every other here. */
  const dayOf = (of: number): Held['sides'] => sidesOf([['till:sales.1900', '8400', 't19', 78000 + of * 1140, 12000 + of * 170]], [['cash', '1000', 30000 + of * 310], ['card', '1360', 60000 + of * 1000]], 'written');
  const bill = (one: Entry, of: 'now' | 'written' = 'written'): Held['sides'] => sidesOf([['invoices:sales.1900', '8400', 't19', one.total - (one.tax ?? 0), one.tax ?? 0]], [], of);
  const INVOICES = { moving: entry('moving', 'invoice', 'INV-0142', 15, 23800, 3800, service ? 'putting' : 'approved', { customer: 'Seehotel Brandt' }), changed: entry('changed', 'invoice', 'INV-0140', 8, 29750, 4750, 'sent', { drift: 'changed', driftAs: 'changed:1', customer: 'Hotel am Markt' }), out: entry('out', 'invoice', 'INV-0139', 5, 11900, 1900, 'left-out', { reason: 'I enter it in my books by hand.', customer: 'Hotel am Markt' }) };
  const pays = entry('pays', 'payment', 'P-0088', 15, 23800, null, 'approved', { customer: 'Seehotel Brandt', waitsFor: { id: 'moving', kind: 'invoice', number: 'INV-0142' } });
  const held: Held[] = [
    { entry: stuck, approvedBy: null, settledBy: null, now: { ok: false, why: 'stuck', seen: seenOf('stuck'), about: null, code: 'order-paid', part: null, ref: null, rows: [order(1042, '1042')], say: MISSING }, sides: sidesOf(HALF, [['cash', '1000', 41130], ['card', '1360', 42099]]) },
    { entry: refused, approvedBy: 'Lena Vogt', settledBy: null, now: ready(refused), sides: bill(refused, 'now') },
    { entry: look, approvedBy: null, settledBy: null, now: ready(look), sides: sidesOf([['till:sales.1900', '8400', 't19', 71340, 13555], ['till:sales.700', '8300', 't7', 53350, 3735], ['tips', '8950', null, 2400, 0]], [['cash', '1000', 41220], ['card', '1360', 91160], ['online:stripe', '1361', 12000]]) },
    { entry: INVOICES.moving, approvedBy: 'Lena Vogt', settledBy: null, now: null, sides: bill(INVOICES.moving) },
    { entry: pays, approvedBy: 'Lena Vogt', settledBy: null, now: null, sides: sidesOf([], [['transfer', '1200', 23800]], 'written') },
    ...[13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((of) => ({ entry: entry(`sent-${String(of)}`, 'takings', `BK-2706${String(of).padStart(2, '0')}-a${String(of)}`, of, 90000 + of * 1310, 12000 + of * 170, 'sent' as const), approvedBy: null, settledBy: null, now: null, sides: dayOf(of) })),
    { entry: INVOICES.changed, approvedBy: 'Lena Vogt', settledBy: null, now: null, sides: bill(INVOICES.changed) },
    { entry: INVOICES.out, approvedBy: null, settledBy: 'Lena Vogt', now: null, sides: bill(INVOICES.out) },
    { entry: { ...entry('opening', 'opening', 'BK-OPEN-7c1d', 1, 34000, null, 'left-out', { app: 'Point of Sale', say: 'This is what was still open on the evening before your first day. It is only for you to compare and is never sent.' }) }, approvedBy: null, settledBy: null, now: null, sides: null },
  ];
  if (newer) {
    const out = entry('day-out', 'takings', 'BK-270602-6b1e', 2, 33300, 1900, 'left-out', { reason: 'I enter it in my books by hand.' });
    const difference = entry('difference', 'takings', 'BK-270602-d07a', 2, 0, 1400, 'prepared');
    const [food, open, drinks] = [['till:sales.700', '8300', 't7', 20000, 1400], ['open', '1718', null, 21400, 0], ['till:sales.1900', '8400', 't19', 10000, 1900]] as const;
    const were = sidesOf([drinks, open], [['cash', '1000', 33300]], 'written');
    held.splice(3, 0,
      { entry: out, approvedBy: null, settledBy: 'Lena Vogt', now: null, sides: were },
      { entry: difference, approvedBy: null, settledBy: null, now: ready(difference), sides: sidesOf([food, ['open', '1718', null, -21400, 0]], []), changed: { entry: { id: out.id, number: out.number, reason: out.reason }, before: { net: 31400, tax: 1900, total: 33300, lines: were.lines, money: were.money }, after: { net: 30000, tax: 3300, total: 33300, lines: [drinks, food].map(([line, account, taxCode, net, t]) => ({ line, account, taxCode, net, tax: t })), money: were.money } } },
    );
  }
  const rules: Rule[] = [
    { rule: 'days:till', words: { key: 'days', app: 'Point of Sale' }, gear: 'first', sinceDay: day(1), waits: [], open: [] },
    { rule: 'days:shop', words: { key: 'days', app: 'Online Shop' }, gear: 'off', sinceDay: null, waits: [], open: ['one-rate:shop'] },
    { rule: 'invoices', words: { key: 'invoices', app: null }, gear: 'self', sinceDay: day(1), waits: [], open: [] },
    { rule: 'corrections', words: { key: 'corrections', app: null }, gear: 'self', sinceDay: day(1), waits: [], open: [] },
  ];
  const question = (name: string, app: string | null, options: readonly string[], answer: string | null, needed: string | null = null): Question => ({ question: name, words: { key: name.split(':')[0]!, app }, options, about: null, answer, needed, saidBy: answer === null ? null : 'Lena Vogt', saidAt: answer === null ? null : moment(1) });
  const questions: Question[] = [question('one-rate:shop', 'Online Shop', ['yes', 'no'], null, 'yes'), question('cards-tax', null, ['used', 'sold'], 'used'), question('deposit-tax', null, ['yes', 'no'], 'yes'), question('day-ends', null, ['0', '1', '2', '3', '4', '5', '6'], '4'), question('old-invoices', null, ['look', 'mine'], 'look')];
  if (newer) {
    lines.push({ line: 'cards-other', group: 'sales', taxed: false, rateBp: null, words: { key: 'cards-other', app: null }, account: null, taxCode: null });
    rules.splice(2, 0, { rule: 'days:visits', words: { key: 'days', app: 'Bookings' }, gear: 'off', sinceDay: null, waits: [], open: ['one-rate:visits', 'unentered:visits'] }, { rule: 'days:offers', words: { key: 'days', app: 'Offers' }, gear: 'self', sinceDay: day(1), waits: [], open: [] });
    questions.push(question('one-rate:visits', 'Bookings', ['yes', 'no'], null, 'yes'), question('unentered:visits', 'Bookings', ['yes', 'no'], null));
  }
  const isOpen = (one: Question): boolean => one.answer === null || (one.needed !== null && one.answer !== one.needed);
  const placeOf = (name: string): string => name.slice(name.indexOf(':') + 1);
  let files: BooksFile[] = [];
  let signedIn = at !== 'new';
  let company: Company | null = null;
  const inList = (list: ListName, one: Entry): boolean =>
    ({ waiting: one.state === 'prepared', 'needs-you': one.state === 'needs-you' || one.state === 'closed-month', 'on-its-way': ['approved', 'looking', 'putting', 'unsure'].includes(one.state), sent: one.state === 'sent', changed: one.state === 'sent' && one.drift !== null, 'left-out': one.state === 'left-out' })[list];
  const counts = (): Company['counts'] => Object.fromEntries((['waiting', 'needs-you', 'on-its-way', 'sent', 'changed', 'left-out'] as const).map((list) => [list, held.filter((one) => inList(list, one.entry)).length])) as Company['counts'];
  const begin = (name: string, startDay: string): void => {
    company = { id: 'books', name, open: true, accountId: service ? 'account' : null, addOn: service ? 'demo' : 'demo-file', byFile: !service, customer: [], startDay, hold: null, holdSince: null, holdAbout: null, holdSay: null, holdWaits: false, compared: null, lookingAgain: 0, agreed: null, trouble: null, troubleSince: null, last: { kind: 'takings', number: 'BK-270613-a13', day: day(13), sentAt: moment(14, 3) }, lookedAt: moment(16, 2), counts: counts(), rules, questions };
  };
  /** The two files of a month: the days, and the invoices. */
  const twoFiles = (id: string, of: string, handedAt: number | null): BooksFile[] => [
    { id: `${id}-0`, name: `EXTF_Tageseinnahmen_${of}.csv`, from: `${of}-01`, to: `${of}-28`, kinds: ['takings'], part: 1, lines: 148, madeAt: moment(16, 8), handedAt, entries: 13, sums: [{ currency: 'EUR', decimals: 2, total: 1289210 }], notes: [] },
    { id: `${id}-1`, name: `EXTF_Rechnungen_${of}.csv`, from: `${of}-01`, to: `${of}-28`, kinds: ['invoice', 'credit'], part: 1, lines: 17, madeAt: moment(16, 8), handedAt, entries: 2, sums: [{ currency: 'EUR', decimals: 2, total: 41650 }], notes: [] },
  ];
  // A month whose files the adviser has, and an invoice that came after them.
  if (at === 'handed') {
    files = twoFiles('handed', `${year}-${month}`, moment(16, 9));
    held.push({ entry: entry('late', 'invoice', 'INV-0144', 12, 23800, 3800, 'approved', { customer: 'Hotel am Markt' }), approvedBy: 'Lena Vogt', settledBy: null, now: null, sides: null });
  }
  if (at === 'open' || at === 'handed') begin('Cafe Morgenrot', day(1));
  const change = (some: Partial<Company>): void => void (company = company === null ? null : { ...company, ...some });
  const find = (id: string): Held => {
    const one = held.find((other) => other.entry.id === id);
    if (one === undefined) throw refuse(404, 'This is no longer here. Reload the page.', 'gone');
    return one;
  };
  const set = (id: string, some: Partial<Entry>, by: string | null = null): void => {
    const one = find(id);
    one.entry = { ...one.entry, ...some };
    if (by !== null) one.settledBy = by;
  };

  const row = (id: number, label: string, of: number | null, why: string, say: string, figures: ProvedRow['figures'], entryId: string | null = null): ProvedRow => ({ ...order(id, label), currency: 'EUR', figures, why, entry: entryId, day: of === null ? null : day(of), seen: seenOf(`${why}${String(id)}`), say });
  const differ = [row(1031, '1031', 11, 'row-gone', 'It is in the books, but was deleted here. Put it right in the books by hand if it was wrong, and then say here that you have seen to it.', { 'till:sales.1900': [2000, 380], 'm.cash': 2380 })];
  const waiting = [row(1042, '1042', 14, 'needs-you', 'It is stuck and needs you. Open the entry to see why.', { 'till:sales.1900': [4034, 766], 'm.card': 4800 }, 'stuck')];
  const tried = [row(1020, '1020', 9, 'test-payment', 'Only a test payment was made for it, so it is not in the books. If it was a real sale, say so, and it goes with the next day.', { 'till:sales.700': [1000, 70], 'm.online:stripe': 1070 }, 'changed')];
  const undated = [row(1050, '1050', null, 'incomplete', 'Its date or its currency is missing here. Enter it, and it goes to the books by itself.', { 'till:sales.700': [500, 35], 'm.cash': 535 })];
  const seen: SeenRow[] = [];
  const see = (rows: readonly (RowRef & { seen: string })[], note: string | null): number => {
    let kept = 0;
    for (const list of [differ, tried, undated]) {
      for (const one of rows) {
        const found = list.findIndex((other) => other.seen === one.seen);
        if (found < 0) continue;
        const [gone] = list.splice(found, 1);
        seen.push({ ...gone!, id: `seen-${gone!.rowKey}`, by: 'Lena Vogt', at: moment(16, 9), note });
        kept += 1;
      }
    }
    return kept;
  };
  const CARDS: CardsProof = {
    day: day(15), decimals: 2, start: 12000, startWritten: 12000, brought: 5000, left: 31500, byHand: 0, notSent: -2000, differs: 3500,
    apps: [
      { app: 'Offers', on: true, cards: 22500, booked: 19000, waiting: 0, leftOut: 0, byHand: 0, notSent: 0, differs: 3500 },
      { app: 'Online Shop', on: false, cards: -2000, booked: 0, waiting: 0, leftOut: 0, byHand: 0, notSent: -2000, differs: 0 },
      { app: 'Point of Sale', on: true, cards: -6000, booked: -6000, waiting: 0, leftOut: 0, byHand: 0, notSent: 0, differs: 0 },
    ],
    say: 'The gift cards and the books do not agree yet: €35.00 differs, in Offers. Compare the history of the cards with the entries of these days.',
  };
  const proof = (): Proof => {
    const lists = { differ, waiting, apart: [], tried, open: [], seen: seen.filter((one) => one.day !== null), real: [] };
    const equal = differ.length + waiting.length + tried.length === 0;
    const never = newer ? [row(1061, '1061', 12, 'not-entered', 'Not all of its money was entered in the app. That part of the sale is not in the books, as you said it should be.', { 'till:sales.1900': [5000, 950] })] : [];
    const noWay = newer ? [{ ...row(7, '7', 13, 'no-way', 'This gift card entry does not say how it was paid, so it was not sent. Enter it in the books by hand, and then say here that you have seen to it.', { cards: [2500, 0] }), tableName: 'main.gift_card_moves' }, { ...row(0, 'Offers', 15, 'cards-differ', 'What is left on the gift cards is not what the books owe on them, and no other line here says why.', { cards: [1000, 0] }), tableName: 'main.gift_cards', rowKey: '@cards' }] : [];
    return {
      equal: equal && undated.length === 0,
      say: equal && undated.length === 0 ? 'Equal: the books hold everything that the app says.' : `Not equal yet. The lists say what is missing, and what comes next.${undated.length === 0 ? '' : ' One line has no date. It stands beside the months.'}`,
      apps: [{ place: 'till', app: 'Point of Sale', of: 'days', currency: null, orders: 318, equal, ...lists, whole: { differ: whole(differ, differ.length === 0 ? [] : [{ currency: 'EUR', figures: differ[0]!.figures }]), waiting: whole(waiting), apart: whole([]), tried: whole(tried), open: whole([]), seen: whole(lists.seen), real: whole([]), ...(newer ? { unentered: whole(never) } : {}) }, ...(newer ? { unentered: never, cards: null } : {}) }, ...(newer ? [{ place: 'offers', app: 'Offers', of: 'days' as const, currency: 'EUR', orders: 12, equal: false, differ: noWay, waiting: [], apart: [], tried: [], open: [], unentered: [], seen: [], real: [], whole: { differ: whole(noWay, [{ currency: 'EUR', figures: { cards: [3500, 0] } }]), waiting: whole([]), apart: whole([]), tried: whole([]), open: whole([]), unentered: whole([]), seen: whole([]), real: whole([]) }, cards: CARDS }] : [])],
      undated: { count: undated.length, seen: 0, more: false },
    };
  };

  const state = (): BooksState => ({
    server: { address: 'https://office.example.com', name: 'office' },
    accounts: service && signedIn ? [{ id: 'account', key: 'demo', name: 'Practice books', address: 'lena@example.com', signedIn: true }] : [],
    addOns: service ? ['demo'] : [],
    files: service ? [] : [{ key: 'demo-file', name: 'Practice file', company: { id: '10042', name: 'Cafe Morgenrot' }, problems: [], customer: ['name', 'country'] }],
    mayDecide: me?.manage ?? true,
    company: company === null ? null : { ...company, counts: counts(), ...(newer ? { cardsNotSent: [] } : {}) },
  });
  const done = Promise.resolve({ ok: true });
  // What is handed out is a copy: a page never holds what a later press changes.
  const copy = <T,>(value: T): Promise<T> => Promise.resolve(structuredClone(value));
  const needOpen = (): Company => {
    if (company === null || !company.open) throw refuse(409, 'These books are closed here. Open them again first.', 'closed');
    return company;
  };

  return {
    asked,
    state: () => copy(state()),
    me: () => copy({ connect: true, tables: TABLES, ...me }),
    companies: () => copy({ companies: [{ id: 'morgenrot', name: 'Cafe Morgenrot', country: 'DE', currency: 'EUR' }, { id: 'abendrot', name: 'Cafe Abendrot', country: 'DE', currency: 'EUR' }] }),
    async open(body) {
      did('open', body);
      begin('name' in body ? body.name : 'Cafe Morgenrot', body.startDay);
      if (!('name' in body)) change({ customer: body.customer });
      return done;
    },
    async close(_id, anyway) {
      did('close', anyway);
      if (counts()['on-its-way'] > 0 && !anyway) throw refuse(409, 'One entry has no answer yet from the bookkeeping service. Wait for it, or close all the same and look there yourself.', 'no-answer-yet');
      change({ open: false });
      return done;
    },
    async startOn(_id, startDay) {
      did('start-day', startDay);
      change({ startDay });
      return done;
    },
    async pause() {
      did('pause', null);
      change({ hold: 'paused', holdSince: moment(16, 9) });
      return done;
    },
    async goOn(_id, hold) {
      did('go-on', hold);
      change({ hold: null, holdSince: null, holdAbout: null });
      return done;
    },
    lists: async () => copy((needOpen(), lists)),
    lines: () => copy({ lines }),
    async match(_id, some) {
      did('match', some);
      for (const one of some) {
        const at = lines.findIndex((other) => other.line === one.line);
        if (at >= 0) lines[at] = { ...lines[at]!, account: one.account, taxCode: one.taxCode };
      }
      return done;
    },
    async turn(_id, rule, gear: Gear) {
      did('turn', { rule, gear });
      const at = rules.findIndex((one) => one.rule === rule);
      const open = questions.some((one) => rules[at]!.open.includes(one.question) && isOpen(one));
      if (gear !== 'off' && open) throw refuse(409, 'A question about this switch is still open. Answer it first, then switch it on.', 'needs-answer');
      rules[at] = { ...rules[at]!, gear, sinceDay: gear === 'off' ? null : (rules[at]!.sinceDay ?? today) };
      return done;
    },
    async answer(_id, name, answer) {
      did('answer', { question: name, answer });
      const at = questions.findIndex((one) => one.question === name);
      questions[at] = { ...questions[at]!, answer, saidBy: 'Lena Vogt', saidAt: moment(16, 9) };
      const open = isOpen(questions[at]);
      rules.forEach((one, index) => {
        if (!name.includes(':') || !one.rule.includes(':') || placeOf(name) !== placeOf(one.rule)) return;
        const but = (some: readonly string[]): string[] => some.filter((other) => other !== name);
        rules[index] = { ...one, open: [...but(one.open), ...(open ? [name] : [])], waits: [...but(one.waits), ...(open && one.gear !== 'off' ? [name] : [])] };
      });
      return done;
    },
    entries: (_id, list, after) => {
      const all = held.map((one) => one.entry).filter((one) => inList(list, one));
      const from = after === undefined ? 0 : Number(after);
      return copy({ entries: all.slice(from, from + 10), after: all.length > from + 10 ? String(from + 10) : null });
    },
    entry: async (id, asDay) => {
      const { entry: one, approvedBy, settledBy, now, sides, changed = null } = find(id);
      const rows: EntryView['rows'] = one.kind === 'takings' ? [1040, 1041, 1042].map((of) => ({ ...order(of, String(of)), aspect: 'sold', figures: { 'till:sales.1900': [4034, 766], 'm.card': 4800 } })) : [{ connectionId: CONNECTION, tableName: 'main.invoices', rowKey: one.number, aspect: 'invoice', label: one.number, figures: {} }];
      const events: EntryView['events'] = [{ what: 'written-down', at: one.updatedAt - 3_600_000, by: null }, ...(approvedBy === null ? [] : [{ what: 'approved', at: one.updatedAt - 1_800_000, by: approvedBy }]), ...(one.sentAt === null ? [] : [{ what: 'sent', at: one.sentAt, by: null }]), ...(one.drift === null ? [] : [{ what: 'changed', at: one.updatedAt, by: null }]), ...(one.driftSeen === null ? [] : [{ what: 'seen', at: one.driftSeen.at, by: one.driftSeen.by }]), ...(settledBy === null ? [] : [{ what: 'left-out', at: one.updatedAt, by: settledBy }])];
      const said: RightNow | null = asDay === undefined || now?.ok !== true ? now : { ...now, about: { ...now.about, day: asDay } };
      return copy({ entry: one, approvedBy, settledBy, rows, sides, events, now: said, ...(newer ? { unentered: one.kind === 'takings' ? [{ ...order(1061, '1061'), currency: 'EUR', decimals: 2, total: 5950 }] : [], refundsOff: one.kind === 'takings' ? [{ ...order(1058, '1058'), currency: 'EUR', decimals: 2, total: 300, say: '1058: the refund handed out €3.00 more than it says came back. It was booked with the parts of the order that were left.' }] : [], changed } : {}) });
    },
    async send(id, saw, asDay) {
      did('send', { id, asDay });
      if (saw !== seenOf(id)) throw refuse(409, 'This has changed meanwhile. Reload the page, look at it again, then decide.', 'changed');
      find(id).approvedBy = 'Lena Vogt';
      set(id, { state: 'approved', asDay: asDay ?? null, code: null, say: null });
      return done;
    },
    openings: (_id, startDay) => copy({ apps: startDay !== undefined && startDay !== day(1) ? [] : [{ place: 'till', app: 'Point of Sale', day: day(1), currency: 'EUR', decimals: 2, orders: 3, total: 34000, lines: [{ line: 'open', account: '1718', taxCode: null, net: 22000, tax: 0 }, { line: 'cards', account: null, taxCode: null, net: 12000, tax: 0 }], money: [] }, ...(newer ? [{ place: 'offers', app: 'Offers', day: day(1), currency: 'EUR', decimals: 2, orders: 0, cards: 4, total: 12000, lines: [{ line: 'cards', account: null, taxCode: null, net: 12000, tax: 0 }], money: [] }] : [])] }),
    async changeSeen(id, change) {
      did('change-seen', { id, change });
      set(id, { drift: null, driftAs: null, driftSeen: { what: 'changed', by: 'Lena Vogt', at: moment(16, 9) } });
      return done;
    },
    async leaveOut(id, reason) {
      did('leave-out', { id, reason });
      set(id, { state: 'left-out', reason, say: null }, 'Lena Vogt');
      return done;
    },
    async without(id, rows, reason) {
      did('without', { id, rows, reason });
      const one = find(id);
      set(id, { state: 'prepared', total: 93850, tax: 12444, code: null, say: null });
      one.now = ready(one.entry);
      one.sides = sidesOf([['till:sales.1900', '8400', 't19', 60100, 11419], ['till:sales.700', '8300', 't7', 21306, 1025]], [['cash', '1000', 93850]]);
      return done;
    },
    async act(id, what) {
      did(what, id);
      if (what === 'put-back') set(id, { state: 'approved', reason: null });
      if (what === 'same') set(id, { state: 'sent', how: 'hand', sentAt: moment(16, 9) });
      if (what === 'real-sale') tried.splice(0, tried.length);
      return done;
    },
    hasOffers: () => copy(false),
    proof: () => copy(proof()),
    undated: () => copy({ apps: [{ place: 'till', app: 'Point of Sale', of: 'days' as const, rows: undated, seen: seen.filter((one) => one.day === null), real: [], whole: { rows: whole(undated), seen: whole(seen.filter((one) => one.day === null)), real: whole([]) }, more: false }] }),
    async seenTo(_id, span, rows, note) {
      did('seen', { span, rows: rows.length, note });
      return { kept: see(rows, note) };
    },
    async notSeen(_id, ids) {
      did('not-seen', ids);
      for (const id of ids) {
        const found = seen.findIndex((one) => one.id === id);
        if (found < 0) continue;
        const [{ id: _gone, by: _by, at: _at, note: _note, ...back }] = seen.splice(found, 1) as [SeenRow];
        (back.day === null ? undated : back.why === 'test-payment' ? tried : differ).push(back);
      }
      return done;
    },
    files: () => copy({ files }),
    async makeFiles(_id, of, anyway) {
      did('files', { month: of, anyway });
      const open = held.filter((one) => inList('needs-you', one.entry) || inList('waiting', one.entry)).length;
      if (open > 0 && !anyway) throw refuse(409, 'Some entries still wait for you. See to them first, or make the file without them.', 'open-problems');
      files = [...files.filter((one) => one.handedAt !== null), ...twoFiles(`${of}-${String(files.length)}`, of, null)];
      for (const one of held) if (one.entry.state === 'approved') set(one.entry.id, { state: 'sent', how: 'file', sentAt: moment(16, 8) });
      return { files: files.map((one) => one.id), left: open, undated: undated.length };
    },
    fileUrl: () => 'data:text/plain,sample',
    async handed(id) {
      did('handed', id);
      files = files.map((one) => (one.id === id ? { ...one, handedAt: moment(16, 9) } : one));
      return done;
    },
    connection: () => copy({ registered: signedIn, clientId: null, redirectUri: 'https://office.example.com/x/connect/back', reach: 'public', install: signedIn ? ('ready' as const) : ('not-set-up' as const) }),
    async saveApp(_key, pair) {
      did('save-app', Object.keys(pair));
      if (pair.clientSecret.length < 6) return { known: false };
      signedIn = true;
      return { known: true };
    },
    async signIn() {
      did('sign-in', null);
      return { url: '#signed-in' };
    },
  };
}
