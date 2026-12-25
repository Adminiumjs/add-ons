/**
 * A SMALL STAND-IN FOR ADMINIUM, for the cases: rows in memory, the reads,
 * writes and rules of this add-on's own manifest, and the BUILT file run as
 * Adminium runs it. It holds an answer to what the manifest lets the ledger
 * write, and fails a case on a move no state allows. Whether Adminium itself
 * does the same is what the contract asks, with the same cases.
 */
import { expect } from 'vitest';
import { postingOutputSchema, rowsOutsideWrites, type PostingInput, type PostingRowsProvider } from '@adminium/add-on-contracts';

import { LEDGERS } from '../manifest/ledgers.ts';
import { TABLES } from '../manifest/index.ts';
import type { Doc } from '../manifest/words.ts';
import { berlinDay, dayBefore, type Correction, type Row, type Stage } from './stage.ts';

interface Read {
  as: string;
  table: string;
  by: { column: string; from: string | string[] }[];
  where?: { column: string; eq?: unknown; in?: unknown[] }[];
}
interface Action {
  inputs: Record<string, string>;
  reads: Read[];
}
const table = (ref: string): Doc => TABLES.find((one) => one['ref'] === ref)!;
const columns = (ref: string): Doc[] => table(ref)['columns'] as Doc[];
const moves = (ref: string): Record<string, unknown[]> | undefined => (table(ref)['states'] as { moves: Record<string, unknown[]> } | undefined)?.moves;

export interface Little extends Stage {
  /** Every row of a table, for a case that looks behind the screens. */
  all(ref: string): Row[];
  /** The most rows one read ever answered, by its name. */
  widest: Record<string, number>;
  /** The provider the next saves use: a test may put a broken one in. */
  provider: PostingRowsProvider | null;
  post(ledger: string, action: string, posting: string, phase: 'post' | 'reverse', source: { table: string; row: string }, inputs: PostingInput['lines'][number]['inputs'], round?: number): { rows: number; refused: string | null };
}

/** A moment on the hands of a clock somewhere, with no word about where: as SQLite hands it over. */
function onTheClockOf(zone: string, value: unknown): unknown {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T.*Z$/.test(value)) return value;
  const part = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(value)).map((one) => [one.type, one.value]));
  return `${part['year']!}-${part['month']!}-${part['day']!} ${part['hour']!}:${part['minute']!}:${part['second']!}`;
}

