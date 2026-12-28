/** What customers, drivers and the office are owed when things do not go as they were meant to: nobody comes, half of it lacks, a name is to be gone. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as acts from '../pages/office/common/acts.ts';
import { loadRound, loadShop, loadUnfinished } from '../pages/office/common/load.ts';
import { whyNot } from '../pages/office/common/why-not.ts';
import { roundIn, stopIn } from '../pages/office/common/rows.ts';
import { portsOf } from './ports.ts';
import { Caller, ENGINES, ok, type Row, until } from './harness.ts';
import { type Business, DAY, dayOf, handedOver, heard, HOUR, iso, NOW, open, put, round, T, typed, van } from './world.ts';

describe.each(ENGINES)('when it goes otherwise, on %s', (engine) => {
  let b: Business;
  let hour = 0;
  let now = NOW;
  beforeAll(async () => {
    b = await open(engine, 40);
    ok(await b.world.root.send('PUT', '/api/v1/settings/email', { publicOrigin: 'https://shop.day-guests.dev' }));
    await b.as(b.planner).set('settings', 1, { business_name: 'Milk & Bread', phone: '+49 8631 000000' });
  });
  afterAll(async () => b?.world.close());

  const office = () => b.as(b.planner);
  const driver = () => b.as(b.ali);
  const ports = () => portsOf(b, b.planner);
  const stopNow = async (id: unknown) => stopIn((await office().row('stops', id)) as never);
  const newRound = async (): Promise<Row> => {
    hour += 1;
    return round(b, await van(b), b.aliId, { number: hour, starts_at: iso(NOW + hour * HOUR), ends_at: iso(NOW + (hour + 1) * HOUR) });
  };
  /** A round let out, with a window for each stop from two to four hours from now. */
  const out = async (names: string[], more: Row = {}) => {
    const run = await newRound();
    const stops: Row[] = [];
    for (const [i, name] of names.entries()) {
      const stop = await typed(b, name, { email: `${name.toLowerCase()}@day-guests.dev`, window_from: iso(now + 2 * HOUR), window_to: iso(now + 4 * HOUR), ...more });
      await put(b, stop, run, i + 1, now);
      stops.push(stop);
    }
    await office().set('runs', run['id'], { state: 'ready' });
    return { run, stops: stops as [Row, ...Row[]] };
  };
  const leave = (run: Row) => driver().set('runs', run['id'], { state: 'out', left_said_at: iso(now) });
  const order = async (number: string, lines: [string, number][]) => {
    const made = await b.world.make('counter_orders', { number, ship_name: 'Anna Berger', address_line1: 'Lindenweg 4', zip: '84453', city: 'Mühldorf', ship_country: 'DE', email: `${number.toLowerCase()}@day-guests.dev`, open: '38.40' });
    for (const [label, qty] of lines) await b.world.make('counter_order_lines', { order_id: made['id'], label, qty });
    await b.world.set('counter_orders', made['id'], { status: 'packed' });
    const stop = (await b.world.rows(T('stops'))).find((row) => row['reference'] === number)!;
    return { made, stop };
  };
  const pass = async (minutes: number) => {
    now += minutes * 60_000;
    await b.world.clock(now);
    await until(async () => ((await b.world.rows(T('messages'))).some((row) => row['status'] === 'queued' && row['due'] !== null && Date.parse(String(row['due'])) <= now) ? undefined : true), 'the mails', 90_000);
    await new Promise((resolve) => setTimeout(resolve, 1500));
  };
  const box = async (name: string) => (await b.world.mails()).filter((mail) => mail.to.includes(`${name.toLowerCase()}@day-guests.dev`)).map((mail) => `${mail.subject} | ${mail.text.replace(/\s+/g, ' ')}`);
  /** The first mail to each: it leaves two minutes after the round was let out, at Adminium's next look, which may be a minute off. */
  const told = async (names: string[]) => {
    await pass(3);
    for (const name of names) await until(async () => ((await box(name)).length > 0 ? true : undefined), `the mail to ${name}`, 90_000);
  };
  const page = async (id: unknown) => {
    const link = await ports().link(String(id));
    const { status } = ok(await new Caller(b.world.root.base).send<any>('POST', '/x/status/api/open', { token: link.split('#')[1] }));
    return { now: status.steps.find((step: any) => step.state === 'now')?.label as string | undefined, all: JSON.stringify(status) };
  };

  it('two phones at one door: the first counts, nothing is counted twice', async () => {
    const { run, stops } = await out(['TWICE']);
    await leave(run);
    const said = await Promise.all([driver().tryMake('handovers', handedOver(stops[0], now)), driver().tryMake('handovers', handedOver(stops[0], now + 5))]);
    expect(said.filter((one) => one === 'ok')).toHaveLength(1);
    expect(await office().row('runs', run['id'])).toMatchObject({ stops_done: 1, stops_open: 0 });
  });

  it('a stranger with a changed link, another driver and the reader see nobody', async () => {
    const { stops } = await out(['HIDDEN']);
    const token = (await ports().link(String(stops[0]['id']))).split('#')[1]!;
    const changed = token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A');
    expect((await new Caller(b.world.root.base).send('POST', '/x/status/api/open', { token: changed })).status).toBe(404);
    expect((await b.as(b.mia).rows('stops')).filter((row) => row['reference'] === 'HIDDEN')).toHaveLength(0);
    const read = (await b.as(b.reader).rows('stops')).find((row) => row['reference'] === 'HIDDEN')!;
    expect(Object.keys(read)).not.toEqual(expect.arrayContaining(['name']));
  });

  it('no round is let out before somebody found the clock of the mails right', async () => {
    const run = await newRound();
    const whyIn = async (here: string) => whyNot(((_key: string, words: string) => words) as never, await loadShop(ports()), roundIn((await office().row('runs', run['id'])) as never), 1, here);
    const clock = await ports().clock();
    if (clock.told) {
      expect(await whyIn('Europe/Berlin')).toBeNull();
      expect(await whyIn('UTC')).toMatch(/other times than you/);
      ok(await b.world.root.send('PATCH', `/api/v1/connections/${b.world.connection}`, { timezone: null }));
      expect(await whyIn('Europe/Berlin')).not.toBeNull();
      ok(await b.world.root.send('PATCH', `/api/v1/connections/${b.world.connection}`, { timezone: 'Europe/Berlin' }));
      return;
    }
    await office().set('settings', 1, { clock_said: null });
    expect(await whyIn('Europe/Berlin')).toMatch(/^First see whether/);
    await office().set('settings', 1, { clock_said: 'Europe/Berlin' });
    expect(await whyIn('Europe/Berlin')).toBeNull();
    // A computer that shows another time asks again.
    expect(await whyIn('UTC')).toMatch(/^First see whether/);
  });

  it('a stop left open on a closed round is on no van any more', async () => {
    const { made, stop } = await order('LEFT-1', [['Oat milk', 6]]);
    const run = await newRound();
    await put(b, stop, run, 1, now);
    await office().set('runs', run['id'], { state: 'ready' });
    await leave(run);
    await heard(b, made, 'on the van', (row) => Number(row['delivery_stage']) === 2);
    await office().set('runs', run['id'], { driver_id: null });
    await office().trySet('runs', run['id'], { state: 'closed' });
    expect((await office().row('runs', run['id']))['state']).toBe('closed');
    await new Promise((resolve) => setTimeout(resolve, 20_000));
    expect({ stop: Number((await office().row('stops', stop['id']))['stage']), order: Number((await b.world.row('counter_orders', made['id']))['delivery_stage']) }).toEqual({ stop: 1, order: 1 });
  });

  it('half of it handed over is said to everybody, asked of the office, and the rest is brought once', async () => {
    const { made, stop } = await order('HALF-1', [['Oat milk', 6], ['Bread', 2]]);
    const run = await newRound();
    await put(b, stop, run, 1, now);
    await office().set('runs', run['id'], { state: 'ready' });
    await leave(run);
    const items = (await driver().rows('stop_items')).filter((row) => row['stop_id'] === stop['id']);
    const [milk, bread] = ['Oat milk', 'Bread'].map((name) => items.find((row) => row['name'] === name)!);
    await driver().set('stop_items', milk!['id'], { short: 3 });
    await driver().set('stop_items', bread!['id'], { short: 1, not_wanted: true });
    await driver().tryMake('handovers', handedOver(stop, now));
    expect((await page(stop['id'])).all).toContain('4 / 8');
    await heard(b, made, 'half of it', (row) => String(row['delivery_note']).includes('4/8'));
    const asked = (await loadUnfinished(ports(), dayOf(now))).part.find((one) => one.stop.id === String(stop['id']))!;
    const once = await acts.bringRest(ports(), asked.stop, asked.items);
    // A second press, or a second person, finds the one that is there.
    expect((await acts.bringRest(ports(), asked.stop, asked.items)).id).toBe(once.id);
    // What the customer did not want is no rest.
    expect((await office().rows('stop_items')).filter((row) => String(row['stop_id']) === once.id).map((row) => [row['name'], Number(row['quantity'])])).toEqual([['Oat milk', 3]]);
    expect((await loadUnfinished(ports(), dayOf(now))).part.some((one) => one.stop.id === String(stop['id']))).toBe(false);
    // Whoever only reads is told neither.
    expect((await b.as(b.reader).rows('stops')).find((row) => String(row['id']) === once.id)!['name']).toBeUndefined();
  });

  it('nothing taken at the door is not simply "delivered", and the office is asked what becomes of it', async () => {
    const { stop } = await order('NONE-1', [['Oat milk', 6]]);
    const run = await newRound();
    await put(b, stop, run, 1, now);
    await office().set('runs', run['id'], { state: 'ready' });
    await leave(run);
    const [item] = (await driver().rows('stop_items')).filter((row) => row['stop_id'] === stop['id']);
    await driver().set('stop_items', item!['id'], { short: 6, not_wanted: true });
    await driver().tryMake('handovers', handedOver(stop, now));
    const open = JSON.stringify(await loadUnfinished(ports(), dayOf(now)));
    expect({ state: (await office().row('stops', stop['id']))['state'] === 'delivered', asked: open.includes('NONE-1') }).not.toEqual({ state: true, asked: false });
  });

  it('the office reads "not wanted" where the driver pressed it, not "missing"', async () => {
    const { stop } = await order('WANT-1', [['Oat milk', 6]]);
    const run = await newRound();
    await put(b, stop, run, 1, now);
    await office().set('runs', run['id'], { state: 'ready' });
    await leave(run);
    const [item] = (await driver().rows('stop_items')).filter((row) => row['stop_id'] === stop['id']);
    await driver().set('stop_items', item!['id'], { short: 2, not_wanted: true });
    const seen = JSON.stringify((await loadRound(ports(), String(run['id'])))?.items);
    expect(seen).toMatch(/notWanted"?:true|not_wanted"?:(true|1)/);
  });

  it('a customer who was told a window hears that nobody comes', async () => {
    const { run, stops } = await out(['CANCEL', 'OFF', 'BACK']);
    await told(['CANCEL', 'OFF', 'BACK']);
    await acts.cancelStop(ports(), await stopNow(stops[0]['id']));
    await acts.takeStopsOff(ports(), [await stopNow(stops[1]!['id'])]);
    await leave(run);
    await acts.callBack(ports(), [await stopNow(stops[2]!['id'])], now);
    await pass(10);
    for (const name of ['CANCEL', 'OFF', 'BACK']) await until(async () => ((await box(name)).length > 1 ? true : undefined), `the second mail to ${name}`, 90_000);
    // And no third one.
    await pass(70);
    await new Promise((resolve) => setTimeout(resolve, 5_000));
    expect({ cancelled: (await box('CANCEL')).length, off: (await box('OFF')).length, calledBack: (await box('BACK')).length }).toEqual({ cancelled: 2, off: 2, calledBack: 2 });
  });

  it('a removed person is gone, and the reader never read their name', async () => {
    const stop = await acts.typeStop(ports(), { ...acts.NOTHING_TYPED, name: 'Karl Kolbe', line1: 'Am Anger 9', postcode: '84453', town: 'Mühldorf' }, 'Europe/Berlin', null);
    await acts.setPin(ports(), stop, { lat: 48.2, lng: 12.5 });
    const [door] = (await office().rows('addresses')).filter((row) => String(row['address_key']).includes('ANGER'));
    await office().set('addresses', door!['id'], { note: 'Karl Kolbe is deaf, knock hard' });
    const reader = JSON.stringify(await b.as(b.reader).rows('stops')).includes('Karl Kolbe');
    await acts.forget(ports(), await stopNow(stop.id), { proofs: [], messages: [] });
    const left = { stop: JSON.stringify(await office().row('stops', stop.id)).includes('Kolbe'), addressBook: JSON.stringify(await office().rows('addresses')).includes('Kolbe') };
    expect({ reader, ...left }).toEqual({ reader: false, stop: false, addressBook: false });
  });

  it('the pin of one town is not given to the same street in another', async () => {
    const typeAt = (town: string) => acts.typeStop(ports(), { ...acts.NOTHING_TYPED, name: 'Eva', line1: 'Hauptstraße 5', town }, 'Europe/Berlin', null);
    await acts.setPin(ports(), await typeAt('Passau'), { lat: 48.5748, lng: 13.4609 });
    const other = await typeAt('Hamburg');
    expect(other.place).not.toMatchObject({ lat: 48.5748, lng: 13.4609 });
  });

  it('the day after, a stop given another day is planned with the same link', async () => {
    const { stops } = await out(['AGAIN']);
    const before = await ports().link(String(stops[0]['id']));
    await acts.takeStopsOff(ports(), [await stopNow(stops[0]['id'])]);
    await acts.giveDay(ports(), [await stopNow(stops[0]['id'])], dayOf(now + DAY), 'Europe/Berlin');
    expect(await ports().link(String(stops[0]['id']))).toBe(before);
    expect((await page(stops[0]['id'])).now).toBeDefined();
  });
});
