/**
 * A PERSON'S DETAILS GO. Of a customer the app removes, and with them what the
 * add-on holds of their orders: a stop still to be driven, one a neighbour
 * took with a signature and a photo, one left somewhere, one tried in vain.
 * Of somebody whose stop was typed in, by the office's own button. Each time
 * both databases are read from end to end for any word of theirs, the trail
 * of changes included, and somebody else's delivery is as it was.
 *
 * With `CONTRACT_BEFORE=<the released .tgz>` the same again on rows an earlier
 * version wrote, after both were updated in place.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import * as acts from '../pages/office/common/acts.ts';
import { loadStop } from '../pages/office/common/load.ts';
import { stopsOf } from '../pages/driver/round.ts';
import { BEFORE, ENGINES, ok, PACKAGE, type Row, until } from './harness.ts';
import { packAddOn } from './pack.ts';
import { portsOf } from './ports.ts';
import { shopBundle } from './shop.ts';
import { type Business, handedOver, HOUR, iso, NOW, open, put, round, T, typed, van } from './world.ts';

const ANNA = { name: 'Anna Berger', mail: 'anna.berger@day-guests.dev', street: 'Lindenweg 4', phone: '+49 8631 555001' };
const BEN = { name: 'Ben Ahrens', mail: 'ben.ahrens@day-guests.dev', street: 'Birkenallee 9', phone: '+49 8631 555002' };
const CARLA = { name: 'Carla Dorn', mail: 'carla.dorn@day-guests.dev', street: 'Eschenhof 2', phone: '+49 8631 555003' };
/** Everything that was written of Anna, by her order and at the doors. The number of a house says nothing without its street. */
const HERS = ['Berger', 'anna.b', 'Lindenweg', '555001', 'Kolbe', 'Ulmengasse', 'green gate', 'blue bench', 'black dog', 'rear house', 'open box'];
const OF_CARLA = ['Carla', 'Eschenhof', '555003', 'yellow door', 'Frau Wolf'];
const OF_BEN = ['Ahrens', 'Birkenallee', '555002'];

type Way = readonly [string, boolean];
const WAYS: Way[] = [['written by this version', false], ...(BEFORE === null ? [] : [[`written by ${BEFORE.version} and updated`, true] as Way])];

