/**
 * THE SET-UP OF A SHOP WITH ITS OWN VANS, through the same code its screens
 * run: from nothing to the first round, the vans and what is wrong with them,
 * who drives and who no longer does, days and areas, and a stranger's list
 * brought in twice. Everybody acts as who they are; the owner only does what
 * nobody else may.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { rowsOf } from '../import/check.ts';
import { headed } from '../import/columns.ts';
import { openList } from '../import/file.ts';
import { bring, lookUp } from '../import/write.ts';
import * as setup from '../pages/setup/common/acts.ts';
import { areaOf, nextOpen, offOn, shutOn } from '../shared/days.ts';
import * as vans from '../pages/vans/common/acts.ts';
import { refusalOf, type Ports } from '../pages/vans/common/ports.ts';
import { ENGINES } from './harness.ts';
import { setupPortsOf as portsOf } from './ports.ts';
import { type Business, DAY, dayOf, HOUR, iso, NOW, open, put, T, typed } from './world.ts';

const ZONE = 'Europe/Berlin';
const [TODAY, TOMORROW] = [dayOf(NOW), dayOf(NOW + DAY)];

/** "done", or the code of the refusal. */
const said = (act: Promise<unknown>): Promise<string> => act.then(() => 'done', (caught: unknown) => refusalOf(caught).code);
const REFUSED = /FORBIDDEN/;

