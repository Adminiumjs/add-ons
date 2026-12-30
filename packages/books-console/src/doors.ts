/**
 * WHAT THE SCREENS ASK FOR. One function for each question or wish, and one
 * place that knows the addresses. The sample answers the same questions from
 * memory (`sample/`), so a screen can be shown with no server behind it.
 *
 * Amounts are whole minor units, as the server says them: nothing here or in
 * a screen adds two of them up.
 */
import { createContext, useContext } from 'react';

import { api } from './kit.ts';

export type Gear = 'off' | 'first' | 'self';
export type ListName = 'waiting' | 'needs-you' | 'on-its-way' | 'sent' | 'changed' | 'left-out';
export interface Words {
  key: string;
  app: string | null;
}
export interface Account {
  id: string;
  key: string;
  name: string;
  address: string | null;
  signedIn: boolean;
}
export interface Rule {
  rule: string;
  words: Words;
  gear: Gear;
  sinceDay: string | null;
  /** The questions that keep it from going although it is on. */
  waits: readonly string[];
  /** The questions it needs an answer to, also while it is off. */
  open: readonly string[];
}
export interface Question {
  question: string;
  words: Words;
  options: readonly string[];
  about: string | null;
  answer: string | null;
  /** The answer its switches need. Null: none does, or any answer will do. Which switch still waits, its `open` says. */
  needed: string | null;
  saidBy: string | null;
  saidAt: number | null;
}
export interface Company {
  id: string;
  name: string;
  open: boolean;
  accountId: string | null;
  /** The add-on that sends to it, or writes its files. */
  addOn: string | null;
  byFile: boolean;
  customer: readonly string[];
  startDay: string;
  hold: string | null;
  holdSince: number | null;
  holdAbout: string | null;
  /** The same in the server's words. */
  holdSay: string | null;
  holdWaits: boolean;
  trouble: string | null;
  troubleSince: number | null;
  last: { kind: string; number: string; day: string; sentAt: number | null } | null;
  lookedAt: number | null;
  counts: Readonly<Record<ListName, number>>;
  rules: readonly Rule[];
  questions: readonly Question[];
  /** The last comparison of a whole month that is over, as it was at that moment. */
  compared: Compared | null;
  /** So many of those that need a person are looked at again right now: what they waited for was seen to. */
  lookingAgain: number;
  /** Whether somebody said that the adviser looked at the accounts as they are now. Null: nobody asks for that here. */
  agreed: { holds: boolean; by: string | null; at: number | null } | null;
  /** What was sold as gift cards on a page of its own and does not go, each with its whole sentence. Missing: this server does not know. */
  cardsNotSent?: readonly { place: string; from: string; to: string; say: string }[];
}
export interface Compared extends Span {
  at: number;
  equal: boolean;
  say: string;
  counts: Readonly<Record<'differ' | 'waiting' | 'apart' | 'tried' | 'open' | 'seen' | 'undated', number>>;
}
export interface FileWriter {
  key: string;
  name: string;
  company: { id: string; name: string } | null;
  problems: readonly { setting: string; code: string }[];
  customer: readonly string[];
}
export interface BooksState {
  server: { address: string | null; name: string };
  accounts: readonly Account[];
  addOns: readonly string[];
  files: readonly FileWriter[];
  company: Company | null;
  /** Whether this person may decide here, or only look. */
  mayDecide: boolean;
}
export interface Entry {
  id: string;
  kind: string;
  number: string;
  day: string;
  asDay: string | null;
  currency: string;
  total: number;
  tax: number | null;
  state: 'prepared' | 'approved' | 'looking' | 'putting' | 'unsure' | 'sent' | 'needs-you' | 'closed-month' | 'left-out';
  code: string | null;
  part: string | null;
  ref: string | null;
  there: boolean;
  unknown: boolean;
  how: 'put' | 'found' | 'hand' | 'file' | null;
  sentAt: number | null;
  drift: string | null;
  reason: string | null;
  updatedAt: number;
  say: string | null;
  /** The app it comes from. */
  app: string | null;
  decimals: number;
  /** Whose invoice it is about. Null as well for a reader who may not read that customer. */
  customer: string | null;
  /** What has to be in the books first: the invoice of a payment. */
  waitsFor: { id: string; kind: string; number: string } | null;
  /** When it is tried, or looked for, again. */
  nextAt: number | null;
  lookedAt: number | null;
  /** When the books are asked again whether it is still as it was sent. */
  nextLookAt: number | null;
  /** Its page in the bookkeeping service. */
  link: string | null;
  /** Which change made there it is: whoever has seen it names this. */
  driftAs: string | null;
  driftSeen: { what: string; by: string | null; at: number } | null;
}
export interface RowRef {
  connectionId: string;
  tableName: string;
  rowKey: string;
}
export interface BooksDocument {
  number: string;
  day: string;
  due: string | null;
  currency: string;
  decimals: number;
  party: string | null;
  lines: readonly { text: string; account: string; taxCode: string | null; net: number; tax: number }[];
  money: readonly { account: string; amount: number }[];
  net: number;
  tax: number;
  total: number;
}
export interface About {
  number: string;
  day: string;
  currency: string;
  total: number;
  tax: number | null;
}
export type RightNow =
  | { ok: true; seen: string; about: About; document: BooksDocument | null; never: string | null; lookOnly: boolean }
  | { ok: false; why: 'stuck' | 'gone' | 'off' | 'later'; seen: string | null; about: About | null; code: string | null; part: string | null; ref: string | null; rows: readonly (RowRef & { label: string })[]; say: string | null };
