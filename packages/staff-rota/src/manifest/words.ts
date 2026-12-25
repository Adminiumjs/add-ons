/**
 * HOW THE MANIFEST IS WRITTEN: small helpers for its columns and its words.
 *
 * A label is written once, in English. The other languages stand in
 * `translations/manifest/`, and the build puts them beside the English.
 */
export type Doc = Record<string, unknown>;

/** A label in every language: the English here, the rest from `translations/manifest/`. */
export const words = (english: string): Record<string, string> => ({ 'en-US': english });
/** A message of this add-on, with its English. */
export const message = (key: string, fallback: string): Doc => ({ key: `addon.staff-rota.${key}`, fallback });

export const empty = { nullable: true } as const;

export const pk: Doc = { ref: 'id', type: 'int', role: 'pk' };
/** When the row was made; nobody types it. */
export const madeAt: Doc = { ref: 'created_at', type: 'timestamptz', nullable: true, label: words('Made at'), rules: { stamp: { set: 'now', on: 'create', strict: true } } };

export const text = (ref: string, label: string, maxLength: number, more: Doc = {}): Doc => ({ ref, type: 'text', maxLength, label: words(label), ...more });
export const int = (ref: string, label: string, more: Doc = {}): Doc => ({ ref, type: 'int', label: words(label), ...more });
/** A number of hours, to the quarter of an hour and finer. */
export const hours = (ref: string, label: string, value: number, most = 24): Doc => ({ ref, type: 'decimal', scale: 2, default: value, label: words(label), rules: { validation: { min: 0, max: most } } });
export const bool = (ref: string, label: string, value: boolean, more: Doc = {}): Doc => ({ ref, type: 'bool', default: value, label: words(label), ...more });
export const date = (ref: string, label: string, more: Doc = {}): Doc => ({ ref, type: 'date', label: words(label), ...more });
export const moment = (ref: string, label: string, more: Doc = {}): Doc => ({ ref, type: 'timestamptz', label: words(label), ...more });
export const fk = (ref: string, label: string, references: string, more: Doc = {}): Doc => ({ ref, type: 'fk', references, label: words(label), ...more });
/** One of a few values, each with what a person calls it. */
export const one = (ref: string, label: string, values: Readonly<Record<string, string>>, more: Doc = {}): Doc => {
  const { rules, ...rest } = more as { rules?: Doc };
  return { ref, type: 'enum', enum: Object.keys(values), label: words(label), ...rest, rules: { ...(rules ?? {}), enumLabels: { labels: Object.fromEntries(Object.entries(values).map(([value, said]) => [value, words(said)])) } } };
};
/** A person who signs in to Adminium. */
export const account = (ref: string, label: string, rules: Doc = {}): Doc => ({ ref, type: 'text', maxLength: 36, nullable: true, label: words(label), rules: { staff: true, ...rules } });
/** A time of day, `HH:MM`. */
export const clockTime = (ref: string, label: string, more: Doc = {}): Doc => text(ref, label, 5, more);

/** A value of the row a link names, kept in step with it. */
export const follows = (via: string, from: string): Doc => ({ copy: { via, from, mode: 'always', follow: true, clearsWithLink: true } });
/** A value of the row a link names, as it was when the row was made. */
export const taken = (via: string, from: string): Doc => ({ copy: { via, from, mode: 'always' } });
/**
 * What it was before stands in Adminium's audit log and not in the row's own
 * history, which everybody reads who reads the row: a colleague reads a shift
 * as it is, never what it was.
 */
export const quietly = (column: Doc): Doc => ({ ...column, rules: { ...((column['rules'] as Doc | undefined) ?? {}), history: 'audit' } });
/** Who did it, or when: written by Adminium when the state changes, and by nobody else. */
export const stamped = (set: 'now' | 'user-id', column: string, values: readonly string[]): Doc => ({ stamp: { set, on: { column, values: [...values] }, strict: true } });
/** The day the years a row is kept are counted from. One name on every table of hours, so that all of a week goes in one night. */
export const keptFrom = (rules: Doc): Doc => date('kept_from', 'Kept from', { nullable: true, hidden: true, rules });
/** A day of the row itself. */
export const sameDay = (day: string): Doc => ({ stamp: { set: { addDays: { date: day, days: 0 } }, on: 'create', strict: true } });
export const personal = { personal: true } as const;
/** Invented by the sample, and once somebody has put them away, in no list any more. Empty on everything real. */
export const OF_SAMPLE = { here: 'Of the sample', away: 'Put away' } as const;
export const ofSample = (rules?: Doc): Doc => one('sample', 'Of the sample', OF_SAMPLE, { nullable: true, hidden: true, ...(rules === undefined ? {} : { rules }) });

/** The receipts of one ledger: exactly the columns Adminium writes, and no other. */
export const receipts = (ref: string, label: string, plural: string): Doc => ({
  ref,
  label: words(label),
  labelPlural: words(plural),
  columns: [
    pk,
    text('source_table', 'Source table', 96, { rules: { tableRef: true } }),
    text('source_row', 'Source row', 64),
    text('source_line', 'Source line', 64),
    text('line_table', 'Line table', 96, { rules: { tableRef: true } }),
    text('ledger', 'Ledger', 40),
    text('action', 'Action', 40),
    text('posting', 'Rule', 40),
    { ref: 'phase', type: 'enum', enum: ['reserve', 'post', 'reverse'], label: words('Phase') },
    int('round', 'Round'),
    { ref: 'state', type: 'enum', enum: ['planned', 'unplanned'], label: words('State') },
    int('rows', 'Rows'),
    text('add_on_version', 'Version', 32),
    { ref: 'origin', type: 'enum', enum: ['staff', 'public', 'system'], label: words('Origin') },
    text('by', 'By', 64),
    moment('at', 'At'),
    moment('held_until', 'Held until', empty),
  ],
});
/** The receipt a row was written under. */
export const receiptOf = (table: string): Doc => fk('receipt_id', 'Receipt', table, empty);
