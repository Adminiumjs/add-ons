/** The sample holds on every day of the year, at any hour and in any zone, and what it says happened is what the ledger makes of the same presses. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

import { Kernel, type Row, type Who } from '../demo/kernel.ts';
import type { Doc } from '../src/manifest/build.ts';
import { TABLES } from '../src/manifest/index.ts';
import { loadDay, loadShop, loadUnfinished } from '../src/pages/office/common/load.ts';
import type { Ports } from '../src/pages/office/common/ports.ts';
import { stopIn } from '../src/pages/office/common/rows.ts';
import { heedsOf } from '../src/pages/office/common/heed.ts';
import { lineOf, outside, suggested, walked } from '../src/pages/office/common/way.ts';
import { addDays, dayAt, HOUR, momentOf } from '../src/shared/clock.ts';
import { weekdayOf } from '../src/shared/days.ts';
import { buildSample } from './bundle.ts';
import { DRIVERS, GOODS, NAMES, SAID, VANS, FAULTS } from './facts.ts';
import { PICTURES } from './pictures.ts';
import { resolveSample, type Rows } from './resolve.ts';
import { TARGET, written } from './write.mjs';

const bundle = buildSample();
const DAY = 24 * HOUR;
const ZONES = ['Europe/Berlin', 'America/Los_Angeles', 'Asia/Shanghai', 'Pacific/Auckland', 'UTC'] as const;
const FIRST = Date.parse('2027-01-01T00:30:00Z');
const on = (now: number, zone: string, locale = 'en-US'): Rows => resolveSample(bundle, { now, zone, locale });
const planner: Who = { id: 'office', name: 'Office', roles: ['planner'] };
/** Around the year, at every hour, in every zone. */
const moments = (days: number, step: number): (readonly [number, string])[] => Array.from({ length: Math.ceil(days / step) }, (_, at) => [FIRST + at * step * DAY + ((at * 7) % 24) * HOUR + (at % 6) * 600_000, ZONES[at % ZONES.length]!] as const);
const breath = (): Promise<void> => new Promise((done) => setImmediate(done));
const portsOf = (kernel: Kernel): Ports =>
  ({
    clock: async () => ({ told: true, zone: kernel.zone, guessed: false }),
    list: async (table: string, filter: never[] = []) => kernel.list(planner, table, { filter, pageSize: 10_000 }).rows,
    few: async (table: string, filter: never[], sort: { column: string; direction: 'asc' | 'desc' }, count: number) => kernel.list(planner, table, { filter, sort: [sort], pageSize: count }).rows,
    get: async (table: string, key: string) => kernel.list(planner, table, { filter: [{ column: 'id', op: 'eq', value: key }] }).rows[0] ?? null,
  }) as unknown as Ports;

// These tests compute for seconds without a pause. Vitest gives up on a file that leaves its messages unread for a minute,
// which a slow machine reaches: so each test is followed by a moment in which they are read.
afterEach(() => new Promise((go) => setTimeout(go, 10)));

