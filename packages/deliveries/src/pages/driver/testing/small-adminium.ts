/**
 * AN ADMINIUM OF A FEW LINES, for the tests of what a phone keeps: one row for
 * each key, one first word on each stop in a round, states that only move the
 * ways a driver may move them, and a round that can be given to somebody else.
 * The real one is asked the same in the contract.
 */
import type { QueueSaved, QueueSession, Row } from '../kept/offline.ts';

export type Line = 'on' | 'off' | 'lose';
const refused = (code: string, status = 409): QueueSaved => ({ state: 'refused', error: { status, code, message: code } });

/** As the host's own session says that nothing came back. */
const noLine = (): Error => Object.assign(new Error('no line'), { name: 'LostReply' });

export class SmallAdminium {
  line: Line = 'on';
  /** Every create, change and file as it reached the server, in order. */
  heard: string[] = [];
  tables: Record<string, Row[]> = { runs: [], stops: [], stop_items: [], handovers: [], tries: [], proofs: [], late_acts: [], vehicle_faults: [] };
  /** Rounds that are no longer this driver's. */
  given = new Set<number>();
  /** Holds each file until it is let go: a picture that takes long. */
  slow: Promise<void> | null = null;
  private keys = new Map<string, Row>();
  private next = 100;

  constructor(stops: number) {
    this.tables['runs'] = [{ id: 1, name: 'North', state: 'ready', driver_id: 'ali', day: '2027-03-11' }];
    this.tables['stops'] = Array.from({ length: stops }, (_, at) => ({ id: 11 + at, run_id: 1, position: at + 1, name: `Customer ${String(at + 1)}`, state: 'planned', recalled: false }));
    this.tables['stop_items'] = this.tables['stops'].map((stop) => ({ id: Number(stop['id']) + 100, stop_id: stop['id'], name: 'Box', quantity: 2, short: 0, damaged: 0 }));
  }
  rows(table: string): Row[] {
    return this.tables[table] ?? [];
  }
  private find(table: string, id: unknown): Row | undefined {
    const row = this.rows(table).find((one) => String(one['id']) === String(id));
    const run = table === 'runs' ? row?.['id'] : row?.['run_id'];
    return row === undefined || this.given.has(Number(run)) ? undefined : row;
  }
  /** Somebody at the office or on another phone. */
  put(table: string, values: Row): Row {
    const row = { id: (this.next += 1), received_at: new Date(1_800_000_000_000 + this.next * 1000).toISOString(), ...values };
    (this.tables[table] ??= []).push(row);
    return row;
  }
  private take(table: string, values: Row): QueueSaved {
    if (table === 'handovers' || table === 'tries') {
      const stop = this.find('stops', values['stop_id']);
      if (stop === undefined) return refused('FK_NOT_VISIBLE', 422);
      if (values['replaces_id'] === undefined && this.rows(table).some((one) => one['stop_id'] === stop['id'])) return refused('UNIQUE_VIOLATION');
      if (table === 'tries' && stop['state'] === 'delivered') return refused('POSTING_REFUSED');
      stop['state'] = table === 'handovers' ? 'delivered' : 'failed';
      return { state: 'saved', row: this.put(table, { ...values, run_id: stop['run_id'], by_name: 'Ali' }) };
    }
    if (table === 'proofs') {
      const of = values['handover_id'] ?? values['try_id'];
      if (of === undefined || typeof of === 'object') return refused('FK_NOT_FOUND', 422);
    }
    return { state: 'saved', row: this.put(table, values) };
  }
  private async reply(work: () => QueueSaved): Promise<QueueSaved> {
    if (this.line === 'off') return { state: 'unknown' };
    const done = work();
    return this.line === 'lose' ? { state: 'unknown' } : done;
  }
  session(): QueueSession {
    return {
      connectionId: 'c1',
      now: () => new Date(),
      create: (table, values, key) =>
        this.reply(() => {
          const had = this.keys.get(key);
          if (had !== undefined) return { state: 'saved', row: had };
          this.heard.push(`${table}:${String(values['stop_id'] ?? values['stop_ref'] ?? values['handover_id'] ?? values['try_id'] ?? values['text'] ?? '')}`);
          const saved = this.take(table, values);
          if (saved.state === 'saved') this.keys.set(key, saved.row);
          return saved;
        }),
      update: (table, id, values) =>
        this.reply(() => {
          const row = table === 'stop_items' ? this.rows(table).find((one) => one['id'] === id) : this.find(table, id);
          if (row === undefined) return refused('NOT_FOUND', 404);
          this.heard.push(`${table}:${String(id)}`);
          return { state: 'saved', row: Object.assign(row, values) };
        }),
      act: (table, id, action, from, more) =>
        this.reply(() => {
          const row = this.find(table, id);
          if (row === undefined) return refused('NOT_FOUND', 404);
          if (row['state'] !== from) return refused('STATE_MOVE_REFUSED');
          this.heard.push(`${table}:${String(id)}:${action}`);
          return { state: 'saved', row: Object.assign(row, more?.values, { state: action }) };
        }),
      get: async (table, id) => {
        if (this.line !== 'on') throw noLine();
        return this.find(table, id) ?? null;
      },
      list: async (table, query) => {
        if (this.line !== 'on') throw noLine();
        const where = query?.where;
        return { rows: this.rows(table).filter((row) => !this.given.has(Number(row['run_id'])) && (where === undefined || String(row[where.column]) === String(where.value))) };
      },
      call: async <T,>(method: string, path: string) => {
        await this.slow;
        if (this.line === 'off') throw noLine();
        this.heard.push(`${method} ${path.split('?')[0]!}`);
        return { data: { id: `file-${String((this.next += 1))}` } } as T;
      },
    };
  }
}
