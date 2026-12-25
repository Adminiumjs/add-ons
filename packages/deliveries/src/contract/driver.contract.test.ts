/**
 * THE DRIVER'S PHONE AGAINST A REAL ADMINIUM: the questions its screens ask
 * and the two waiting lists they run, with the line cut where it hurts. Each
 * as themselves: a driver, a second one, the planner; nobody here is an
 * administrator to do what they do.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import * as acts from '../pages/driver/acts.ts';
import { momentOf } from '../pages/driver/clock.ts';
import { memoryStore, type NewLine, type QueueLine, type QueueSaved, type QueueSession, type QueueStore, type Row } from '../pages/driver/kept/offline.ts';
import { type Lists, openLists, written } from '../pages/driver/lists.ts';
import { ask, type Question } from '../pages/driver/ports.ts';
import { comesBack, metaOf, type Round, type Rows, roundsOf, type Stop, stopsOf, sums } from '../pages/driver/round.ts';
import { sessionFor } from '../pages/driver/session.ts';
import { type Caller, ENGINES, ok, type Reply, until } from './harness.ts';
import { type Business, dayOf, HOUR, iso, NOW, open, put, round, T, typed, van, yes } from './world.ts';

const OPS: Record<string, string> = { empty: 'is_null', notEmpty: 'not_null' };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const lost = (): Error => Object.assign(new Error('no answer'), { name: 'LostReply' });
const refusal = (reply: Reply<unknown>): Error => Object.assign(new Error(reply.code), { status: reply.status, code: reply.code ?? '', details: reply.details });

/** Somebody's phone: the page's own waiting lists, over the calls the dashboard makes for a page. */
class Phone {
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

describe.each(ENGINES)("the driver's phone, on %s", (engine) => {
  let b: Business;
  let ali: Phone;
  let mia: Phone;
  let reasons: Record<string, string>;
  let hour = 0;
  beforeAll(async () => {
    b = await open(engine, 20);
    const { model } = ok(await b.world.root.send<{ model: { tables: { id: string; name: string }[] } }>('GET', `/api/v1/connections/${b.world.connection}/schema`));
    const ids = Object.fromEntries(model.tables.map((table) => [table.name, table.id]));
    ali = new Phone(b.world.connection, ids, b.ali, b.aliId);
    mia = new Phone(b.world.connection, ids, b.mia, b.miaId);
    reasons = Object.fromEntries((await ali.asked(ask.reasons())).map((row) => [String(row['code']), String(row['id'])]));
  });
  afterAll(async () => {
    for (const phone of [ali, mia]) phone?.lists.stop();
    await b?.world.close();
  });
  const office = () => b.as(b.planner);
  /** A round of the driver's, let out by the planner; each at another hour, so that no two hold a driver at once. */
  const letOut = async (phone: Phone, names: string[], stopValues: Row = {}): Promise<{ run: Row; vehicle: Row; stops: Row[] }> => {
    const vehicle = await van(b);
    const run = await round(b, vehicle, phone.id, { starts_at: iso(NOW + hour * HOUR), ends_at: iso(NOW + (hour + 1) * HOUR) });
    hour += 1;
    const stops: Row[] = [];
    for (const [at, name] of names.entries()) {
      const stop = await typed(b, name, stopValues);
      for (const goods of ['Vegetable box', 'Milk']) await office().make('stop_items', { stop_id: stop['id'], name: goods, quantity: 2 });
      stops.push(await put(b, stop, run, at + 1));
    }
    await office().set('runs', run['id'], { state: 'ready' });
    await phone.look();
    return { run, vehicle, stops };
  };
  const begin = async (phone: Phone, run: Row): Promise<void> => {
    await phone.say(acts.startRound(phone.round(run['id']), phone.at, 'Round started'));
    await phone.sent();
  };
  /** Done and out of the way of the next one. */
  const end = async (phone: Phone, run: Row): Promise<void> => {
    for (const stop of phone.stops(run['id'])) if (!stop.recalled && stop.last === null) await phone.hand(stop);
    await phone.say(acts.finishRound(phone.round(run['id']), phone.at, 'Round finished'));
    await phone.sent();
  };

  it('asks only what a driver may read, and reads no other driver’s', async () => {
    const { run, vehicle, stops } = await letOut(ali, ['A1', 'A2']);
    expect(ali.rounds()).toMatchObject([{ id: String(run['id']), state: 'ready', name: 'North' }]);
    expect(ali.stops(run['id'])).toMatchObject([
      { n: 1, reference: 'A1', name: 'Anna Berger', line1: 'Lindenweg 4', phone: '+49 8631 000000', note: 'Ring twice', now: 'open', hasMail: true, goods: [{ name: 'Vegetable box', quantity: 2 }, { name: 'Milk', quantity: 2 }] },
      { n: 2, reference: 'A2' },
    ]);
    expect(await ali.asked(ask.vans([String(vehicle['id'])]))).toMatchObject([{ plate: vehicle['plate'] }]);
    expect(await ali.asked(ask.faults([String(vehicle['id'])]))).toEqual([]);
    // The shop's number to call, and of the settings nothing else of anybody.
    const [settings] = await office().rows('settings');
    await office().set('settings', settings!['id'], { business_name: 'Sollinger Kiste', phone: '+49 8631 111111', reply_to: 'kiste@day-guests.dev' });
    const [shop] = await ali.asked(ask.shop());
    expect(Object.keys(shop!).sort()).toEqual(['amount_shown', 'business_name', 'id', 'phone', 'proof_door', 'proof_left', 'tell_left', 'tell_next']);
    expect(shop).toMatchObject({ business_name: 'Sollinger Kiste', phone: '+49 8631 111111', proof_door: 'name', proof_left: 'photo' });
    expect(JSON.stringify(await ali.asked({ table: 'settings', filter: [{ column: 'reply_to', op: 'eq', value: 'kiste@day-guests.dev' }] as never }).catch((error: unknown) => String(error)))).not.toContain('Sollinger');
    const [runs, all] = [[String(run['id'])], stops.map((stop) => String(stop['id']))];
    for (const question of [ask.runs(b.aliId), ask.runs(b.miaId), ask.stops(runs), ask.items(all), ask.handovers(runs), ask.tries(runs), ask.lateActs(runs)]) expect(await mia.asked(question), question.table).toEqual([]);
    // Somebody at the counter says nothing at a door.
    expect(await b.as(b.reader).tryMake('handovers', { stop_id: stops[0]!['id'], kind: 'door', by_customer: true, said_at: iso(NOW) })).not.toBe('ok');
    await begin(ali, run);
    await end(ali, run);
  });

  it('a whole round with the line cut in the middle: once, in order, with the time of the press', async () => {
    const { run, stops } = await letOut(ali, ['B1', 'B2', 'B3', 'B4', 'B5']);
    await begin(ali, run);
    const stop = (n: number): Stop => ali.stop(run['id'], n);
    await ali.say(acts.driveThere(stop(1), ali.at, 'On the way'));
    await ali.hand(stop(1));
    await ali.sent();
    ali.line = 'off';
    const damaged = stop(2).goods[1]!;
    await ali.say(acts.goodsLack(stop(2), { goods: damaged, amount: 1, why: 'damaged' }, 'Damaged'));
    const second = await ali.hand(stop(2), { kind: 'neighbour', who: 'Kolbe' });
    const wrong = await ali.hand(stop(3));
    await ali.hand(stop(3), { kind: 'counter', note: 'Did not pay all of it' });
    const left = await ali.hand(stop(4), { kind: 'left', where: 'Garage door' });
    await ali.photo(stop(4), left);
    await ali.say(acts.notDelivered(stop(5), { reasonId: reasons['nobody_there']! }, ali.at, 'Nobody there'));
    await ali.say(acts.finishRound(ali.round(run['id']), ali.at, 'Round finished'));
    // All of it is on the phone's own screens, and nothing at the office.
    expect(sums(ali.stops(run['id']))).toMatchObject({ delivered: 4, failed: 1, open: 0 });
    expect((await b.world.rows(T('handovers'))).filter((row) => String(row['run_id']) === String(run['id']))).toHaveLength(1);
    await ali.dies();
    expect(ali.waits()).toEqual(['goods', 'handover', 'handover', 'handover', 'handover', 'try', 'finish', 'picture']);
    // The first answers get lost: sent again, they are still one each.
    ali.line = 'lose';
    for (let turn = 0; turn < 3; turn += 1) await ali.lists.acts.send();
    await ali.dies();
    ali.line = 'on';
    await ali.sent();
    expect(ali.refused().map((line) => [line.kind, line.refusal])).toEqual([]);

    const mine = async (table: string): Promise<Row[]> => (await b.world.rows(T(table))).filter((row) => String(row['run_id']) === String(run['id'])).sort((x, y) => Number(x['id']) - Number(y['id']));
    const said = await mine('handovers');
    expect(said.map((row) => [String(row['stop_id']), row['kind'], row['to_name'], row['left_where'], row['note']])).toEqual([
      [String(stops[0]!['id']), 'door', null, null, null],
      [String(stops[1]!['id']), 'neighbour', 'Kolbe', null, null],
      [String(stops[2]!['id']), 'door', null, null, null],
      [String(stops[2]!['id']), 'counter', null, null, 'Did not pay all of it'],
      [String(stops[3]!['id']), 'left', null, 'Garage door', null],
    ]);
    expect(String(said[3]!['replaces_id'])).toBe(String(said[2]!['id']));
    expect(momentOf(said[1]!['said_at'])).toBe(momentOf(second.op.values!['said_at']));
    expect(momentOf(said[2]!['said_at'])).toBe(momentOf(wrong.op.values!['said_at']));
    expect(await mine('tries')).toHaveLength(1);
    const proofs = (await b.world.rows(T('proofs'))).filter((row) => String(row['handover_id']) === String(said[4]!['id']));
    expect(proofs).toMatchObject([{ kind: 'photo' }]);
    const line = await b.world.row(T('stop_items'), damaged.id);
    expect([Number(line['damaged']), Number(line['short'])]).toEqual([1, 0]);
    expect(await b.world.row(T('runs'), run['id'])).toMatchObject({ state: 'done', stops_done: 4, stops_failed: 1 });
    // The page draws the same from Adminium's rows alone.
    await ali.lists.acts.clear();
    expect(sums(ali.stops(run['id']))).toMatchObject({ delivered: 4, failed: 1, open: 0 });
    expect(comesBack(ali.stops(run['id'])).map((one) => [one.stop.n, one.because])).toEqual([[2, 'damaged'], [5, 'failed']]);
  });

  it('a wrong press is put right with a trace, also from handed over to not at all', async () => {
    const { run, stops } = await letOut(ali, ['C1', 'C2', 'C3']);
    await begin(ali, run);
    const stop = (n: number): Stop => ali.stop(run['id'], n);
    await ali.hand(stop(1));
    await ali.sent();
    await ali.say(acts.pressedByMistake(stop(1), ali.at, 'Pressed by mistake'));
    await ali.sent();
    expect(stop(1).now).toBe('open');
    await ali.hand(stop(1), { kind: 'neighbour', who: 'Kolbe' });
    // Not delivered, and then all the same.
    await ali.say(acts.notDelivered(stop(2), { reasonId: reasons['nobody_there']! }, ali.at, 'Nobody there'));
    await ali.hand(stop(2));
    // Handed over, and then not after all.
    await ali.hand(stop(3));
    await ali.say(acts.notDelivered(stop(3), { reasonId: reasons['refused']! }, ali.at, 'Refused'));
    await ali.sent();
    expect(ali.refused().map((line) => [line.kind, line.refusal])).toEqual([]);
    expect(ali.stops(run['id']).map((one) => one.now)).toEqual(['delivered', 'delivered', 'failed']);
    const late = (await b.as(b.planner).rows('late_acts')).filter((row) => String(row['run_ref']) === String(run['id']));
    expect(late.map((row) => [String(row['stop_ref']), row['why'], row['words']])).toEqual([[String(stops[0]!['id']), 'mistake', 'Pressed by mistake'], [String(stops[2]!['id']), 'not_after_all', 'Refused']]);
    await end(ali, run);
  });

  it('several words on a stop within a second: the phone, the office and the stop say the same', async () => {
    const { run, stops } = await letOut(ali, ['K1', 'K2', 'K3']);
    await begin(ali, run);
    const stop = (n: number): Stop => ali.stop(run['id'], n);
    ali.line = 'off';
    for (const n of [1, 2]) {
      await ali.hand(stop(n));
      await ali.say(acts.pressedByMistake(stop(n), ali.at, 'Pressed by mistake'));
      await ali.hand(stop(n), { kind: 'neighbour', who: 'Kolbe' });
    }
    await ali.say(acts.pressedByMistake(stop(2), ali.at, 'Pressed by mistake'));
    await ali.hand(stop(3));
    await ali.say(acts.notDelivered(stop(3), { reasonId: reasons['refused']! }, ali.at, 'Refused'));
    ali.line = 'on';
    await ali.sent();
    expect(ali.refused().map((line) => [line.kind, line.refusal])).toEqual([]);
    // From Adminium's rows alone.
    await ali.lists.acts.clear();
    expect(ali.stops(run['id']).map((one) => one.now)).toEqual(['delivered', 'open', 'failed']);
    expect((await Promise.all(stops.map((one) => office().row('stops', one['id'])))).map((row) => [row['state'], row['outcome']])).toEqual([['delivered', 'neighbour'], ['in_doubt', null], ['in_doubt', null]]);
    // The one who takes the round over reads nothing of what the first one wrote beside the stops, and still sees what is to be done.
    await office().set('runs', run['id'], { driver_id: b.miaId });
    await mia.look();
    expect(mia.stops(run['id']).map((one) => one.now)).toEqual(['delivered', 'open', 'open']);
    mia.at = ali.at;
    await mia.hand(mia.stop(run['id'], 2), { kind: 'counter' });
    await mia.sent();
    expect(mia.refused().map((line) => [line.kind, line.refusal])).toEqual([]);
    expect(await office().row('stops', stops[1]!['id'])).toMatchObject({ state: 'delivered', outcome: 'counter' });
    await end(mia, run);
  });

  it('called back while the van is out: seen, not owed any more, and what was done all the same counts', async () => {
    const { run } = await letOut(ali, ['D0']);
    const order = await b.world.make('counter_orders', { number: 'D1', ship_name: 'Oliver Brandt', address_line1: 'Birkenweg 2', zip: '84453' });
    await b.world.make('counter_order_lines', { order_id: order['id'], label: 'Box' });
    await b.world.set('counter_orders', order['id'], { status: 'packed' });
    const [made] = (await b.world.rows(T('stops'))).filter((row) => row['reference'] === 'D1');
    await begin(ali, run);
    // One more is put on while the van is out.
    await put(b, made!, { ...run, state: 'out' }, 2);
    await ali.look();
    expect(ali.stops(run['id']).map((stop) => stop.reference)).toEqual(['D0', 'D1']);
    await b.world.set('counter_orders', order['id'], { status: 'cancelled' });
    await until(async () => {
      await ali.look();
      return ali.stop(run['id'], 2).recalled ? true : undefined;
    }, 'the phone to see it', 30_000);
    expect(ali.stop(run['id'], 2).changedAt).not.toBeNull();
    await ali.hand(ali.stop(run['id'], 1));
    await ali.sent();
    expect(sums(ali.stops(run['id']))).toMatchObject({ delivered: 1, open: 0, recalled: 1 });
    expect(comesBack(ali.stops(run['id'])).map((one) => one.because)).toEqual(['recalled']);
    await ali.say(acts.finishRound(ali.round(run['id']), ali.at, 'Round finished'));
    await ali.sent();
    expect(ali.refused().map((line) => [line.kind, line.refusal])).toEqual([]);
    expect((await b.world.row(T('runs'), run['id']))['state']).toBe('done');
  });

  it('given to somebody else half way: the first phone loses it, and what it still held is told to the office', async () => {
    const { run, stops } = await letOut(ali, ['E1', 'E2', 'E3']);
    await begin(ali, run);
    await ali.hand(ali.stop(run['id'], 1));
    await ali.sent();
    ali.line = 'off';
    await ali.hand(ali.stop(run['id'], 2));
    expect(await office().trySet('runs', run['id'], { driver_id: b.miaId })).toBe('ok');
    ali.line = 'on';
    await ali.sent();
    const [refused] = ali.refused();
    expect(metaOf(refused!)).toMatchObject({ why: 'moved' });
    expect(ali.rounds().filter((one) => one.id === String(run['id']))).toEqual([]);
    const late = (await office().rows('late_acts')).filter((row) => String(row['run_ref']) === String(run['id']));
    expect(late).toMatchObject([{ kind: 'handover', why: 'moved', words: 'They took it' }]);
    expect(momentOf(late[0]!['said_at'])).toBe(momentOf(refused!.op.values!['said_at']));
    // The second driver has the rest of it, and sees what was done before.
    await mia.look();
    expect(mia.stops(run['id']).map((stop) => stop.now)).toEqual(['delivered', 'open', 'open']);
    await mia.hand(mia.stop(run['id'], 2), { kind: 'neighbour', who: 'Kolbe' });
    mia.at += 60_000;
    await end(mia, run);
    expect(await b.world.row(T('runs'), run['id'])).toMatchObject({ state: 'done', stops_done: 3 });
    expect((await b.world.row(T('stops'), stops[1]!['id']))['state']).toBe('delivered');
    await ali.lists.acts.remove(refused!.id);
  });

  it('the office was first: not taken, who and when, and the office reads what the driver said', async () => {
    const { run, stops } = await letOut(ali, ['F1', 'F2']);
    await begin(ali, run);
    ali.line = 'off';
    await ali.hand(ali.stop(run['id'], 1));
    await office().make('handovers', { stop_id: stops[0]!['id'], kind: 'counter', by_office: true, said_at: iso(ali.at - 120_000) });
    ali.line = 'on';
    await ali.sent();
    const [refused] = ali.refused();
    expect(metaOf(refused!)).toMatchObject({ why: 'already', by: 'Delivery planner person' });
    expect(ali.stop(run['id'], 1)).toMatchObject({ now: 'delivered', last: { kind: 'counter' } });
    expect((await office().rows('late_acts')).filter((row) => String(row['run_ref']) === String(run['id']))).toMatchObject([{ why: 'already' }]);
    // What came after it is not held up.
    await ali.hand(ali.stop(run['id'], 2));
    await ali.sent();
    expect(ali.stop(run['id'], 2).now).toBe('delivered');
    await ali.lists.acts.remove(refused!.id);
    await end(ali, run);
  });

  it('a van that must not drive stays in the yard; reported twice over a bad line it is one fault', async () => {
    const { run, vehicle } = await letOut(ali, ['G1']);
    ali.line = 'lose';
    const held = await ali.lists.acts.hold(new Blob([PNG], { type: 'image/png' }), { table: 'vehicle_faults', column: 'photo', name: 'fault.png' });
    ali.line = 'on';
    await ali.say(acts.faultOf(String(run['id']), { vanId: String(vehicle['id']), text: 'The brake drags', mustStop: true, photo: held }, 'Fault'));
    await ali.sent();
    ali.line = 'lose';
    await ali.say(acts.faultOf(String(run['id']), { vanId: String(vehicle['id']), text: 'One lamp is out', mustStop: false, photo: null }, 'Fault'));
    await ali.lists.acts.send();
    ali.line = 'on';
    await ali.sent();
    const faults = await ali.asked(ask.faults([String(vehicle['id'])]));
    expect(faults.map((row) => [row['text'], yes(row['stops_use']), row['raised_name']])).toEqual([['One lamp is out', false, 'Driver person'], ['The brake drags', true, 'Driver person']]);
    expect(yes((await ali.asked(ask.vans([String(vehicle['id'])])))[0]!['has_bar'])).toBe(true);
    await ali.say(acts.startRound(ali.round(run['id']), ali.at, 'Round started'));
    await ali.sent();
    expect(ali.refused().map((line) => line.kind)).toEqual(['start']);
    await office().set('vehicle_faults', faults[1]!['id'], { state: 'fixed', fixed_note: 'Looked at it' });
    for (const line of ali.refused()) await ali.lists.acts.remove(line.id);
    await ali.look();
    expect((await ali.asked(ask.faults([String(vehicle['id'])])))[1]).toMatchObject({ state: 'fixed', fixed_note: 'Looked at it', fixed_name: 'Delivery planner person' });
    await begin(ali, run);
    expect(ali.round(run['id']).state).toBe('out');
    // A wrong pin, said on the road.
    await ali.say(acts.pinIsWrong(ali.stop(run['id'], 1), 'Entrance in the yard', 'Pin wrong'));
    await ali.sent();
    expect(await office().row('stops', ali.stop(run['id'], 1).id)).toMatchObject({ pin_note: 'Entrance in the yard' });
    await end(ali, run);
  });

  it('once the office has closed the round, no name and no address is left to read', async () => {
    const { run } = await letOut(ali, ['H1']);
    await begin(ali, run);
    await end(ali, run);
    expect(ali.stops(run['id'])).toHaveLength(1);
    expect(dayOf(ali.at)).toBe(dayOf(NOW));
    expect(await office().trySet('runs', run['id'], { state: 'closed', driver_id: null })).toBe('ok');
    await ali.look();
    expect(ali.rounds().map((one) => one.id)).not.toContain(String(run['id']));
    expect(await ali.asked(ask.stops([String(run['id'])]))).toEqual([]);
  });
});
