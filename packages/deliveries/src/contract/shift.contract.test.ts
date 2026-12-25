/**
 * THE SHOP, ITS OFFICE AND ITS DRIVERS, ONE MORNING: the set-up from nothing,
 * forty orders of the shop and a list of twenty that two people bring in at
 * once, three rounds, three phones sending at the same time. One order is called off while the van is out, one
 * stop fails and goes on to the next day, one "handed over" was pressed by
 * mistake. All of them run the code of their own screens, each as themselves,
 * and the office and the phones say
 * the same of every stop.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { rowsOf } from '../import/check.ts';
import { headed } from '../import/columns.ts';
import { openList } from '../import/file.ts';
import { bring } from '../import/write.ts';
import { SETTLES_MINUTES } from '../messages/table.ts';
import * as says from '../pages/driver/acts.ts';
import type { Stop as Doorstep } from '../pages/driver/round.ts';
import * as acts from '../pages/office/common/acts.ts';
import { loadDay, loadRound, loadShop, loadStop, loadStopsOf, loadUnfinished } from '../pages/office/common/load.ts';
import type { Ports } from '../pages/office/common/ports.ts';
import { lastSaid, type Round, type Shop, type Stop, stopIn } from '../pages/office/common/rows.ts';
import { heedsOf } from '../pages/office/common/heed.ts';
import { momentIn, timeAt } from '../pages/office/common/time.ts';
import { lineOf } from '../pages/office/common/way.ts';
import * as setup from '../pages/setup/common/acts.ts';
import * as vans from '../pages/vans/common/acts.ts';
import type { Ports as SetupPorts } from '../pages/vans/common/ports.ts';
import { type Caller, ENGINES, ok, type Row, until } from './harness.ts';
import { Phone } from './phone.ts';
import { portsOf, setupPortsOf } from './ports.ts';
import { type Business, DAY, dayOf, heard, HOUR, NOW, open, T } from './world.ts';

const ZONE = 'Europe/Berlin';
const [TODAY, TOMORROW] = [dayOf(NOW), dayOf(NOW + DAY)];
const when = { zone: ZONE, now: NOW };

describe.each(ENGINES)('a morning of the office and three drivers, on %s', (engine) => {
  let b: Business;
  let office: Ports;
  let own: SetupPorts;
  let ownersOwn: SetupPorts;
  let shop: Shop;
  let phones: Phone[] = [];
  let rounds: Round[] = [];
  let now = NOW;
  const orders = new Map<string, Row>();
  beforeAll(async () => {
    b = await open(engine, 23);
    office = portsOf(b, b.planner);
    [own, ownersOwn] = [setupPortsOf(b, b.planner), setupPortsOf(b, b.world.root)];
    const third = await b.world.hire('Driver');
    const thirdId = ok(await third.send<{ data: { user: { id: string } } }>('GET', '/api/v1/bootstrap')).data.user.id;
    const { model } = ok(await b.world.root.send<{ model: { tables: { id: string; name: string }[] } }>('GET', `/api/v1/connections/${b.world.connection}/schema`));
    const ids = Object.fromEntries(model.tables.map((table) => [table.name, table.id]));
    phones = ([[b.ali, b.aliId], [b.mia, b.miaId], [third, thirdId]] as [Caller, string][]).map(([caller, id]) => new Phone(b.world.connection, ids, caller, id));
    await acts.each(Array.from({ length: 40 }, (_, i) => String(1001 + i)), async (number) => {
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
    return [there.stop.state, lastSaid(there.said)?.id ?? null, here.now, here.last?.rowId ?? null];
  };
  let [calledOff, failed, mistaken]: Doorstep[] = [];

  it('is set up from nothing: a depot, three vans, three drivers, days, windows and areas', async () => {
    const first = await setup.loadSetup(own, { law: true });
    expect(setup.lacks(first)).toEqual(expect.arrayContaining(['van', 'driver', 'depot']));
    await setup.saveSettings(own, first.settings, { business_name: 'Sollinger Kiste', phone: '05571 1', own_phone_note: false, open_days: '12345', setup_done: true });
    await setup.saveDepot(own, null, { name: 'Yard', line1: 'Am Bienenstand 2', town: '37170 Uslar', country: 'DE', pin: '51.6601, 9.6322' });
    for (const [i, name] of ['Green', 'White', 'Blue'].entries()) {
      await vans.saveVan(own, null, { ...vans.NEW_VAN, name, maxStops: '24' });
      const { people, roleId } = (await setup.loadPeople(ownersOwn))!;
      await setup.letDriveToo(ownersOwn, roleId, { ...people.find((one) => one.id === phones[i]!.id)!, name: ['Ali Kaya', 'Mia Bode', 'Tom Renz'][i]! }, '');
    }
    await setup.addWindow(own, '08:00', '12:00');
    await setup.addWindow(own, '12:00', '18:00');
    await setup.addClosed(own, TOMORROW, 'Stocktaking');
    await setup.saveArea(own, null, { name: 'Uslar', codes: '3717*', days: '', active: true });
    expect(setup.lacks(await setup.loadSetup(own, { law: true })).filter((one) => ['van', 'driver', 'depot'].includes(one))).toEqual([]);
  });

  it('takes the list of twenty once, though two people bring it at the same time', async () => {
    const lines = ['Order;Name;Street;Postcode;Town;Mail;Item;Quantity', ...Array.from({ length: 20 }, (_, i) => String(2001 + i)).map((number) => `${number};Person ${number};Mühlgasse ${number};37170;Uslar;p${number}@day-guests.dev;Box;1`)];
    const read = await openList('orders.csv', new TextEncoder().encode(lines.join('\n')));
    const at = headed(read.sheets[0]!.lines);
    const rows = rowsOf(at.body, { kind: 'orders', mapping: at.mapping, today: TODAY, windowMinutes: 120, country: 'DE' });
    const done = await Promise.all([own, ownersOwn].map((ports) => bring({ ports: setup.importPorts(ports), kind: 'orders', rows, zone: ZONE, currency: 'EUR' })));
    expect(done.map((one) => [one.refused, one.trouble])).toEqual([[[], null], [[], null]]);
    expect(await b.world.rows(T('stops'))).toHaveLength(60);
    expect(await b.world.rows(T('stop_items'))).toHaveLength(60);
  });

  it('says before the release what speaks against a round, and lets it go all the same', async () => {
    const { drivers } = await setup.loadSetup(own, { law: true });
    const ali = drivers.find((one) => one.userId === b.aliId)!;
    await setup.saveDriver(own, ali.id, { ...setup.typedDriver(ali), awayFrom: TODAY, awayTo: TOMORROW }, true);
    shop = await loadShop(office);
    const far = await acts.typeStop(office, { ...acts.NOTHING_TYPED, name: 'Far away', line1: 'Hauptstr. 1', postcode: '10115', town: 'Berlin' }, ZONE, null);
    const round = await acts.newRound(office, shop, [], TOMORROW, 'Odd', momentIn(ZONE, TOMORROW, '09:00'), { driverId: b.aliId });
    await acts.putStops(office, round, [], [far], when);
    const stops = await loadStopsOf(office, [round]);
    expect(heedsOf(shop, round, stops)).toEqual([{ what: 'closed', name: 'Stocktaking' }, { what: 'away', driver: 'Ali Kaya', until: TOMORROW }, { what: 'noArea', count: 1 }]);
    // A van in the workshop is no word but a no.
    const fault = await vans.reportFault(own, round.vanId!, 'In the workshop', true);
    await expect(acts.release(office, round, stops)).rejects.toThrow();
    await vans.fixFault(own, fault.id, '');
    await acts.release(office, round, stops);
    expect((await loadRound(office, round.id))!.round.state).toBe('ready');
    await acts.backToPlanning(office, round);
    await acts.takeStopsOff(office, await loadStopsOf(office, [round]));
    await acts.dropRound(office, { ...round, state: 'planning' });
    await office.update('stops', far.id, { state: 'cancelled' });
    await setup.saveDriver(own, ali.id, setup.typedDriver(ali), true);
  });

  it('sixty orders go on three rounds, and out', async () => {
    shop = await loadShop(office);
    const { waiting } = await loadDay(office, TODAY, TODAY);
    expect(waiting).toHaveLength(60);
    await acts.findPlaces(office, waiting);
    for (const [i, phone] of phones.entries()) {
      const round = await acts.newRound(office, shop, rounds, TODAY, `Round ${String(i + 1)}`, NOW + HOUR, { driverId: phone.id });
      const { missed } = await acts.putStops(office, round, [], waiting.filter((_, at) => at % 3 === i), when);
      expect(missed.map((one) => one.error)).toEqual([]);
      const stops = await loadStopsOf(office, [round]);
      await acts.release(office, round, stops, acts.windowsFor(shop, lineOf(shop, round, stops), ZONE).map(({ id, from, to }) => ({ id, from, to })));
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
    // Fixed windows, not one laid round each time.
    expect(new Set(ali.stops(rounds[0]!.id).map((one) => timeAt(ZONE, one.from!)))).toEqual(new Set(['08:00']));
    const ofTheShop = (phone: Phone, round: Round, n: number): Doorstep => phone.stops(round.id).filter((one) => orders.has(one.reference))[n]!;
    calledOff = ofTheShop(ali, rounds[0]!, 5);
    failed = ofTheShop(mia, rounds[1]!, 3);
    mistaken = ofTheShop(tom, rounds[2]!, 2);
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
    const numbers = [...orders.keys(), ...Array.from({ length: 20 }, (_, i) => String(2001 + i))];
    const told = async (): Promise<Record<string, string[]>> => {
      const mails = await b.world.mails();
      const kind = (subject: string): string[] => (/has arrived/.test(subject) ? ['arrived'] : /not arrived/.test(subject) ? ['not after all'] : /could not deliver/.test(subject) ? ['missed'] : []);
      return Object.fromEntries(numbers.map((number) => [number, mails.filter((mail) => mail.to.includes(`p${number}@day-guests.dev`)).flatMap((mail) => kind(mail.subject))]));
    };
    const want = Object.fromEntries(numbers.map((number) => [number, number === calledOff!.reference ? [] : number === failed!.reference ? ['missed'] : ['arrived']]));
    let last: Record<string, string[]> = {};
    await until(async () => ((last = await told()), JSON.stringify(last) === JSON.stringify(want) && (await b.world.rows(T('messages'))).every((row) => row['status'] !== 'queued' || Date.parse(String(row['due'])) > now) ? true : undefined), 'the mails', 240_000).catch(() => undefined);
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
    const ends = (await office.list('stops')).filter((row) => row['reference'] !== 'Far away');
    expect(ends).toHaveLength(60);
    expect(ends.filter((row) => row['state'] !== 'delivered').map((row) => String(row['id']))).toEqual([calledOff!.id]);
  });
});