describe.each(ENGINES)('a shop sets its deliveries up, on %s', (engine) => {
  let b: Business;
  let owner: Ports;
  let planner: Ports;
  let driver: Ports;
  let reader: Ports;
  /** Whether this version keeps days, windows and areas. */
  let law = false;
  const load = (ports = planner): Promise<setup.Setup> => setup.loadSetup(ports, { law });

  beforeAll(async () => {
    b = await open(engine, 30);
    [owner, planner, driver, reader] = [portsOf(b, b.world.root), portsOf(b, b.planner), portsOf(b, b.ali), portsOf(b, b.reader)];
    law = b.world.tables().includes(T('areas'));
  });
  afterAll(() => b?.world.close());

  it('says on the first day what is missing, and where to begin', async () => {
    const first = await load();
    expect(setup.lacks(first)).toEqual(expect.arrayContaining(['van', 'driver', 'depot', 'business', 'phone', 'phones']));
    expect(setup.stepOf(first)).toBe('business');
    expect(first.settings.windowMinutes).toBe(120);
    expect(first.reasons.length).toBeGreaterThan(4);
    expect([first.mayInvite, first.maySettings]).toEqual([false, false]);
    const asOwner = await load(owner);
    expect([asOwner.mayInvite, asOwner.maySettings]).toEqual([true, true]);
    expect(asOwner.fed).toBe(true);
  });

  it('takes the business and its depot, with the middle of the town as its place', async () => {
    const { settings } = await load();
    await setup.saveSettings(planner, settings, { business_name: 'Sollinger Kiste', phone: '030 23125 110' });
    const depot = await setup.saveDepot(planner, null, { name: 'Depot', line1: 'Am Bienenstand 2', town: '37170 Uslar', country: 'de', pin: '' });
    expect(depot).toMatchObject({ line1: 'Am Bienenstand 2', town: 'Uslar', country: 'DE', active: true });
    const [kept] = await b.world.rows(T('depots'));
    expect(kept).toMatchObject({ postcode: '37170', town: 'Uslar' });
    expect(setup.lacks(await load())).not.toEqual(expect.arrayContaining(['depot']));
  });

  it('keeps the postcode through a change by somebody who may not see it', async () => {
    const depot = (await load()).depots[0]!;
    await setup.saveDepot(planner, depot, { ...setup.typedDepot(depot), line1: 'Am Bienenstand 4' });
    expect((await b.world.rows(T('depots')))[0]).toMatchObject({ line1: 'Am Bienenstand 4', postcode: '37170', town: 'Uslar' });
  });

  it('takes a pin over the middle of the town, and leaves it when only the name changes', async () => {
    const depot = (await load()).depots[0]!;
    const pinned = await setup.saveDepot(planner, depot, { ...setup.typedDepot(depot), pin: '51.6601, 9.6322' });
    expect(pinned.pin).toMatchObject({ lat: 51.6601, lng: 9.6322, town: false });
    const renamed = await setup.saveDepot(planner, pinned, { ...setup.typedDepot(pinned), name: 'Yard' });
    expect(renamed).toMatchObject({ name: 'Yard', pin: { town: false } });
  });

  it('knows a van, what is due on it, and holds its round back while it must not drive', async () => {
    const van = await vans.saveVan(planner, null, { ...vans.NEW_VAN, name: 'Green van', plate: 'NOM-SK 201', maxStops: '25' });
    const other = await vans.saveVan(planner, null, { ...vans.NEW_VAN, name: 'White van', heavy: true });
    expect(await vans.setDue(planner, van.id, 'inspection', dayOf(NOW + 9 * DAY))).toMatchObject({ inspection: dayOf(NOW + 9 * DAY), maxStops: 25 });
    expect(vans.dueSoon((await vans.loadVans(planner)).vans, TODAY)).toMatchObject([{ which: 'inspection', days: 9 }]);

    const run = await b.as(b.planner).make('runs', { day: TODAY, name: 'North', vehicle_id: van.id, driver_id: b.aliId, starts_at: iso(NOW + HOUR), ends_at: iso(NOW + 5 * HOUR) });
    const fault = await vans.reportFault(planner, van.id, 'The brake pulls to the left', true);
    const barred = await vans.loadVan(planner, van.id);
    expect(barred).toMatchObject({ van: { barred: true }, faults: [{ id: fault.id, stops: true }], rounds: [{ id: String(run['id']) }] });
    await put(b, await typed(b, 'V-1'), run);
    const release = { state: 'ready', released_at: iso(NOW) };
    expect(await b.as(b.planner).trySet('runs', run['id'], release)).not.toBe('ok');

    expect((await vans.giveVan(planner, String(run['id']), other.id)).vanId).toBe(other.id);
    expect(await vans.roundsWithVan(planner, van.id)).toEqual([]);
    expect(await vans.letDrive(planner, fault.id, true)).toMatchObject({ stops: false, open: true });
    expect((await vans.loadVan(planner, van.id))!.van.barred).toBe(false);
    expect(await vans.fixFault(planner, fault.id, 'New brake pads')).toMatchObject({ open: false, answer: 'New brake pads' });
    expect((await vans.loadVan(planner, van.id))!.fixed).toHaveLength(1);
    expect(await vans.openAgain(planner, fault.id)).toMatchObject({ open: true });
    await vans.fixFault(planner, fault.id, '');
    expect(await vans.setInUse(planner, van.id, false)).toMatchObject({ active: false });
    await vans.setInUse(planner, van.id, true);
  });

  it('lets only the owner bring people in', async () => {
    expect(await setup.loadPeople(planner)).toBeNull();
    expect(await said(setup.invite(planner, 'nobody', { name: 'Eve', email: 'eve@day-guests.dev', phone: '' }))).toMatch(REFUSED);
    expect(await said(setup.setMaps(planner, false))).toMatch(REFUSED);
    // A name can be written down before there is an account.
    const waiting = await setup.nameDriver(planner, 'Mirjam Lüders', '0171 5550100');
    expect(waiting).toMatchObject({ userId: null, active: true });
    expect(setup.lacks(await load())).toContain('driver');

    const people = (await setup.loadPeople(owner))!;
    const came = await setup.invite(owner, people.roleId, { name: 'Mirjam Lüders', email: 'mirjam@day-guests.dev', phone: '0171 5550100' }, waiting);
    expect(came.driver).toMatchObject({ id: waiting.id, active: true });
    expect(came.driver.userId).not.toBeNull();
    // Either the mail went out, or the way in is there to be handed over.
    expect(came.sent ? came.link : (came.link ?? '')).toEqual(came.sent ? null : expect.stringMatching(/\S/));
    const after = (await setup.loadPeople(owner))!.people.find((one) => one.id === came.driver.userId);
    expect(after).toMatchObject({ status: 'invited', drives: true });
    const again = await setup.inviteAgain(owner, came.driver.userId!);
    expect(again.sent || again.link !== null).toBe(true);
    expect(setup.lacks(await load())).not.toContain('driver');
  });

  it('puts somebody who has an account on the list once, and lets them go without shutting it', async () => {
    const people = (await setup.loadPeople(owner))!;
    const reads = people.people.find((one) => !one.drives && one.name === 'Delivery reader person')!;
    const one = await setup.letDriveToo(owner, people.roleId, reads, '');
    const twice = await setup.letDriveToo(owner, people.roleId, { ...reads, drives: true }, '0171 5550199');
    expect(twice).toMatchObject({ id: one.id, phone: '0171 5550199' });
    await setup.letGo(owner, one, people.roleId);
    const left = (await setup.loadPeople(owner))!.people.find((had) => had.id === reads.id);
    expect(left).toMatchObject({ drives: false, status: reads.status });
    expect((await load()).drivers.find((had) => had.id === one.id)).toMatchObject({ active: false });
    // Still signed in with what they had before.
    expect(await said(reader.list('stops'))).toBe('done');

    const me = (await load()).me;
    const mine = await setup.iDrive(planner, me);
    expect(mine.userId).toBe(me.id);
    await setup.letGo(owner, mine, people.roleId);
    expect((await load()).drivers.find((had) => had.id === mine.id)).toMatchObject({ active: false });
  });

  it('keeps each answer as it is given, and goes on from there', async () => {
    const { settings, reasons } = await load();
    await setup.saveSettings(planner, settings, { window_minutes: 60, own_phone_note: true });
    const added = await setup.addReason(planner, 'Dog in the yard', reasons);
    expect(added.position).toBeGreaterThan(Math.max(...reasons.map((one) => one.position)));
    expect(await setup.saveReason(planner, added.id, { needs_photo: true, active: false })).toMatchObject({ photo: true, active: false });
    const next = await load();
    expect(next.settings).toMatchObject({ windowMinutes: 60, ownPhones: true, business: 'Sollinger Kiste' });
    if (next.settings.step === null) expect(setup.stepOf(next)).toBe('proof');
    else {
      // Where the step is kept, somebody else goes on where this one stopped.
      await setup.saveSettings(planner, next.settings, { setup_step: 4 });
      expect(setup.stepOf(await load(owner))).toBe('messages');
    }
    await setup.setMaps(owner, false);
    expect((await load(owner)).mapsOn).toBe(false);
    await setup.setMaps(owner, true);
    expect((await load(owner)).mapsOn).toBe(true);
  });

  it('shuts the set-up to a driver and to a reader', async () => {
    const [van] = (await vans.loadVans(planner)).vans;
    const { settings } = await load();
    for (const ports of [driver, reader]) {
      expect(await said(vans.saveVan(ports, null, { ...vans.NEW_VAN, name: 'Mine' }))).toMatch(REFUSED);
      expect(await said(vans.setInUse(ports, van!.id, false))).toMatch(REFUSED);
      expect(await said(setup.saveSettings(ports, settings, { window_minutes: 240 }))).toMatch(REFUSED);
      expect(await said(setup.saveDepot(ports, null, { name: 'Mine', line1: 'X 1', town: '37170 Uslar', country: 'DE', pin: '' }))).toMatch(REFUSED);
      expect(await said(setup.nameDriver(ports, 'Somebody', ''))).toMatch(REFUSED);
      expect(await setup.loadPeople(ports)).toBeNull();
      expect(await said(ports.create('stops', { reference: 'NO-1', name: 'Nobody' }))).toMatch(REFUSED);
    }
    expect((await load()).settings.windowMinutes).toBe(60);
  });

  it('closes a day, and moves what is on no round yet at the same time of day', async ({ skip }) => {
    if (!law) skip();
    const from = Date.parse(`${TOMORROW}T13:00:00.000Z`);
    await typed(b, 'V-20', { wanted_day: TOMORROW, window_from: iso(from), window_to: iso(from + 2 * HOUR) });
    const found = await setup.onDay(planner, TOMORROW);
    expect(found.loose.map((one) => one.name)).toEqual(['Anna Berger']);
    await setup.addClosed(planner, TOMORROW, 'Stocktaking');
    expect(await said(setup.addClosed(planner, TOMORROW, ''))).not.toBe('done');
    const shop = (await load()).law!;
    expect(shutOn(shop, TOMORROW)).toEqual({ why: 'closed', name: 'Stocktaking' });
    const to = nextOpen(shop, TOMORROW)!;
    expect(to).toBe(dayOf(NOW + 2 * DAY));
    await setup.moveDay(planner, found.loose, to, ZONE);
    const moved = (await planner.list('stops', [{ column: 'reference', op: 'eq', value: 'V-20' }]))[0]!;
    expect(String(moved['wanted_day']).slice(0, 10)).toBe(to);
    expect(new Date(String(moved['window_from'])).toISOString()).toBe(iso(from + DAY));
    expect((await setup.onDay(planner, TOMORROW)).loose).toEqual([]);
    for (const ports of [driver, reader]) expect(await said(setup.addClosed(ports, dayOf(NOW + 5 * DAY), ''))).toMatch(REFUSED);
  });

  it('keeps windows, areas and who is away; what a customer was told stays', async ({ skip }) => {
    if (!law) skip();
    await setup.addWindow(planner, '14:00', '18:00');
    await setup.addWindow(planner, '08:00', '12:00');
    await setup.saveArea(planner, null, { name: 'North', codes: '37170, 3718*', days: '2', active: true });
    let shop = (await load()).law!;
    expect(shop.windows.map((one) => one.from)).toEqual(['08:00', '14:00']);
    expect(areaOf(shop, '37181')?.name).toBe('North');
    expect(areaOf(shop, '10115')).toBeNull();
    const told = await b.as(b.planner).rows('stops');
    await setup.dropRow(planner, 'windows', shop.windows[0]!.id);
    await setup.saveArea(planner, shop.areas[0]!.id, { ...shop.areas[0]!, active: false });
    shop = (await load()).law!;
    expect([shop.windows.length, areaOf(shop, '10115')]).toEqual([1, undefined]);
    expect((await b.as(b.planner).rows('stops')).map((one) => [one['id'], one['window_from']])).toEqual(told.map((one) => [one['id'], one['window_from']]));

    const one = (await load()).drivers.find((had) => had.active)!;
    const away = await setup.saveDriver(planner, one.id, { ...setup.typedDriver(one), days: '135', awayFrom: TODAY, awayTo: TOMORROW }, true);
    expect([offOn(away, TODAY), offOn(away, dayOf(NOW + 5 * DAY)), offOn(away, dayOf(NOW + 4 * DAY))]).toEqual(['away', 'weekday', null]);
  });

  it("brings a stranger's list in once, however often it is brought", async () => {
    const lines = ['Bestellnr;Kunde;Straße;PLZ;Ort;Telefon;Artikel;Menge', ...Array.from({ length: 90 }, (_, at) => `B-${String(100 + at)};Käthe Groß ${String(at)};Mühlgasse ${String(at + 1)};37170;Uslar;05571 ${String(1000 + at)};Rosen;${String(1 + (at % 3))}`), '', 'B-100;Käthe Groß 0;Mühlgasse 1;37170;Uslar;05571 1000;Vase;1', 'B-300;Ohne Straße;;37170;Uslar;;Rosen;1', 'B-301;Ohne Ort;Hauptstr. 1;;;;Rosen;1'];
    const read = await openList('orders.csv', Uint8Array.from(Buffer.from(lines.join('\r\n'), 'latin1')));
    const at = headed(read.sheets[0]!.lines);
    const rows = rowsOf(at.body, { kind: 'orders', mapping: at.mapping, today: TODAY, windowMinutes: 120, country: 'DE' });
    const own = setup.importPorts(planner);
    const before = (await planner.list('stops')).length;
    const looked = await lookUp(own, 'orders', rows);
    expect((await planner.list('stops')).length).toBe(before);
    expect(looked.filter((row) => row.out !== null).map((row) => row.out!.code).sort()).toEqual(['noStreet', 'noTown']);

    const done = await bring({ ports: own, kind: 'orders', rows: looked, zone: ZONE, currency: 'EUR' });
    expect(done).toMatchObject({ made: 90, refused: [], left: 0, trouble: null });
    const first = (await planner.list('stops', [{ column: 'reference', op: 'eq', value: 'B-100' }]))[0]!;
    expect(first).toMatchObject({ name: 'Käthe Groß 0', line1: 'Mühlgasse 1', postcode: '37170', town: 'Uslar' });
    expect((await planner.list('stop_items', [{ column: 'stop_id', op: 'eq', value: String(first['id']) }])).map((one) => one['name'])).toEqual(['Rosen', 'Vase']);

    const again = await lookUp(own, 'orders', rows);
    expect(again.filter((row) => row.out === null)).toEqual([]);
    // Even where nobody looked first.
    expect(await bring({ ports: own, kind: 'orders', rows, zone: ZONE, currency: 'EUR' })).toMatchObject({ made: 0, trouble: null });
    expect((await planner.list('stops')).length).toBe(before + 90);
    expect((await bring({ ports: setup.importPorts(reader), kind: 'orders', rows: looked.map((row) => ({ ...row, reference: `R-${row.reference}` })), zone: ZONE, currency: null })).made).toBe(0);
  });

  it('makes each stop and each thing once where two people bring the same list in the same moment', async () => {
    const lines = ['Order;Name;Street;Postcode;Town;Item;Quantity', ...Array.from({ length: 80 }, (_, at) => `T-${String(at)};Twice ${String(at)};Both ${String(at + 1)};37170;Uslar;Box;2`)];
    const read = await openList('twice.csv', new TextEncoder().encode(lines.join('\n')));
    const at = headed(read.sheets[0]!.lines);
    const rows = rowsOf(at.body, { kind: 'orders', mapping: at.mapping, today: TODAY, windowMinutes: 120, country: 'DE' });
    const [stops, things] = [(await planner.list('stops')).length, (await planner.list('stop_items')).length];
    const done = await Promise.all([planner, owner].map((ports) => bring({ ports: setup.importPorts(ports), kind: 'orders', rows, zone: ZONE, currency: 'EUR' })));
    expect(done.map((one) => [one.refused, one.trouble])).toEqual([[[], null], [[], null]]);
    expect(done[0]!.made + done[1]!.made).toBe(80);
    expect([(await planner.list('stops')).length, (await planner.list('stop_items')).length]).toEqual([stops + 80, things + 80]);
  });

  it('brings a book of addresses in, with the pins it names', async () => {
    const text = 'Street,Postcode,Town,Note,Lat,Lng\nHafenstr. 7,37194,Bodenfelde,Bell is broken,51.6401,9.5602\nAm Markt 1,37170,Uslar,,,\n';
    const read = await openList('book.csv', new TextEncoder().encode(text));
    const at = headed(read.sheets[0]!.lines);
    const rows = rowsOf(at.body, { kind: 'addresses', mapping: at.mapping, today: TODAY, windowMinutes: 120, country: 'DE' });
    const own = setup.importPorts(planner);
    const before = (await planner.list('addresses')).length;
    expect(await bring({ ports: own, kind: 'addresses', rows, zone: ZONE, currency: null })).toMatchObject({ made: 2, refused: [], trouble: null });
    expect((await lookUp(own, 'addresses', rows)).every((row) => row.out?.code === 'here')).toBe(true);
    expect(await bring({ ports: own, kind: 'addresses', rows, zone: ZONE, currency: null })).toMatchObject({ made: 0, here: 2 });
    expect((await planner.list('addresses')).length).toBe(before + 2);
  });
});
