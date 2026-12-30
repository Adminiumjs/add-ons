/**
 * WHAT THE SCREENS WORK OUT, AND NO MORE. Which card is on top, what a person
 * may do with a document, which days a month has. No clock and no dice: the
 * day it is comes in from outside. No amount is ever added up here.
 */
import type { BooksLine, BooksLists, BooksState, Company, Entry, EntryView, Figures, ProofApp, ProofList, RowRef, Span } from './doors.ts';
import type { BooksKind } from './service.ts';

/** The practice books of a developer's server have keys of their own, and belong to whichever add-on is being tried. */
export const PRACTICE: Readonly<Record<BooksKind, string>> = { service: 'demo', file: 'demo-file' };

/** Whose the open books are: this add-on's, or the name and key of the one that has them. */
export function ownerOf(state: BooksState, service: { key: string; kind: BooksKind }): { mine: true } | { mine: false; key: string | null; name: string } {
  const { company } = state;
  // An account that was taken away says nothing any more: the line is still this add-on's to connect again.
  if (company === null || (company.byFile === (service.kind === 'file') && (company.addOn === null || company.addOn === service.key || company.addOn === PRACTICE[service.kind]))) return { mine: true };
  const other = company.byFile ? state.files.find((one) => one.key === company.addOn) : state.accounts.find((one) => one.id === company.accountId);
  return { mine: false, key: company.addOn, name: other?.name ?? company.name };
}
export const accountOf = (state: BooksState, service: { key: string }): BooksState['accounts'][number] | undefined => {
  const held = state.accounts.filter((one) => one.key === service.key || one.key === PRACTICE.service);
  return held.find((one) => one.signedIn) ?? held[0];
};
export const writerOf = (state: BooksState, service: { key: string }): BooksState['files'][number] | undefined => state.files.find((one) => one.key === service.key) ?? state.files.find((one) => one.key === PRACTICE.file);

export type Mark = 'sent' | 'look' | 'needs' | 'moving' | 'invoice' | 'unsure' | 'changed' | 'out';
/** What an entry's chip says. */
export function markOf(entry: Pick<Entry, 'state' | 'drift' | 'waitsFor'>): Mark {
  if (entry.state === 'approved' && entry.waitsFor !== null) return 'invoice';
  switch (entry.state) {
    case 'sent':
      return entry.drift === null ? 'sent' : 'changed';
    case 'prepared':
      return 'look';
    case 'needs-you':
    case 'closed-month':
      return 'needs';
    case 'unsure':
      return 'unsure';
    case 'left-out':
      return 'out';
    default:
      return 'moving';
  }
}

/** What the comparison of the last weeks found that no entry says. Undefined: it is not known. */
export interface Beside {
  differ: number;
  tried: number;
  undated: number;
}
export type Headline = 'stopped' | 'needs' | 'look' | 'moving' | 'no-app' | 'off' | 'nothing-yet' | 'all-sent' | 'nothing-waits';

/**
 * The one sentence on top. "All sent" is said only where every list that can
 * hold something is empty AND the comparison was made and found nothing: while
 * it is not known, the page says that nothing waits for the person, and no
 * more than that.
 */
export function headlineOf(company: Pick<Company, 'hold' | 'counts' | 'rules' | 'trouble' | 'questions'>, open: number, beside: Beside | undefined): Headline {
  const { counts, rules } = company;
  if (company.hold !== null) return 'stopped';
  if (counts['needs-you'] > 0) return 'needs';
  if (rules.length === 0 && counts.waiting === 0 && counts['on-its-way'] === 0 && counts.sent === 0) return 'no-app';
  if (rules.every((one) => one.gear === 'off') && counts.waiting === 0 && counts['on-its-way'] === 0 && counts.sent === 0) return 'off';
  const asked = rules.some((one) => one.gear !== 'off' && one.waits.length > 0);
  if (counts.waiting > 0 || counts.changed > 0 || open > 0 || asked || (beside !== undefined && beside.differ + beside.tried + beside.undated > 0)) return 'look';
  if (counts['on-its-way'] > 0) return 'moving';
  if (counts.sent === 0) return 'nothing-yet';
  return beside === undefined || company.trouble !== null ? 'nothing-waits' : 'all-sent';
}

