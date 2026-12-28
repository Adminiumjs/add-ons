/**
 * WHATEVER ORDER TAPS ARRIVE IN, the hours are the same. Weeks of taps made
 * up from a seed: in time and late, pressed twice, forgotten, at two places,
 * over midnight and over the change of the clocks. They are sent once in the
 * order they were made and once shuffled.
 */
import { expect, it } from 'vitest';

import { littleStage } from '../cases/little.ts';
import { instant, live, type Kind, type Row, type Stage } from '../cases/stage.ts';
import { rows } from './index.ts';

const HOUR = 3_600_000;
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}
interface Made {
  place: 'A' | 'B';
  kind: Kind;
  at: string;
}
function fewDays(seed: number): Made[] {
  const next = random(seed);
  const taps: Made[] = [];
  let at = Date.parse('2027-03-26T05:00:00Z') + Math.floor(next() * 20) * HOUR;
  for (let stay = 0; stay < 4; stay += 1) {
    const place = next() < 0.8 ? 'A' : 'B';
    const press = (kind: Kind, after: number): void => {
      at += Math.round((after * HOUR) / 60_000) * 60_000;
      if (next() < 0.88) taps.push({ place: next() < 0.9 ? place : 'B', kind, at: new Date(at).toISOString() });
      if (next() < 0.08) taps.push({ place, kind, at: new Date(at + 20_000).toISOString() });
    };
    press('in', 0);
    for (let pause = 0; pause < Math.floor(next() * 3); pause += 1) {
      press('break', 1 + next() * 2);
      press('back', 0.1 + next());
    }
    press('out', 0.5 + next() * 4);
    at += (6 + next() * 16) * HOUR;
  }
  return taps;
}
const shuffled = <T>(list: readonly T[], next: () => number): T[] => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
};

async function played(taps: readonly Made[]): Promise<{ stays: unknown[]; sheets: unknown[]; stage: Stage; clock: unknown }> {
  const stage = littleStage({ rows });
  await stage.at('2027-04-20T08:00:00Z');
  const mia = await stage.person('Mia', ['A', 'B']);
  for (const tap of taps) await stage.tap(mia[tap.place], tap.kind, tap.at);
  const stints = live([...(await stage.stints(mia.A)), ...(await stage.stints(mia.B))]);
  const stays = stints.map((stint: Row) => [stint['member_id'], instant(stint['in_at']), instant(stint['out_at']), stint['break_minutes'], stint['minutes'], stint['state'], stint['question'], stint['day']].join(' ')).sort();
  const sheets = [...(await stage.sheets(mia.A)), ...(await stage.sheets(mia.B))].filter((sheet) => Number(sheet['minutes']) > 0).map((sheet) => [sheet['member_id'], sheet['from_day'], sheet['to_day'], sheet['minutes']].join(' ')).sort();
  const member = await stage.member(mia.A);
  return { stays, sheets, stage, clock: [member['clock_state'], instant(member['since'])] };
}

it('gives the same stays, weeks and clock, shuffled or not', async () => {
  const wrong: string[] = [];
  for (let seed = 1; seed <= 400; seed += 1) {
    const taps = fewDays(seed);
    const inOrder = await played(taps);
    const late = shuffled(taps, random(seed + 1000));
    const other = await played(late);
    if (JSON.stringify([other.stays, other.sheets, other.clock]) !== JSON.stringify([inOrder.stays, inOrder.sheets, inOrder.clock])) wrong.push(`${String(seed)}\n${taps.map((tap) => `${tap.place} ${tap.kind} ${tap.at}`).join('\n')}\nARRIVED ${late.map((tap) => taps.indexOf(tap)).join(' ')}\n${JSON.stringify([inOrder.stays, inOrder.clock], null, 1)}\n${JSON.stringify([other.stays, other.clock], null, 1)}`);
  }
  expect(wrong.length, wrong.slice(0, 2).join('\n\n')).toBe(0);
});

it('never changes an answer somebody gave, and every stay has each of its versions', async () => {
  for (let seed = 1; seed <= 400; seed += 1) {
    const next = random(seed + 77);
    const taps = shuffled(fewDays(seed), next);
    const stage = littleStage({ rows });
    await stage.at('2027-04-20T08:00:00Z');
    const mia = await stage.person('Mia', ['A', 'B']);
    const answers = new Map<unknown, string>();
    const times = (stint: Row): string => JSON.stringify([stint['day'], instant(stint['in_at']), instant(stint['out_at']), stint['break_minutes'], stint['minutes'], stint['state']]);
    const all = async (): Promise<Row[]> => [...(await stage.stints(mia.A)), ...(await stage.stints(mia.B))];
    for (const tap of taps) {
      await stage.tap(mia[tap.place], tap.kind, tap.at);
      if (next() < 0.25) {
        const open = live(await all()).filter((stint) => !answers.has(stint['id']));
        const one = open[Math.floor(next() * open.length)];
        if (one !== undefined) {
          const from = Date.parse(instant(one['in_at']) ?? instant(one['out_at']) ?? `${String(one['day'])}T08:00:00Z`) - 5 * 60_000;
          const what = next() < 0.8 ? 'times' : 'not-work';
          await stage.correct(one['member_id'], { stint: one['id'], what, day: String(one['day']), in: new Date(from).toISOString(), out: new Date(from + 4 * HOUR).toISOString(), pause: 30 });
          answers.set(one['id'], times((await all()).find((stint) => stint['id'] === one['id'])!));
        }
      }
    }
    for (const stint of await all()) {
      const said = answers.get(stint['id']);
      if (said !== undefined) expect(times(stint), `answer ${String(seed)}`).toBe(said);
      const versions = await stage.versions(stint['id']);
      expect(versions.map((one) => one['version']), `versions ${String(seed)}`).toEqual(Array.from({ length: Number(stint['version']) }, (_, i) => i + 1));
      if (versions.length > 0) expect(times(versions.at(-1)!), `last version ${String(seed)}`).toBe(times(stint));
    }
    // Two stays of one person never count the same minutes, but where somebody's own answer lies over them.
    const done = live(await all()).filter((stint) => stint['state'] === 'done' && !answers.has(stint['id'])).sort((a, b) => instant(a['in_at'])!.localeCompare(instant(b['in_at'])!));
    for (let i = 1; i < done.length; i += 1) expect(instant(done[i]!['in_at'])! >= instant(done[i - 1]!['out_at'])!, `apart ${String(seed)}`).toBe(true);
  }
});