/** What was sold, and how it was paid. An account is null where none is chosen, or was not yet when it went. */
export interface TwoSides {
  lines: readonly { line: string; account: string | null; taxCode: string | null; net: number; tax: number }[];
  money: readonly { line: string; account: string | null; amount: number }[];
}
/** What a day came to, with what of it is sales and what is money. */
export interface ChangedSums extends TwoSides {
  net: number;
  tax: number;
  total: number;
}
/** What changed of a day somebody left out: its figures before, and now. The entry itself is the difference. */
export interface ChangedDay {
  /** The day's entry that was left out, and why. */
  entry: { id: string; number: string; reason: string | null };
  before: ChangedSums;
  after: ChangedSums;
}
export interface EntryEvent {
  what: string;
  at: number;
  by: string | null;
}
export interface EntryView {
  entry: Entry;
  approvedBy: string | null;
  settledBy: string | null;
  /** The rows it is made of, by the number of their order or invoice, and what each gave. */
  rows: readonly (RowRef & { aspect: string; label: string | null; figures: Figures })[];
  /** `now`: as it would go. `written`: as it was written down, or went. */
  sides: (TwoSides & { of: 'now' | 'written'; decimals: number }) | null;
  /** What happened with it, the oldest first. */
  events: readonly EntryEvent[];
  now: RightNow | null;
  /** Its customer was removed, or it names none, and a person may send it all the same: to the contact all such share. Missing: no. */
  collective?: true;
  /** Sales of this day of which not all money was ever entered, and how much of each is in no entry. Missing: this server does not say. */
  unentered?: readonly (RowRef & { label: string; currency: string; decimals: number; total: number })[];
  /** Refunds in it that handed out another sum than they say came back, and were booked all the same: `say` tells how. Missing: this server does not say. */
  refundsOff?: readonly (RowRef & { label: string; currency: string; decimals: number; total: number; say: string })[];
  /** It is what changed of a day that was left out. Null: it is not. Missing: this server does not say. */
  changed?: ChangedDay | null;
}
export interface BooksLine {
  line: string;
  group: string;
  taxed: boolean;
  rateBp: number | null;
  words: Words;
  account: string | null;
  taxCode: string | null;
}
export interface BooksLists {
  accounts: readonly { id: string; code: string | null; name: string; use: string; active: boolean }[];
  taxCodes: readonly { id: string; name: string; rateBp: number | null; active: boolean }[];
}
export type Figures = Readonly<Record<string, number | readonly number[]>>;
export interface ProvedRow extends RowRef {
  label: string;
  currency: string;
  figures: Figures;
  why: string;
  entry: string | null;
  day: string | null;
  seen: string;
  say: string;
}
export interface SeenRow extends ProvedRow {
  id: string;
  by: string;
  at: number;
  note: string | null;
}
export interface Whole {
  count: number;
  sums: readonly { currency: string; figures: Figures }[];
}
/** What is left on gift cards, against what the books owe on them, on the evening of `day`. */
export interface CardsProof {
  day: string;
  decimals: number;
  /** Left on them on the evening before the first day: as the rows tell it now, and as it was written down then. */
  start: number;
  startWritten: number | null;
  brought: number;
  left: number;
  byHand: number;
  notSent: number;
  differs: number;
  /** What each app did to the cards since, and what of it the books hold. */
  apps: readonly { app: string; on: boolean; cards: number; booked: number; waiting: number; leftOut: number; byHand: number; notSent: number; differs: number }[];
  say: string;
}
export type ProofList = 'differ' | 'waiting' | 'apart' | 'tried' | 'open' | 'seen' | 'real';
export interface ProofApp extends Readonly<Record<'differ' | 'waiting' | 'apart' | 'tried' | 'open', readonly ProvedRow[]>>, Readonly<Record<'seen' | 'real', readonly SeenRow[]>> {
  place: string;
  app: string;
  of: 'days' | 'invoices';
  currency: string | null;
  orders: number;
  equal: boolean;
  whole: Readonly<Record<ProofList, Whole>> & { unentered?: Whole };
  /** Sold, and not all of the money was ever entered. No fault. This and `cards` are missing where the server does not know them. */
  unentered?: readonly ProvedRow[];
  /** Null: the cards are not this app's. */
  cards?: CardsProof | null;
}
export interface Proof {
  equal: boolean;
  say: string;
  apps: readonly ProofApp[];
  undated: { count: number; seen: number; more: boolean };
}
export interface UndatedApp {
  place: string;
  app: string;
  of: 'days' | 'invoices';
  rows: readonly ProvedRow[];
  seen: readonly SeenRow[];
  real: readonly SeenRow[];
  whole: Readonly<Record<'rows' | 'seen' | 'real', Whole>>;
  more: boolean;
}
/** What was open in one app on the evening before the first day. It is never sent. */
export interface Opening extends TwoSides {
  place: string;
  app: string;
  day: string;
  currency: string;
  decimals: number;
  orders: number;
  /** How many gift cards had something left on them, where they are sold here on a page of their own. */
  cards?: number;
  total: number;
}
/** What the add-on says of a file as a whole, by its own code. */
export interface FileNote {
  code: string;
  ref: string | null;
}
export interface BooksFile {
  id: string;
  name: string;
  from: string;
  to: string;
  kinds: readonly string[];
  part: number;
  lines: number;
  madeAt: number;
  handedAt: number | null;
  /** How many documents stand in it, and what they come to. */
  entries: number;
  sums: readonly { currency: string; decimals: number; total: number }[];
  notes: readonly FileNote[];
}
/** The add-on's own app at the service: what is saved, and where the sign-in comes back to. Never the secret. */
export interface Connection {
  registered: boolean;
  clientId: string | null;
  redirectUri: string | null;
  reach: string;
  install: 'not-set-up' | 'cannot-read-keys' | 'secret-refused' | 'ready';
}
export interface Span {
  from: string;
  to: string;
}
/** What this person may do, and the pages of the apps' own rows. */
export interface Me {
  manage: boolean;
  connect: boolean;
  tables: readonly { connectionId: string; table: string; slug: string }[];
}