export const isMatched = (line: Pick<BooksLine, 'account' | 'taxed' | 'taxCode'>): boolean => line.account !== null && (!line.taxed || line.taxCode !== null);

export const GROUPS = ['sales', 'debts', 'money'] as const;
const FITS: Readonly<Record<string, readonly string[]>> = { sales: ['sales', 'income'], debts: ['debt'], money: ['money'] };
/** Whether an account is of the kind a line of this group goes to. One of another kind is offered all the same, and says so. */
export const fits = (group: string, use: string): boolean => FITS[group]?.includes(use) ?? true;

/**
 * The tax codes a line may have: of its own rate, where it is one rate's. A
 * code whose rate is not known (New York's 8.875 % is finer than is compared
 * here) is somebody's tax, so it is none for what is sold without any.
 */
export const codesFor = (line: Pick<BooksLine, 'rateBp'>, lists: Pick<BooksLists, 'taxCodes'>): BooksLists['taxCodes'] => lists.taxCodes.filter((one) => (line.rateBp === null ? one.rateBp !== null : one.rateBp === null ? line.rateBp !== 0 : one.rateBp === line.rateBp));
/** A code that was chosen and is offered no longer: put away there, or never right for this line. It has to be chosen anew. */
export const codeGone = (line: Pick<BooksLine, 'rateBp' | 'taxed' | 'taxCode'>, lists: Pick<BooksLists, 'taxCodes'>): boolean => line.taxed && line.taxCode !== null && !codesFor(line, lists).some((one) => one.id === line.taxCode);

/** What a line is, from its name: `seller:sales.1900` is sales at 19 %, `online:stripe` is online payments through Stripe. */
export function lineName(line: string): { key: string; rateBp: number | null; by: string | null } {
  const plain = line.startsWith('m.') ? line.slice(2) : line;
  if (plain.startsWith('online:')) return { key: 'online', rateBp: null, by: plain.slice('online:'.length) };
  const [key = '', rate] = plain.slice(plain.indexOf(':') + 1).split('.');
  return { key, rateBp: rate !== undefined && /^\d+$/.test(rate) ? Number(rate) : null, by: null };
}

/** The figures of a row, side by side: what was sold with its tax, and how it was paid. A rate that was used is no amount. */
export function sidesOf(figures: Figures): { sales: { line: string; net: number; tax: number }[]; money: { line: string; amount: number }[] } {
  const all = Object.entries(figures).sort(([a], [b]) => (a < b ? -1 : 1));
  return {
    sales: all.flatMap(([line, one]) => (typeof one === 'number' ? [] : [{ line, net: one[0] ?? 0, tax: one[1] ?? 0 }])),
    money: all.flatMap(([line, one]) => (typeof one === 'number' && line.startsWith('m.') ? [{ line, amount: one }] : [])),
  };
}

/** What a person may do with an entry now. The server decides; this only leaves away what it would refuse. */
export type Wish = 'send' | 'send-today' | 'without' | 'real-sale' | 'collective-contact' | 'put-back' | 'same' | 'look-again' | 'leave-out' | 'by-hand' | 'match';
/** `hand`: a line in it never stands in a file, so matching it helps nobody. */
export function wishesOf({ entry, now, collective }: Pick<EntryView, 'entry' | 'now' | 'collective'>, hand = false): readonly Wish[] {
  if (entry.state === 'left-out') return entry.code === 'test-payment' && entry.reason === null ? ['real-sale'] : entry.reason === null ? [] : ['put-back'];
  if (!['prepared', 'needs-you', 'closed-month'].includes(entry.state)) return [];
  const out: Wish[] = [];
  // Whatever was asked for and never answered may be there: nothing but looking again, or saying so, is safe.
  if (entry.unknown && !entry.there) return ['look-again'];
  if (entry.state === 'needs-you' && (entry.there || (entry.code === 'number-used' && entry.ref !== null))) out.push('same');
  if (entry.state === 'closed-month') out.push('send-today', 'by-hand');
  else if (now?.ok === true && now.never === null && !entry.there) out.push('send');
  else if (now?.ok === false && now.code === 'no-match') out.push(hand ? 'by-hand' : 'match');
  else if (now?.ok === false && entry.kind === 'takings' && now.rows.length > 0) out.push('without');
  if (collective === true) out.push('collective-contact');
  if (!entry.unknown) out.push('leave-out');
  return out;
}

