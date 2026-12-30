/**
 * THE OFFICE'S MORNING, through the same code its screens run: sixty orders on
 * three rounds, two people planning at once on two servers, an order that
 * changes or is called off, a round that goes to another driver half way, what
 * was not finished, and the phone that rings. Everybody acts as who they are;
 * only what an app beside it does is done by its owner.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import * as acts from '../pages/office/common/acts.ts';
import { findStops, loadDay, loadRound, loadShop, loadStop, loadStopsOf, loadUnfinished } from '../pages/office/common/load.ts';
import { Refusal, refusalOf, type Ports, type Values } from '../pages/office/common/ports.ts';
import { inOrder, roundIn, stopIn, type Round, type Shop, type Stop } from '../pages/office/common/rows.ts';
import { momentIn, timeAt } from '../pages/office/common/time.ts';
import { lineOf, suggested, walked } from '../pages/office/common/way.ts';
import { Caller, ENGINES, type Row, until } from './harness.ts';
import { portsOf, said } from './ports.ts';
import { type Business, DAY, dayOf, handedOver, HOUR, iso, NOW, open, T, yes } from './world.ts';

const ZONE = 'Europe/Berlin';
const [TODAY, TOMORROW] = [dayOf(NOW), dayOf(NOW + DAY)];
const when = { zone: ZONE, now: NOW };

const TOWNS: readonly [string, string, number][] = [['37170', 'Uslar', 24], ['37194', 'Bodenfelde', 12], ['37181', 'Hardegsen', 12], ['37139', 'Adelebsen', 12]];

describe.each(ENGINES)("the office's morning, on %s", (engine) => {
  let b: Business;
  let [planner, second, driver, reader]: Ports[] = [];
  let shop: Shop;
  let mornings: Round[] = [];
  const orders = new Map<string, Row>();
  beforeAll(async () => {
    b = await open(engine, 22, true);
    const colleague = await b.world.hire('Delivery planner');
    // The second planner works on the other server of the same business.
    const other = Object.assign(new Caller(b.world.second.base), { cookie: colleague['cookie'], csrf: colleague['csrf'] });
    [planner, second, driver, reader] = [b.planner, other, b.ali, b.reader].map((one) => portsOf(b, one)) as [Ports, Ports, Ports, Ports];
    const office = b.as(b.planner);
    const yard = await office.make('depots', { name: 'Yard', place: { lat: 51.6552, lng: 9.6401 } });
    for (const name of ['Green', 'White', 'Blue']) await office.make('vehicles', { name, plate: `NOM ${name}`, max_stops: 24, depot_id: yard['id'] });
    await office.make('drivers', { name: 'Ali', user_id: b.aliId });
    await office.make('drivers', { name: 'Mia', user_id: b.miaId });
    // One door was given a pin before.
    await office.make('addresses', { address_key: '37170LINDENWEG1', place: { lat: 51.66, lng: 9.63 } });
    let number = 1000;
    const all = TOWNS.flatMap(([zip, city, count]) => Array.from({ length: count }, (_, i) => ({ zip, city, line: `Lindenweg ${String(i + 1)}` })));
    await acts.each(all, async ({ zip, city, line }) => {
      number += 1;
      const mine = number;
      const order = await b.world.make('counter_orders', { number: String(mine), ship_name: `Person ${String(mine)}`, address_line1: line, zip, city, ship_country: 'DE', phone: '05571 1234', email: `p${String(mine)}@day-guests.dev`, note: 'Ring twice', open: mine % 10 === 0 ? 18.5 : null });
      await b.world.make('counter_order_lines', { order_id: order['id'], label: 'Box', qty: 1 });
      await b.world.set('counter_orders', order['id'], { status: 'packed' });
      orders.set(String(mine), order);
    });
  });
  afterAll(async () => b?.world.close());

  const stopsNow = async (ids: readonly string[]): Promise<Stop[]> => (await planner!.list('stops', [{ column: 'id', op: 'in', value: ids.map(Number) }])).map(stopIn);
  const stopNow = async (id: string): Promise<Stop> => (await stopsNow([id]))[0]!;
  const typed = (more: Partial<acts.Typed>): Promise<Stop> => acts.typeStop(planner!, { ...acts.NOTHING_TYPED, name: 'Phone Order', line1: 'Mühlweg 3', postcode: '37170', town: 'Uslar', ...more }, ZONE, 'EUR');
  const roundWith = async (day: string, from: number, driverId: string | null, stops: readonly Stop[]): Promise<Round> => {
    const there = await loadDay(planner!, day, TODAY);
    const made = await acts.newRound(planner!, shop, [...there.rounds, ...there.now], day, 'Extra', from, { driverId, endsAt: from + HOUR });
    const { missed } = await acts.putStops(planner!, made, [], stops, when);
    expect(missed.map((one) => one.error)).toEqual([]);
    return made;
  };
  const leave = async (round: Round, by = b.ali): Promise<Round> => {
    await acts.release(planner!, round, await loadStopsOf(planner!, [round]));
    await b.as(by).set('runs', round.id, { state: 'out', left_said_at: iso(NOW) });
    return (await loadRound(planner!, round.id))!.round;
  };
  const finish = async (round: Round, reason = 'The day is over'): Promise<void> => {
    await acts.endRound(planner!, round, reason);
    await acts.closeRound(planner!, (await loadRound(planner!, round.id))!.round);
  };

  it('opens on sixty orders that wait, and finds where they are without asking anybody outside', async () => {
    shop = await loadShop(planner!);
    expect([shop.vans.length, shop.drivers.length, shop.reasons.length]).toEqual([3, 2, 7]);
    const day = await loadDay(planner!, TODAY, TODAY);
    expect(day.waiting).toHaveLength(60);
    expect(await acts.findPlaces(planner!, day.waiting)).toBe(60);
    const { waiting } = await loadDay(planner!, TODAY, TODAY);
    const known = waiting.find((one) => one.door === '37170LINDENWEG1')!;
    expect(known.place).toMatchObject({ lat: 51.66, lng: 9.63 });
    expect(waiting.filter((one) => one.place?.by === 'town')).toHaveLength(59);
    for (const [, town] of TOWNS) expect(new Set(waiting.filter((one) => one.town === town && one.place?.by === 'town').map((one) => JSON.stringify(one.place))).size, town).toBe(1);
    expect(await acts.findPlaces(planner!, waiting)).toBe(0);
  });

  it('puts them on three rounds, each with a van that stands in the yard, in the order suggested', async () => {
    const { waiting } = await loadDay(planner!, TODAY, TODAY);
    const parts = [waiting.filter((one) => one.town === 'Uslar'), waiting.filter((one) => one.town === 'Bodenfelde' || one.town === 'Adelebsen').slice(0, 18), []] as Stop[][];
    parts[2] = waiting.filter((one) => !parts[0]!.includes(one) && !parts[1]!.includes(one));
    for (const [i, part] of parts.entries()) {
      const round = await acts.newRound(planner!, shop, mornings, TODAY, '', NOW + HOUR);
      expect(mornings.map((one) => one.vanId)).not.toContain(round.vanId);
      // It has no name, only which of its day it is: each reader sees that in their own language.
      expect(round).toMatchObject({ state: 'planning', driverId: null, name: '', number: i + 1 });
      expect(round.vanId).not.toBeNull();
      mornings.push(round);
      const { on, missed } = await acts.putStops(planner!, round, [], part, when);
      expect(missed.map((one) => one.error)).toEqual([]);
      expect(on).toHaveLength(part.length);
    }
    const day = await loadDay(planner!, TODAY, TODAY);
    expect(day.waiting).toEqual([]);
    expect(day.rounds.map((one) => one.all)).toEqual(parts.map((part) => part.length));
    for (const round of day.rounds) {
      const stops = day.stops.filter((one) => one.runId === round.id);
      const line = lineOf(shop, round, stops);
      const ids = suggested(line);
      expect([...ids].sort()).toEqual(stops.map((one) => one.id).sort());
      expect(walked(line, ids).minutes).toBeLessThanOrEqual(line.way.minutes);
      await acts.setOrder(planner!, stops, ids);
      const saved = (await loadRound(planner!, round.id))!.stops;
      expect([...saved].sort(inOrder).map((one) => one.id)).toEqual(ids);
    }
    // No fourth van: the round is made, and says so by having none.
    expect(acts.idleVan(shop, day.rounds, NOW + HOUR, NOW + 2 * HOUR)).toBeNull();
    mornings = [...day.rounds];
  });

  it('lets a round out with a window for everybody, and tells its driver and nobody else', async () => {
    const [first] = mornings as [Round];
    const stops = await loadStopsOf(planner!, [first]);
    expect(await said(acts.release(planner!, first, stops))).not.toBe('done');
    await acts.changeRound(planner!, first, { driver_id: b.aliId });
    const windows = lineOf(shop, first, stops).way.stops.map((one) => ({ id: one.id, ...acts.windowAround(one.at!, 120) }));
    await acts.release(planner!, first, stops, windows);
    const now = (await loadRound(planner!, first.id))!;
    expect(now.round).toMatchObject({ state: 'ready', open: 24 });
    expect(now.round.releasedAt).not.toBeNull();
    expect([...now.stops].sort(inOrder).map((one) => one.position)).toEqual(stops.map((_, i) => i + 1));
    expect(now.stops.every((one) => one.from !== null && one.to! - one.from === 2 * HOUR && one.releasedAt !== null)).toBe(true);
    // A second press, by somebody whose screen is a moment behind, is no trouble.
    expect(await said(acts.release(second!, first, stops))).toBe('done');
    expect(await b.as(b.ali).rows('stops')).toHaveLength(24);
    expect(await b.as(b.mia).rows('stops')).toHaveLength(0);
    const mails = await until(async () => {
      const sent = (await planner!.list('messages', [{ column: 'kind', op: 'eq', value: 'planned' }])) as readonly Row[];
      return sent.length >= 24 ? sent : undefined;
    }, 'the mails with the day').catch(async () => (await planner!.list('messages')) as readonly Row[]);
    expect(new Set(mails.map((one) => String(one['stop_id']))).size).toBe(24);
  });

  it('gives one driver one round at a time, whoever asks', async () => {
    const [, two, three] = mornings as [Round, Round, Round];
    const results = await Promise.all([said(acts.changeRound(planner!, two, { driver_id: b.miaId })), said(acts.changeRound(second!, three, { driver_id: b.miaId }))]);
    expect(results.filter((one) => one === 'done')).toHaveLength(1);
    expect(results.find((one) => one !== 'done')).toMatch(/^BOOKING_/);
    const rounds = (await loadDay(planner!, TODAY, TODAY)).rounds;
    for (const round of rounds.filter((one) => one.driverId === b.miaId && one.state === 'planning')) await acts.changeRound(planner!, round, { driver_id: null });
    expect(await said(acts.changeRound(planner!, three, { vehicle_id: two.vanId }))).toMatch(/^BOOKING_/);
  });

  it('lets two people plan at once: a stop is on one round, and the slower one hears of it', async () => {
    const [, two, three] = mornings as [Round, Round, Round];
    const stops = await Promise.all([1, 2, 3, 4].map((n) => typed({ name: `Both ${String(n)}`, line1: `Am Markt ${String(n)}` })));
    const [a, c] = await Promise.all([acts.putStops(planner!, two, [], stops, when), acts.putStops(second!, three, [], stops, when)]);
    expect(a.on.length + c.on.length, JSON.stringify([...a.missed, ...c.missed].map((one) => [one.stop.id, one.error.code]))).toBe(4);
    expect([...a.missed, ...c.missed].map((one) => acts.movedOn(one.error))).toEqual([true, true, true, true]);
    const now = await stopsNow(stops.map((one) => one.id));
    for (const stop of a.on) expect(now.find((one) => one.id === stop.id)!.runId).toBe(two.id);
    for (const stop of c.on) expect(now.find((one) => one.id === stop.id)!.runId).toBe(three.id);
    // Both put something on the same round: it has all of it, in one order.
    const [x, y] = [await typed({ name: 'X', line1: 'Am Markt 11' }), await typed({ name: 'Y', line1: 'Am Markt 12' })];
    const there = await loadStopsOf(planner!, [two]);
    await Promise.all([acts.putStops(planner!, two, there, [x], when), acts.putStops(second!, two, there, [y], when)]);
    const both = await loadStopsOf(planner!, [two]);
    expect(both.map((one) => one.id)).toEqual(expect.arrayContaining([x.id, y.id]));
    await acts.setOrder(planner!, both, suggested(lineOf(shop, two, both)));
    // What one took off, the other cannot move any more.
    expect((await acts.takeStopsOff(second!, [await stopNow(x.id)])).on).toHaveLength(1);
    const reversed = [...both].sort(inOrder).reverse().map((one) => one.id);
    expect(await said(acts.setOrder(planner!, both, reversed))).toBe('meanwhile stop');
    // And a press is taken back, with the day it had.
    const wanted = await typed({ name: 'Back', day: TOMORROW, from: '10:00', to: '12:00' });
    await acts.putStops(planner!, two, both, [wanted], when);
    expect(timeAt(ZONE, (await stopNow(wanted.id)).from!)).toBe('10:00');
    expect((await stopNow(wanted.id)).from).toBe(momentIn(ZONE, TODAY, '10:00'));
    await acts.undoPut(planner!, [wanted]);
    expect(await stopNow(wanted.id)).toMatchObject({ state: 'waiting', runId: null, position: null, from: wanted.from, wantedDay: TOMORROW });
    await acts.cancelStop(planner!, await stopNow(wanted.id));
  });

  it('follows an order that changes or is called off, and takes one that comes when the van has left', async () => {
    const [first] = mornings as [Round];
    const stops = [...(await loadStopsOf(planner!, [first]))].sort(inOrder);
    // Corrected in its shop while the round stands in the yard.
    await b.world.set('counter_orders', orders.get(stops[3]!.reference)!['id'], { address_line1: 'Am Anger 9' });
    const moved = await stopNow(stops[3]!.id);
    expect(moved).toMatchObject({ line1: 'Am Anger 9', place: null, state: 'planned' });
    expect(moved.changedAt).not.toBeNull();
    expect(await acts.findPlaces(planner!, [moved])).toBe(1);
    // Called off in its shop: off the round by itself.
    await b.world.set('counter_orders', orders.get(stops[4]!.reference)!['id'], { status: 'cancelled' });
    expect(['withdrawn', 'cancelled']).toContain((await stopNow(stops[4]!.id)).state);
    await b.as(b.ali).set('runs', first.id, { state: 'out', left_said_at: iso(NOW + HOUR) });
    const out = (await loadRound(planner!, first.id))!;
    expect(out.round).toMatchObject({ state: 'out', open: 23 });
    // On the road nothing is taken off the van: it is called back, and the driver sees that.
    expect(acts.mayComeOff(out.stops[0]!, out.round)).toBe(false);
    expect((await acts.takeStopsOff(planner!, [out.stops.find((one) => one.id === stops[5]!.id)!])).missed).toHaveLength(1);
    await acts.callBack(planner!, [(await stopNow(stops[5]!.id))], NOW);
    expect(yes((await b.as(b.ali).row('stops', stops[5]!.id))['recalled'])).toBe(true);
    // One more by phone: last on the van that is out, and the driver has it.
    const late = await typed({ name: 'Late', line1: 'Zuletzt 1' });
    expect((await acts.putStops(planner!, out.round, out.stops, [late], when)).missed).toEqual([]);
    const now = await stopNow(late.id);
    expect(now).toMatchObject({ state: 'planned', runId: first.id });
    expect(now.position).toBeGreaterThan(Math.max(...out.stops.map((one) => one.position ?? 0)) - 1);
    expect(now.releasedAt).not.toBeNull();
    expect((await b.as(b.ali).row('stops', late.id))['name']).toBe('Late');
    // And the open ones can still be driven in another order.
    const line = lineOf(shop, out.round, await loadStopsOf(planner!, [out.round]));
    await acts.setOrder(planner!, line.open, line.open.map((one) => one.id).reverse());
    expect(lineOf(shop, out.round, await loadStopsOf(planner!, [out.round])).open[0]!.id).toBe(line.open.at(-1)!.id);
  });

  it('gives a round to another driver half way', async () => {
    const [first] = mornings as [Round];
    const stops = [...(await loadStopsOf(planner!, [first]))].filter((one) => one.state === 'planned' && !one.recalled).sort(inOrder);
    await b.as(b.ali).make('handovers', handedOver({ id: Number(stops[0]!.id) }, NOW + 1.2 * HOUR));
    const round = (await loadRound(planner!, first.id))!.round;
    await acts.changeRound(planner!, round, { driver_id: b.miaId });
    expect(await b.as(b.ali).rows('stops')).toEqual([]);
    expect((await b.as(b.mia).rows('stops')).map((row) => String(row['id']))).toContain(stops[1]!.id);
    expect(await b.as(b.ali).tryMake('handovers', handedOver({ id: Number(stops[1]!.id) }, NOW + 1.3 * HOUR))).not.toBe('ok');
    await b.as(b.mia).make('handovers', handedOver({ id: Number(stops[1]!.id) }, NOW + 1.4 * HOUR));
    const now = (await loadRound(planner!, first.id))!;
    expect(now.round).toMatchObject({ driverId: b.miaId, done: 2 });
    expect(now.said.map((one) => one.stopId).sort()).toEqual([stops[0]!.id, stops[1]!.id].sort());
    expect(now.heard).not.toBeNull();
  });

  it('brings what could not be delivered another day, and forgets none of it', async () => {
    const [first] = mornings as [Round];
    const stops = [...(await loadStopsOf(planner!, [first]))].filter((one) => one.state === 'planned' && !one.recalled).sort(inOrder);
    const nobody = shop.reasons.find((one) => one.code === 'nobody_there')!;
    await b.as(b.mia).make('tries', { stop_id: Number(stops[0]!.id), reason_id: Number(nobody.id), said_at: iso(NOW + 2 * HOUR) });
    expect(await said(acts.endRound(planner!, (await loadRound(planner!, first.id))!.round, ''))).not.toBe('done');
    await finish((await loadRound(planner!, first.id))!.round);
    const left = await loadUnfinished(planner!, TOMORROW);
    expect(left.failed.map((one) => one.id)).toEqual([stops[0]!.id]);
    expect(left.open.length).toBeGreaterThan(10);
    expect(left.open.map((one) => one.id)).toContain(stops[1]!.id);
    expect(left.yesterday).toBeGreaterThan(20);
    const again = [left.failed[0]!, left.open.find((one) => one.id === stops[1]!.id)!];
    const { missed } = await acts.giveDay(planner!, again, TOMORROW, ZONE);
    expect(missed.map((one) => one.error)).toEqual([]);
    const waiting = (await loadDay(planner!, TOMORROW, TODAY)).waiting.filter((one) => again.some((held) => held.id === one.id));
    expect(waiting).toHaveLength(2);
    for (const one of waiting) {
      expect(one).toMatchObject({ state: 'waiting', runId: null, againOn: TOMORROW });
      expect(dayOf(one.from!)).toBe(TOMORROW);
      expect(timeAt(ZONE, one.from!)).toBe(timeAt(ZONE, again.find((held) => held.id === one.id)!.from!));
    }
    expect(waiting.find((one) => one.id === stops[0]!.id)!.tries).toBe(1);
    const next = await roundWith(TOMORROW, momentIn(ZONE, TOMORROW, '08:00'), b.aliId, waiting);
    await acts.release(planner!, next, await loadStopsOf(planner!, [next]));
    expect((await loadUnfinished(planner!, TOMORROW)).failed).toEqual([]);
    const one = (await loadStop(planner!, stops[0]!.id))!;
    expect(one.round!.id).toBe(next.id);
    expect(one.said.map((held) => held.what)).toEqual(['try']);
    // Nothing delivered is said of it before somebody said so.
    expect(one.stop).toMatchObject({ state: 'planned', againOn: TOMORROW });
  });

  it('asks about what a phone said too late, and takes it only when told to', async () => {
    const stops = await Promise.all(['Took it', 'Did not', 'Not there'].map((name, i) => typed({ name, line1: `Spätweg ${String(i + 1)}` })));
    const round = await leave(await roundWith(TODAY, NOW + 10 * HOUR, b.aliId, stops));
    await acts.endRound(planner!, round, 'The phone does not answer');
    const late = (stop: Stop, kind: string, words: string, more: Row): Promise<Row> => b.as(b.ali).make('late_acts', { stop_ref: Number(stop.id), run_ref: Number(round.id), kind, words, ...more, why: 'over', said_at: iso(NOW + 10.5 * HOUR) });
    await late(stops[0]!, 'handover', 'Took it', { how: 'door', by_customer: true, no_proof: 'cannot_sign', short_paid: true });
    await late(stops[1]!, 'handover', 'Did not', { how: 'neighbour', to_name: 'K. Kolbe' });
    await late(stops[2]!, 'try', 'Niemand da', { reason_ref: Number(shop.reasons.find((one) => one.code === 'nobody_there')!.id) });
    await acts.closeRound(planner!, (await loadRound(planner!, round.id))!.round);
    const asked = await loadUnfinished(planner!, TODAY);
    expect(asked.lates).toHaveLength(3);
    // Until it is answered none of them is called unanswered, and none delivered.
    expect(asked.open.filter((one) => stops.some((stop) => stop.id === one.id))).toEqual([]);
    expect(stops.map((one) => asked.spoken.get(one.id)!.state)).toEqual(['waiting', 'waiting', 'waiting']);
    const of = (stop: Stop): Parameters<typeof acts.believe>[2] => asked.lates.find((one) => one.stopId === stop.id)!;
    expect(acts.reasonIn(shop, of(stops[2]!))).toBe(shop.reasons.find((one) => one.code === 'nobody_there')!.id);
    // The first was given to another round meanwhile, still in the yard: it comes off that one.
    await roundWith(TODAY, NOW + 12 * HOUR, null, [await stopNow(stops[0]!.id)]);
    await acts.believe(planner!, shop, of(stops[0]!), await stopNow(stops[0]!.id));
    await acts.dismiss(planner!, of(stops[1]!));
    await acts.believe(planner!, shop, of(stops[2]!), await stopNow(stops[2]!.id));
    expect((await Promise.all(stops.map((one) => stopNow(one.id)))).map((one) => one.state)).toEqual(['delivered', 'waiting', 'failed']);
    const told = (await loadStop(planner!, stops[0]!.id))!.said[0]!;
    expect(told).toMatchObject({ what: 'handover', byOffice: true, byCustomer: true, noProof: 'cannot_sign', shortPaid: true, saidAt: NOW + 10.5 * HOUR });
    expect((await loadUnfinished(planner!, TODAY)).lates).toEqual([]);
    // Somebody who looks at the same list a moment later changes nothing twice.
    expect(await said(acts.seen(second!, of(stops[1]!)))).not.toBe('done');
    await acts.reopen(planner!, of(stops[1]!));
    await acts.seen(planner!, of(stops[1]!));
  });

  it('corrects what was said, and keeps what was said before', async () => {
    const [stop] = [await typed({ name: 'Corrected', line1: 'Irrweg 1' })];
    const round = await leave(await roundWith(TODAY, NOW + 14 * HOUR, b.aliId, [stop]));
    await b.as(b.ali).make('handovers', handedOver({ id: Number(stop.id) }, NOW + 14.2 * HOUR));
    const one = (await loadStop(planner!, stop.id))!;
    const empty = { byCustomer: false, toName: '', leftWhere: '', reasonId: null, note: '' };
    await acts.answer(planner!, one.stop, one.said, { ...empty, kind: 'neighbour', toName: 'Herr Kolbe' }, NOW + 14.3 * HOUR);
    const then = (await loadStop(planner!, stop.id))!;
    expect(then.said).toHaveLength(2);
    expect(then.said.find((held) => held.byOffice)).toMatchObject({ kind: 'neighbour', toName: 'Herr Kolbe', replaces: one.said[0]!.id });
    expect(then.stop.state).toBe('delivered');
    await acts.answer(planner!, then.stop, then.said, { ...empty, kind: 'failed', reasonId: shop.reasons.find((held) => held.code === 'no_access')!.id }, NOW + 14.4 * HOUR);
    expect((await stopNow(stop.id)).state).toBe('failed');
    expect(await said(acts.answer(driver!, then.stop, then.said, { ...empty, kind: 'door', byCustomer: true }, NOW + 14.5 * HOUR))).not.toBe('done');
    await finish(round);
  });

  it('sets a pin once for a door, and tells a customer of another window', async () => {
    const pair = [await typed({ name: 'Upstairs', line1: 'Hofgasse 8' }), await typed({ name: 'Downstairs', line1: 'Hofgasse 8' })];
    expect(pair[0]!.door).toBe(pair[1]!.door);
    await acts.setPin(planner!, pair[0]!, '51.6533, 9.8301');
    for (const one of await stopsNow(pair.map((held) => held.id))) expect(one.place).toMatchObject({ lat: 51.6533, lng: 9.8301 });
    await acts.setPin(planner!, pair[0]!, { lat: 51.65, lng: 9.83 });
    // The next order for that door has it from the start.
    expect((await typed({ name: 'Later', line1: 'Hofgasse 8' })).place).toMatchObject({ lat: 51.65, lng: 9.83 });
    expect(await said(acts.setPin(planner!, pair[0]!, 'somewhere'))).not.toBe('done');
    const round = await roundWith(TODAY, NOW + 16 * HOUR, b.miaId, pair);
    await acts.release(planner!, round, await loadStopsOf(planner!, [round]));
    const before = await stopNow(pair[0]!.id);
    await acts.changeWindow(planner!, before, NOW + 17 * HOUR, NOW + 18 * HOUR, NOW + HOUR);
    const after = await stopNow(pair[0]!.id);
    expect(after).toMatchObject({ from: NOW + 17 * HOUR, to: NOW + 18 * HOUR, changedAt: NOW + HOUR, releasedAt: NOW + HOUR });
    await acts.tellAgain(planner!, after, NOW + 2 * HOUR);
    const elsewhere = await acts.changeAddress(planner!, after, { name: 'Upstairs', line1: 'Neue Gasse 2', line2: '', postcode: '37194', town: 'Bodenfelde', phone: '', email: '', note: '' }, NOW + 2 * HOUR);
    expect(elsewhere).toMatchObject({ line1: 'Neue Gasse 2', town: 'Bodenfelde' });
    expect(elsewhere.place?.lat).not.toBe(51.65);
    await acts.backToPlanning(planner!, (await loadRound(planner!, round.id))!.round);
    await acts.takeStopsOff(planner!, await loadStopsOf(planner!, [round]));
    await acts.dropRound(planner!, (await loadRound(planner!, round.id))!.round);
    expect((await loadDay(planner!, TODAY, TODAY)).rounds.map((one) => one.id)).not.toContain(round.id);
  });

  it("copies last week's round", async () => {
    const day = dayOf(NOW + 7 * DAY);
    const old = await typed({ name: 'Every week', line1: 'Wochenweg 1', from: '10:00', to: '11:00', day: TODAY });
    await planner!.create('stop_items', { stop_id: Number(old.id), name: 'Large box', quantity: 2 });
    const round = await roundWith(TODAY, NOW + 20 * HOUR, b.miaId, [old]);
    const [last] = [(await loadRound(planner!, round.id))!];
    const same = await typed({ name: 'Same door', line1: 'Wochenweg 1', day });
    const next = await loadDay(planner!, day, TODAY);
    expect(next.before.map((one) => one.id)).toContain(round.id);
    const copied = await acts.copyRounds(planner!, shop, [last.round], last.stops, next.waiting.filter((one) => one.id === same.id), next.rounds, day, when);
    expect(copied).toMatchObject({ matched: 1, made: 0 });
    // Pressed again, it is there already.
    expect(acts.toCopy([last.round], (await loadDay(planner!, day, TODAY)).rounds, day)).toEqual([]);
    expect(await acts.copyRounds(planner!, shop, [last.round], last.stops, [], [], day, when)).toEqual({ rounds: [], matched: 0, made: 0 });
    await planner!.update('runs', copied.rounds[0]!.id, { copy_key: null });
    const bare = await acts.copyRounds(planner!, shop, [last.round], last.stops, [], [...next.rounds, ...copied.rounds], day, when);
    expect(bare).toMatchObject({ matched: 0, made: 1 });
    // The van and the driver are with the first copy at that hour.
    expect([copied.rounds[0]!.driverId, bare.rounds[0]!.driverId, bare.rounds[0]!.vanId]).toEqual([b.miaId, null, null]);
    const made = (await loadRound(planner!, bare.rounds[0]!.id))!;
    expect(made.stops[0]).toMatchObject({ name: 'Every week', wantedDay: day, from: old.from! + 7 * DAY });
    expect(made.items.map((one) => [one.name, Number(one.quantity)])).toEqual([['Large box', 2]]);
  });

  it('goes on with a copy that broke off, and makes no second one', async () => {
    const day = dayOf(NOW + 7 * DAY);
    const old = [await typed({ name: 'First again', line1: 'Abbruchweg 1', day: TODAY }), await typed({ name: 'Second again', line1: 'Abbruchweg 2', day: TODAY })];
    for (const one of old) for (const name of ['Large box', 'Bread']) await planner!.create('stop_items', { stop_id: Number(one.id), name, quantity: 1 });
    const [last] = [(await loadRound(planner!, (await roundWith(TODAY, NOW + 30 * HOUR, null, old)).id))!];
    /** The office's way in, gone after so many saves. */
    const gone = (saves: number): Ports => {
      let left = saves;
      const through = <In extends readonly unknown[], Out>(act: (...given: In) => Promise<Out>) => async (...given: In): Promise<Out> => {
        if ((left -= 1) < 0) throw new Refusal({ code: 'RATE_LIMITED', message: '' });
        return act(...given);
      };
      return { ...planner!, create: through(planner!.create), update: through(planner!.update), changeEach: through(planner!.changeEach) };
    };
    const press = async (ports: Ports) => {
      const now = await loadDay(planner!, day, TODAY);
      return acts.copyRounds(ports, shop, [last.round], last.stops, now.waiting, now.rounds, day, when);
    };
    const copies = async () => (await planner!.list('runs', [{ column: 'copy_key', op: 'eq', value: `${last.round.id}|${day}` }])).map(roundIn);
    // The round alone; a stop with one of its two things; both of them, and neither on the round.
    for (const saves of [1, 2, 3]) {
      expect(await said(press(gone(saves)))).toBe('RATE_LIMITED');
      expect((await copies()).map((one) => one.copying)).toEqual([true]);
      expect(acts.toCopy([last.round], (await loadDay(planner!, day, TODAY)).rounds, day)).toHaveLength(1);
    }
    expect((await press(planner!)).rounds).toHaveLength(1);
    const [copy, ...more] = await copies();
    expect([copy!.copying, more]).toEqual([false, []]);
    const there = (await loadRound(planner!, copy!.id))!;
    expect(there.stops.map((one) => [one.name, one.position]).sort()).toEqual([['First again', 1], ['Second again', 2]]);
    expect(there.items.map((one) => one.name).sort()).toEqual(['Bread', 'Bread', 'Large box', 'Large box']);
    expect((await loadDay(planner!, day, TODAY)).waiting.filter((one) => one.name.endsWith(' again'))).toEqual([]);
    // Dropped, it can be copied anew.
    await acts.takeStopsOff(planner!, there.stops);
    await acts.dropRound(planner!, copy!);
    expect(acts.toCopy([last.round], (await loadDay(planner!, day, TODAY)).rounds, day)).toHaveLength(1);
  });

  it('says who has no sign-in, and leaves the round as it was', async () => {
    const round = await roundWith(TODAY, NOW + 40 * HOUR, null, []);
    const named = await b.as(b.planner).make('drivers', { name: 'Karl' });
    const now = await loadShop(planner!);
    const [entry] = now.unsigned.filter((one) => one.name === 'Karl');
    expect(entry?.id).toBe(String(named['id']));
    await expect(acts.giveDriver(planner!, now, round, `${acts.UNSIGNED}${entry!.id}`)).rejects.toMatchObject({ name: 'NoSignIn', who: 'Karl' });
    // One whose account is not here any more, or never was: the sample's drivers.
    const [one] = now.drivers;
    const left = { ...now, drivers: [...now.drivers, { ...one!, userId: 'sample-karl', name: 'Karla' }] };
    await expect(acts.giveDriver(planner!, left, round, 'sample-karl')).rejects.toMatchObject({ name: 'NoSignIn', who: 'Karla' });
    // A copy of a round of theirs keeps its van.
    const again = await acts.newRound(planner!, now, [], TODAY, '', NOW + 50 * HOUR, { vanId: round.vanId, driverId: 'sample-karl' });
    expect([again.vanId, again.driverId]).toEqual([round.vanId, null]);
    expect((await loadRound(planner!, round.id))!.round.driverId).toBeNull();
    for (const each of [round, again]) await acts.dropRound(planner!, each);
  });

  it('answers the phone without a name, an address or a number of anybody', async () => {
    const [delivered] = (await planner!.list('stops', [{ column: 'state', op: 'eq', value: 'delivered' }])).map(stopIn).filter((one) => one.sourceTable !== null);
    const [found] = await findStops(reader!, delivered!.reference, ['reference']);
    expect(found).toMatchObject({ id: delivered!.id, state: 'delivered', town: delivered!.town, name: '', phone: '', email: '', line1: '', postcode: '', note: '', open: null, place: null });
    expect(found!.endedAt).not.toBeNull();
    const rows = JSON.stringify([await reader!.list('stops'), await reader!.few('stops', [], { column: 'id', direction: 'desc' }, 8)]);
    for (const secret of ['Lindenweg', '05571 1234', 'day-guests.dev', 'Person 1', 'Ring twice']) expect(rows).not.toContain(secret);
    // Not by asking for a name either, and not through what else there is to read.
    for (const column of ['name', 'phone', 'line1']) expect(await said(findStops(reader!, 'Person', [column])), column).not.toBe('done');
    for (const table of ['handovers', 'tries', 'late_acts', 'addresses', 'messages', 'drivers']) expect(await said(reader!.list(table)), table).not.toBe('done');
    expect(await said(acts.callBack(reader!, [delivered!], NOW))).not.toBe('done');
    expect(await said(acts.typeStop(reader!, { ...acts.NOTHING_TYPED, name: 'No' }, ZONE, null))).not.toBe('done');
  });

  it('is not the driver’s to plan', async () => {
    const [round] = (await loadDay(planner!, TODAY, TODAY)).rounds.filter((one) => one.state === 'planning');
    expect(await said(acts.changeRound(driver!, round!, { driver_id: b.aliId }))).not.toBe('done');
    expect(await said(acts.newRound(driver!, shop, [], TODAY, 'Mine', NOW))).not.toBe('done');
    const [stop] = await loadStopsOf(planner!, [round!]);
    expect((await acts.takeStopsOff(driver!, [stop!])).missed).toHaveLength(1);
    expect((await stopNow(stop!.id)).runId).toBe(round!.id);
  });

  it('leaves an order’s address to its order, whoever of the office asks, and a stop of one’s own to the office', async () => {
    const [stop] = (await planner!.list('stops', [{ column: 'source_table', op: 'notEmpty' }, { column: 'state', op: 'in', value: ['waiting', 'planned'] }])).map(stopIn);
    const { id } = stop!;
    const before = await stopNow(id);
    const own = await typed({ name: 'Own stop', line1: 'Mühlweg 9' });
    for (const values of [{ line1: 'Am Anger 1' }, { line2: '2nd floor' }, { postcode: '37181' }, { town: 'Hardegsen' }, { country: 'AT' }, { line1: null, line2: null, postcode: null, town: null, country: null }] as Values[]) {
      for (const [who, ports] of [['planner', planner], ['the second planner', second], ['driver', driver], ['reader', reader]] as const) expect(await said(ports!.update('stops', id, values)), `${who} ${JSON.stringify(values)}`).not.toBe('done');
      expect(await said(planner!.update('stops', own.id, values)), JSON.stringify(values)).toBe('done');
    }
    // Nor by first cutting the stop from its order, or by saying the order had said so.
    for (const values of [{ source_table: null, source_row: null }, { given_mark: 9 }, { given_mark: 9, line1: 'Am Anger 1' }, { address_given: 'Am Anger 1', line1: 'Am Anger 1' }, { emptied: true }] as Values[]) expect(await said(planner!.update('stops', id, values)), JSON.stringify(values)).toBe('COLUMN_FORBIDDEN');
    expect(await stopNow(id)).toEqual(before);
    // What is the office's to say about it stays the office's.
    expect(await said(planner!.update('stops', id, { note: 'Second door', place: { lat: 51.66, lng: 9.64 } as never }))).toBe('done');
    // And the shop still corrects it.
    await b.world.set('counter_orders', Number(orders.get(stop!.reference)!['id']), { address_line1: 'Am Anger 1' });
    expect(await stopNow(id)).toMatchObject({ line1: 'Am Anger 1', postcode: before.postcode });
    // A moment later: within the same second MySQL cannot tell the two apart.
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    expect(await said(planner!.update('stops', id, { line1: before.line1 }))).not.toBe('done');
  });

  it('removes what says who somebody is, from everything said about it, and keeps what was done', async () => {
    const [stop] = (await planner!.list('stops', [{ column: 'name', op: 'eq', value: 'Took it' }])).map(stopIn);
    // An order's stop, with a neighbour's name, a note at a try and the mails that went.
    const order = await b.world.make('counter_orders', { number: 'GONE1', ship_name: 'Renate Ohlsen', address_line1: 'Ohlsenweg 7', zip: '37170', city: 'Uslar', ship_country: 'DE', phone: '05571 9876', email: 'ohlsen@day-guests.dev', note: 'Ohlsen rings' });
    await b.world.make('counter_order_lines', { order_id: order['id'], label: 'Box', qty: 1 });
    await b.world.set('counter_orders', order['id'], { status: 'packed' });
    const [theirs] = (await planner!.list('stops', [{ column: 'reference', op: 'eq', value: 'GONE1' }])).map(stopIn);
    const round = await leave(await roundWith(TODAY, NOW + 16 * HOUR, b.aliId, [theirs!]));
    const ali = b.as(b.ali);
    await ali.make('tries', { stop_id: Number(theirs!.id), reason_id: Number(shop.reasons[0]!.id), note: 'Ohlsen not in', said_at: iso(NOW) });
    const first = await ali.make('handovers', { stop_id: Number(theirs!.id), kind: 'neighbour', to_name: 'Karl Ohlsen jun.', note: 'Ohlsen upstairs', said_at: iso(NOW) });
    await ali.make('handovers', { stop_id: Number(theirs!.id), kind: 'left', left_where: 'Ohlsen barn', replaces_id: first['id'], said_at: iso(NOW) });
    await ali.make('late_acts', { stop_ref: Number(theirs!.id), run_ref: Number(round.id), kind: 'handover', words: 'Ohlsen took it', how: 'neighbour', to_name: 'Ohlsen', left_where: 'Ohlsen porch', why: 'already', said_at: iso(NOW) });
    const file = await b.world.picture(T('proofs'), 'file', b.ali);
    expect(file.status).toBeLessThan(300);
    await ali.make('proofs', { handover_id: first['id'], kind: 'photo', file: file.body.data['id'], said_at: iso(NOW) });

    for (const [who, one] of [['a typed stop', stop!], ['an order’s', theirs!]] as const) {
      const held = (await loadStop(planner!, one.id))!;
      expect(held.lates[0]!.words, who).not.toBe('');
      await acts.forget(planner!, held.stop, held);
      const after = (await loadStop(planner!, one.id))!;
      expect(after.stop, who).toMatchObject({ state: 'delivered', emptied: true, name: '', phone: '', email: '', line1: '', postcode: '', place: null });
      expect(after.said.map((word) => [word.what, word.kind, word.saidAt, word.byName]), who).toEqual(held.said.map((word) => [word.what, word.kind, word.saidAt, word.byName]));
      expect(after.said.every((word) => word.toName === '' && word.leftWhere === '' && word.note === ''), who).toBe(true);
      expect([after.lates[0]!.words, after.lates[0]!.toName, after.proofs, after.messages], who).toEqual(['', '', [], []]);
      // That something was removed can be seen, by whom and when, and not what.
      expect(after.removals, who).toMatchObject([{ byName: 'Delivery planner person' }]);
    }
    for (const table of b.world.tables().filter((name) => name.startsWith('deliveries_'))) expect(JSON.stringify(await b.world.rows(table)), table).not.toMatch(/ohlsen/i);
    const marks = async (table: string): Promise<unknown[]> => (await b.world.rows(T(table))).filter((row) => String(row['stop_id']) === theirs!.id).map((row) => yes(row['emptied']));
    expect([await marks('handovers'), await marks('tries')]).toEqual([[true, true], [true]]);
    // The planner writes a removal, and nothing of what others said.
    for (const [table, key] of [['handovers', first['id']], ['removals', 1]] as const) expect(await said(planner!.update(table, String(key), { by_name: 'x' })), table).not.toBe('done');
    for (const [who, ports] of [['driver', driver], ['reader', reader]] as const) expect(await said(ports!.create('removals', { stop_id: Number(theirs!.id) })), who).not.toBe('done');
    // One that is still to come is emptied too, and its order does not write the person into it again.
    const later = await b.world.make('counter_orders', { number: 'GONE2', ship_name: 'Renate Ohlsen', address_line1: 'Ohlsenweg 7', zip: '37170', city: 'Uslar', ship_country: 'DE' });
    await b.world.set('counter_orders', later['id'], { status: 'packed' });
    const [open_] = (await planner!.list('stops', [{ column: 'reference', op: 'eq', value: 'GONE2' }])).map(stopIn);
    await acts.forget(planner!, open_!, (await loadStop(planner!, open_!.id))!);
    await b.world.set('counter_orders', later['id'], { address_line1: 'Ohlsenweg 8' });
    expect(await stopNow(open_!.id)).toMatchObject({ state: 'waiting', name: '', line1: '', emptied: true });
    await finish(round);
  });

  it('gives the link of a stop’s page, or says why there is none', async () => {
    const [stop] = (await planner!.list('stops', [{ column: 'state', op: 'eq', value: 'delivered' }])).map(stopIn);
    const link = await planner!.link(stop!.id).catch((caught: unknown) => refusalOf(caught).message);
    expect(link).toMatch(/^https?:\/\/|no public address/);
    expect(await said(reader!.link(stop!.id))).not.toBe('done');
  });
});
