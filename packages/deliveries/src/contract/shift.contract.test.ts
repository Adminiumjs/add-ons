/**
 * THE OFFICE AND ITS DRIVERS, ONE MORNING: sixty orders, three rounds, three
 * phones sending at once. One order is called off while the van is out, one
 * stop fails and goes on to the next day, one "handed over" was pressed by
 * mistake. Both sides run the code of their own screens, each as themselves,
 * and say the same of every stop.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SETTLES_MINUTES } from '../messages/table.ts';
import * as says from '../pages/driver/acts.ts';
import type { Stop as Doorstep } from '../pages/driver/round.ts';
import * as acts from '../pages/office/common/acts.ts';
import { loadDay, loadRound, loadShop, loadStop, loadStopsOf, loadUnfinished } from '../pages/office/common/load.ts';
import type { Ports } from '../pages/office/common/ports.ts';
import { type Round, type Shop, type Stop, stopIn } from '../pages/office/common/rows.ts';
import { momentIn } from '../pages/office/common/time.ts';
import { lineOf } from '../pages/office/common/way.ts';
import { counted } from '../pages/office/stop/history.ts';
import { type Caller, ENGINES, ok, type Row, until } from './harness.ts';
import { Phone } from './phone.ts';
import { portsOf } from './ports.ts';
import { type Business, DAY, dayOf, heard, HOUR, NOW, open, T } from './world.ts';

const ZONE = 'Europe/Berlin';
const [TODAY, TOMORROW] = [dayOf(NOW), dayOf(NOW + DAY)];
const when = { zone: ZONE, now: NOW };

describe.each(ENGINES)('a morning of the office and three drivers, on %s', (engine) => {
  let b: Business;
  let office: Ports;
  let shop: Shop;
  let phones: Phone[] = [];
  let rounds: Round[] = [];
  let now = NOW;
  const orders = new Map<string, Row>();
  beforeAll(async () => {
    b = await open(engine, 23);
    office = portsOf(b, b.planner);
    const third = await b.world.hire('Driver');
    const thirdId = ok(await third.send<{ data: { user: { id: string } } }>('GET', '/api/v1/bootstrap')).data.user.id;
    const { model } = ok(await b.world.root.send<{ model: { tables: { id: string; name: string }[] } }>('GET', `/api/v1/connections/${b.world.connection}/schema`));
    const ids = Object.fromEntries(model.tables.map((table) => [table.name, table.id]));
    phones = ([[b.ali, b.aliId], [b.mia, b.miaId], [third, thirdId]] as [Caller, string][]).map(([caller, id]) => new Phone(b.world.connection, ids, caller, id));
    const planner = b.as(b.planner);
    for (const [i, name] of ['Green', 'White', 'Blue'].entries()) {
      await planner.make('vehicles', { name, plate: `NOM ${name}`, max_stops: 24 });
      await planner.make('drivers', { name: ['Ali', 'Mia', 'Tom'][i]!, user_id: phones[i]!.id });
    }
    await acts.each(Array.from({ length: 60 }, (_, i) => String(1001 + i)), async (number) => {
      const order = await b.world.make('counter_orders', { number, ship_name: `Person ${number}`, address_line1: `Lindenweg ${number}`, zip: '37170', city: 'Uslar', ship_country: 'DE', email: `p${number}@day-guests.dev` });
      await b.world.make('counter_order_lines', { order_id: order['id'], label: 'Box', qty: 1 });
      await b.world.set('counter_orders', order['id'], { status: 'packed' });
      orders.set(number, order);
    });
  });
  afterAll(async () => {
    for (const phone of phones) phone.lists.stop();
    await b?.world.close();
  });

  const orderOf = (stop: { reference: string }): Row => orders.get(stop.reference)!;
  const stopNow = async (id: string): Promise<Stop> => stopIn((await office.get('stops', id))!);
  /** What the office and the phone say of a stop, each by its own screens. */
  const both = async (phone: Phone, stop: Doorstep): Promise<[string, string | null, string, string | null]> => {
    await phone.look();
    const here = phone.stops(stop.runId).find((one) => one.id === stop.id)!;
    const there = (await loadStop(office, stop.id))!;
    return [there.stop.state, counted(there.said)?.id ?? null, here.now, here.last?.rowId ?? null];
  };
  let [calledOff, failed, mistaken]: Doorstep[] = [];

  it('sixty orders go on three rounds, and out', async () => {
    shop = await loadShop(office);
    const { waiting } = await loadDay(office, TODAY, TODAY);
    expect(waiting).toHaveLength(60);
    await acts.findPlaces(office, waiting);
    for (const [i, phone] of phones.entries()) {
      const round = await acts.newRound(office, shop, rounds, TODAY, `Round ${String(i + 1)}`, NOW + HOUR, { driverId: phone.id });
      const { missed } = await acts.putStops(office, round, [], waiting.slice(i * 20, i * 20 + 20), when);
      expect(missed.map((one) => one.error)).toEqual([]);
      const stops = await loadStopsOf(office, [round]);
      await acts.release(office, round, stops, lineOf(shop, round, stops).way.stops.map((one) => ({ id: one.id, ...acts.windowAround(one.at ?? NOW + 2 * HOUR, 120) })));
      rounds.push(round);
    }
    await Promise.all(phones.map(async (phone, i) => {
      await phone.look();
      expect(phone.rounds().map((one) => one.id)).toEqual([rounds[i]!.id]);
      expect(phone.stops(rounds[i]!.id)).toHaveLength(20);
      await phone.say(says.startRound(phone.round(rounds[i]!.id), phone.at, 'Round started'));
      await phone.sent();
    }));
    const day = await loadDay(office, TODAY, TODAY);
    expect([day.waiting.length, day.rounds.map((one) => [one.state, one.all, one.open])]).toEqual([0, [['out', 20, 20], ['out', 20, 20], ['out', 20, 20]]]);
  });

  it('three phones hand over at once, and what goes wrong is said on both sides alike', async () => {
    const [ali, mia, tom] = phones as [Phone, Phone, Phone];
    const reasons = Object.fromEntries((await b.as(b.planner).rows('fail_reasons')).map((row) => [String(row['code']), String(row['id'])]));
    calledOff = ali.stop(rounds[0]!.id, 5);
    failed = mia.stop(rounds[1]!.id, 3);
    mistaken = tom.stop(rounds[2]!.id, 2);
    // Called off in the shop while the van is out, and the phone has no line just then.
    ali.line = 'off';
    await b.world.set('counter_orders', orderOf(calledOff)['id'], { status: 'cancelled' });
    expect(await stopNow(calledOff.id)).toMatchObject({ recalled: true, state: 'planned' });
    ali.line = 'on';
    await ali.look();
    expect(ali.stops(rounds[0]!.id).find((one) => one.id === calledOff!.id)).toMatchObject({ recalled: true });

    await Promise.all([
      (async () => {
        for (const stop of ali.stops(rounds[0]!.id).filter((one) => !one.recalled)) await ali.hand(stop);
        await ali.sent();
      })(),
      (async () => {
        for (const stop of mia.stops(rounds[1]!.id)) await (stop.id === failed!.id ? mia.say(says.notDelivered(stop, { reasonId: reasons['nobody_there']! }, mia.at, 'Nobody there')) : mia.hand(stop));
        await mia.sent();
      })(),
      (async () => {
        for (const stop of tom.stops(rounds[2]!.id)) await tom.hand(stop);
        await tom.sent();
        await tom.say(says.pressedByMistake(tom.stops(rounds[2]!.id).find((one) => one.id === mistaken!.id)!, tom.at, 'Not handed over after all'));
        await tom.sent();
      })(),
    ]);
    expect(phones.map((phone) => phone.refused())).toEqual([[], [], []]);
    expect(await both(ali, calledOff)).toEqual(['planned', null, 'open', null]);
    expect((await both(mia, failed)).filter((_, i) => i % 2 === 0)).toEqual(['failed', 'failed']);
    const [state, , here, last] = await both(tom, mistaken);
    expect([state, here, last]).toEqual(['in_doubt', 'open', null]);
    // Every other stop: delivered on both sides, by the same word.
    for (const [i, phone] of phones.entries()) {
      const stops = (await loadRound(office, rounds[i]!.id))!.stops;
      for (const stop of phone.stops(rounds[i]!.id).filter((one) => ![calledOff!.id, failed!.id, mistaken!.id].includes(one.id))) {
        expect([stops.find((one) => one.id === stop.id)!.state, stop.now], stop.reference).toEqual(['delivered', 'delivered']);
      }
    }
    expect((await loadDay(office, TODAY, TODAY)).rounds.map((one) => [one.all, one.open, one.done, one.failed])).toEqual([[20, 0, 19, 0], [20, 0, 19, 1], [20, 0, 19, 0]]);
  });

  it('the three rounds end, and the office reads what is left: one failed, one in doubt, one taken back', async () => {
    await Promise.all(phones.map(async (phone, i) => {
      await phone.say(says.finishRound(phone.round(rounds[i]!.id), phone.at, 'Round finished'));
      await phone.sent();
    }));
    expect(phones.map((phone) => phone.refused())).toEqual([[], [], []]);
    const left = await loadUnfinished(office, TODAY);
    expect([left.failed, left.doubt, left.back, left.open].map((list) => list.map((one) => one.id))).toEqual([[failed!.id], [mistaken!.id], [calledOff!.id], []]);
    expect(left.lates).toMatchObject([{ stopId: mistaken!.id, why: 'mistake', open: true }]);
    await heard(b, orderOf(mistaken!), 'that it is in doubt', (row) => row['delivery_state'] === 'in_doubt' && row['delivered_at'] === null);
    await heard(b, orderOf(calledOff!), 'that it was taken back', (row) => row['delivery_state'] === 'withdrawn');

    // It was handed over after all: one press, and it is delivered for everybody.
    await acts.wasDelivered(office, await stopNow(mistaken!.id));
    await heard(b, orderOf(mistaken!), 'that it is delivered', (row) => row['delivery_state'] === 'delivered' && row['delivered_at'] !== null);
    const [state, word, here, last] = await both(phones[2]!, mistaken!);
    expect([state, here, last]).toEqual(['delivered', 'delivered', word]);
    const after = await loadUnfinished(office, TODAY);
    expect([after.doubt, after.lates]).toEqual([[], []]);
  });

  it('nobody is mailed twice, or of what was not so', async () => {
    now += (SETTLES_MINUTES * 60 + 30) * 1000;
    await b.world.clock(now);
    const told = async (): Promise<Record<string, string[]>> => {
      const mails = await b.world.mails();
      const kind = (subject: string): string[] => (/has arrived/.test(subject) ? ['arrived'] : /not arrived/.test(subject) ? ['not after all'] : /could not deliver/.test(subject) ? ['missed'] : []);
      return Object.fromEntries([...orders.keys()].map((number) => [number, mails.filter((mail) => mail.to.includes(`p${number}@day-guests.dev`)).flatMap((mail) => kind(mail.subject))]));
    };
    const want = Object.fromEntries([...orders.keys()].map((number) => [number, number === calledOff!.reference ? [] : number === failed!.reference ? ['missed'] : ['arrived']]));
    let last: Record<string, string[]> = {};
    await until(async () => ((last = await told()), JSON.stringify(last) === JSON.stringify(want) && (await b.world.rows(T('messages'))).every((row) => row['status'] !== 'queued') ? true : undefined), 'the mails', 240_000).catch(() => undefined);
    expect(last).toEqual(want);
  });

  it('the failed one goes on to tomorrow, and arrives', async () => {
    const mia = phones[1]!;
    for (const round of rounds) await acts.closeRound(office, (await loadRound(office, round.id))!.round);
    await mia.look();
    expect(mia.rounds()).toEqual([]);
    const { missed } = await acts.giveDay(office, [await stopNow(failed!.id)], TOMORROW, ZONE);
    expect(missed).toEqual([]);
    expect(await stopNow(failed!.id)).toMatchObject({ state: 'waiting', runId: null, againOn: TOMORROW, endedAt: null, outcome: '' });
    await heard(b, orderOf(failed!), 'the new day', (row) => row['delivery_state'] === 'waiting' && row['delivered_at'] === null && String(row['again_on']).slice(0, 10) === TOMORROW);
    now = NOW + DAY;
    await b.world.clock(now);
    for (const phone of phones) phone.at = now;
    const { waiting } = await loadDay(office, TOMORROW, TOMORROW);
    expect(waiting.map((one) => one.id)).toEqual([failed!.id]);
    const round = await acts.newRound(office, shop, [], TOMORROW, 'Tomorrow', momentIn(ZONE, TOMORROW, '09:00'), { driverId: mia.id });
    await acts.putStops(office, round, [], waiting, { zone: ZONE, now });
    await acts.release(office, round, await loadStopsOf(office, [round]));
    await mia.look();
    expect(mia.stops(round.id)).toMatchObject([{ id: failed!.id, now: 'open' }]);
    await mia.say(says.startRound(mia.round(round.id), mia.at, 'Round started'));
    await mia.hand(mia.stop(round.id, 1));
    await mia.say(says.finishRound(mia.round(round.id), mia.at, 'Round finished'));
    await mia.sent();
    expect(mia.refused()).toEqual([]);
    const [state, word, here, last] = await both(mia, { ...failed!, runId: round.id });
    expect([state, here, last]).toEqual(['delivered', 'delivered', word]);
    expect((await stopNow(failed!.id)).tries).toBe(1);
    await heard(b, orderOf(failed!), 'that it arrived', (row) => row['delivery_state'] === 'delivered');
    const ends = await office.list('stops');
    expect(ends).toHaveLength(60);
    expect(ends.filter((row) => row['state'] !== 'delivered').map((row) => String(row['id']))).toEqual([calledOff!.id]);
  });
});