export interface Doors {
  state(): Promise<BooksState>;
  me(): Promise<Omit<Me, 'manage'>>;
  companies(account: string): Promise<{ companies: readonly { id: string; name: string; country: string | null; currency: string | null }[] }>;
  open(body: { accountId: string; company: string; name: string; startDay: string } | { addOn: string; company: string; startDay: string; customer: readonly string[] }): Promise<unknown>;
  close(company: string, anyway: boolean): Promise<unknown>;
  startOn(company: string, startDay: string): Promise<unknown>;
  pause(company: string): Promise<unknown>;
  goOn(company: string, hold: string): Promise<unknown>;
  lists(company: string): Promise<BooksLists>;
  lines(company: string): Promise<{ lines: readonly BooksLine[] }>;
  match(company: string, lines: readonly { line: string; account: string | null; taxCode: string | null }[]): Promise<unknown>;
  /** `startDay`: were that the first day. */
  openings(company: string, startDay?: string): Promise<{ apps: readonly Opening[] }>;
  turn(company: string, rule: string, gear: Gear): Promise<unknown>;
  answer(company: string, question: string, answer: string, about: string | null): Promise<unknown>;
  entries(company: string, list: ListName, after?: string): Promise<{ entries: readonly Entry[]; after: string | null }>;
  entry(id: string, asDay?: string): Promise<EntryView>;
  send(id: string, seen: string, asDay?: string): Promise<unknown>;
  leaveOut(id: string, reason: string): Promise<unknown>;
  without(id: string, rows: readonly RowRef[], reason: string): Promise<unknown>;
  act(id: string, what: 'put-back' | 'real-sale' | 'collective-contact' | 'same' | 'look-again'): Promise<unknown>;
  /** Seen, what somebody changed in the books, and left as it is there. */
  changeSeen(id: string, change: string): Promise<unknown>;
  /** Whether Offers, which sells gift cards on a page of its own, is among the add-ons this person is told of. */
  hasOffers(): Promise<boolean>;
  proof(company: string, span: Span, page: number): Promise<Proof>;
  undated(company: string, page: number): Promise<{ apps: readonly UndatedApp[] }>;
  seenTo(company: string, span: Span | null, rows: readonly (RowRef & { seen: string })[], note: string | null): Promise<{ kept: number }>;
  notSeen(company: string, ids: readonly string[]): Promise<unknown>;
  files(company: string): Promise<{ files: readonly BooksFile[] }>;
  makeFiles(company: string, month: string, anyway: boolean): Promise<{ files: readonly string[]; left: number; undated: number }>;
  fileUrl(id: string): string;
  handed(id: string): Promise<unknown>;
  connection(key: string): Promise<Connection>;
  /** Null: the service could not be asked. Only a pair it knows is saved. */
  saveApp(key: string, pair: { clientId: string; clientSecret: string }): Promise<{ known: boolean | null }>;
  /** The address of the service's own sign-in. */
  signIn(key: string): Promise<{ url: string }>;
}

