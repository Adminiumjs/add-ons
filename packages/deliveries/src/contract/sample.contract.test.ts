/**
 * THE SAMPLE ON A REAL ADMINIUM: added as a whole, on more than one day of the
 * year, telling nobody anything; what the pages read of it is what it means; a
 * delivery after it counts as any other; and removed as a whole, without what
 * somebody did in the meantime.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildSample } from '../../sample/bundle.ts';
import { NORTH_LEFT } from '../../sample/facts.ts';
import { resolveSample, type Rows, type Values } from '../../sample/resolve.ts';
import { MINUTE, momentOf } from '../shared/clock.ts';
import { ENGINES, ok, openWorld, REPO, until, type Row, type World } from './harness.ts';
import { shopBundle } from './shop.ts';

const FILE = 41;
const WEDNESDAY = Date.parse('2027-06-09T11:40:00Z');
/** A Saturday night before the clocks go forward, and the last hour of a year. */
const OTHER_DAYS = [Date.parse('2028-03-25T22:10:00Z'), Date.parse('2027-12-31T22:35:00Z')].sort((a, b) => a - b);
const bundle = buildSample();
const SAMPLE = '/api/v1/add-ons/deliveries/sample-data';
/** Kept in another shape by one database than by another. */
const MOMENT = /_at$|^window_|^kept_|^told_from$|^told_to$|^told_start$/;
const DAY = /_day$|^day$|^day_mail$|_due$|^away_|_on$|^again_said$/;

function same(name: string, wanted: unknown, found: unknown): boolean {
  if (wanted === null || wanted === undefined) return found === null || found === undefined;
  if (typeof wanted === 'boolean') return wanted === (found === true || found === 1);
  if (MOMENT.test(name) && name !== 'on_way_fresh') return momentOf(wanted) === momentOf(found);
  if (DAY.test(name)) return String(found).slice(0, 10) === wanted;
  if (typeof wanted === 'object') return JSON.stringify(wanted) === JSON.stringify(typeof found === 'string' ? JSON.parse(found) : found, Object.keys(wanted));
  return typeof wanted === 'number' || name === 'amount_open' ? Number(found) === Number(wanted) : String(found) === wanted;
}

