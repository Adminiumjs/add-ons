/** How taps become hours, the same cases as `src/ledger/hours.test.ts`, on a real Adminium and each database. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { HOURS_CASES } from '../cases/hours.ts';
import { live, said, wall, yes } from '../cases/stage.ts';
import { ENGINES, openWorld, PACKAGE, type World } from './harness.ts';
import { packAddOn } from './pack.ts';
import { realStage } from './stage.ts';

const START = Date.parse('2026-12-09T08:00:00Z');

describe.each(ENGINES)('how taps become hours: %s', (engine) => {
  let world: World;
  let stage: Awaited<ReturnType<typeof realStage>>;
  beforeAll(async () => {
    world = await openWorld({ engine, file: 2, now: START, twoServers: true });
    stage = await realStage(world);
  });
  afterAll(async () => world?.close());

  it.each(HOURS_CASES.map((one) => [one.name, one] as const))('%s', async (_name, one) => {
    await one.play(stage).catch(async (error: unknown) => {
      throw new Error(`${error instanceof Error ? error.message : String(error)}\n${(await world.why()).slice(0, 1500)}`);
    });
  });

  it('two taps in the same moment on two servers make one stay', async () => {
    const mia = await stage.person('Mia at once', ['A', 'B']);
    await stage.tap(mia.A, 'in', wall('2026-12-14 09:00'));
    const out = (member: unknown, key: string) => ({ member_id: member, kind: 'out', said_at: wall('2026-12-14 12:00'), said_on: '2026-12-14', said_prev: '2026-12-13', via: 'tablet', client_key: key });
    const replies = await Promise.all([world.save('taps', out(mia.A, 'once-1')), world.save('taps', out(mia.B, 'once-2'), undefined, world.second), world.save('taps', out(mia.A, 'once-3'), undefined, world.second)]);
    expect(replies.map((reply) => reply.status)).toEqual([201, 201, 201]);
    const stints = [...live(await stage.stints(mia.A)), ...live(await stage.stints(mia.B))];
    expect(stints.map((stint) => [said(stint['minutes']), stint['version']])).toEqual([['3:00', 1]]);
  });

  it('a tap sent twice with one key is one tap', async () => {
    const jon = await stage.person('Jon again');
    const values = { member_id: jon.A, kind: 'in', said_at: wall('2026-12-14 09:00'), said_on: '2026-12-14', said_prev: '2026-12-13', via: 'tablet', client_key: 'the-same' };
    const [first, again] = [await world.save('taps', values), await world.save('taps', values)];
    expect([first.status, [200, 201, 409].includes(again.status)]).toEqual([201, true]);
    expect((await stage.taps(jon.A)).length).toBe(1);
  });

  it('a correction that cannot have happened changes nothing', async () => {
    const jon = await stage.person('Jon not valid');
    await stage.at(wall('2026-12-14 18:00'));
    await stage.tap(jon.A, 'in', wall('2026-12-14 09:00'));
    await stage.tap(jon.A, 'out', wall('2026-12-14 12:00'));
    const stint = live(await stage.stints(jon.A))[0]!;
    for (const [from, to, pause] of [['12:00', '09:00', 0], ['09:00', '12:00', 180], ['09:00', '23:00', 0]] as const) {
      await expect(stage.correct(jon.A, { stint: stint['id'], day: '2026-12-14', in: wall(`2026-12-14 ${from}`), out: wall(`2026-12-14 ${to}`), pause }), `${from} to ${to}`).rejects.toThrow();
    }
    const after = live(await stage.stints(jon.A))[0]!;
    expect([said(after['minutes']), after['version'], yes(after['corrected'])]).toEqual(['3:00', 1, false]);
  });
});

describe.each(ENGINES.filter((engine) => engine !== 'postgres'))('on a server whose own clock is in Berlin: %s', (engine) => {
  let world: World;
  let stage: Awaited<ReturnType<typeof realStage>>;
  beforeAll(async () => {
    world = await openWorld({ engine, file: 5, now: START, clock: 'Europe/Berlin' });
    stage = await realStage(world, 'Europe/Berlin');
  });
  afterAll(async () => world?.close());

  it.each(HOURS_CASES.filter((one) => one.twice !== true).map((one) => [one.name, one] as const))('%s', async (_name, one) => one.play(stage));

  // Adminium keeps a moment here on its server's clock, which says half past two twice that night.
  it.fails.each(HOURS_CASES.filter((one) => one.twice === true).map((one) => [one.name, one] as const))('%s', async (_name, one) => one.play(stage));
});

describe.each(ENGINES)('while the code cannot be asked: %s', (engine) => {
  let world: World;
  afterAll(async () => world?.close());

  it('a tap is kept all the same, and its hours are worked out when it can', async () => {
    world = await openWorld({ engine, file: 3, now: START, addOn: packAddOn(PACKAGE, '1.0.57', { 'dist/server.js': "throw new Error('not today');" }) });
    const stage = await realStage(world);
    const jon = await stage.person('Jon');
    // The night the clocks go forward.
    await stage.tap(jon.A, 'in', wall('2027-03-27 22:00'));
    await stage.tap(jon.A, 'break', wall('2027-03-28 01:00'));
    await stage.tap(jon.A, 'back', wall('2027-03-28 01:30'));
    await stage.tap(jon.A, 'out', wall('2027-03-28 06:00'));
    expect([(await stage.taps(jon.A)).length, (await stage.stints(jon.A)).length]).toEqual([4, 0]);
    expect((await world.rows('hour_receipts')).map((receipt) => receipt['state'])).toEqual(['unplanned', 'unplanned', 'unplanned', 'unplanned']);
    // A correction waits instead: nobody is told a yes that did nothing.
    await expect(stage.correct(jon.A, { day: '2026-12-08', in: wall('2026-12-08 09:00'), out: wall('2026-12-08 12:00') })).rejects.toThrow();
    await world.update(packAddOn(PACKAGE, '1.0.58'));
    // Some while later: the taps have waited.
    await world.clock(START + 127 * 60_000);
    expect(await stage.catchUp()).toMatchObject({ planned: 4, refused: [], left: 0 });
    if (engine === 'sqlite') {
      // A moment comes with no zone there, and a tap that waited does not tell it: no hours from a guess. The next tap makes them.
      expect(await stage.stints(jon.A)).toEqual([]);
      await stage.tap(jon.A, 'out', wall('2027-03-28 06:01'));
    }
    expect(live(await stage.stints(jon.A)).map((stint) => said(stint['minutes']))).toEqual(['6:30']);
  });
});