const BOOKS = '/api/v1/books';
const at = (path: string, ...parts: readonly string[]): string => `${BOOKS}/${[path, ...parts.map(encodeURIComponent)].join('/')}`;
const asked = (values: Readonly<Record<string, string | number | undefined>>): string => {
  const query = new URLSearchParams(Object.entries(values).flatMap(([key, value]) => (value === undefined ? [] : [[key, String(value)]])));
  return query.size === 0 ? '' : `?${query.toString()}`;
};

interface Bootstrap {
  systemActions?: readonly string[];
  nav?: { groups?: readonly { items: readonly { slug: string; connectionId?: string | null; sourceTable?: string | null }[] }[] };
}

export const SERVER: Doors = {
  state: () => api.get(BOOKS),
  me: async () => {
    const said = await api.get<Bootstrap & { data?: Bootstrap }>('/api/v1/bootstrap');
    const { systemActions = [], nav } = said.data ?? said;
    return {
      connect: systemActions.includes('manifests.manage'),
      tables: (nav?.groups ?? []).flatMap((group) => group.items.flatMap((item) => (item.sourceTable == null || item.connectionId == null || item.slug === '' ? [] : [{ connectionId: item.connectionId, table: item.sourceTable, slug: item.slug }]))),
    };
  },
  companies: (account) => api.get(at('accounts', account, 'companies')),
  open: (body) => api.post(at('company'), body),
  close: (company, anyway) => api.post(at('company', company, 'close'), { anyway }),
  startOn: (company, startDay) => api.put(at('company', company, 'start-day'), { startDay }),
  pause: (company) => api.post(at('company', company, 'pause'), {}),
  goOn: (company, hold) => api.post(at('company', company, 'go-on'), { hold }),
  lists: (company) => api.get(at('company', company, 'lists')),
  lines: (company) => api.get(at('company', company, 'lines')),
  match: (company, lines) => api.put(at('company', company, 'lines'), { lines }),
  openings: (company, startDay) => api.get(`${at('company', company, 'opening')}${asked({ startDay })}`),
  turn: (company, rule, gear) => api.put(at('company', company, 'switches', rule), { gear }),
  answer: (company, question, answer, about) => api.put(at('company', company, 'answers', question), { answer, about }),
  entries: (company, list, after) => api.get(`${at('company', company, 'entries')}${asked({ list, after })}`),
  entry: (id, asDay) => api.get(`${at('entries', id)}${asked({ asDay })}`),
  send: (id, seen, asDay) => api.post(at('entries', id, 'send'), { seen, ...(asDay === undefined ? {} : { asDay }) }),
  leaveOut: (id, reason) => api.post(at('entries', id, 'leave-out'), { reason }),
  without: (id, rows, reason) => api.post(at('entries', id, 'without'), { rows: rows.map(({ connectionId, tableName, rowKey }) => ({ connectionId, tableName, rowKey })), reason }),
  act: (id, what) => api.post(at('entries', id, what), {}),
  changeSeen: (id, change) => api.post(at('entries', id, 'seen'), { seen: change }),
  hasOffers: async () => (await api.get<{ addOns: readonly { key: string }[] }>('/api/v1/add-ons')).addOns.some((one) => one.key === 'offers'),
  proof: (company, span, page) => api.get(`${at('company', company, 'proof')}${asked({ ...span, page })}`),
  undated: (company, page) => api.get(`${at('company', company, 'undated')}${asked({ page })}`),
  seenTo: (company, span, rows, note) => api.post(at('company', company, 'seen'), { span, rows: rows.map(({ connectionId, tableName, rowKey, seen }) => ({ connectionId, tableName, rowKey, seen })), note }),
  notSeen: (company, ids) => api.post(at('company', company, 'not-seen'), { ids }),
  files: (company) => api.get(at('company', company, 'files')),
  makeFiles: (company, month, anyway) => api.post(at('company', company, 'files'), { month, anyway }),
  fileUrl: (id) => at('files', id),
  handed: (id) => api.post(at('files', id, 'handed'), {}),
  connection: (key) => api.get(`/api/v1/add-ons/${encodeURIComponent(key)}/connect/accounts`),
  saveApp: async (key, pair) => {
    const connect = `/api/v1/add-ons/${encodeURIComponent(key)}/connect`;
    // Asked first: a mistyped secret never takes the place of one that works.
    const { result } = await api.post<{ result: string }>(`${connect}/check`, { grant: 'pair', ...pair });
    if (result === 'refused' || result === 'expired') return { known: false };
    if (result === 'unreachable') return { known: null };
    await api.put(`${connect}/app`, pair);
    return { known: true };
  },
  signIn: (key) => api.post(`/api/v1/add-ons/${encodeURIComponent(key)}/connect/accounts/link`, {}),
};

export const DoorsContext = createContext<Doors>(SERVER);
export const useDoors = (): Doors => useContext(DoorsContext);
