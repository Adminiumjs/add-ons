import { describe, expect, it } from 'vitest';

import type { BooksState, Company, Entry, EntryView, RightNow } from './doors.ts';
import { sampleBooks } from './sample/books.ts';
import { accountOf, codeGone, codesFor, headlineOf, isMatched, lastDay, lineName, markOf, monthsSince, nextMonth, ownerOf, pagesOf, recordPath, rowsIn, shiftDays, sidesOf, spanOf, wishesOf } from './model.ts';

const NONE = { waiting: 0, 'needs-you': 0, 'on-its-way': 0, sent: 0, changed: 0, 'left-out': 0 };
const on = { rule: 'invoices', words: { key: 'invoices', app: null }, gear: 'self', sinceDay: null, waits: [], open: [] } as const;
const books = (counts: Partial<Company['counts']>, more: Partial<Company> = {}) => ({ hold: null, trouble: null, rules: [on], questions: [], counts: { ...NONE, ...counts }, ...more });
const nothing = { differ: 0, tried: 0, undated: 0 };

describe('the sentence on top', () => {
  it('says "all sent" only when nothing waits and the comparison found nothing', () => {
    expect(headlineOf(books({ sent: 9 }), 0, nothing)).toBe('all-sent');
  });
  it.each([
    ['something needs a person', books({ sent: 9, 'needs-you': 1 }), 0, nothing, 'needs'],
    ['something waits for a yes', books({ sent: 9, waiting: 1 }), 0, nothing, 'look'],
    ['something is on its way', books({ sent: 9, 'on-its-way': 1 }), 0, nothing, 'moving'],
    ['something was changed in the books', books({ sent: 9, changed: 1 }), 0, nothing, 'look'],
    ['a line has no account', books({ sent: 9 }), 1, nothing, 'look'],
    ['a switch waits for an answer', books({ sent: 9 }, { rules: [{ ...on, waits: ['one-rate:shop'] }] }), 0, nothing, 'look'],
    ['a line differs', books({ sent: 9 }), 0, { ...nothing, differ: 1 }, 'look'],
    ['a line has no day', books({ sent: 9 }), 0, { ...nothing, undated: 1 }, 'look'],
    ['only a test payment was made for one', books({ sent: 9 }), 0, { ...nothing, tried: 1 }, 'look'],
    ['nobody compared', books({ sent: 9 }), 0, undefined, 'nothing-waits'],
    ['the service does not answer', books({ sent: 9 }, { trouble: 'busy' }), 0, nothing, 'nothing-waits'],
    ['it is stopped', books({ sent: 9 }, { hold: 'sign-in' }), 0, nothing, 'stopped'],
    ['nothing was ever sent', books({}), 0, nothing, 'nothing-yet'],
    ['no app has anything for the books', books({}, { rules: [] }), 0, nothing, 'no-app'],
    ['everything is switched off', books({}, { rules: [{ ...on, gear: 'off' }] }), 0, nothing, 'off'],
  ] as const)('does not say it while %s', (_what, company, open, beside, said) => {
    expect(headlineOf(company, open, beside)).toBe(said);
  });
});

describe('what a person may do with a document', () => {
  const entry = (state: Entry['state'], more: Partial<Entry> = {}): Entry => ({ id: 'a', kind: 'takings', number: 'n', day: '2027-06-14', asDay: null, currency: 'EUR', total: 1, tax: 0, state, code: null, part: null, ref: null, there: false, unknown: false, how: null, sentAt: null, drift: null, reason: null, updatedAt: 0, say: null, app: null, decimals: 2, customer: null, waitsFor: null, nextAt: null, lookedAt: null, nextLookAt: null, link: null, driftAs: null, driftSeen: null, ...more });
  const ok = { ok: true, seen: '', never: null, lookOnly: false, about: { number: 'n', day: '', currency: 'EUR', total: 1, tax: 0 }, document: null } as RightNow;
  const stuck = (code: string, rows = 0): RightNow => ({ ok: false, why: 'stuck', seen: null, about: null, code, part: null, ref: null, rows: Array.from({ length: rows }, (_, n) => ({ connectionId: 'c', tableName: 't', rowKey: String(n), label: String(n) })), say: '' });
  const of = (one: Entry, now: RightNow | null): readonly string[] => wishesOf({ entry: one, now } as Pick<EntryView, 'entry' | 'now'>);
  it('sends what is right, and leaves out', () => expect(of(entry('prepared'), ok)).toEqual(['send', 'leave-out']));
  it('only looks again for what was asked and never answered', () => expect(of(entry('needs-you', { unknown: true }), ok)).toEqual(['look-again']));
  it('says "it is the same" for what is there with other figures', () => expect(of(entry('needs-you', { there: true }), ok)).toEqual(['same', 'leave-out']));
  it('books on today what came too late', () => expect(of(entry('closed-month'), ok)).toEqual(['send-today', 'by-hand', 'leave-out']));
  it('takes the order out of a day', () => expect(of(entry('needs-you'), stuck('order-paid', 1))).toEqual(['without', 'leave-out']));
  it('chooses an account first', () => expect(of(entry('needs-you'), stuck('no-match'))).toEqual(['match', 'leave-out']));
  it('sends nobody to choose one for a line that is entered by hand', () => expect(wishesOf({ entry: entry('needs-you'), now: stuck('no-match') } as Pick<EntryView, 'entry' | 'now'>, true)).toEqual(['by-hand', 'leave-out']));
  it('sends one that names nobody to the contact all such share, where the server says it can', () => {
    const nobody = { entry: entry('needs-you', { kind: 'invoice' }), now: stuck('does-not-add-up') } as Pick<EntryView, 'entry' | 'now'>;
    expect([wishesOf({ ...nobody, collective: true }), wishesOf(nobody)]).toEqual([['collective-contact', 'leave-out'], ['leave-out']]);
  });
  it('nothing with what is on its way or sent', () => expect([of(entry('putting'), null), of(entry('sent'), null)]).toEqual([[], []]));
  it('puts back what a person left out, and nothing that never goes', () => expect([of(entry('left-out', { reason: 'mine' }), null), of(entry('left-out'), null), of(entry('left-out', { code: 'test-payment' }), null)]).toEqual([['put-back'], [], ['real-sale']]));
  it('marks each state', () => expect([markOf(entry('sent')), markOf(entry('sent', { drift: 'void' })), markOf(entry('closed-month')), markOf(entry('unsure')), markOf(entry('looking')), markOf(entry('approved', { waitsFor: { id: 'b', kind: 'invoice', number: 'A-1' } }))]).toEqual(['sent', 'changed', 'needs', 'unsure', 'moving', 'invoice']));
});

