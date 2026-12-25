/** Somebody's phone on a real Adminium: the page's own waiting lists and questions, over the calls the dashboard makes for a page. */
import * as acts from '../pages/driver/acts.ts';
import { memoryStore, type NewLine, type QueueLine, type QueueSaved, type QueueSession, type QueueStore, type Row } from '../pages/driver/kept/offline.ts';
import { type Lists, openLists, written } from '../pages/driver/lists.ts';
import { ask, type Question } from '../pages/driver/ports.ts';
import { type Round, type Rows, roundsOf, type Stop, stopsOf } from '../pages/driver/round.ts';
import { sessionFor } from '../pages/driver/session.ts';
import { type Caller, type Reply, until } from './harness.ts';
import { NOW, T } from './world.ts';

const OPS: Record<string, string> = { empty: 'is_null', notEmpty: 'not_null' };
/** The smallest picture there is: one point. */
export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const lost = (): Error => Object.assign(new Error('no answer'), { name: 'LostReply' });
const refusal = (reply: Reply<unknown>): Error => Object.assign(new Error(reply.code), { status: reply.status, code: reply.code ?? '', details: reply.details });

export class Phone {
  /** `lose`: it is saved, and the answer never arrives. */
  line: 'on' | 'off' | 'lose' = 'on';
  at = NOW;
  stores: { acts: QueueStore; pictures: QueueStore } = { acts: memoryStore(), pictures: memoryStore() };
  lists: Lists;
  rows: Rows & { reasons: Row[] } = { runs: [], stops: [], items: [], handovers: [], tries: [], lateActs: [], reasons: [] };
  private readonly connection: string;
  private readonly ids: Record<string, string>;
  readonly caller: Caller;
  readonly id: string;
  constructor(connection: string, ids: Record<string, string>, caller: Caller, id: string) {
    this.connection = connection;
    this.ids = ids;
    this.caller = caller;
    this.id = id;
    this.lists = this.start();
  }
  private async call<B>(method: string, path: string, body?: unknown): Promise<Reply<B>> {
    if (this.line === 'off') throw lost();
    const reply = await this.caller.send<B>(method, path, body);
    if (this.line === 'lose' && method !== 'GET') throw lost();
    return reply;
  }
  private path = (table: string, id?: unknown): string => `/api/v1/data/${this.connection}/${encodeURIComponent(this.ids[T(table)]!)}${id === undefined ? '' : `/${String(id)}`}`;
  private async save(method: string, path: string, body: unknown): Promise<QueueSaved> {
    try {
      const reply = await this.call<{ data: Row }>(method, path, body);
      if (reply.status < 300) return { state: 'saved', row: reply.body.data };
      return reply.status >= 500 ? { state: 'unknown' } : { state: 'refused', error: { status: reply.status, code: reply.code ?? '', message: '', details: reply.details } };
    } catch {
      return { state: 'unknown' };
    }
  }
  private host(): QueueSession {
    return {
      connectionId: this.connection,
      now: () => new Date(this.at),
      create: (table: string, values: unknown, clientKey: string) => this.save('POST', this.path(table), { values, clientKey }),
      update: (table: string, id: unknown, values: unknown) => this.save('PATCH', this.path(table, id), { values }),
      act: (table: string, id: unknown, action: string, from: string, more?: { values?: Row }) => this.save('PATCH', this.path(table, id), { values: { ...more?.values, state: action }, from }),
      get: async (table: string, id: unknown) => {
        const reply = await this.call<{ data: Row }>('GET', this.path(table, id));
        if (reply.status === 404) return null;
        if (reply.status >= 300) throw refusal(reply);
        return reply.body.data;
      },
      list: async (table: string, { where }: { where: { column: string; op: string; value: unknown } }) => ({ rows: await this.asked({ table, filter: [where] as never }) }),
      call: async (method: string, path: string, body?: unknown) => {
        const url = new URL(path, 'http://phone');
        const table = url.searchParams.get('table');
        if (table !== null) url.searchParams.set('table', this.ids[T(table)]!);
        const reply = await this.call(method, `/api/v1${url.pathname}${url.search}`, body instanceof Blob ? Buffer.from(await body.arrayBuffer()) : body);
        if (reply.status >= 300) throw refusal(reply);
        return reply.body;
      },
    } as unknown as QueueSession;
  }
  private start(): Lists {
    return openLists(sessionFor(this.host()), this.stores, () => true);
  }
  /** The battery died; the phone is on again. */
  async dies(): Promise<void> {
    this.lists.stop();
    this.lists = this.start();
    await this.lists.acts.ready;
    await this.lists.pictures.ready;
  }
  /** One of the page's own questions. */
  async asked({ table, filter, sort = [{ column: 'id', direction: 'asc' }] }: Question): Promise<Row[]> {
    const where = filter.map((one) => one as unknown as { column: string; op: string; value?: unknown }).map(({ column, op, value }) => ({ column, op: OPS[op] ?? op, ...(value === undefined ? {} : { value }) }));
    const reply = await this.call<{ data: Row[] }>('GET', `${this.path(table)}?limit=200&order=${encodeURIComponent(sort.map((one) => `${one.column}.${one.direction}`).join(','))}${where.length === 0 ? '' : `&where=${encodeURIComponent(JSON.stringify(where.length === 1 ? where[0] : { and: where }))}`}`);
    if (reply.status >= 300) throw refusal(reply);
    return reply.body.data;
  }
  /** Everything the round's screens draw from, as they ask it. */
  async look(): Promise<void> {
    const runs = await this.asked(ask.runs(this.id));
    const ids = runs.map((run) => String(run['id']));
    const stops = ids.length === 0 ? [] : await this.asked(ask.stops(ids));
    const of = async (question: (runs: readonly string[]) => Question): Promise<Row[]> => (ids.length === 0 ? [] : this.asked(question(ids)));
    this.rows = {
      runs, stops,
      items: stops.length === 0 ? [] : await this.asked(ask.items(stops.map((stop) => String(stop['id'])))),
      handovers: await of(ask.handovers), tries: await of(ask.tries), lateActs: await of(ask.lateActs), reasons: await this.asked(ask.reasons()),
    } as never;
  }
  lines = (): readonly QueueLine[] => this.lists.acts.lines();
  rounds = (): Round[] => roundsOf(this.rows, this.lines());
  round = (id: unknown): Round => this.rounds().find((one) => one.id === String(id))!;
  stops = (run: unknown): Stop[] => stopsOf(String(run), this.rows, this.lines());
  stop = (run: unknown, n: number): Stop => this.stops(run)[n - 1]!;
  say(line: NewLine): Promise<QueueLine> {
    this.at += 60_000;
    return written(this.lists.acts, line);
  }
  hand = (stop: Stop, how: acts.Handed = { kind: 'door', byCustomer: true }) => this.say(acts.handedOver(stop, how, this.at, 'They took it'));
  async photo(stop: Stop, line: QueueLine): Promise<void> {
    const blob = new Blob([PNG], { type: 'image/png' });
    const held = await this.lists.pictures.hold(blob, { table: 'proofs', column: 'file', name: 'door.png' });
    await written(this.lists.pictures, acts.pictureOf(stop, { line: line.id, table: line.kind === 'try' ? 'tries' : 'handovers', stop: stop.id, saidAt: String(line.op.values?.['said_at']) }, 'photo', held, blob.size, this.at));
  }
  waits = (): string[] => [...this.lines(), ...this.lists.pictures.lines()].filter((line) => line.state === 'waiting' || line.state === 'sending').map((line) => line.kind);
  /** Sends until nothing waits, as a page left open does. */
  async sent(): Promise<void> {
    await until(async () => {
      await this.lists.acts.send();
      await this.lists.pictures.send();
      return this.waits().length === 0 ? true : undefined;
    }, `the phone to send ${this.waits().join(', ')}`, 60_000);
    await this.look();
  }
  refused = (): QueueLine[] => this.lines().filter((line) => line.state === 'refused');
}
