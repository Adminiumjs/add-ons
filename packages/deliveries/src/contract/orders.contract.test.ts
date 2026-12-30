/** An app's order and its stop: packed, corrected, called back, handed over again, and what the order hears of each. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ENGINES, ok, type Row } from './harness.ts';
import { type Business, handedOver, heard, iso, NOW, open, put, round, T, van, yes } from './world.ts';

const MINUTE = 60_000;

describe.each(ENGINES)('an order and its stop, on %s', (engine) => {
  let b: Business;
  let number = 0;
  beforeAll(async () => {
    b = await open(engine, 1, true);
  });
  afterAll(async () => b?.world.close());

  const order = async (values: Row = {}): Promise<Row> => {
    number += 1;
    const made = await b.world.make('counter_orders', { number: `A${String(number)}`, ship_name: 'Anna Berger', address_line1: 'Lindenweg 4', zip: '84453', city: 'Mühldorf', ship_country: 'DE', ...values });
    await b.world.make('counter_order_lines', { order_id: made['id'], label: 'Box', qty: 1 });
    return made;
  };
  const pack = (of: Row): Promise<Row> => b.world.set('counter_orders', of['id'], { status: 'packed' });
  const stopsOf = async (of: Row): Promise<Row[]> => (await b.world.rows(T('stops'))).filter((row) => row['source_table'] === 'counter:orders' && String(row['source_row']) === String(of['id']));
  const itemsOf = async (stop: Row): Promise<Row[]> => (await b.world.rows(T('stop_items'))).filter((row) => row['stop_id'] === stop['id']);
  const out = async (stop: Row): Promise<Row> => {
    const office = b.as(b.planner);
    const run = await office.make('runs', { day: '2027-03-04', vehicle_id: (await van(b))['id'], driver_id: b.aliId, starts_at: iso(NOW), ends_at: iso(NOW + 3_600_000) });
    await put(b, stop, run);
    await office.set('runs', run['id'], { state: 'ready' });
    return b.as(b.ali).set('runs', run['id'], { state: 'out', left_said_at: iso(NOW) });
  };
  const home = async (run: Row, values: Row = {}): Promise<void> => {
    await b.as(b.planner).set('runs', run['id'], { state: 'done', ...values });
    // The driver is there again for the next one.
    await b.as(b.planner).set('runs', run['id'], { state: 'closed', driver_id: null });
  };

  it('takes what an app says as far as it fits, and never stops its save', async () => {
    const made = await order({ ship_name: 'ä'.repeat(300), address_line1: 'x'.repeat(300), ship_country: 'Germany', phone: '0'.repeat(60), note: 'n'.repeat(900), open: 38.4 });
    await pack(made);
    const [stop] = await stopsOf(made);
    expect(stop, await b.world.why()).toMatchObject({ name: 'ä'.repeat(120), country: null, needs_look: expect.anything() as unknown });
    expect(yes(stop!['needs_look'])).toBe(false);
    expect(Number(stop!['amount_open'])).toBe(38.4);
  });

  it('writes nothing for an order that goes another way, and leaves its lines free', async () => {
    const made = await order({ by_van: false });
    await pack(made);
    expect(await stopsOf(made)).toEqual([]);
    const [line] = (await b.world.rows('counter_order_lines')).filter((row) => row['order_id'] === made['id']);
    await b.world.set('counter_order_lines', line!['id'], { label: 'Bigger box' });
  });

  it('holds the lines of an order whose stop stands, and the order itself', async () => {
    const made = await order();
    await pack(made);
    const [line] = (await b.world.rows('counter_order_lines')).filter((row) => row['order_id'] === made['id']);
    expect((await b.world.change('counter_order_lines', line!['id'], { label: 'Other' })).status).toBeGreaterThan(399);
    expect((await b.world.remove('counter_orders', made['id'])).status).toBeGreaterThan(399);
  });

  it('takes a corrected address to the same stop, also when the order is shipped and the van is out', async () => {
    const made = await order();
    await pack(made);
    const [stop] = await stopsOf(made);
    await b.world.set(T('stops'), stop!['id'], { place: { lat: 48.24, lng: 12.52 } });
    const run = await out(stop!);
    await b.world.set('counter_orders', made['id'], { status: 'shipped' });
    await b.world.set('counter_orders', made['id'], { address_line1: 'Am Anger 1' });
    const after = await stopsOf(made);
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ id: stop!['id'], line1: 'Am Anger 1', place: null, state: 'planned', position: 1, address_key: '84453AMANGER1' });
    expect(after[0]!['changed_at']).not.toBeNull();
    // And the order still hears of it.
    await b.as(b.ali).make('handovers', handedOver(stop!, NOW));
    await heard(b, made, 'the handover', (row) => row['delivery_state'] === 'delivered' && Number(row['delivery_stage']) === 4);
    await home(run);
  });

  it('takes two corrections in one breath, also late in a second: MySQL keeps whole seconds, and rounds them up', async () => {
    const made = await order();
    await pack(made);
    for (let turn = 1; turn <= 6; turn += 1) {
      await b.world.clock(NOW + turn * 10 * MINUTE + 520);
      // The address, and at once something that leaves it as it is.
      await b.world.set('counter_orders', made['id'], { address_line1: `Am Anger ${String(turn)}` });
      await b.world.set('counter_orders', made['id'], { note: `Ring ${String(turn)} times` });
      expect((await stopsOf(made)).map((stop) => [stop['line1'], stop['note']]), await b.world.why()).toEqual([[`Am Anger ${String(turn)}`, `Ring ${String(turn)} times`]]);
    }
    await b.world.clock(NOW);
  });

  it('is taken back while the van stands in the yard, and is a second stop when it is packed again', async () => {
    const made = await order();
    await pack(made);
    const [stop] = await stopsOf(made);
    const run = await round(b, await van(b), null);
    await put(b, stop!, run);
    await b.world.set('counter_orders', made['id'], { status: 'paid' });
    expect((await stopsOf(made))[0]).toMatchObject({ state: 'withdrawn' });
    expect(Number((await b.world.row(T('runs'), run['id']))['stops_all'])).toBe(0);
    await heard(b, made, 'that it was taken back', (row) => row['delivery_state'] === 'withdrawn' && Number(row['delivery_stage']) === 0);
    await pack(made);
    const both = await stopsOf(made);
    expect(both.map((row) => [Number(row['turn']), row['state'], row['line1']])).toEqual([[1, 'withdrawn', 'Lindenweg 4'], [2, 'waiting', 'Lindenweg 4']]);
    expect(await itemsOf(both[1]!)).toHaveLength(1);
    await heard(b, made, 'the second stop', (row) => row['delivery_state'] === 'waiting');
    await b.world.set('counter_orders', made['id'], { address_line1: 'Am Anger 1' });
    expect((await stopsOf(made)).map((row) => row['line1'])).toEqual(['Lindenweg 4', 'Am Anger 1']);
  });

  it('is marked, not taken, while the van is out; handed over all the same, both facts stay', async () => {
    const [one, two] = [await order(), await order()];
    for (const made of [one, two]) await pack(made);
    const [first] = await stopsOf(one);
    const [second] = await stopsOf(two);
    const run = await round(b, await van(b), b.aliId, { starts_at: iso(NOW - 7_200_000), ends_at: iso(NOW - 3_600_000) });
    await put(b, first!, run, 1);
    await put(b, second!, run, 2);
    await b.as(b.planner).set('runs', run['id'], { state: 'ready' });
    await b.as(b.ali).set('runs', run['id'], { state: 'out' });
    for (const made of [one, two]) await b.world.set('counter_orders', made['id'], { status: 'cancelled' });
    const seen = await b.as(b.ali).rows('stops');
    expect(seen.filter((row) => [first!['id'], second!['id']].includes(row['id'])).map((row) => [yes(row['recalled']), row['state']])).toEqual([[true, 'planned'], [true, 'planned']]);
    expect((await b.as(b.ali).rows('stop_items')).filter((row) => row['stop_id'] === first!['id']).map((row) => yes(row['gone']))).toEqual([false]);
    await heard(b, one, 'that it is stopped', (row) => Number(row['delivery_stage']) === 0);
    await b.as(b.ali).make('handovers', handedOver(first!, NOW));
    await heard(b, one, 'that it was delivered all the same', (row) => row['delivery_state'] === 'delivered' && Number(row['delivery_stage']) === 4);
    // Nothing is left open: what was called back is brought along, and the round may end.
    await b.as(b.ali).set('runs', run['id'], { state: 'done' });
    expect(await b.world.row(T('stops'), first!['id'])).toMatchObject({ state: 'delivered' });
    expect(await b.world.row(T('stops'), second!['id'])).toMatchObject({ state: 'withdrawn' });
    await b.as(b.planner).set('runs', run['id'], { state: 'closed', driver_id: null });
  });

  it('makes one stop each of twenty orders packed at once on two servers, and one of an order packed twenty times', async () => {
    const twenty: Row[] = [];
    for (let at = 0; at < 20; at += 1) twenty.push(await order());
    const callers = [b.world.root, b.world.second];
    const replies = await Promise.all(twenty.map((made, at) => b.world.change('counter_orders', made['id'], { status: 'packed' }, callers[at % 2]!)));
    expect(replies.map((reply) => reply.status), JSON.stringify(replies.find((reply) => reply.status > 299)?.body)).toEqual(twenty.map(() => 200));
    const refs = (await b.world.rows(T('stops'))).filter((row) => twenty.some((made) => String(made['id']) === String(row['source_row'])));
    expect(refs).toHaveLength(20);
    const made = await order();
    await Promise.all(Array.from({ length: 20 }, (_, at) => b.world.change('counter_orders', made['id'], { status: 'packed' }, callers[at % 2]!)));
    expect(await stopsOf(made)).toHaveLength(1);
    expect(await itemsOf((await stopsOf(made))[0]!)).toHaveLength(1);
  });

  it('lets an order through while the add-on is switched off, and catches up when it is back', async () => {
    const [made, planned] = [await order(), await order()];
    await pack(planned);
    expect(await stopsOf(planned)).toHaveLength(1);
    await b.world.switchAddOn(false);
    try {
      await pack(made);
      expect(await stopsOf(made)).toEqual([]);
      // Corrected in the meantime: nothing was made of the first address yet, so the stop gets the right one.
      expect((await b.world.change('counter_orders', made['id'], { address_line1: 'Am Anger 1' })).status).toBe(200);
      // An order with a stop is another matter: the stop would keep the old address, and nobody would know.
      expect((await b.world.change('counter_orders', planned['id'], { address_line1: 'Am Anger 1' })).status).toBe(409);
      expect((await stopsOf(planned))[0]).toMatchObject({ line1: 'Lindenweg 4' });
    } finally {
      await b.world.switchAddOn(true);
    }
    // What waited is worked out when somebody who runs the server presses for it.
    ok(await b.world.root.send('POST', '/api/v1/ledgers/deliveries/stops/catch-up', { connectionId: b.world.connection }));
    const [stop] = await stopsOf(made);
    expect(await itemsOf(stop!)).toHaveLength(1);
    await heard(b, made, 'the stop that was missed', (row) => row['delivery_state'] === 'waiting');
    expect(stop).toMatchObject({ line1: 'Am Anger 1', state: 'waiting' });
    await b.world.set(T('settings'), 1, { take_later: false });
    const strict = await order();
    await b.world.switchAddOn(false);
    try {
      expect((await b.world.change('counter_orders', strict['id'], { status: 'packed' })).code).toBe('POSTING_REFUSED');
    } finally {
      await b.world.switchAddOn(true);
      await b.world.set(T('settings'), 1, { take_later: true });
    }
  });

  it('is packed by somebody who has no right to a single stop', async () => {
    const packer = await b.world.hire('Packer');
    const made = await order();
    expect((await b.world.change('counter_orders', made['id'], { status: 'packed' }, packer)).status).toBe(200);
    expect(await stopsOf(made)).toHaveLength(1);
    expect(await b.as(packer).tryRows('stops')).toBe('403');
  });
});