/** The lists of the comparison a person can see to by hand. What goes by itself, or is only told, is none. */
export const SEE_TO: ReadonlySet<ProofList | 'rows'> = new Set(['differ', 'apart', 'tried', 'rows'] as const);
export const PROOF_ORDER = ['differ', 'waiting', 'apart', 'tried', 'open', 'unentered', 'seen', 'real'] as const;
export const PROOF_PAGE = 100;
export const pagesOf = (counts: readonly number[]): number => Math.max(1, ...counts.map((one) => Math.ceil(one / PROOF_PAGE)));
export const lengthsOf = (apps: readonly Pick<ProofApp, 'whole'>[]): number[] => apps.flatMap((app) => PROOF_ORDER.map((list) => app.whole[list]?.count ?? 0));

const pad = (n: number): string => String(n).padStart(2, '0');
export const monthOf = (day: string): string => day.slice(0, 7);
export const shiftDays = (day: string, by: number): string => {
  const [year, month, of] = day.split('-').map(Number) as [number, number, number];
  const moved = new Date(Date.UTC(year, month - 1, of + by));
  return `${String(moved.getUTCFullYear())}-${pad(moved.getUTCMonth() + 1)}-${pad(moved.getUTCDate())}`;
};
export const lastDay = (month: string): string => shiftDays(`${nextMonth(month)}-01`, -1);
export const nextMonth = (month: string): string => {
  const [year, of] = month.split('-').map(Number) as [number, number];
  return of === 12 ? `${String(year + 1)}-01` : `${String(year)}-${pad(of + 1)}`;
};
/** The months from the first day on, the newest first. */
export function monthsSince(startDay: string, today: string): string[] {
  const out: string[] = [];
  for (let month = monthOf(startDay); month <= monthOf(today) && out.length < 240; month = nextMonth(month)) out.unshift(month);
  return out;
}
/** The days of a month that are these books'. */
export const spanOf = (month: string, startDay: string): Span => ({ from: `${month}-01` < startDay ? startDay : `${month}-01`, to: lastDay(month) });
/** The month the first page speaks of: the last one that is over, or the first while none is. */
export const lastMonthOf = (startDay: string, today: string): string => monthsSince(startDay, today)[1] ?? monthOf(startDay);
export const inSpan = (day: string, span: Span): boolean => day >= span.from && day <= span.to;

/** The page of a row's own table, where this person has one. */
export const recordPath = (tables: readonly { connectionId: string; table: string; slug: string }[], row: RowRef): string | null => {
  // `@cards` is no row: it is what is left over on all the gift cards.
  if (row.rowKey.startsWith('@')) return null;
  const page = tables.find((one) => one.connectionId === row.connectionId && one.table === row.tableName);
  return page === undefined ? null : `/p/${encodeURIComponent(page.slug)}/r/${encodeURIComponent(row.rowKey)}`;
};
type Row = EntryView['rows'][number];
/** The rows of an entry, each once: one row stands in it with several of its figures. */
export function rowsIn(rows: readonly Row[]): (Omit<Row, 'aspect' | 'figures'> & { figures: Figures[] })[] {
  const out = new Map<string, Omit<Row, 'aspect' | 'figures'> & { figures: Figures[] }>();
  for (const { connectionId, tableName, rowKey, label, figures } of rows) {
    const name = `${connectionId} ${tableName} ${rowKey}`;
    const held = out.get(name) ?? { connectionId, tableName, rowKey, label, figures: [] };
    if (Object.keys(figures).length > 0) held.figures.push(figures);
    out.set(name, held);
  }
  return [...out.values()];
}
