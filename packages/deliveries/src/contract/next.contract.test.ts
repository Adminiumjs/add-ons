/**
 * An order that asks for the next round: on it by itself where there is room
 * and time, and in the list where there is not; two at once, a van that leaves
 * at that very moment, and what the office moves afterwards. An order that
 * does not ask goes on as it always did.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ENGINES, type Row, until } from './harness.ts';
import { type Business, DAY, handedOver, heard, HOUR, iso, NOW, open, put, round, T, van } from './world.ts';

const MINUTE = 60_000;
const yes = (value: unknown): boolean => value === true || value === 1;

describe.each(ENGINES)('the next round, on %s', (engine) => {
  let b: Business;
  let number = 0;
  /** Nobody else's: a round takes its van and its driver for that time, so each case has a round of its own and ends it. */
  let runs: Row[] = [];
  beforeAll(async () => {
    b = await open(engine, 16, true);
  });
  afterAll(async () => b?.world.close());

  const asks = new Set<string>();
  const order = async ({ asked = true, ...values }: Row & { asked?: boolean } = {}): Promise<Row> => {
    number += 1;
    const made = await b.world.make('counter_orders', {
      number: `N${String(number)}`, ship_name: 'Anna Berger', address_line1: 'Lindenweg 4', zip: '84453', city: 'Mühldorf', ship_country: 'DE',
      ship_on: '2027-03-04', promised_at: iso(NOW + HOUR), way_minutes: 15, ...values,
    });
    await b.world.make('counter_order_lines', { order_id: made['id'], label: 'Box', qty: 1 });
    if (asked) asks.add(String(made['id']));
    return made;
  };
  const pack = (of: Row): Promise<Row> => b.world.set('counter_orders', of['id'], { status: 'packed', ...(asks.has(String(of['id'])) ? { next_round: true } : {}) });
  const stopsOf = async (of: Row): Promise<Row[]> => (await b.world.rows(T('stops'))).filter((row) => row['source_table'] === 'counter:orders' && String(row['source_row']) === String(of['id'])).sort((x, y) => Number(x['id']) - Number(y['id']));
  const stopOf = async (of: Row): Promise<Row> => (await stopsOf(of)).at(-1)!;
  const packed = async (values: Row & { asked?: boolean } = {}): Promise<{ made: Row; stop: Row }> => {
    const made = await order(values);
    await pack(made);
    return { made, stop: await stopOf(made) };
  };
  /** A round that starts in a quarter of an hour. */
  const yard = async (vehicle: Row = {}, values: Row = {}, driver: string | null = b.aliId): Promise<Row> => {
    const made = await round(b, await van(b, vehicle), driver, { starts_at: iso(NOW + 15 * MINUTE), ends_at: iso(NOW + 3 * HOUR), ...values });
    runs.push(made);
    return made;
  };
  /** The case is over: its stops come off, its rounds go. */
  const done = async (): Promise<void> => {
    const office = b.as(b.planner);
    for (const run of runs) {
      const now = await office.row('runs', run['id']);
      const on = (await b.world.rows(T('stops'))).filter((row) => String(row['run_id']) === String(run['id']));
      if (now['state'] === 'out') {
        for (const stop of on) if (stop['state'] === 'planned') await b.as(b.ali).make('handovers', handedOver(stop, NOW));
        await office.set('runs', run['id'], { state: 'done' });
        await office.set('runs', run['id'], { state: 'closed', driver_id: null });
        continue;
      }
      if (now['state'] === 'ready') await office.set('runs', run['id'], { state: 'planning' });
      for (const stop of on) if (stop['state'] === 'planned') {
        await office.set('stops', stop['id'], { state: 'waiting' });
        await office.set('stops', stop['id'], { run_id: null, position: null, comes_at: null });
      }
      await office.set('runs', run['id'], { state: 'dropped' });
    }
    runs = [];
  };

  it('takes an order that asks for it, last on the round, with the time it was promised; one that does not ask waits', async () => {
    const run = await yard();
    const first = await packed();
    expect(first.stop, await b.world.why()).toMatchObject({ state: 'planned', run_id: run['id'], position: 1, line1: 'Lindenweg 4' });
    expect([Date.parse(String(first.stop['window_from'])), Date.parse(String(first.stop['window_to']))]).toEqual([NOW + 15 * MINUTE, NOW + HOUR]);
    expect(first.stop['released_at']).toBeNull();
    const second = await packed();
    expect(second.stop).toMatchObject({ state: 'planned', run_id: run['id'], position: 2 });
    const plain = await packed({ asked: false });
    expect(plain.stop).toMatchObject({ state: 'waiting', run_id: null, window_from: null });
    // The order hears that it has a round, as it does when the office puts it on one.
    await heard(b, first.made, 'its round', (row) => row['delivery_state'] === 'planned' && String(row['delivery_day']).startsWith('2027-03-04'));
    expect(Number((await b.as(b.planner).row('runs', run['id']))['stops_all'])).toBe(2);
    await done();
  });

  it('on a round let out already, its driver has it and its customer is told', async () => {
    const run = await yard();
    await packed();
    await b.as(b.planner).set('runs', run['id'], { state: 'ready' });
    const { stop } = await packed();
    expect(stop).toMatchObject({ state: 'planned', run_id: run['id'], position: 2 });
    expect(stop['released_at']).not.toBeNull();
    expect((await b.as(b.ali).rows('stops')).map((row) => String(row['id']))).toContain(String(stop['id']));
    await done();
  });

  it('waits in the list where no round is there in time, of today, with a van that has room', async () => {
    // Too late, by what is before it as well; tomorrow's; one with no van.
    await yard({}, { starts_at: iso(NOW + 61 * MINUTE) });
    expect((await packed()).stop).toMatchObject({ state: 'waiting', run_id: null, comes_at: null });
    await done();
    await yard({}, { day: '2027-03-05', starts_at: iso(NOW + DAY), ends_at: iso(NOW + DAY + HOUR) });
    expect((await packed()).stop).toMatchObject({ state: 'waiting', run_id: null });
    expect((await packed({ ship_on: '2027-03-05', promised_at: iso(NOW + DAY + HOUR) })).stop).toMatchObject({ state: 'waiting', run_id: null });
    await done();
    const full = await yard({ max_stops: 1 });
    expect((await packed()).stop).toMatchObject({ run_id: full['id'] });
    expect((await packed()).stop).toMatchObject({ state: 'waiting', run_id: null });
    await done();
  });

  it('a little late is let pass, as much as the shop says, and the stop says when it is there; off its round it says nothing', async () => {
    const office = b.as(b.planner);
    const run = await yard({}, { starts_at: iso(NOW + 50 * MINUTE) });
    // Five minutes after the hour it was promised for, then thirteen with the stop before it, then too much.
    const [five, thirteen] = [await packed(), await packed()];
    expect([five, thirteen].map(({ stop }) => [String(stop['run_id']), Date.parse(String(stop['window_to'])), Date.parse(String(stop['comes_at']))])).toEqual([5, 13].map((late) => [String(run['id']), NOW + HOUR, NOW + HOUR + late * MINUTE]));
    expect((await packed()).stop).toMatchObject({ state: 'waiting', run_id: null });
    await office.set('settings', 1, { round_minutes: 4 });
    const third = await packed();
    expect(Date.parse(String(third.stop['comes_at']))).toBe(NOW + HOUR + 13 * MINUTE);
    await done();
    expect((await stopOf(five.made))['comes_at']).toBeNull();
    await office.set('settings', 1, { next_grace: 0 });
    await yard({}, { starts_at: iso(NOW + 46 * MINUTE) });
    expect((await packed()).stop).toMatchObject({ state: 'waiting', run_id: null });
    await office.set('settings', 1, { next_grace: 15, round_minutes: 8 });
    await done();
  });

  it('two orders at the same moment and one place: one has it, the other waits; none refused', async () => {
    for (let time = 0; time < 5; time += 1) {
      const run = await yard({ max_stops: 1 });
      const pair = [await order(), await order()];
      await Promise.all(pair.map(pack));
      const stops = await Promise.all(pair.map(stopOf));
      expect(stops.map((stop) => stop['state']).sort(), `time ${String(time)}`).toEqual(['planned', 'waiting']);
      expect(stops.filter((stop) => String(stop['run_id']) === String(run['id']))).toHaveLength(1);
      await done();
    }
  });

  it('two orders at the same moment and room for both: two places, not one twice', async () => {
    await yard();
    const pair = [await order(), await order()];
    await Promise.all(pair.map(pack));
    expect((await Promise.all(pair.map(stopOf))).map((stop) => Number(stop['position'])).sort()).toEqual([1, 2]);
    await done();
  });

  it('the same order packed twice at once is one stop', async () => {
    await yard();
    const made = await order();
    await Promise.allSettled([pack(made), pack(made)]);
    const stops = await stopsOf(made);
    expect(stops).toHaveLength(1);
    expect(stops[0]).toMatchObject({ state: 'planned', position: 1 });
    await done();
  });

  it('a van that leaves at that very moment: the stop left with it, or it waits; never on a van that is gone without it', async () => {
    let [went, waited] = [0, 0];
    for (let time = 0; time < 6; time += 1) {
      const run = await yard();
      await packed();
      await b.as(b.planner).set('runs', run['id'], { state: 'ready' });
      const made = await order();
      await Promise.all([pack(made), b.as(b.ali).set('runs', run['id'], { state: 'out', left_said_at: iso(NOW) })]);
      const stop = await stopOf(made);
      if (stop['run_id'] === null) {
        waited += 1;
        expect(stop['state']).toBe('waiting');
      } else {
        went += 1;
        // The ledger that says "left" has seen it: on the van, and its customer hears so.
        expect(stop['state']).toBe('planned');
        expect(stop['loaded_at'], 'on a van that left, and not on it').not.toBeNull();
      }
      await done();
    }
    expect(went + waited).toBe(6);
    // And one that has left takes nothing more.
    const gone = await yard();
    await packed();
    await b.as(b.planner).set('runs', gone['id'], { state: 'ready' });
    await b.as(b.ali).set('runs', gone['id'], { state: 'out', left_said_at: iso(NOW) });
    expect((await packed()).stop).toMatchObject({ state: 'waiting', run_id: null });
    await done();
  });

  it('called back it gives its place to the next one, and the others stay where they were', async () => {
    const run = await yard({ max_stops: 3 });
    const [one, two, three] = [await packed(), await packed(), await packed()];
    await b.world.set('counter_orders', two.made['id'], { status: 'cancelled' });
    expect(await stopOf(two.made)).toMatchObject({ state: 'withdrawn' });
    expect([(await stopOf(one.made))['position'], (await stopOf(three.made))['position']].map(Number)).toEqual([1, 3]);
    expect((await packed()).stop).toMatchObject({ state: 'planned', run_id: run['id'], position: 4 });
    await done();
  });

  it('what the office has moved stays where the office has it', async () => {
    const run = await yard();
    const later = await yard({}, { starts_at: iso(NOW + 4 * HOUR), ends_at: iso(NOW + 6 * HOUR) }, b.miaId);
    const { made, stop } = await packed();
    expect(stop).toMatchObject({ run_id: run['id'] });
    const office = b.as(b.planner);
    await office.set('stops', stop['id'], { state: 'waiting' });
    await office.set('stops', stop['id'], { run_id: null, position: null });
    // The order's address is put right: said again, and the stop still waits.
    await b.world.set('counter_orders', made['id'], { address_line1: 'Am Anger 1' });
    expect(await stopOf(made)).toMatchObject({ state: 'waiting', run_id: null, line1: 'Am Anger 1' });
    await put(b, await stopOf(made), later);
    await b.world.set('counter_orders', made['id'], { note: 'Ring twice' });
    expect(await stopOf(made)).toMatchObject({ state: 'planned', run_id: later['id'] });
    await done();
  });

  it('switched off by the shop, every stop waits as before', async () => {
    await yard();
    await b.as(b.planner).set('settings', 1, { next_round: false });
    expect((await packed()).stop).toMatchObject({ state: 'waiting', run_id: null });
    await b.as(b.planner).set('settings', 1, { next_round: true });
    expect((await packed()).stop).toMatchObject({ state: 'planned' });
    await done();
  });

  it('"today" is the shop\'s own: after midnight in Berlin a round of the new day is the next one', async () => {
    // 23:30 in London is half past midnight in Berlin, still the 4th by the world's clock.
    const night = Date.UTC(2027, 2, 4, 23, 30, 0);
    await b.world.clock(night);
    await yard({}, { day: '2027-03-05', starts_at: iso(night + 15 * MINUTE), ends_at: iso(night + 3 * HOUR) });
    expect((await packed({ ship_on: '2027-03-05', promised_at: iso(night + HOUR) })).stop).toMatchObject({ state: 'planned' });
    expect((await packed({ ship_on: '2027-03-04', promised_at: iso(night + HOUR) })).stop).toMatchObject({ state: 'waiting' });
  });

  it('an app that lets an address go early has it so here too: after the days the shop set, and only of its orders', async () => {
    await b.world.clock(NOW);
    const run = await yard();
    const [early, back, plain] = [await packed(), await packed({ ship_on: '2027-03-05' }), await packed({ asked: false })];
    expect([early, back, plain].map(({ stop }) => yes(stop['details_early']))).toEqual([true, true, false]);
    const office = b.as(b.planner);
    await office.set('runs', run['id'], { state: 'ready' });
    await b.as(b.ali).set('runs', run['id'], { state: 'out', left_said_at: iso(NOW) });
    await b.as(b.ali).make('handovers', { ...handedOver(early.stop, NOW), by_customer: false, kind: 'neighbour', to_name: 'Herr Huber' });
    for (const { made } of [back, plain]) await b.world.set('counter_orders', made['id'], { status: 'paid' });
    await office.set('settings', 1, { details_days: 7 });
    const night = async (days: number): Promise<void> => b.world.clock(Date.UTC(2027, 2, 4 + days, 2, 39, 50));
    const now = async (of: { stop: Row }): Promise<Row> => (await b.world.rows(T('stops'))).find((row) => String(row['id']) === String(of.stop['id']))!;
    await night(6);
    await new Promise((resolve) => setTimeout(resolve, 20_000));
    expect((await now(early))['line1']).toBe('Lindenweg 4');
    await night(9);
    await until(async () => (yes((await now(early))['emptied']) && yes((await now(back))['emptied']) ? true : undefined), 'their details to go', 120_000);
    for (const one of [early, back]) {
      const row = await now(one);
      expect(['name', 'line1', 'postcode', 'town', 'phone', 'email', 'address_key'].map((column) => row[column] ?? null)).toEqual(Array(7).fill(null));
      expect(row['state']).toBe(one === early ? 'delivered' : 'withdrawn');
    }
    expect((await b.world.rows(T('handovers'))).filter((row) => String(row['stop_id']) === String(early.stop['id'])).map((row) => row['to_name'] ?? null)).toEqual([null]);
    // The one that did not ask stays as long as every stop did before.
    expect(await now(plain)).toMatchObject({ line1: 'Lindenweg 4', state: 'withdrawn' });
  }, 300_000);
});
