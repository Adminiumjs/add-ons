/**
 * A BATCH IN FIGURES: what came in, what is here, and where the rest went.
 *
 * The parts are sums of its movements by kind, made by the database, so a
 * batch of ten thousand sales opens as fast as one of ten; what is here is
 * read from its levels. Goods given back come off what was sold, a move
 * between two places changes nothing.
 */
import { api } from '../shared/host.ts';
import { milli } from '../shared/amounts.ts';

export type Part = 'sold' | 'used' | 'off' | 'back' | 'gone' | 'found';
export interface Figures {
  /** What came in: made, received or there at the start. */
  came: number;
  /** Whether it was made here (else bought). */
  made: boolean;
  parts: { part: Part; qty: number }[];
}

const OUT: Readonly<Record<string, Part>> = { sold: 'sold', returned: 'sold', used: 'used', consumed: 'used', written_off: 'off', sent_back: 'back' };
const IN = ['opening', 'received', 'made'];

/** `sums`: the signed sum of the movements of each kind, in thousandths. */
export function figuresOf(sums: Readonly<Record<string, number>>): Figures {
  const parts = new Map<Part, number>();
  let came = 0;
  for (const [kind, qty] of Object.entries(sums)) {
    if (IN.includes(kind)) came += qty;
    const part = OUT[kind];
    if (part !== undefined) parts.set(part, (parts.get(part) ?? 0) - qty);
  }
  const counted = sums['adjusted'] ?? 0;
  if (counted !== 0) parts.set(counted < 0 ? 'gone' : 'found', Math.abs(counted));
  const order: Part[] = ['sold', 'used', 'off', 'back', 'gone', 'found'];
  return { came, made: (sums['made'] ?? 0) > 0, parts: order.flatMap((part) => ((parts.get(part) ?? 0) > 0 ? [{ part, qty: parts.get(part) as number }] : [])) };
}

/** Adminium answers one figure as `value`, several as `values` by their alias. */
interface Answer {
  result?: { items?: { key: string | null; value?: number; values?: { qty?: number; n?: number } }[] };
}
export interface Sums {
  qty: Record<string, number>;
  count: Record<string, number>;
}

/** The movements of these levels, added up by kind: how much, and how many rows. */
export async function sumsOf(kit: { connectionId: string; movements: string }, levelIds: readonly string[]): Promise<Sums> {
  const out: Sums = { qty: {}, count: {} };
  if (levelIds.length === 0) return out;
  const answer = await api.post<Answer>('/api/v1/widget-data/query', {
    descriptor: {
      kind: 'table-query',
      connectionId: kit.connectionId,
      source: { name: kit.movements, type: 'table' },
      shape: 'categorical',
      groupBy: ['kind'],
      aggregations: [{ fn: 'sum', column: 'qty', alias: 'qty' }, { fn: 'count', alias: 'n' }],
      // By level and not by batch: that is the way the rows are found without reading all of them.
      filters: [{ column: 'level_id', op: 'in', value: [...levelIds] }],
      limit: 50,
    },
  });
  for (const item of answer.result?.items ?? []) {
    if (item.key === null) continue;
    out.qty[item.key] = milli(item.values?.qty);
    out.count[item.key] = Number(item.values?.n ?? 0);
  }
  return out;
}

/** How Adminium names the group of the rows whose column is empty. */
const NONE = '__null';

/** How many of the movements name no paper, by the app that keeps the number: null for those from before papers were noted. */
export type Unnamed = readonly { app: string | null; n: number }[];

export async function unnamedOf(kit: { connectionId: string; movements: string }, levelIds: readonly string[], kinds: readonly string[]): Promise<Unnamed> {
  if (levelIds.length === 0) return [];
  const answer = await api.post<Answer>('/api/v1/widget-data/query', {
    descriptor: {
      kind: 'table-query',
      connectionId: kit.connectionId,
      source: { name: kit.movements, type: 'table' },
      shape: 'categorical',
      groupBy: ['by_app'],
      aggregations: [{ fn: 'count', alias: 'n' }],
      filters: [{ column: 'level_id', op: 'in', value: [...levelIds] }, { column: 'kind', op: 'in', value: [...kinds] }, { column: 'source_row', op: 'is_null' }],
      limit: 50,
    },
  });
  return (answer.result?.items ?? []).map((item) => ({ app: item.key === null || item.key === '' || item.key === NONE ? null : item.key, n: Number(item.value ?? 0) })).filter((one) => one.n > 0);
}
