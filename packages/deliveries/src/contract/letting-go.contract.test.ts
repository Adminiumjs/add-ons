/**
 * DELETED IN TIME. Every way a stop can end, with lines, hand-overs, tries,
 * pictures and messages, and rounds that were never driven; then the days go
 * by and nothing of anybody is left. The mails are looked at too: each once,
 * and none with an address of a street in it.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { putOn, takeOff } from '../shared/on-a-round.ts';
import { ENGINES, ok, type Row, until } from './harness.ts';
import { type Business, DAY, dayOf, handedOver, HOUR, iso, NOW, open, put, T, typed, van } from './world.ts';

const PEOPLE = ['stops', 'stop_items', 'handovers', 'tries', 'proofs', 'late_acts', 'messages', 'addresses', 'runs'];

describe.each(ENGINES)('what is let go, on %s', (engine) => {
  let b: Business;
  beforeAll(async () => {
    b = await open(engine, 3);
  });
  afterAll(async () => b?.world.close());

  const left = async (): Promise<Record<string, number>> => Object.fromEntries((await Promise.all(PEOPLE.map(async (ref) => [ref, (await b.world.rows(T(ref))).length] as const))).filter(([, count]) => count > 0));
  /** Night on that day: the sweep runs at ten to four, and is waited for. */
  const night = async (at: number, is: (rows: Record<string, number>) => boolean, what: string): Promise<void> => {
    await b.world.clock(Date.UTC(new Date(at).getUTCFullYear(), new Date(at).getUTCMonth(), new Date(at).getUTCDate(), 3, 49, 50));
    let last = {};
    await until(async () => (is((last = await left())) ? true : undefined), what, 90_000).catch((error: unknown) => {
      throw new Error(`${String(error)}; left: ${JSON.stringify(last)}`);
    });
  };

  it('makes one of each, and tells each customer once', async () => {
    const office = b.as(b.planner);
    const ali = b.as(b.ali);
    const [reason] = (await office.rows('fail_reasons')).filter((row) => row['code'] === 'damaged');
    const run = await office.make('runs', { day: dayOf(NOW), vehicle_id: (await van(b))['id'], driver_id: b.aliId, starts_at: iso(NOW), ends_at: iso(NOW + 4 * HOUR) });
    const stops: Record<string, Row> = {};
    for (const [at, name] of ['delivered', 'failed', 'never', 'corrected'].entries()) {
      stops[name] = await typed(b, name, { email: `${name}@day-guests.dev`, window_from: iso(NOW + HOUR), window_to: iso(NOW + 3 * HOUR) });
      await office.make('stop_items', { stop_id: stops[name]!['id'], name: 'Box' });
      await put(b, stops[name]!, run, at + 1);
    }
    await office.set('runs', run['id'], { state: 'ready' });
    // Into the yard once more and out again: nobody is told the day twice.
    await office.set('runs', run['id'], { state: 'planning' });
    await office.set('runs', run['id'], { state: 'ready' });
    await ali.set('runs', run['id'], { state: 'out', left_said_at: iso(NOW) });
    await ali.set('stops', stops['delivered']!['id'], { state: 'on_way', on_way_said_at: iso(NOW) });
    // Sent an hour and a half after it was tapped: on the way, and no message.
    await ali.set('stops', stops['corrected']!['id'], { state: 'on_way', on_way_said_at: iso(NOW - 1.5 * HOUR) });
    const done = await ali.make('handovers', handedOver(stops['delivered']!, NOW));
    for (const kind of ['signature', 'photo']) await ali.make('proofs', { handover_id: done['id'], kind, file: ok(await b.world.picture(T('proofs'), 'file', b.ali), 200, 201).data['id'], said_at: iso(NOW + 4000 * DAY) });
    const missed = await ali.make('tries', { stop_id: stops['failed']!['id'], reason_id: reason!['id'], said_at: iso(NOW) });
    await ali.make('proofs', { try_id: missed['id'], kind: 'photo', file: ok(await b.world.picture(T('proofs'), 'file', b.ali), 200, 201).data['id'], said_at: iso(NOW) });
    const wrong = await ali.make('handovers', handedOver(stops['corrected']!, NOW));
    await ali.make('late_acts', { stop_ref: stops['never']!['id'], kind: 'handover', words: 'Frau Berger', said_at: iso(NOW) });
    // The wrong stop was tapped: the office says so.
    await office.make('tries', { stop_id: stops['corrected']!['id'], reason_id: reason!['id'], said_at: iso(NOW), by_office: true, note: `instead of ${String(wrong['id'])}` });
    expect(await office.row('stops', stops['corrected']!['id'])).toMatchObject({ state: 'failed' });
    const waiting = await typed(b, 'waiting', { wanted_day: dayOf(NOW + DAY) });
    await office.make('stop_items', { stop_id: waiting['id'], name: 'Box' });
    const cancelled = await typed(b, 'cancelled');
    await office.set('stops', cancelled['id'], { state: 'cancelled' });
    const order = await b.world.make('counter_orders', { number: 'taken-back', ship_name: 'Anna Berger', address_line1: 'Lindenweg 4' });
    await b.world.make('counter_order_lines', { order_id: order['id'], label: 'Box' });
    await b.world.set('counter_orders', order['id'], { status: 'packed' });
    await b.world.set('counter_orders', order['id'], { status: 'paid' });
    await office.make('addresses', { address_key: '84453 Lindenweg 4', note: 'Second door' });
    // A round that was let out and never left.
    const idle = await office.make('runs', { day: dayOf(NOW), vehicle_id: (await van(b))['id'], driver_id: b.miaId, starts_at: iso(NOW), ends_at: iso(NOW + HOUR) });
    await put(b, await typed(b, 'idle', { email: null }), idle);
    await office.set('runs', idle['id'], { state: 'ready' });

    // The day a row is counted from is there from the start: one without it would stay for good.
    for (const [ref, column] of [['stop_items', 'created_at'], ['handovers', 'kept_from'], ['tries', 'kept_from'], ['proofs', 'received_at'], ['late_acts', 'received_at'], ['messages', 'created_at'], ['addresses', 'last_used_at'], ['runs', 'ends_at']] as const) {
      const rows = await b.world.rows(T(ref));
      expect(rows.length, ref).toBeGreaterThan(0);
      expect(rows.filter((row) => row[column] === null), `${ref}.${column}`).toEqual([]);
    }

    // What is due goes within the minute; the clock is moved past whatever holds a mail back for a moment.
    const wanted = (name: string): Promise<string[]> => b.world.rows(T('messages')).then((rows) => rows.filter((row) => row['stop_id'] === stops[name]!['id']).map((row) => String(row['kind'])).sort());
    await until(async () => ((await wanted('corrected')).length >= 4 ? true : undefined), 'the messages', 20_000).catch(() => undefined);
    expect(await wanted('delivered')).toEqual(['done', 'left', 'next', 'planned']);
    expect(await wanted('failed')).toEqual(['left', 'missed', 'planned']);
    // The mail to the shop about what the phone said too late hangs on the stop as well, so it goes with the person.
    expect(await wanted('never')).toEqual(['late', 'left', 'planned']);
    expect(await wanted('corrected')).toEqual(['done', 'left', 'missed', 'planned']);
    // Let out and gone in one breath: the mail with the day says it, and none follows that the van has left.
    await b.world.clock(NOW + HOUR / 15);
    await until(async () => ((await b.world.mails()).some((mail) => mail.to.includes('never@day-guests.dev')) ? true : undefined), 'the mail with the day', 120_000);
    await b.world.clock(NOW + HOUR / 6);
    await until(async () => ((await b.world.rows(T('messages'))).every((row) => row['status'] !== 'queued' || row['kind'] === 'run_open') && (await b.world.mails()).filter((mail) => mail.to.includes('never@day-guests.dev')).length === 1 ? true : undefined), 'the mails', 120_000).catch(async (error: unknown) => {
      const rows = (await b.world.rows(T('messages'))).map((row) => [row['kind'], row['status'], row['to_email'], row['due'], row['error'], row['skip_reason']]);
      throw new Error(`${String(error)}; written: ${JSON.stringify(rows)}; sent: ${JSON.stringify((await b.world.mails()).map((one) => [one.to, one.subject]))}`);
    });
    const mail = (await b.world.mails()).find((one) => one.to.includes('never@day-guests.dev'))!;
    expect(mail.subject).toContain('never');
    expect(mail.html).not.toContain('Lindenweg');
    expect(putOn({ id: 1, state: 'ready' }, 1, iso(NOW))).toHaveLength(1);
    expect(takeOff({ state: 'planned', from: null, to: null })).toHaveLength(2);
  });

  it('lets pictures, messages and late acts go after ninety days, whatever a phone said the date was', async () => {
    await night(NOW + 89 * DAY, () => true, 'nothing');
    expect(await left()).toMatchObject({ proofs: 3, late_acts: 1 });
    await night(NOW + 92 * DAY, (rows) => rows['proofs'] === undefined && rows['late_acts'] === undefined && rows['messages'] === undefined, 'the pictures to go');
    // What nobody ever delivered is called off by another of Adminium's nightly jobs: either may be done first.
    await until(async () => ((await b.world.rows(T('stops'))).every((row) => ['delivered', 'cancelled', 'withdrawn'].includes(String(row['state']))) ? true : undefined), 'the stops nobody delivered', 90_000).catch(() => undefined);
    expect((await b.world.rows(T('stops'))).map((row) => [row['reference'], row['state']])).toEqual([
      ['delivered', 'delivered'], ['failed', 'cancelled'], ['never', 'cancelled'], ['corrected', 'cancelled'], ['waiting', 'cancelled'], ['cancelled', 'cancelled'], ['taken-back', 'withdrawn'], ['idle', 'cancelled'],
    ]);
    expect((await b.world.rows(T('runs'))).map((row) => [row['state'], row['driver_id']])).toEqual([['closed', null], ['closed', null]]);
  });

  it('has nothing left of anybody in the end', async () => {
    const gone = (...refs: string[]) => (rows: Record<string, number>) => refs.every((ref) => rows[ref] === undefined);
    // A row another still points at waits a night: what hangs on a stop, then the stop, then its round.
    await night(NOW + 402 * DAY, (rows) => (rows['stops'] ?? 0) < 8, 'the first stops to go');
    await night(NOW + 502 * DAY, gone('stop_items', 'handovers', 'tries'), 'what hangs on the stops to go');
    await night(NOW + 504 * DAY, gone('stops'), 'the stops to go');
    await night(NOW + 506 * DAY, gone('runs'), 'the rounds to go');
    await night(NOW + 740 * DAY, (rows) => Object.keys(rows).length === 0, 'everything to go');
  });
});