describe('days and months', () => {
  it('a month is over the evening before the next', () => expect([lastDay('2027-02'), lastDay('2028-02'), lastDay('2027-12'), nextMonth('2027-12')]).toEqual(['2027-02-28', '2028-02-29', '2027-12-31', '2028-01']));
  it('begins at the start day', () => expect(spanOf('2027-06', '2027-06-10')).toEqual({ from: '2027-06-10', to: '2027-06-30' }));
  it('counts the months down', () => expect(monthsSince('2026-11-10', '2027-01-02')).toEqual(['2027-01', '2026-12', '2026-11']));
  it('steps over a year', () => expect(shiftDays('2027-01-01', -1)).toBe('2026-12-31'));
  it('pages of a hundred', () => expect([pagesOf([]), pagesOf([100, 3]), pagesOf([101])]).toEqual([1, 1, 2]));
});

describe('lines, figures and records', () => {
  it.each([
    ['till:sales.1900', { key: 'sales', rateBp: 1900, by: null }],
    ['m.online:stripe', { key: 'online', rateBp: null, by: 'stripe' }],
    ['m.cash', { key: 'cash', rateBp: null, by: null }],
    ['open', { key: 'open', rateBp: null, by: null }],
  ])('reads %s', (line, is) => expect(lineName(line)).toEqual(is));
  it('a taxed line needs its code as well', () => expect([isMatched({ account: 'a', taxed: true, taxCode: null }), isMatched({ account: 'a', taxed: false, taxCode: null })]).toEqual([false, true]));
  it('offers the codes of the line’s own rate', () => expect(codesFor({ rateBp: 700 }, { taxCodes: [{ id: 'a', name: '', rateBp: 700, active: true }, { id: 'b', name: '', rateBp: 1900, active: true }] }).map((one) => one.id)).toEqual(['a']));
  it('a code whose rate is not known is offered for no sale without tax, nor for a line whose code has to say the rate', () => {
    const lists = { taxCodes: [{ id: 'city', name: '', rateBp: null, active: true }, { id: 'none', name: '', rateBp: 0, active: true }] };
    expect([888, 0, null].map((rateBp) => codesFor({ rateBp }, lists).map((one) => one.id))).toEqual([['city'], ['none'], ['none']]);
    const line = (rateBp: number | null, taxCode: string | null, taxed = true) => codeGone({ rateBp, taxCode, taxed }, lists);
    expect([line(0, 'city'), line(0, 'put away there'), line(888, 'city'), line(0, 'none'), line(0, null), line(null, null, false)]).toEqual([true, true, false, false, false, false]);
  });
  it('keeps what was sold apart from how it was paid, and shows no rate as an amount', () => expect(sidesOf({ 'till:sales': [1, 2], 'm.cash': 3, 'r.1900': 19000 })).toEqual({ sales: [{ line: 'till:sales', net: 1, tax: 2 }], money: [{ line: 'm.cash', amount: 3 }] }));
  const row = { connectionId: 'c', tableName: 'main.orders', rowKey: 'a/b' };
  it('leads to a record only where there is a page of it', () => expect([recordPath([{ connectionId: 'c', table: 'main.orders', slug: 'orders' }], row), recordPath([], row)]).toEqual(['/p/orders/r/a%2Fb', null]));
  it('names a record once, with everything it gave', () => expect(rowsIn([{ ...row, aspect: 'sold', label: 'T-1', figures: { 'till:sales': [1, 2] } }, { ...row, aspect: 'paid', label: 'T-1', figures: { 'm.cash': 3 } }, { ...row, aspect: 'seen', label: 'T-1', figures: {} }])).toEqual([{ ...row, label: 'T-1', figures: [{ 'till:sales': [1, 2] }, { 'm.cash': 3 }] }]));
});

describe('whose the books are', () => {
  it('another add-on’s stay with it', async () => {
    const state = await sampleBooks().state();
    expect(ownerOf(state, { key: 'accounting-xero', kind: 'service' })).toEqual({ mine: true });
    const other: BooksState = { ...state, company: { ...state.company!, addOn: 'accounting-quickbooks' }, accounts: [{ ...state.accounts[0]!, key: 'accounting-quickbooks', name: 'QuickBooks' }] };
    expect(ownerOf(other, { key: 'accounting-xero', kind: 'service' })).toEqual({ mine: false, key: 'accounting-quickbooks', name: 'QuickBooks' });
    expect(ownerOf(other, { key: 'accounting-datev', kind: 'file' })).toMatchObject({ mine: false, name: 'QuickBooks' });
    expect(ownerOf({ ...state, company: { ...state.company!, addOn: null }, accounts: [] }, { key: 'accounting-xero', kind: 'service' })).toEqual({ mine: true });
    expect(accountOf(state, { key: 'accounting-xero' })?.id).toBe('account');
  });
});
