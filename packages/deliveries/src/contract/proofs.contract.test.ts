/**
 * WHAT THE TABLES STAND ON, asked of a real Adminium before anything was built
 * upon it: a van and a driver are held once at a time; two postings of one
 * order's save see each other; a round's answer reaches each of its stops; and
 * a driver's access ends with the round.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ENGINES, type Row } from './harness.ts';
import { type Business, DAY, handedOver, heard, HOUR, iso, NOW, open, put, round, T, van, yes } from './world.ts';

describe.each(ENGINES)('what the tables stand on, on %s', (engine) => {
  let b: Business;
  beforeAll(async () => {
    b = await open(engine, 0, true);
  });
  afterAll(async () => b?.world.close());

  it('holds a van and a driver once at a time, on a table of an add-on', async () => {
    const [one, two] = [await van(b), await van(b)];
    const first = await round(b, one, b.aliId);
    const office = b.as(b.planner);
    const times = { day: '2027-03-04', starts_at: iso(NOW + 5 * HOUR), ends_at: iso(NOW + 9 * HOUR) };
    expect(await office.tryMake('runs', { ...times, vehicle_id: one['id'] })).not.toBe('ok');
    expect(await office.tryMake('runs', { ...times, vehicle_id: two['id'], driver_id: b.aliId })).not.toBe('ok');
    // Another van and nobody yet, twice: an empty driver is held by nobody.
    const second = await office.make('runs', { ...times, vehicle_id: two['id'] });
    const third = await office.make('runs', { ...times });
    // Right after the first is over, both are there again.
    const later = await office.make('runs', { day: '2027-03-04', starts_at: iso(NOW + 6 * HOUR), ends_at: iso(NOW + 7 * HOUR), vehicle_id: one['id'], driver_id: b.aliId });
    // A dropped round holds nothing.
    for (const run of [first, second, third, later]) await office.set('runs', run['id'], { state: 'dropped' });
    const again = await round(b, one, b.aliId);
    await office.set('runs', again['id'], { state: 'dropped' });
  });

  it('gives one van to one of twenty who ask at once, over two servers', async () => {
    const one = await van(b);
    const asked = await Promise.all(
      Array.from({ length: 20 }, (_, at) => b.world.save(T('runs'), { day: '2027-03-05', vehicle_id: one['id'], starts_at: iso(NOW + DAY), ends_at: iso(NOW + DAY + HOUR) }, undefined, at % 2 === 0 ? b.world.root : b.world.second)),
    );
    expect(asked.filter((reply) => reply.status < 300)).toHaveLength(1);
  });

  it('makes a stop, its address and its lines in the one save that packs the order', async () => {
    const order = await b.world.make('counter_orders', { number: '1042', ship_name: 'Anna Berger', address_line1: 'Lindenweg 4', zip: '84453', city: 'Mühldorf', ship_country: 'DE', phone: '+49 8631 000000', email: 'anna@example.com' });
    for (const label of ['Vegetable box', 'Milk']) await b.world.make('counter_order_lines', { order_id: order['id'], label, qty: 2 });
    await b.world.set('counter_orders', order['id'], { status: 'packed' });
    const [stop] = (await b.world.rows(T('stops'))).filter((row) => row['reference'] === '1042');
    expect(stop, await b.world.why()).toMatchObject({ name: 'Anna Berger', line1: 'Lindenweg 4', country: 'DE', state: 'to_plan' });
    const items = (await b.world.rows(T('stop_items'))).filter((row) => row['stop_id'] === stop!['id']);
    expect(items.map((row) => row['name']).sort()).toEqual(['Milk', 'Vegetable box']);
    await heard(b, order, 'its stop', (row) => row['delivery_state'] === 'to_plan' && Number(row['delivery_stage']) === 1);
  });

  it('tells each order when its round is let out, when it leaves and what came of it; and the driver reads nothing once it is closed', async () => {
    const orders: Row[] = [];
    for (const number of ['1', '2']) {
      const order = await b.world.make('counter_orders', { number, ship_name: 'Anna Berger', address_line1: 'Lindenweg 4', zip: '84453' });
      await b.world.make('counter_order_lines', { order_id: order['id'], label: 'Box' });
      orders.push(await b.world.set('counter_orders', order['id'], { status: 'packed' }));
    }
    const office = b.as(b.planner);
    const run = await round(b, await van(b), b.aliId);
    const stops = (await b.world.rows(T('stops'))).filter((row) => ['1', '2'].includes(String(row['reference'])));
    for (const [at, stop] of stops.entries()) await put(b, stop, run, at + 1);
    const driver = b.as(b.ali);
    // Nothing of it before it is let out.
    expect(await driver.rows('stops')).toEqual([]);
    await office.set('runs', run['id'], { state: 'ready' });
    for (const order of orders) await heard(b, order, 'its day', (row) => row['delivery_state'] === 'planned' && String(row['delivery_day']).startsWith('2027-03-04'));
    expect((await driver.rows('stops')).map((row) => row['reference'])).toEqual(['1', '2']);

    await driver.set('runs', run['id'], { state: 'out', left_said_at: iso(NOW) });
    for (const order of orders) await heard(b, order, 'the van', (row) => Number(row['delivery_stage']) === 2);
    await driver.set('stops', stops[0]!['id'], { state: 'on_way', on_way_said_at: iso(NOW) });
    await heard(b, orders[0]!, 'the way', (row) => row['delivery_state'] === 'on_way' && Number(row['delivery_stage']) === 3);
    await driver.make('handovers', handedOver(stops[0]!, NOW));
    await heard(b, orders[0]!, 'the handover', (row) => row['delivery_state'] === 'delivered' && row['delivery_note'] === 'door' && row['delivered_at'] !== null);
    const [reason] = (await driver.rows('fail_reasons')).filter((row) => row['code'] === 'nobody_there');
    await driver.make('tries', { stop_id: stops[1]!['id'], reason_id: reason!['id'], said_at: iso(NOW) });
    await heard(b, orders[1]!, 'the try', (row) => row['delivery_state'] === 'failed' && row['delivery_note'] === 'nobody_there');

    const back = await driver.set('runs', run['id'], { state: 'done', back_said_at: iso(NOW) });
    expect([Number(back['stops_all']), Number(back['stops_done']), Number(back['stops_failed']), Number(back['stops_open'])]).toEqual([2, 1, 1, 0]);
    expect(await driver.rows('handovers')).toHaveLength(1);
    await b.world.clock(NOW + 13 * HOUR);
    const closed = await (async () => {
      for (let turn = 0; turn < 60; turn += 1) {
        const row = await b.world.row(T('runs'), run['id']);
        if (row['state'] === 'closed') return row;
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
      return b.world.row(T('runs'), run['id']);
    })();
    expect(closed).toMatchObject({ state: 'closed', driver_id: null, drove_id: b.aliId });
    await b.ali.send('GET', '/api/v1/bootstrap');
    for (const ref of ['runs', 'stops', 'stop_items', 'handovers', 'tries', 'proofs']) expect(await driver.rows(ref), ref).toEqual([]);
    expect(yes((await b.world.row(T('stops'), stops[0]!['id']))['recalled'])).toBe(false);
  });
});
