/**
 * The few words every table of the manifest is written with.
 *
 * Every label is English here and nowhere else: `scripts/manifest.mjs` puts
 * the other languages in from `translations/manifest/`.
 */
export type Doc = Record<string, unknown>;

export const en = (text: string): Doc => ({ 'en-US': text });
const col = (type: string) => (ref: string, label: string, more: Doc = {}): Doc => ({ ref, type, label: en(label), ...more });

export const pk: Doc = { ref: 'id', type: 'int', role: 'pk' };
export const text = (ref: string, label: string, maxLength: number, more: Doc = {}): Doc => ({ ref, type: 'text', maxLength, label: en(label), ...more });
export const int = col('int');
export const bool = (ref: string, label: string, value: boolean, more: Doc = {}): Doc => ({ ref, type: 'bool', default: value, label: en(label), ...more });
export const day = col('date');
export const moment = col('timestamptz');
export const money = (ref: string, label: string, more: Doc = {}): Doc => ({ ref, type: 'money', scale: 'currency', label: en(label), ...more });
export const amount = (ref: string, label: string, more: Doc = {}): Doc => ({ ref, type: 'decimal', scale: 3, label: en(label), ...more });
export const fk = (ref: string, label: string, references: string, more: Doc = {}): Doc => ({ ref, type: 'fk', references, label: en(label), ...more });
export const choice = (ref: string, label: string, values: Record<string, string>, more: Doc = {}): Doc => {
  const { rules, ...rest } = more as { rules?: Doc };
  return { ref, type: 'enum', enum: Object.keys(values), label: en(label), ...rest, rules: { enumLabels: { labels: Object.fromEntries(Object.entries(values).map(([value, name]) => [value, en(name)])) }, ...rules } };
};

/** A column that may be empty. */
export const empty = { nullable: true } as const;
/** A column that says something about a person: read in clear only by a role that may. */
export const personal = (rules: Doc = {}): Doc => ({ nullable: true, rules: { personal: true, ...rules } });
/** A yes or a no, or a number, Adminium works out from the row itself. */
export const worked = (ref: string, label: string, formula: unknown, more: Doc = {}): Doc => {
  const { rules, ...rest } = more as { rules?: Doc };
  return { ref, type: 'int', nullable: true, label: en(label), ...rest, rules: { formula, ...rules } };
};
/** Yes (1) or no (0), worked out. */
export const yes = (ref: string, label: string, condition: Doc, more: Doc = {}): Doc => worked(ref, label, { if: [condition, 1, 0] }, more);
export const stamped = (set: unknown, on: unknown, more: Doc = {}): Doc => ({ nullable: true, rules: { stamp: { set, on, ...more } } });
export const becomes = (column: string, ...values: string[]): Doc => ({ column, values });
export const eq = (column: string, value: string | number | boolean): Doc => ({ eq: [column, value] });
export const oneOf = (column: string, ...values: string[]): Doc => (values.length === 1 ? eq(column, values[0]!) : { or: values.map((value) => eq(column, value)) });
export const all = (...conditions: Doc[]): Doc => ({ and: conditions });
export const any = (...conditions: Doc[]): Doc => ({ or: conditions });

/**
 * How far what a phone said lies from when it was heard: `then` where that is
 * more than `minutes`, `otherwise` where it is not, or where either is empty.
 * A moment told the wrong way round (before its start) is empty, never less
 * than nothing.
 */
export const isLate = (said: string, heard: string, minutes: number, then: number, otherwise: number): Doc => ({ if: [{ gt: [{ mul: [{ hoursBetween: [said, heard] }, 60] }, minutes] }, then, otherwise] });

/** A picture taken with a phone or a scan of a page, its camera data taken out as every upload's is. */
export const picture = (maxMiB: number): Doc => ({ file: { accept: ['png', 'jpeg'], maxBytes: maxMiB * 1024 * 1024 } });
/** Sent beside the values as `clientKey` (22 to 64 letters, digits, - or _), never as a column: the server keeps a hash of it and answers the first row again. */
export const sentOnce: Doc = { ref: 'client_key', type: 'text', maxLength: 64, nullable: true, unique: true, label: en('Sent once'), rules: { retryKey: true } };
export const createdAt: Doc = { ref: 'created_at', type: 'timestamptz', default: 'now', label: en('Added') };