describe.each(ENGINES.flatMap((engine) => WAYS.map(([what, updated]) => ({ engine, what, updated }))))('details that go, on $engine, $what', ({ engine, updated }) => {
  let b: Business;
  let run: Row;
  /** The pictures there are before anybody took one. */
  let others: number;
  const orders: Record<string, Row> = {};
  const stops: Record<string, Row> = {};
  let carlas: Row;
  const root = async <R>(method: string, path: string, body?: unknown): Promise<R> => ok(await b.world.root.send<{ data: R }>(method, path, body), 200, 201, 202).data;

  const order = async (key: string, customer: Row, who: typeof ANNA, more: Row = {}): Promise<Row> => {
    const made = await b.world.make('counter_orders', { number: `N-${key}`, customer_id: customer['id'], ship_name: who.name, email: who.mail, address_line1: who.street, zip: '84453', city: 'Mühldorf', ship_country: 'DE', phone: who.phone, ...more });
    await b.world.make('counter_order_lines', { order_id: made['id'], label: 'Box' });
    await b.world.set('counter_orders', made['id'], { status: 'packed' });
    orders[key] = made;
    stops[key] = (await b.world.rows(T('stops'))).find((row) => row['reference'] === `N-${key}`)!;
    return made;
  };
  const proof = async (of: Row): Promise<void> => {
    for (const kind of ['signature', 'photo']) await b.as(b.ali).make('proofs', { ...of, kind, file: ok(await b.world.picture(T('proofs'), 'file', b.ali)).data['id'], said_at: iso(NOW) });
  };

  beforeAll(async () => {
    b = await open(engine, updated ? 26 : 25, false, updated ? { app: shopBundle('1.0.0', 'known'), addOn: BEFORE! } : { app: shopBundle('1.0.0', 'reached') });
    others = b.world.pictures();
    const [office, ali] = [b.as(b.planner), b.as(b.ali)];
    const [anna, ben] = [await b.world.make('counter_customers', { name: ANNA.name, email: ANNA.mail }), await b.world.make('counter_customers', { name: BEN.name, email: BEN.mail })];
    await order('planned', anna, ANNA, { note: 'Through the green gate' });
    await order('neighbour', anna, ANNA);
    await order('left', anna, ANNA);
    await order('tried', anna, ANNA);
    await order('ben', ben, BEN);
    carlas = await typed(b, 'T-1', { name: CARLA.name, line1: CARLA.street, email: CARLA.mail, phone: CARLA.phone, note: 'The yellow door' });
    stops['typed'] = carlas;
    // Another house on the same day: what the order said first stands in the trail of changes.
    await b.world.set('counter_orders', orders['planned']!['id'], { address_line1: 'Ulmengasse 7' });
    await b.world.set('counter_orders', orders['planned']!['id'], { address_line1: ANNA.street });

    run = await round(b, await van(b), b.aliId);
    for (const [at, key] of ['neighbour', 'left', 'tried', 'ben', 'typed', 'planned'].entries()) await put(b, stops[key]!, run, at + 1);
    await office.set('runs', run['id'], { state: 'ready' });
    await ali.set('runs', run['id'], { state: 'out', left_said_at: iso(NOW) });
    const taken = await ali.make('handovers', { stop_id: stops['neighbour']!['id'], kind: 'neighbour', to_name: 'Frau Kolbe', note: 'Kolbe has a key', said_at: iso(NOW) });
    await proof({ handover_id: taken['id'] });
    await ali.make('handovers', { stop_id: stops['left']!['id'], kind: 'left', left_at: 'terrace', left_where: 'Under the blue bench', said_at: iso(NOW) });
    const [reason] = (await ali.rows('fail_reasons')).filter((row) => row['code'] === 'nobody_there');
    const missed = await ali.make('tries', { stop_id: stops['tried']!['id'], reason_id: reason!['id'], note: 'A black dog', said_at: iso(NOW) });
    await proof({ try_id: missed['id'] });
    await ali.set('stops', stops['tried']!['id'], { pin_wrong: true, pin_note: 'It is the rear house' });
    const [box] = (await ali.rows('stop_items')).filter((row) => row['stop_id'] === stops['planned']!['id']);
    await ali.set('stop_items', box!['id'], { item_note: 'An open box' });
    await ali.make('late_acts', { stop_ref: stops['neighbour']!['id'], kind: 'handover', why: 'already', how: 'neighbour', words: 'Berger rang', to_name: 'Frau Kolbe', left_where: 'By the green gate', said_at: iso(NOW) });
    const his = await ali.make('handovers', { ...handedOver(stops['ben']!, NOW, { by_customer: false, to_name: 'Herr Ahrens' }) });
    await proof({ handover_id: his['id'] });
    const hers = await ali.make('handovers', { stop_id: carlas['id'], kind: 'neighbour', to_name: 'Frau Wolf', said_at: iso(NOW) });
    await proof({ handover_id: hers['id'] });
    // A mail has gone with an address on it, for each of them.
    await b.world.clock(NOW + HOUR / 6);
    await until(async () => ((await b.world.mails()).filter((mail) => [ANNA.mail, BEN.mail, CARLA.mail].some((one) => mail.to.includes(one))).length >= 3 ? true : undefined), 'the mails', 120_000);

    if (updated) {
      await b.world.update(packAddOn(PACKAGE, '9.9.9'));
      await b.world.updateApp(shopBundle('1.1.0', 'reached'));
      await acts.linkLate(portsOf(b, b.planner));
    }
  }, 600_000);
  afterAll(async () => b?.world.close());

  it('leaves an order’s address to the order, whichever version wrote it', async () => {
    const office = b.as(b.planner);
    for (const values of [{ line1: 'Elsewhere 1' }, { town: 'Elsewhere' }, { postcode: null }]) expect(await office.trySet('stops', stops['planned']!['id'], values), JSON.stringify(values)).not.toBe('ok');
    if (updated) {
      // Written up to 1.0.58; since then it is empty, and emptying it opens nothing.
      await office.trySet('stops', stops['planned']!['id'], { address_given: null });
      for (const values of [{ line1: 'Elsewhere 1' }, { town: 'Elsewhere' }]) expect(await office.trySet('stops', stops['planned']!['id'], values), JSON.stringify(values)).not.toBe('ok');
    }
    expect(await office.trySet('stops', carlas['id'], { town: 'Mühldorf am Inn' })).toBe('ok');
  });

  it('finds them first: in the search and in what is handed to her', async () => {
    const goes = (await root<{ goes: { table?: string; count: number }[] }>('POST', '/api/v1/privacy/erase/preview', { address: ANNA.mail })).goes;
    const count = (ref: string): number => goes.filter((one) => one.table?.endsWith(T(ref)) === true).reduce((sum, one) => sum + one.count, 0);
    expect(Object.fromEntries(['stops', 'stop_items', 'handovers', 'tries', 'late_acts', 'proofs'].map((ref) => [ref, count(ref)])), JSON.stringify(goes)).toEqual({ stops: 4, stop_items: 4, handovers: 2, tries: 1, late_acts: 1, proofs: 4 });
    expect(count('messages')).toBeGreaterThan(0);

    const { id } = await root<{ id: string }>('POST', '/api/v1/privacy/exports', { address: ANNA.mail });
    await until(async () => ((await root<{ status: string }>('GET', `/api/v1/privacy/exports/${id}`)).status === 'ready' ? true : undefined), 'her download', 60_000);
    const said = await b.world.unzipped(`/api/v1/privacy/exports/${id}/download`);
    for (const word of ['Frau Kolbe', 'blue bench', 'black dog', 'rear house', 'green gate', 'open box']) expect(said.text.includes(word), word).toBe(true);
    for (const word of OF_BEN) expect(said.text.includes(word), word).toBe(false);
    // Her signatures and photos are named, each with its door and its time.
    expect(said.text.match(/"kind": "(signature|photo)"/g)).toHaveLength(4);
  });

  it('leaves no word of her in either database, and what was delivered as it was', async () => {
    const before = await b.world.rows(T('stops'));
    expect(b.world.pictures() - others).toBe(8);
    expect(await b.world.standing(['Lindenweg'])).not.toEqual([]);
    // Once with the add-on switched off for the shop: what it holds is no less hers.
    if (updated) await b.world.switchAddOn(false);
    await root('POST', '/api/v1/privacy/erase', { address: ANNA.mail, confirm: ANNA.mail });
    if (updated) await b.world.switchAddOn(true);
    expect(await b.world.standing(HERS)).toEqual([]);

    const after = await b.world.rows(T('stops'));
    const kept = ['id', 'reference', 'state', 'run_id', 'position', 'ended_at', 'outcome', 'ended_how', 'source_table', 'source_row', 'country', 'things_in', 'things_all', 'left_run_id', 'told_day', 'stage'];
    expect(after.map((row) => kept.map((column) => row[column]))).toEqual(before.map((row) => kept.map((column) => row[column])));
    expect((await b.world.rows(T('handovers'))).map((row) => row['kind'])).toEqual(['neighbour', 'left', 'door', 'neighbour']);
    expect(await b.world.rows(T('proofs'))).toHaveLength(4);
    // The four pictures are gone from the disk, not only from the list.
    expect(b.world.pictures() - others).toBe(4);
    // Somebody else's delivery is whole.
    for (const id of [stops['ben']!['id'], carlas['id']]) expect(after.find((row) => row['id'] === id)).toEqual(before.find((row) => row['id'] === id));
    expect((await b.world.standing(OF_BEN)).length).toBeGreaterThan(OF_BEN.length);
  });

  it('shows the driver a stop with a number and no name, and the office decides', async () => {
    const [ali, office] = [b.as(b.ali), portsOf(b, b.planner)];
    const id = String(stops['planned']!['id']);
    const rows = { runs: await ali.rows('runs'), stops: await ali.rows('stops'), items: await ali.rows('stop_items'), handovers: await ali.rows('handovers'), tries: await ali.rows('tries'), lateActs: await ali.rows('late_acts') };
    const seen = stopsOf(String(run['id']), rows as never, []).find((one) => one.id === id)!;
    expect(seen).toMatchObject({ nobody: true, name: 'N-planned', line1: '', phone: '', note: '', place: null, hasMail: false, now: 'open', recalled: false });
    expect(seen.goods.map((one) => one.name)).toEqual(['Box']);
    // Her order written once more brings nobody back.
    await b.world.set('counter_orders', orders['planned']!['id'], { open: '3.00' });
    expect((await office.get('stops', id))!).toMatchObject({ name: null, line1: null, address_key: null, state: 'planned' });
    // Not to be driven: called back like any other, and the round can end.
    await b.world.set('counter_orders', orders['planned']!['id'], { status: 'cancelled' });
    expect((await office.get('stops', id))!['recalled']).toBeTruthy();
    expect(await b.world.standing(HERS)).toEqual([]);
  });

  it('takes a stop that was typed off by the button of the office', async () => {
    const office = portsOf(b, b.planner);
    const one = (await loadStop(office, String(carlas['id'])))!;
    await acts.setPin(office, one.stop, { lat: 48.24, lng: 12.52 });
    await acts.forget(office, one.stop, one);
    expect((await loadStop(office, String(carlas['id'])))!.stop).toMatchObject({ emptied: true, name: '', line1: '', state: 'delivered', reference: 'T-1' });
    expect(await b.world.standing(OF_CARLA)).toEqual([]);
    // Her signature and photo are off the stop, and lie in Adminium's trash like any file somebody deletes, until it is emptied.
    expect(await b.world.rows(T('proofs'))).toHaveLength(2);
    expect(b.world.pictures() - others).toBe(4);
  });
});