/** `clock`: the zone of a server whose database keeps moments on its own clock. */
export function littleStage(built: PostingRowsProvider, clock?: string): Little {
  const rows: Record<string, Row[]> = Object.fromEntries(TABLES.map((one) => [String(one['ref']), []]));
  const widest: Record<string, number> = {};
  let now = Date.parse('2026-12-01T08:00:00Z');
  let receipts = 0;

  /** A new row with what Adminium fills by itself: defaults, and copies of the row a link names. */
  const insert = (ref: string, values: Row): Row => {
    const row: Row = { id: rows[ref]!.length + 1 };
    for (const column of columns(ref)) if (column['ref'] !== 'id') row[String(column['ref'])] = values[String(column['ref'])] ?? column['default'] ?? null;
    for (const column of columns(ref)) {
      const copy = (column['rules'] as { copy?: { via: string; from: string } } | undefined)?.copy;
      if (copy !== undefined) row[String(column['ref'])] = rows[String(columns(ref).find((one) => one['ref'] === copy.via)!['references'])]!.find((one) => String(one['id']) === String(row[copy.via]))?.[copy.from] ?? null;
    }
    rows[ref]!.push(row);
    return row;
  };
  const settle = (): void => {
    for (const member of rows['members']!) member['young_until'] = rows['member_private']!.filter((one) => one['member_id'] === member['id']).at(-1)?.['under_18_until'] ?? null;
    for (const sheet of rows['sheets']!) {
      const own = rows['stints']!.filter((stint) => stint['sheet_id'] === sheet['id']);
      sheet['minutes'] = own.reduce((sum, stint) => sum + Number(stint['minutes']), 0);
      sheet['questions'] = own.filter((stint) => stint['state'] === 'asks').length;
      sheet['running'] = own.filter((stint) => stint['state'] === 'running').length;
    }
  };
  const move = (ref: string, row: Row, to: unknown): void => {
    const from = String(row['state']);
    if (from === to) return;
    const allowed = (moves(ref)?.[from] ?? []).map((one) => (typeof one === 'string' ? one : (one as { to: string }).to));
    expect(allowed, `${ref}: ${from} to ${String(to)}`).toContain(to);
  };

  const little: Little = {
    widest,
    provider: null,
    all: (ref) => rows[ref]!,
    post: (ledgerId, actionId, posting, phase, source, inputs, round = 1) => {
      const ledger = LEDGERS.find((one) => one['id'] === ledgerId)! as { writes: Record<string, { insert?: string[]; update?: { by: string[]; set: string[] } }>; actions: Record<string, Action> };
      const reads: Record<string, Row[]> = {};
      receipts += 1;
      const valueOf = (path: string): unknown[] => {
        const [name = '', field = '', part] = path.split('.');
        if (name === 'input') return [part === undefined ? inputs[field] : (inputs[field] as Record<string, unknown> | null)?.[part]];
        if (name === 'source') return [source.row];
        if (name === 'receipt') return [1];
        return (reads[name] ?? []).map((row) => row[field]);
      };
      for (const read of ledger.actions[actionId]!.reads) {
        const wanted = read.by.map((key) => ({ column: key.column, values: (Array.isArray(key.from) ? key.from : [key.from]).flatMap(valueOf).filter((value) => value !== null && value !== undefined).map(String) }));
        reads[read.as] = rows[read.table]!.filter((row) => wanted.every((key) => key.values.includes(String(row[key.column]))) && (read.where ?? []).every((one) => (one.in === undefined ? row[one.column] === one.eq : one.in.includes(row[one.column]))));
        widest[read.as] = Math.max(widest[read.as] ?? 0, reads[read.as]!.length);
        expect(reads[read.as]!.length, `the read ${read.as}`).toBeLessThanOrEqual(1000);
      }
      const told = (row: Row): Row => Object.fromEntries(Object.entries(row).map(([name, value]) => [name, onTheClockOf(clock!, value)]));
      const input: PostingInput = { contract: 'posting-rows@1', ledger: ledgerId, action: actionId, posting, phase, mode: 'save', origin: 'staff', now: new Date(now).toISOString(), today: berlinDay(new Date(now).toISOString()), zone: 'Europe/Berlin', currency: 'EUR', source, lines: [{ line: '', lineTable: '', inputs: (clock === undefined ? inputs : told(inputs as Row)) as never, multipliers: {}, round }], reads: (clock === undefined ? reads : Object.fromEntries(Object.entries(reads).map(([as, found]) => [as, found.map(told)]))) as never, settings: (rows['settings']![0] ?? {}) as never, written: {}, version: '1.0.0' };
      const answer = (little.provider ?? built).rows(input);
      expect(postingOutputSchema.safeParse(answer).success, JSON.stringify(answer).slice(0, 800)).toBe(true);
      expect(rowsOutsideWrites(answer, ledger.writes)).toEqual([]);
      if ((answer.refusals ?? []).length > 0) return { rows: 0, refused: answer.refusals![0]!.reason };
      const labels = new Map<string, unknown>();
      const seen = Object.entries(reads).flatMap(([as, found]) => found.map((row) => ({ ref: ledger.actions[actionId]!.reads.find((one) => one.as === as)!.table, row })));
      /** A row may only be named that a read showed, itself or by a link of a row it showed. */
      const linked = (ref: string, values: Row): void => {
        for (const column of columns(ref).filter((one) => one['type'] === 'fk')) {
          const value = values[String(column['ref'])] ?? null;
          if (value === null || typeof value === 'object') continue;
          const target = String(column['references']);
          const known = seen.some((one) => (one.ref === target && String(one.row['id']) === String(value)) || columns(one.ref).some((link) => link['type'] === 'fk' && link['references'] === target && String(one.row[String(link['ref'])]) === String(value)));
          expect(known, `${ref}.${String(column['ref'])} names ${target} ${String(value)}, which was shown`).toBe(true);
        }
      };
      for (const row of answer.rows) {
        if (row.op === 'insert') {
          const values = Object.fromEntries(Object.entries(row.values).map(([column, value]) => [column, typeof value === 'object' && value !== null ? labels.get(value['@row']) : value]));
          linked(row.table, row.values);
          const states = table(row.table)['states'] as { initial: string; starts?: string[] } | undefined;
          if (states !== undefined && values['state'] !== undefined) expect([states.initial, ...(states.starts ?? [])]).toContain(values['state']);
          const made = insert(row.table, { ...values, ...(columns(row.table).some((one) => one['ref'] === 'receipt_id') ? { receipt_id: 1 } : {}) });
          for (const set of (table(row.table)['unique'] as string[][] | undefined) ?? []) expect(rows[row.table]!.filter((one) => set.every((column) => one[column] !== null && String(one[column]) === String(made[column]))).length, `one ${row.table} for ${set.join(', ')}`).toBeLessThanOrEqual(1);
          if (row.label !== undefined) labels.set(row.label, made['id']);
        } else {
          linked(row.table, row.set);
          expect(seen.some((one) => one.ref === row.table && String(one.row['id']) === String(row.key['id'])), `${row.table} ${String(row.key['id'])} was shown`).toBe(true);
          const found = rows[row.table]!.find((one) => String(one['id']) === String(row.key['id']))!;
          if (row.set['state'] !== undefined) move(row.table, found, row.set['state']);
          Object.assign(found, row.set);
        }
      }
      settle();
      return { rows: answer.rows.length, refused: null };
    },
    at: async (moment) => {
      now = Date.parse(moment);
      for (const stint of rows['stints']!) if (stint['state'] === 'running' && stint['ask_at'] !== null && Date.parse(String(stint['ask_at'])) <= now) Object.assign(stint, { state: 'asks', question: 'no-out' });
      settle();
    },
    person: async (name, places = ['A'], under18Until) => {
      if (rows['settings']!.length === 0) insert('settings', {});
      if (rows['places']!.length === 0) for (const place of ['A', 'B']) insert('places', { name: place, time_zone: 'Europe/Berlin' });
      const person = insert('people', { short_name: name });
      const out = { A: null, B: null } as Record<'A' | 'B', unknown>;
      for (const place of places) {
        out[place] = insert('members', { place_id: place === 'A' ? 1 : 2, person_id: person['id'], active: true })['id'];
        if (under18Until !== undefined) insert('member_private', { member_id: out[place], under_18_until: under18Until });
      }
      return out;
    },
    shift: async (member, starts, ends) => insert('shifts', { member_id: member, day: berlinDay(starts), starts_at: starts, ends_at: ends, state: 'assigned' })['id'],
    tap: async (member, kind, saidAt, more = {}) => {
      const on = more.on ?? berlinDay(saidAt);
      const row = insert('taps', { member_id: member, kind, said_at: saidAt, said_on: on, said_prev: dayBefore(on), said_next: dayBefore(on, -1), break_said: more.breakSaid ?? false, late: more.late ?? false, doubt: more.doubt ?? null, via: more.via ?? 'tablet', received_at: new Date(now).toISOString() });
      const said = little.post('hours', 'tap', 'worked-out', 'post', { table: 'taps', row: String(row['id']) }, { member: member as number, person: row['person_id'] as number, kind, on, before: row['said_prev'] as string, after: row['said_next'] as string });
      expect(said.refused, 'a tap is never refused').toBeNull();
      return row['id'];
    },
    correct: async (member, ask: Correction) => {
      const row = insert('corrections', { member_id: member, stint_id: ask.stint ?? null, what: ask.what ?? 'times', day: ask.day, in_at: ask.in ?? null, out_at: ask.out ?? null, break_minutes: ask.pause ?? 0, reason: ask.reason ?? 'Because', state: 'applied', decided_at: new Date(now).toISOString() });
      const said = little.post('hours', 'correct', 'applied', 'post', { table: 'corrections', row: String(row['id']) }, { member: member as number, person: row['person_id'] as number, stint: (ask.stint ?? null) as number, what: row['what'] as string, day: ask.day, came: ask.in ?? null, left: ask.out ?? null, pause: ask.pause ?? 0, why: row['reason'] as string });
      if (said.refused !== null) throw new Error(`refused: ${said.refused}`);
      return row['id'];
    },
    approve: async (id) => {
      const sheet = rows['sheets']!.find((one) => one['id'] === id)!;
      expect([sheet['questions'], sheet['running']]).toEqual([0, 0]);
      move('sheets', sheet, 'approved');
      sheet['state'] = 'approved';
    },
    settings: async (values) => void Object.assign(rows['settings']![0]!, values),
    stints: async (member) => rows['stints']!.filter((one) => one['member_id'] === member).sort((a, b) => String(a['day']).localeCompare(String(b['day'])) || String(a['in_at']).localeCompare(String(b['in_at']))),
    versions: async (stint) => rows['stint_versions']!.filter((one) => one['stint_id'] === stint),
    sheets: async (member) => rows['sheets']!.filter((one) => one['member_id'] === member).sort((a, b) => String(a['from_day']).localeCompare(String(b['from_day']))),
    member: async (member) => rows['members']!.find((one) => one['id'] === member)!,
    taps: async (member) => rows['taps']!.filter((one) => one['member_id'] === member),
  };
  return little;
}
