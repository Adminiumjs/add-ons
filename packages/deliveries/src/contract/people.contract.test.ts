/**
 * THE FIRST DAY, ON AN EMPTY INSTALL, AS EACH OF THE PEOPLE IN IT. The planner
 * sets the business up and lets a round out; two drivers see their own round
 * and nothing of the other's; somebody at the counter is asked where a box is.
 * Every step is made as the person whose step it is.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { takeOff } from '../shared/on-a-round.ts';
import { type Caller, ENGINES, ok, type Reply, type Row } from './harness.ts';
import { type Business, handedOver, iso, NOW, open, put, T, typed, van, yes } from './world.ts';

const AT = { day: '2027-03-04', starts_at: iso(NOW), ends_at: iso(NOW + 4 * 3_600_000) };

describe.each(ENGINES)('the first day, on %s', (engine) => {
  let b: Business;
  let mine: { run: Row; stops: Row[] };
  let hers: { run: Row; stops: Row[] };
  let reasons: Record<string, unknown> = {};
  beforeAll(async () => {
    b = await open(engine, 2, false);
  });
  afterAll(async () => b?.world.close());

  const roundOf = async (driver: string, names: string[]): Promise<{ run: Row; stops: Row[] }> => {
    const office = b.as(b.planner);
    const run = await office.make('runs', { ...AT, name: 'Round', vehicle_id: (await van(b))['id'], driver_id: driver });
    const stops: Row[] = [];
    for (const [at, name] of names.entries()) {
      const stop = await typed(b, name);
      await office.make('stop_items', { stop_id: stop['id'], name: `Box for ${name}`, quantity: 1 });
      stops.push(await put(b, stop, run, at + 1));
    }
    return { run, stops };
  };

  it('the planner sets the business up, with nothing there but the settings and seven reasons', async () => {
    const office = b.as(b.planner);
    for (const ref of ['depots', 'vehicles', 'vehicle_faults', 'drivers', 'runs', 'stops', 'stop_items', 'handovers', 'tries', 'proofs', 'late_acts', 'addresses', 'messages', 'stop_receipts']) expect(await office.rows(ref), ref).toEqual([]);
    const [settings] = await office.rows('settings');
    await office.set('settings', settings!['id'], { business_name: 'Sollinger Kiste', phone: '+49 8631 000000', reply_to: 'Kiste@Example.com', setup_done: true });
    expect((await office.rows('settings'))[0]).toMatchObject({ reply_to: 'kiste@example.com' });
    reasons = Object.fromEntries((await office.rows('fail_reasons')).map((row) => [String(row['code']), row['id']]));
    expect(Object.keys(reasons)).toHaveLength(7);
    await office.make('depots', { name: 'Yard', line1: 'Am Anger 1', postcode: '84453', town: 'Mühldorf', country: 'DE' });
    await office.make('drivers', { name: 'Ali', user_id: b.aliId, phone: '+49 171 000000' });
    await office.make('addresses', { address_key: '84453 Lindenweg 4', note: 'Second door' });
  });

  it('lets no round out without a driver, a van that may drive, and something to deliver', async () => {
    const office = b.as(b.planner);
    const vehicle = await van(b);
    const run = await office.make('runs', { ...AT, day: '2027-03-06', starts_at: iso(NOW + 48 * 3_600_000), ends_at: iso(NOW + 50 * 3_600_000) });
    const ready = (): Promise<string> => office.trySet('runs', run['id'], { state: 'ready' });
    const stop = await typed(b, 'S1');
    expect(await ready()).not.toBe('ok');
    await put(b, stop, run);
    expect(await ready()).not.toBe('ok');
    await office.set('runs', run['id'], { driver_id: b.aliId, vehicle_id: vehicle['id'] });
    // Another driver found the brakes gone.
    const fault = await b.as(b.mia).make('vehicle_faults', { vehicle_id: vehicle['id'], text: 'Brakes', stops_use: true });
    expect(await ready()).not.toBe('ok');
    await office.set('vehicle_faults', fault['id'], { state: 'fixed', fixed_note: 'New pads' });
    expect((await b.as(b.ali).rows('vehicle_faults'))[0]).toMatchObject({ fixed_note: 'New pads', fixed_name: 'Delivery planner person', raised_name: 'Driver person' });
    expect(await ready()).toBe('ok');
    // A fault raised after that keeps it in the yard.
    await b.as(b.ali).make('vehicle_faults', { vehicle_id: vehicle['id'], text: 'Tyre', stops_use: true });
    expect(await b.as(b.ali).trySet('runs', run['id'], { state: 'out' })).not.toBe('ok');
    // And back: off the round, and the round is dropped.
    await office.set('runs', run['id'], { state: 'planning' });
    expect(await office.trySet('runs', run['id'], { state: 'dropped' })).not.toBe('ok');
    for (const save of takeOff({ state: 'planned', from: null, to: null })) await office.set('stops', stop['id'], { ...save });
    await office.set('runs', run['id'], { state: 'dropped' });
    await office.set('stops', stop['id'], { state: 'cancelled' });
  });

  it('shows a driver their own round once it is let out, and nothing of the other’s', async () => {
    mine = await roundOf(b.aliId, ['A1', 'A2', 'A3', 'A4']);
    hers = await roundOf(b.miaId, ['M1', 'M2']);
    const [ali, mia] = [b.as(b.ali), b.as(b.mia)];
    expect([await ali.rows('runs'), await ali.rows('stops')]).toEqual([[], []]);
    for (const { run } of [mine, hers]) await b.as(b.planner).set('runs', run['id'], { state: 'ready' });
    expect((await ali.rows('stops')).map((row) => row['reference'])).toEqual(['A1', 'A2', 'A3', 'A4']);
    expect((await mia.rows('stops')).map((row) => row['reference'])).toEqual(['M1', 'M2']);
    expect((await ali.rows('stop_items')).map((row) => row['name'])).toEqual(['Box for A1', 'Box for A2', 'Box for A3', 'Box for A4']);
    expect(await ali.rows('runs')).toHaveLength(1);
    const [stop] = await ali.rows('stops');
    expect(stop).toMatchObject({ name: 'Anna Berger', phone: '+49 8631 000000', line1: 'Lindenweg 4', postcode: '84453', note: 'Ring twice' });
    expect(yes(stop!['has_mail'])).toBe(true);
    for (const column of ['email', 'address_key', 'source_table', 'source_row', 'receipt_id', 'needs_look']) expect(stop, column).not.toHaveProperty(column);
    expect(JSON.stringify(await ali.rows('settings'))).not.toContain('kiste@example.com');
    // One by its number is no way round it.
    expect((await b.ali.send('GET', `/api/v1/data/${b.world.connection}/${encodeURIComponent(await idOf('stops'))}/${String(hers.stops[0]!['id'])}`)).status).toBe(404);
  });
  const idOf = async (ref: string): Promise<string> => {
    const { model } = ok(await b.world.root.send<{ model: { tables: { id: string; name: string }[] } }>('GET', `/api/v1/connections/${b.world.connection}/schema`));
    return model.tables.find((table) => table.name === T(ref))!.id;
  };

  it('refuses a driver everything that is not theirs to do', async () => {
    const ali = b.as(b.ali);
    for (const ref of ['drivers', 'addresses', 'messages', 'depots', 'stop_receipts']) expect(await ali.tryRows(ref), ref).toBe('403');
    const [own] = mine.stops;
    for (const values of [{ line1: 'Elsewhere' }, { run_id: hers.run['id'] }, { position: 9 }, { state: 'delivered' }, { state: 'failed' }, { state: 'cancelled' }, { state: 'withdrawn' }, { email: 'x@example.com' }, { recalled: true }] as Row[]) expect(await ali.trySet('stops', own!['id'], values), JSON.stringify(values)).not.toBe('ok');
    // On the way before the van has left.
    expect(await ali.trySet('stops', own!['id'], { state: 'on_way' })).not.toBe('ok');
    for (const values of [{ driver_id: b.miaId }, { day: '2027-03-09' }, { vehicle_id: null }, { state: 'planning' }] as Row[]) expect(await ali.trySet('runs', mine.run['id'], values), JSON.stringify(values)).not.toBe('ok');
    expect(await ali.trySet('stops', hers.stops[0]!['id'], { pin_wrong: true })).not.toBe('ok');
    expect(await ali.trySet('runs', hers.run['id'], { state: 'out' })).not.toBe('ok');
    expect(await ali.tryMake('handovers', handedOver(hers.stops[0]!, NOW))).not.toBe('ok');
    expect(await ali.tryMake('tries', { stop_id: hers.stops[0]!['id'], reason_id: reasons['refused'], said_at: iso(NOW) })).not.toBe('ok');
    expect(await ali.tryMake('stops', { reference: 'mine' })).not.toBe('ok');
    const stops = await idOf('stops');
    expect((await b.ali.send('POST', '/api/v1/exports', { connectionId: b.world.connection, tableId: stops, format: 'csv' })).status).toBeGreaterThan(399);
    expect((await b.ali.send('DELETE', `/api/v1/data/${b.world.connection}/${encodeURIComponent(stops)}/${String(own!['id'])}`)).status).toBe(403);
    expect((await b.world.row(T('stops'), hers.stops[0]!['id']))['state']).toBe('planned');
  });

  it('takes what the driver says at the door: once, corrected, with a picture', async () => {
    const ali = b.as(b.ali);
    for (const { run } of [mine]) await ali.set('runs', run['id'], { state: 'out', left_said_at: iso(NOW) });
    const [one, two, three] = mine.stops;
    await ali.set('stops', one!['id'], { state: 'on_way', on_way_said_at: iso(NOW), pin_wrong: true, pin_note: 'Behind the barn' });
    // The phone sends the same act twice: it is the same row.
    const send = (values: Row, clientKey: string): Promise<Reply<{ data: Row }>> => b.world.once(T('handovers'), values, clientKey, b.ali);
    const [first, again] = [await send(handedOver(one!, NOW), 'phone-1-round-1-stop-1-act-1'), await send(handedOver(one!, NOW), 'phone-1-round-1-stop-1-act-1')];
    expect([first.status < 300, again.status < 300], JSON.stringify(again.body)).toEqual([true, true]);
    expect((again.body as { data: Row }).data['id']).toBe((first.body as { data: Row }).data['id']);
    expect((await ali.rows('handovers')).filter((row) => row['stop_id'] === one!['id'])).toHaveLength(1);
    // A second phone says something else of the same stop: refused, unless it says what it corrects.
    expect(await ali.tryMake('handovers', { stop_id: one!['id'], kind: 'left', left_where: 'Porch', said_at: iso(NOW) })).not.toBe('ok');
    const made = (first.body as { data: Row }).data;
    // A correction, sent twice, is one correction.
    const right = { stop_id: one!['id'], kind: 'left', left_where: 'Porch', said_at: iso(NOW), replaces_id: made['id'] };
    const second = ok(await send(right, 'phone-1-round-1-stop-1-act-2'), 200, 201).data;
    expect(ok(await send(right, 'phone-1-round-1-stop-1-act-2'), 200, 201).data['id']).toBe(second['id']);
    expect((await ali.rows('handovers')).filter((row) => row['stop_id'] === one!['id'])).toHaveLength(2);
    expect(await ali.row('stops', one!['id'])).toMatchObject({ state: 'delivered', outcome: 'left' });
    // A name where somebody else took it, a place where it was left.
    for (const values of [{ kind: 'neighbour' }, { kind: 'door' }, { kind: 'left' }]) expect(await ali.tryMake('handovers', { stop_id: two!['id'], said_at: iso(NOW), ...values }), JSON.stringify(values)).not.toBe('ok');
    const file = ok(await b.world.picture(T('proofs'), 'file', b.ali), 200, 201).data;
    const proof = await ali.make('proofs', { handover_id: second['id'], kind: 'photo', file: file['id'], said_at: iso(NOW) });
    expect(await ali.rows('proofs')).toHaveLength(1);
    expect((await b.ali.send('GET', `/api/v1/files/${String(proof['file'])}/content`)).status).toBe(200);
    expect(await b.as(b.mia).rows('proofs')).toEqual([]);
    expect((await b.mia.send('GET', `/api/v1/files/${String(proof['file'])}/content`)).status).toBeGreaterThan(399);
    expect((await b.reader.send('GET', `/api/v1/files/${String(proof['file'])}/content`)).status).toBeGreaterThan(399);
    // Not there, and there after all on the way back.
    await ali.make('tries', { stop_id: two!['id'], reason_id: reasons['nobody_there'], said_at: iso(NOW) });
    expect(await ali.row('stops', two!['id'])).toMatchObject({ state: 'failed', outcome: 'nobody_there' });
    await ali.make('handovers', handedOver(two!, NOW + 60_000));
    expect(await ali.row('stops', two!['id'])).toMatchObject({ state: 'delivered', outcome: 'door' });
    // Something is short.
    const [item] = (await ali.rows('stop_items')).filter((row) => row['stop_id'] === three!['id']);
    await ali.set('stop_items', item!['id'], { short: 1, item_note: 'One jar' });
    expect(await ali.trySet('stop_items', item!['id'], { quantity: 5 })).not.toBe('ok');
  });

  it('keeps a stop on the van while it is out: the office may add, and not take away', async () => {
    const office = b.as(b.planner);
    const [, , three] = mine.stops;
    for (const values of [{ state: 'waiting' }, { state: 'cancelled' }, { run_id: hers.run['id'] }, { run_id: null }] as Row[]) expect(await office.trySet('stops', three!['id'], values), JSON.stringify(values)).not.toBe('ok');
    const late = await typed(b, 'A5');
    await put(b, late, { ...mine.run, state: 'out' }, 5);
    expect(await b.as(b.ali).row('stops', late['id'])).toMatchObject({ state: 'planned', position: 5, stage: 2 });
    await office.set('stops', three!['id'], { position: 6 });
    // Not all of it is answered for.
    expect(await b.as(b.ali).trySet('runs', mine.run['id'], { state: 'done' })).not.toBe('ok');
  });

  it('takes the round from one driver and gives it to another, with everything that hangs on it', async () => {
    const office = b.as(b.planner);
    await office.set('runs', hers.run['id'], { state: 'planning' });
    await office.set('runs', hers.run['id'], { driver_id: null });
    expect(await b.as(b.mia).rows('stops')).toEqual([]);
    await office.set('runs', hers.run['id'], { driver_id: b.miaId });
    await office.set('runs', hers.run['id'], { state: 'ready' });
    expect(await b.as(b.mia).rows('stops')).toHaveLength(2);
    // On the road, too: somebody falls ill, and the other takes over at the next corner.
    const third = await b.world.hire('Driver');
    const { data } = ok(await third.send<{ data: { user: { id: string } } }>('GET', '/api/v1/bootstrap'));
    await office.set('runs', mine.run['id'], { driver_id: data.user.id });
    for (const ref of ['runs', 'stops', 'stop_items', 'handovers', 'tries', 'proofs']) expect(await b.as(b.ali).rows(ref), ref).toEqual([]);
    expect(await b.as(third).rows('stops')).toHaveLength(5);
    expect(await b.as(b.ali).tryMake('handovers', handedOver(mine.stops[2]!, NOW))).not.toBe('ok');
    // What the first one had already done, and the phone sent too late, still reaches the office.
    const act = await b.as(b.ali).make('late_acts', { stop_ref: mine.stops[2]!['id'], kind: 'handover', words: 'Mrs Berger took it', said_at: iso(NOW), why: 'moved' });
    expect((await b.as(b.ali).rows('late_acts'))[0]).not.toHaveProperty('words');
    expect((await b.as(third).rows('late_acts'))).toEqual([]);
    expect((await office.rows('late_acts'))[0]).toMatchObject({ words: 'Mrs Berger took it', by_id: b.aliId });
    await office.set('late_acts', act['id'], { state: 'settled' });
    await office.make('handovers', { ...handedOver(mine.stops[2]!, NOW), by_office: true });
    await office.set('runs', mine.run['id'], { driver_id: b.aliId });
  });

  it('ends a round with a reason, and puts what is left on another day', async () => {
    const office = b.as(b.planner);
    const ali = b.as(b.ali);
    await ali.make('tries', { stop_id: mine.stops[3]!['id'], reason_id: reasons['no_access'], said_at: iso(NOW) });
    expect(await ali.trySet('runs', mine.run['id'], { state: 'done', end_reason: 'Snow' })).not.toBe('ok');
    await office.set('runs', mine.run['id'], { end_reason: 'Snow' });
    await ali.set('runs', mine.run['id'], { state: 'done', back_said_at: iso(NOW) });
    const left = (await office.rows('stops')).filter((row) => (row['run_id'] === mine.run['id'] && row['state'] === 'failed') || row['left_run_id'] === mine.run['id']);
    // The one nobody said a word about is off the round that is over, by itself.
    expect(left.map((row) => [row['reference'], row['state']])).toEqual([['A4', 'failed'], ['A5', 'waiting']]);
    const other = await office.make('runs', { ...AT, day: '2027-03-05', starts_at: iso(NOW + 24 * 3_600_000), ends_at: iso(NOW + 28 * 3_600_000), vehicle_id: (await van(b))['id'], driver_id: b.miaId });
    for (const stop of left) {
      if (stop['state'] === 'waiting') await office.set('stops', stop['id'], { again_on: '2027-03-05' });
      else for (const save of takeOff({ state: String(stop['state']), from: null, to: null }, { again_on: '2027-03-05' })) await office.set('stops', stop['id'], { ...save });
      await put(b, stop, other);
    }
    await office.set('runs', other['id'], { state: 'ready' });
    // The second driver reads the stop, and not what the first one wrote about it.
    expect((await b.as(b.mia).rows('stops')).map((row) => row['reference']).sort()).toEqual(['A4', 'A5', 'M1', 'M2']);
    expect(await b.as(b.mia).rows('tries')).toEqual([]);
    // And a first word on the new round is a first word again.
    await b.as(b.mia).set('runs', hers.run['id'], { state: 'out' });
    const [again] = left;
    await office.set('runs', other['id'], { state: 'out' });
    await b.as(b.mia).make('tries', { stop_id: again!['id'], reason_id: reasons['no_access'], said_at: iso(NOW) });
    expect(Number((await office.row('stops', again!['id']))['tries_count'])).toBe(2);
  });

  it('leaves a driver nothing once the round is closed, the pictures they took included', async () => {
    const office = b.as(b.planner);
    const picture = `/api/v1/files/${String((await office.rows('proofs'))[0]!['file'])}/content`;
    expect((await b.ali.send('GET', picture)).status).toBe(200);
    expect(await office.trySet('runs', mine.run['id'], { state: 'closed' })).not.toBe('ok');
    expect(await b.as(b.ali).trySet('runs', mine.run['id'], { state: 'closed' })).not.toBe('ok');
    await office.set('runs', mine.run['id'], { state: 'closed', driver_id: null });
    for (const ref of ['runs', 'stops', 'stop_items', 'handovers', 'tries', 'proofs']) expect(await b.as(b.ali).rows(ref), ref).toEqual([]);
    expect((await b.ali.send('GET', picture)).status).toBe(404);
    // Who drove it stays, for the office.
    expect(await office.row('runs', mine.run['id'])).toMatchObject({ driver_id: null, drove_id: b.aliId });
    const found = await b.ali.send('GET', '/api/v1/search?q=Berger');
    expect(JSON.stringify(found.body)).not.toContain('Berger","');
    expect((await b.planner.send('GET', picture)).status).toBe(200);
  });

  it('tells whoever is asked at the counter where it is, and not whose', async () => {
    const reader = b.as(b.reader);
    const [stop] = (await reader.rows('stops')).filter((row) => row['reference'] === 'A1');
    expect(stop).toMatchObject({ state: 'delivered', town: 'Mühldorf' });
    for (const column of ['name', 'phone', 'email', 'line1', 'line2', 'postcode', 'place', 'note', 'run_id', 'address_key', 'has_mail', 'pin_note']) expect(stop, column).not.toHaveProperty(column);
    // Asking by what is not shown tells nothing either.
    const stops = encodeURIComponent(await idOf('stops'));
    for (const asked of ['q=Berger', 'q=Lindenweg']) expect((await b.reader.send<{ data?: Row[] }>('GET', `/api/v1/data/${b.world.connection}/${stops}?${asked}`)).body.data ?? [], asked).toEqual([]);
    const by = (query: string, who: Caller): Promise<{ status: number }> => who.send('GET', `/api/v1/data/${b.world.connection}/${stops}?${query}`);
    const where = (column: string, value: string): string => `where=${encodeURIComponent(JSON.stringify({ column, op: 'eq', value }))}`;
    expect((await by(where('town', 'Mühldorf'), b.reader)).status).toBe(200);
    for (const query of [where('name', 'Anna Berger'), 'order=name.asc']) expect((await by(query, b.reader)).status, query).toBeGreaterThan(399);
    expect((await by(where('email', 'anna@example.com'), b.ali)).status).toBeGreaterThan(399);
    for (const ref of ['runs', 'handovers', 'tries', 'proofs', 'addresses', 'settings', 'stop_items']) expect(await reader.tryRows(ref), ref).toBe('403');
    expect(await reader.trySet('stops', stop!['id'], { state: 'cancelled' })).not.toBe('ok');
  });
});