describe.skipIf(REPO === '').each(ENGINES)('the sample: %s', (engine) => {
  let world: World;
  const T = (ref: string): string => `deliveries_${ref}`;
  const add = async (): Promise<void> => {
    const { jobId } = ok(await world.root.send<{ jobId: string }>('POST', SAMPLE));
    await until(async () => {
      const { data: job } = ok(await world.root.send<{ data: Row }>('GET', `/api/v1/jobs/${jobId}`));
      if (job['lastError'] != null) throw new Error(`the sample was not added: ${JSON.stringify(job).slice(0, 1500)}`);
      return ok(await world.root.send('GET', SAMPLE))['loaded'] === true ? true : undefined;
    }, 'the sample', 120_000);
  };
  const remove = async (keepChanged: boolean): Promise<Row> => ok(await world.root.send('POST', `${SAMPLE}/remove`, { keepChanged }));
  const held = async (): Promise<Record<string, number>> => Object.fromEntries(await Promise.all(bundle.tables.map(async ({ ref }) => [ref, (await world.rows(T(ref))).length] as const)));

  /** Every row of the sample as this Adminium keeps it is the one the sample means at this moment. */
  const compare = async (from: number): Promise<Rows> => {
    // The clock went on while the sample was added: it was added when the van that is out had left so many minutes ago.
    const now = momentOf((await world.rows(T('runs'))).find((one) => one['state'] === 'out')!['left_at'])! + NORTH_LEFT * MINUTE;
    expect(Math.abs(now - from)).toBeLessThan(10 * MINUTE);
    const expected = resolveSample(bundle, { now, zone: 'Europe/Berlin', locale: 'en-US' });
    expect(await held()).toEqual(Object.fromEntries(Object.entries(expected).map(([ref, rows]) => [ref, rows.length])));
    for (const [ref, rows] of Object.entries(expected)) {
      const found = await world.rows(T(ref));
      const first = Number(found[0]!['id']);
      const odd = rows.flatMap((row, at) =>
        Object.entries(row)
          // Numbers of rows go on where the last sample stopped; a picture has a number of its own.
          .filter(([name]) => name !== 'id' && name !== 'file' && !/_id$|_ref$|^told_vehicle$/.test(name))
          .filter(([name, value]) => !same(name, value, found[at]![name]))
          .map(([name, value]) => `${ref} ${String(first + at)} ${name}: ${JSON.stringify(value)} is ${JSON.stringify(found[at]![name])}`),
      );
      expect(odd.slice(0, 10)).toEqual([]);
    }
    return expected;
  };

  /** What Adminium works out by itself is there without anybody touching it. */
  const addsUp = async (expected: Rows): Promise<void> => {
    const [runs, stops] = [await world.rows(T('runs')), await world.rows(T('stops'))];
    for (const [at, run] of runs.entries()) {
      // The driver was told of the van that is on the round, whatever its number is this time.
      if (expected['runs']![at]!['told_vehicle'] != null) expect(String(run['told_vehicle']), String(run['name'])).toBe(String(run['vehicle_id']));
      const own = stops.filter((one) => String(one['run_id']) === String(run['id']));
      const count = (...states: string[]): number => own.filter((one) => states.includes(String(one['state']))).length;
      expect([run['stops_all'], run['stops_done'], run['stops_failed']].map(Number), String(run['name'])).toEqual([count('planned', 'on_way', 'in_doubt', 'delivered', 'failed'), count('delivered'), count('failed')]);
      for (const one of own) expect([one['run_state'], String(one['run_day']).slice(0, 10)]).toEqual([run['state'], expected['runs']![at]!['day']]);
      expect(own.length).toBe(expected['stops']!.filter((one) => one['run_id'] === at + 1).length);
    }
    const shown = (state: string): string[] => stops.filter((one) => one['state'] === state && one['run_state'] !== 'closed').map((one) => String(one['news']));
    expect(shown('planned').filter((one) => one.endsWith('-b')).sort()).toEqual(['1-b', '10-b', '11-b', '2-b', '3-b', '4-b', '5-b', '6-b', '7-b', '8-b', '9-b']);
    // The one it drives to next: the step says so, and no line below it.
    expect(shown('on_way')).toEqual(['null']);
    expect(shown('failed').sort()).toEqual(['nobody_there!', 'refused!', 'wrong_address!']);
    expect(shown('in_doubt').length).toBe(1);
    expect(new Set(stops.map((one) => String(one['call_us'])))).toEqual(new Set(['030 23125 110']));
    expect((await world.rows(T('vehicles'))).map((one) => Number(one['has_bar'] ?? 0))).toEqual([0, 0]);
    // Nobody is told anything, and nobody was waiting to be.
    expect(await world.rows(T('messages'))).toEqual([]);
    expect(stops.filter((one) => one['released_at'] !== null && one['told_off'] === null && Number(one['day_news'] ?? 0) !== 0)).toEqual([]);
    expect(stops.filter((one) => Number(one['off_news'] ?? 0) !== 0)).toEqual([]);
    // Two bottles lacked at one door: nobody has settled that yet.
    expect(stops.filter((one) => Number(one['rest_open']) === 1).map((one) => [one['name'], one['part_said']])).toEqual([['Selma Quast', '5 / 7']]);
  };

  const clean = async (): Promise<void> => {
    expect(Object.entries(await held()).filter(([ref, count]) => count > 0 && ref !== 'settings')).toEqual([]);
    const [settings] = await world.rows(T('settings'));
    expect([settings!['business_name'] ?? null, settings!['phone'] ?? null, settings!['reply_to'] ?? null]).toEqual([null, null, null]);
  };

  beforeAll(async () => {
    world = await openWorld({ engine, file: FILE, now: WEDNESDAY, app: shopBundle() });
    // Every call names the copy it is about.
    const { addOns } = ok(await world.root.send<{ addOns: { key: string; installId?: string }[] }>('GET', '/api/v1/add-ons'));
    world.root.install = addOns.find((one) => one.key === 'deliveries')!.installId!;
    expect(world.root.install).toBeTruthy();
  }, 300_000);
  afterAll(async () => world?.close(), 60_000);

  it('is added whole, is right for the day, and nobody is told', async () => {
    await add();
    await addsUp(await compare(WEDNESDAY));
    expect((await world.mails()).filter((one) => one.to.some((to) => to.endsWith('example.com')))).toEqual([]);
  }, 240_000);

  it('its pictures are there', async () => {
    const proofs = await world.rows(T('proofs'));
    expect(new Set(proofs.map((one) => one['file'])).size).toBe(proofs.length);
    for (const { file } of proofs) {
      const answer = await world.root.send<string>('GET', `/api/v1/files/${String(file)}/content`);
      expect(answer.status, String(file)).toBe(200);
    }
  });

  it('tomorrow’s round can be let out as it stands', async () => {
    const round = (await world.rows(T('runs'))).find((one) => one['state'] === 'planning')!;
    ok(await world.change(T('runs'), round['id'], { state: 'ready' }, await world.hire('Delivery planner')));
    expect(await world.row(T('runs'), round['id'])).toMatchObject({ state: 'ready', driver_id: 'sample-ruth', drove_id: 'sample-ruth' });
    // Nobody signs in as a driver of the sample, so none of them is given another round: the page says so in a sentence.
    expect((await world.change(T('runs'), round['id'], { driver_id: 'sample-emre' }, await world.hire('Delivery planner'))).code).toBe('VALIDATION_FAILED');
  });

  it('goes as a whole, and leaves nothing', async () => {
    await remove(false);
    await clean();
  }, 240_000);

  it.each(OTHER_DAYS)('is right on another day, and goes again: %d', async (moment) => {
    await world.clock(moment);
    await add();
    await addsUp(await compare(moment));
    await remove(false);
    await clean();
  }, 240_000);

  it('a delivery after it counts, and what somebody did stays when the sample goes', async () => {
    await add();
    const planner = await world.hire('Delivery planner');
    const stops = await world.rows(T('stops'), planner);
    const next = stops.find((one) => one['reference'] === '1047')!;
    const at = new Date(OTHER_DAYS[1]!).toISOString();
    const handed: Values = { stop_id: Number(next['id']), kind: 'door', by_customer: true, by_office: true, said_at: at };
    ok(await world.save(T('handovers'), handed, undefined, planner));
    const after = await world.rows(T('stops'), planner);
    expect(after.find((one) => one['reference'] === '1047')).toMatchObject({ state: 'delivered', outcome: 'door' });
    // Those after it moved up by one; the one before it did not.
    expect(['1042', '1048', '1051'].map((ref) => after.find((one) => one['reference'] === ref)!['news'])).toEqual([null, '1-b', '2-b']);
    const [round] = (await world.rows(T('runs'), planner)).filter((one) => one['state'] === 'out');
    expect([round!['stops_done'], round!['stops_open']].map(Number)).toEqual([11, 11]);

    await remove(true);
    expect((await world.rows(T('handovers'))).map((one) => one['kind'])).toEqual(['door']);
    expect((await world.rows(T('stops'))).map((one) => one['reference'])).toContain('1047');
    expect((await world.rows(T('tries'))).length).toBe(0);
  }, 240_000);
});