describe('the sample', () => {
  it('is the file that is shipped, with its pictures', () => {
    expect(readFileSync(TARGET, 'utf8')).toBe(written(bundle));
    for (const { file, sha256 } of Object.values(PICTURES)) expect(createHash('sha256').update(readFileSync(fileURLToPath(new URL(`../${file}`, import.meta.url)))).digest('hex'), file).toBe(sha256);
  });

  it('names only columns there are, and nobody and nothing that is real', () => {
    for (const { ref, rows } of bundle.tables) {
      const columns = TABLES.find((one) => one['ref'] === ref)!['columns'] as Doc[];
      for (const row of rows) for (const name of Object.keys(row)) if (!name.startsWith('@')) expect(columns.some((one) => one['ref'] === name), `${ref}.${name}`).toBe(true);
    }
    const rows = on(FIRST, 'UTC');
    for (const row of [...rows['stops']!, ...rows['settings']!]) for (const mail of [row['email'], row['reply_to']]) if (mail != null) expect(String(mail)).toMatch(/^[a-z.]+@([a-z-]+\.)?example\.com$/);
    for (const row of [...rows['stops']!, ...rows['drivers']!]) if (row['phone'] != null) expect(String(row['phone'])).toMatch(/^0171 39200 \d\d$/);
    for (const row of rows['vehicles']!) expect(String(row['plate'])).toMatch(/^SAMPLE \d+$/);
    // Nobody's account: an invented one is never as long as a real one.
    for (const row of rows['drivers']!) expect(String(row['user_id'])).toMatch(/^sample-/);
    // What stands for a stop is a number, and never whom it goes to.
    for (const row of rows['stops']!) expect(String(row['reference'])).toMatch(/^\d+$/);
    expect(new Set(rows['stops']!.map((row) => row['reference'])).size).toBe(rows['stops']!.length);
    // Whoever is away is said to be.
    for (const row of rows['drivers']!) expect(row['presence'] === 'away').toBe(row['away_to'] != null);
  });

  it('can be added all through two years, on any weekday, at any hour, in any zone', async () => {
    for (const [at, [now, zone]] of moments(731, 3).entries()) {
      if (at % 30 === 0) await breath();
      const rows = on(now, zone);
      const said = `${new Date(now).toISOString()} ${zone}`;
      const today = dayAt(zone, now);
      for (const ref of ['handovers', 'tries', 'proofs', 'late_acts']) for (const row of rows[ref]!) expect(momentOf(row['received_at'])!, said).toBeLessThanOrEqual(now);
      for (const row of [...rows['handovers']!, ...rows['tries']!]) expect(momentOf(row['received_at'])!, said).toBeGreaterThanOrEqual(momentOf(row['said_at'])!);
      for (const row of rows['stops']!) {
        const steps = ['created_at', 'placed_at', 'released_at', 'loaded_at', 'on_way_at', 'ended_at', 'ended_heard_at'].flatMap((name) => (row[name] == null ? [] : [momentOf(row[name])!]));
        expect(steps, `${said} ${String(row['name'])}`).toEqual([...steps].sort((a, b) => a - b));
        expect(steps.at(-1)!, said).toBeLessThanOrEqual(now);
        if (row['window_from'] != null) expect(momentOf(row['window_to'])! - momentOf(row['window_from'])!, `${said} ${String(row['name'])}`).toBeGreaterThanOrEqual(2 * HOUR - 1);
      }
      const next = rows['runs']!.find((one) => one['state'] === 'planning')!;
      expect(next['day'], said).toBe(addDays(today, weekdayOf(today) === 6 ? 2 : 1));
      // No round that is over keeps a stop nobody answered for.
      const over = new Set(rows['runs']!.filter((one) => ['done', 'closed'].includes(String(one['state']))).map((one) => one['id']));
      expect(rows['stops']!.filter((one) => over.has(one['run_id']!) && ['planned', 'on_way', 'waiting'].includes(String(one['state']))), said).toEqual([]);
      expect(rows['runs']!.filter((one) => one['day'] === today).map((one) => one['state']), said).toEqual(['done', 'out']);
      // Every stop that is still to come has a window that has not passed.
      for (const row of rows['stops']!) if (['planned', 'on_way', 'waiting'].includes(String(row['state'])) && row['window_to'] != null) expect(momentOf(row['window_to'])!, said).toBeGreaterThan(now);
    }
  });

  const kernels = moments(366, 9);
  it('says what the pages are to say, whenever it is added', async () => {
    for (const [now, zone] of kernels) {
      await breath();
      const said = `${new Date(now).toISOString()} ${zone}`;
      const kernel = new Kernel(on(now, zone), () => now, zone);
      const ports = portsOf(kernel);
      const today = dayAt(zone, now);
      const shop = await loadShop(ports);
      const lists = await loadUnfinished(ports, today);
      // What waits for somebody, and nothing else: three not delivered, one to bring back in, one taken back by its driver.
      expect(lists.failed.map((one) => one.name).sort(), said).toEqual(['Gero Lohse', 'Jana Pohl', 'Jonte Bode']);
      expect(lists.doubt.map((one) => one.name), said).toEqual(['Rieke Probst']);
      expect(lists.lates.map((one) => one.why), said).toEqual(['mistake']);
      expect(lists.part.map((one) => [one.stop.name, one.stop.part]), said).toEqual([['Selma Quast', { in: 5, all: 7 }]]);
      expect(lists.open, said).toEqual([]);
      expect(lists.back.map((one) => one.name), said).toEqual(['Malik Jordan']);

      const { data } = { data: await loadDay(ports, today, today) };
      const [north, south] = ['North', 'South'].map((name) => data.rounds.find((one) => one.name === name)!);
      expect([north!.all, north!.done, north!.failed, north!.open], said).toEqual([24, 10, 1, 12]);
      expect([south!.all, south!.done, south!.failed, south!.open], said).toEqual([15, 12, 2, 0]);
      const line = lineOf(shop, north!, data.stops.filter((one) => one.runId === north!.id), now);
      expect(outside(line.way), `${said}: nobody is late`).toBe(0);
      expect(line.way.back!, `${said}: back in time`).toBeLessThanOrEqual(north!.endsAt);
      expect(line.way.back! - now, said).toBeGreaterThan(HOUR);

      const [nextRow] = kernel.tables['runs']!.filter((one) => one['state'] === 'planning');
      const day = String(nextRow!['day']);
      const next = await loadDay(ports, day, today);
      const round = next.rounds[0]!;
      const stops = next.stops.filter((one) => one.runId === round.id);
      expect(heedsOf(shop, round, stops), said).toEqual([]);
      expect(next.waiting.length, said).toBe(18);
      const now2 = lineOf(shop, round, stops, now);
      const better = walked(now2, suggested(now2));
      // As the orders came it is a poor round; the suggestion is short and in time.
      expect(outside(now2.way), said).toBeGreaterThan(0);
      expect(outside(better), said).toBe(0);
      expect(better.km, said).toBeLessThan(now2.way.km * 0.7);
      expect(better.back!, said).toBeLessThanOrEqual(round.endsAt);
      // Everybody who is to be told something was told.
      expect(kernel.tables['stops']!.filter((one) => !none(one['released_at']) && none(one['told_off']) && Number(one['day_news']) !== 0).length, said).toBe(0);
      expect(kernel.tables['stops']!.filter((one) => Number(one['off_news']) !== 0).length, said).toBe(0);
      expect(kernel.tables['runs']!.filter((one) => ['ready', 'out'].includes(String(one['state'])) && Number(one['driver_news']) !== 0).length, said).toBe(0);
      expect(kernel.tick(), `${said}: nothing is overdue`).toBe(false);
    }
  });
  const none = (value: unknown): boolean => value === null || value === undefined;

  it.each([['2027-06-09T11:40:00Z', 'Europe/Berlin'], ['2027-03-28T10:15:00Z', 'Europe/Berlin'], ['2027-10-31T09:40:00Z', 'Europe/Berlin'], ['2027-12-31T23:20:00Z', 'America/Los_Angeles'], ['2028-02-29T11:07:00Z', 'Asia/Shanghai']])('says what the ledger makes of the same presses: %s, %s', async (moment, zone) => {
    const now = Date.parse(moment);
    const meant = new Kernel(on(now, zone), () => now, zone);
    // The same day before anybody drove: every stop on its round, the presses still to come.
    const rows = on(now, zone);
    const { handovers, tries, proofs: _proofs, late_acts: lates, ...rest } = rows;
    const ENDED = ['ended_at', 'ended_heard_at', 'outcome', 'ended_how', 'left_note', 'closes_at', 'before', 'on_way_at', 'on_way_said_at', 'loaded_at', 'left_news_at', 'told_delivered'];
    const runs = rest['runs']!.map((one) => (one['state'] === 'planning' ? one : { ...one, state: 'ready', driver_id: one['drove_id']!, left_at: null, left_said_at: null, back_at: null, back_said_at: null }));
    const stops = rest['stops']!.map((one) => (none(one['loaded_at']) ? one : { ...one, state: 'planned', recalled: false, changed_at: null, settings_id: 1, ...Object.fromEntries(ENDED.map((name) => [name, null])), told_delivered: false }));
    let clock = 0;
    const real = new Kernel({ ...rest, runs, stops }, () => clock, zone);
    const reach = (who: unknown): Who => ({ id: String(who), name: Object.entries(DRIVERS).find(([key]) => `sample-${key}` === who)?.[1].name ?? 'Hanna Vogt', roles: String(who).startsWith('sample-') ? ['driver'] : ['planner'] });
    const id = (row: Row): number => Number(row['id']);
    type Event = { at: number; do: () => void };
    const events: Event[] = [];
    const add = (at: unknown, act: () => void): void => void events.push({ at: momentOf(at)!, do: act });
    const rounds = rows['runs']!.filter((one) => one['state'] !== 'planning');
    for (const run of rounds) {
      const who = reach(run['drove_id']);
      add(run['left_at'], () => real.update(who, 'runs', id(run as Row), { state: 'out', left_said_at: run['left_said_at']! }));
      if (!none(run['back_at'])) add(run['back_at'], () => real.update(who, 'runs', id(run as Row), { state: 'done', back_said_at: run['back_said_at']! }));
    }
    for (const stop of rows['stops']!.filter((one) => one['recalled'] === true)) add(stop['changed_at'], () => Object.assign(real.row('stops', stop['id'])!, { recalled: true, changed_at: stop['changed_at']! }));
    for (const stop of rows['stops']!.filter((one) => !none(one['on_way_at']))) {
      const who = reach(rounds.find((one) => one['id'] === stop['run_id'])!['drove_id']);
      add(stop['on_way_at'], () => real.update(who, 'stops', id(stop as Row), { state: 'on_way', on_way_said_at: stop['on_way_said_at']! }));
    }
    for (const [table, list] of [['handovers', handovers!], ['tries', tries!], ['late_acts', lates!]] as const) {
      for (const row of list) {
        const { id: _id, by_id, by_name: _name, received_at, kept_from: _kept, created_at: _made, ...said } = row;
        // The ledger links it; whoever says it only names the number.
        if (table === 'late_acts') delete said['stop_id'];
        add(received_at, () => real.create(reach(by_id), table, said as Row));
      }
    }
    // What the office did of those that failed: told that they are cancelled.
    for (const stop of rows['stops']!.filter((one) => one['state'] === 'cancelled')) add(stop['closes_at'], () => real.update(planner, 'stops', id(stop as Row), { state: 'cancelled' }));
    for (const event of events.sort((a, b) => a.at - b.at)) {
      clock = event.at;
      real.save(event.do);
    }
    clock = now;
    real.tick();

    const shown = (kernel: Kernel, row: Row): Record<string, unknown> =>
      Object.fromEntries(['name', 'state', 'outcome', 'ended_how', 'left_note', 'before', 'stage', 'news', 'part_said', 'call_us', 'told_day', 'day_news', 'run_id', 'run_state', ...['ended_at', 'ended_heard_at', 'closes_at', 'on_way_at', 'loaded_at'].map((one) => `${one}!`)].map((name) => (name.endsWith('!') ? [name, momentOf(row[name.slice(0, -1)] ?? null)] : [name, kernel.row('stops', row['id'])![name] ?? null])));
    for (const row of meant.tables['stops']!) expect(shown(meant, row), String(row['name'])).toEqual(shown(real, real.row('stops', row['id'])!));
    expect(real.tables['late_acts']!.map((row) => [row['stop_ref'], row['stop_id']])).toEqual(lates!.map((row) => [row['stop_ref'], row['stop_id']]));
    for (const row of meant.tables['runs']!) {
      const made = real.row('runs', row['id'])!;
      for (const name of ['state', 'driver_id', 'drove_id', 'stops_all', 'stops_open', 'stops_done', 'stops_failed', 'may_end']) expect([name, made[name]], `${String(row['name'])} ${String(row['day'])}`).toEqual([name, row[name]]);
    }
  });

  it('says every made-up word in all eight languages', () => {
    const TAGS = ['ar-EG', 'cs-CZ', 'da-DK', 'de-DE', 'en-US', 'fr-FR', 'zh-CN', 'zh-TW'];
    for (const words of [...Object.values(GOODS), ...Object.values(NAMES), ...Object.values(SAID), ...Object.values(FAULTS), ...Object.values(VANS).map((one) => one.name)]) {
      expect(Object.keys(words).sort()).toEqual(TAGS);
      for (const tag of TAGS) expect(words[tag]!.trim().length, words['en-US']).toBeGreaterThan(0);
    }
  });

  it('a stop of it reads as one the office would have typed', () => {
    const [first] = new Kernel(on(FIRST, 'Europe/Berlin'), () => FIRST, 'Europe/Berlin').tables['stops']!.map((row) => stopIn(row as never));
    expect(first!.door).toMatch(/^\d{5}[\p{L}\p{N}]+$/u);
    expect(first!.sourceTable).toBeNull();
  });
});
