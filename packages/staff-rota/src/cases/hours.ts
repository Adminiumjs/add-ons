/** HOW TAPS BECOME HOURS: the cases with their figures. Berlin, the numbers a new install starts with, unless one says otherwise. */
import { expect } from 'vitest';

import { day, instant, live, said, wall, yes, type Person, type Row, type Stage } from './stage.ts';

export interface Case {
  name: string;
  /** It needs every minute of the night told apart: a database that keeps a clock with no zone cannot, unless that clock is UTC. */
  twice?: true;
  play: (stage: Stage) => Promise<void>;
}

/** In, a break of half an hour in the middle, and out. */
async function shiftWithBreak(stage: Stage, member: unknown, from: string, breakFrom: string, breakTo: string, to: string): Promise<void> {
  await stage.tap(member, 'in', from);
  await stage.tap(member, 'break', breakFrom);
  await stage.tap(member, 'back', breakTo);
  await stage.tap(member, 'out', to);
}
const only = (rows: readonly Row[]): Row => {
  expect(live(rows).length, JSON.stringify(rows)).toBe(1);
  return live(rows)[0]!;
};
const alone = async (stage: Stage, name: string): Promise<Person> => stage.person(name);

export const HOURS_CASES: readonly Case[] = [
  {
    name: 'a week over the end of a month is two sheets, no day twice and none missing',
    play: async (stage) => {
      const mia = await alone(stage, 'Mia H1');
      for (const date of ['2026-12-28', '2026-12-29', '2026-12-31']) await shiftWithBreak(stage, mia.A, wall(`${date} 09:00`), wall(`${date} 12:00`), wall(`${date} 12:30`), wall(`${date} 17:30`));
      expect((await stage.sheets(mia.A)).map((sheet) => [day(sheet['from_day']), day(sheet['to_day']), said(sheet['minutes'])])).toEqual([['2026-12-28', '2026-12-31', '24:00']]);
      await shiftWithBreak(stage, mia.A, wall('2027-01-02 09:00'), wall('2027-01-02 12:00'), wall('2027-01-02 12:30'), wall('2027-01-02 17:30'));
      expect((await stage.sheets(mia.A)).map((sheet) => [day(sheet['from_day']), day(sheet['to_day']), said(sheet['minutes'])])).toEqual([
        ['2026-12-28', '2026-12-31', '24:00'],
        ['2027-01-01', '2027-01-03', '8:00'],
      ]);
      expect((await stage.stints(mia.A)).map((stint) => [day(stint['day']), said(stint['minutes']), stint['state']])).toEqual([['2026-12-28', '8:00', 'done'], ['2026-12-29', '8:00', 'done'], ['2026-12-31', '8:00', 'done'], ['2027-01-02', '8:00', 'done']]);
    },
  },
  {
    name: 'a night over the new year counts to the day it began',
    play: async (stage) => {
      const mia = await alone(stage, 'Mia H2');
      await shiftWithBreak(stage, mia.A, wall('2026-12-31 22:00'), wall('2027-01-01 02:00'), wall('2027-01-01 02:30'), wall('2027-01-01 06:00'));
      const stint = only(await stage.stints(mia.A));
      expect([day(stint['day']), said(stint['minutes'])]).toEqual(['2026-12-31', '7:30']);
      expect((await stage.sheets(mia.A)).map((sheet) => [day(sheet['from_day']), day(sheet['to_day'])])).toEqual([['2026-12-28', '2026-12-31']]);
    },
  },
  {
    name: 'in just before midnight counts to the day the shift begins',
    play: async (stage) => {
      const mia = await alone(stage, 'Mia H3');
      await stage.shift(mia.A, wall('2027-01-01 00:00'), wall('2027-01-01 08:00'));
      await shiftWithBreak(stage, mia.A, wall('2026-12-31 23:58'), wall('2027-01-01 04:00'), wall('2027-01-01 04:30'), wall('2027-01-01 08:00'));
      const stint = only(await stage.stints(mia.A));
      expect([day(stint['began_on']), day(stint['day']), said(stint['minutes'])]).toEqual(['2026-12-31', '2027-01-01', '7:32']);
      expect((await stage.sheets(mia.A)).filter((sheet) => Number(sheet['minutes']) > 0).map((sheet) => day(sheet['from_day']))).toEqual(['2027-01-01']);
    },
  },
  {
    name: 'the night the clocks go forward is an hour shorter',
    play: async (stage) => {
      const mia = await alone(stage, 'Mia H4');
      await shiftWithBreak(stage, mia.A, wall('2027-03-27 22:00'), wall('2027-03-28 01:00'), wall('2027-03-28 01:30'), wall('2027-03-28 06:00'));
      expect(said(only(await stage.stints(mia.A))['minutes'])).toBe('6:30');
    },
  },
  {
    name: 'the night the clocks go back is an hour longer',
    play: async (stage) => {
      const mia = await alone(stage, 'Mia H5');
      await shiftWithBreak(stage, mia.A, wall('2027-10-30 22:00'), wall('2027-10-31 01:00'), wall('2027-10-31 01:30'), wall('2027-10-31 06:00'));
      expect(said(only(await stage.stints(mia.A))['minutes'])).toBe('8:30');
    },
  },
  {
    name: 'the hour that is there twice is an hour',
    twice: true,
    play: async (stage) => {
      const mia = await alone(stage, 'Mia H6');
      await stage.tap(mia.A, 'in', '2027-10-31T00:30:00.000Z');
      await stage.tap(mia.A, 'out', '2027-10-31T01:30:00.000Z');
      expect(said(only(await stage.stints(mia.A))['minutes'])).toBe('1:00');
    },
  },
  {
    name: 'a forgotten clock-out is a question with no end, and the answer counts',
    play: async (stage) => {
      const ali = await alone(stage, 'Ali H8');
      const shift = await stage.shift(ali.A, wall('2026-12-11 14:00'), wall('2026-12-11 20:00'));
      await stage.at(wall('2026-12-11 13:58'));
      await stage.tap(ali.A, 'in', wall('2026-12-11 13:58'));
      const running = only(await stage.stints(ali.A));
      expect([running['state'], instant(running['ask_at']), String(running['shift_id']), running['version']]).toEqual(['running', wall('2026-12-11 22:00'), String(shift), 0]);
      expect((await stage.member(ali.A))['clock_state']).toBe('in');
      await stage.at(wall('2026-12-11 22:05'));
      const asked = only(await stage.stints(ali.A));
      expect([asked['state'], asked['question'], asked['out_at'] ?? null, Number(asked['minutes'])]).toEqual(['asks', 'no-out', null, 0]);
      await stage.at(wall('2026-12-12 07:55'));
      await stage.tap(ali.A, 'in', wall('2026-12-12 07:55'));
      expect((await stage.stints(ali.A)).map((stint) => [day(stint['day']), stint['state']])).toEqual([['2026-12-11', 'asks'], ['2026-12-12', 'running']]);
      await stage.correct(ali.A, { stint: asked['id'], day: '2026-12-11', in: wall('2026-12-11 13:58'), out: wall('2026-12-11 20:10'), pause: 0, reason: 'Closed the till at ten past eight' });
      const [friday, saturday] = await stage.stints(ali.A);
      expect([friday!['state'], said(friday!['minutes']), yes(friday!['no_break_seen']), friday!['question'] ?? null, friday!['version'], yes(friday!['corrected'])]).toEqual(['done', '6:12', true, null, 1, true]);
      // Saturday goes on as it was.
      expect([saturday!['state'], (await stage.member(ali.A))['clock_state']]).toEqual(['running', 'in']);
      expect((await stage.versions(asked['id'])).map((version) => [version['version'], version['source'], said(version['minutes'])])).toEqual([[1, 'correction', '6:12']]);
      const sheet = (await stage.sheets(ali.A))[0]!;
      expect([Number(sheet['questions']), Number(sheet['running']), said(sheet['minutes'])]).toEqual([0, 1, '6:12']);
    },
  },
  {
    name: 'still there: a later out ends the stay and the question is gone',
    play: async (stage) => {
      const ali = await alone(stage, 'Ali H9');
      await stage.at(wall('2026-12-11 13:58'));
      await stage.shift(ali.A, wall('2026-12-11 14:00'), wall('2026-12-11 20:00'));
      await stage.tap(ali.A, 'in', wall('2026-12-11 13:58'));
      await stage.at(wall('2026-12-11 23:30'));
      expect(only(await stage.stints(ali.A))['state']).toBe('asks');
      await stage.tap(ali.A, 'out', wall('2026-12-11 23:30'));
      const stint = only(await stage.stints(ali.A));
      expect([stint['state'], said(stint['minutes']), stint['question'] ?? null, stint['ask_at'] ?? null]).toEqual(['done', '9:32', null, null]);
      expect((await stage.member(ali.A))['clock_state']).toBe('out');
    },
  },
  {
    name: 'the wrong button the next morning ends nothing: no stay of eighteen hours',
    play: async (stage) => {
      const ali = await alone(stage, 'Ali H10');
      await stage.at(wall('2026-12-11 13:58'));
      await stage.shift(ali.A, wall('2026-12-11 14:00'), wall('2026-12-11 20:00'));
      await stage.tap(ali.A, 'in', wall('2026-12-11 13:58'));
      await stage.at(wall('2026-12-12 07:55'));
      await stage.tap(ali.A, 'out', wall('2026-12-12 07:55'));
      const stints = await stage.stints(ali.A);
      expect(stints.map((stint) => [day(stint['day']), stint['state'], stint['question'], Number(stint['minutes'])])).toEqual([['2026-12-11', 'asks', 'no-out', 0], ['2026-12-12', 'asks', 'no-in', 0]]);
    },
  },
  {
    name: 'an answer stands against a tap that comes later, and both are shown',
    play: async (stage) => {
      const ali = await alone(stage, 'Ali H11');
      await stage.at(wall('2026-12-11 13:58'));
      await stage.shift(ali.A, wall('2026-12-11 14:00'), wall('2026-12-11 20:00'));
      await stage.tap(ali.A, 'in', wall('2026-12-11 13:58'));
      await stage.at(wall('2026-12-12 10:00'));
      const asked = only(await stage.stints(ali.A));
      await stage.correct(ali.A, { stint: asked['id'], day: '2026-12-11', in: wall('2026-12-11 13:58'), out: wall('2026-12-11 20:10'), reason: 'Closed the till at ten past eight' });
      await stage.approve((await stage.sheets(ali.A))[0]!['id']);
      await stage.at(wall('2026-12-14 09:00'));
      await stage.tap(ali.A, 'out', wall('2026-12-11 20:12'), { via: 'phone', late: true });
      const stint = only(await stage.stints(ali.A));
      expect([said(stint['minutes']), yes(stint['tap_since']), stint['version'], stint['state']]).toEqual(['6:12', true, 1, 'done']);
      expect((await stage.sheets(ali.A)).map((sheet) => sheet['state'])).toEqual(['changed']);
      expect((await stage.taps(ali.A)).length).toBe(2);
    },
  },
  {
    name: 'out and in again within two minutes is one stay with no break',
    play: async (stage) => {
      const jon = await alone(stage, 'Jon H12');
      await stage.tap(jon.A, 'in', wall('2026-12-14 09:00'));
      await stage.tap(jon.A, 'out', wall('2026-12-14 12:00'));
      await stage.tap(jon.A, 'in', wall('2026-12-14 12:01'));
      expect(only(await stage.stints(jon.A))['state']).toBe('running');
      await stage.tap(jon.A, 'out', wall('2026-12-14 14:00'));
      const stint = only(await stage.stints(jon.A));
      expect([said(stint['minutes']), Number(stint['break_minutes'])]).toEqual(['5:00', 0]);
      // Everything it ever was: ended, going on again, ended.
      expect((await stage.versions(stint['id'])).map((version) => [version['version'], version['state'], said(version['minutes'])])).toEqual([[1, 'done', '3:00'], [2, 'running', '0:00'], [3, 'done', '5:00']]);
    },
  },
  {
    name: 'three breaks of ten minutes come off, and are no break by the rule',
    play: async (stage) => {
      const jon = await alone(stage, 'Jon H13');
      await stage.tap(jon.A, 'in', wall('2026-12-14 09:00'));
      for (const from of ['11:00', '13:00', '15:00']) {
        await stage.tap(jon.A, 'break', wall(`2026-12-14 ${from}`));
        await stage.tap(jon.A, 'back', wall(`2026-12-14 ${from.slice(0, 3)}10`));
      }
      await stage.tap(jon.A, 'out', wall('2026-12-14 16:00'));
      const stint = only(await stage.stints(jon.A));
      expect([said(stint['minutes']), Number(stint['break_minutes']), yes(stint['no_break_seen'])]).toEqual(['6:30', 30, true]);
    },
  },
  {
    name: 'somebody who says they had their break has it taken off, and nobody else',
    play: async (stage) => {
      const [had, none] = [await alone(stage, 'Jon H14'), await alone(stage, 'Mia H14')];
      await stage.tap(had.A, 'in', wall('2026-12-14 08:00'));
      await stage.tap(had.A, 'out', wall('2026-12-14 14:30'), { breakSaid: true });
      await stage.tap(none.A, 'in', wall('2026-12-14 08:00'));
      await stage.tap(none.A, 'out', wall('2026-12-14 14:30'));
      const [one, other] = [only(await stage.stints(had.A)), only(await stage.stints(none.A))];
      expect([said(one['minutes']), yes(one['no_break_seen'])]).toEqual(['6:00', false]);
      expect([said(other['minutes']), yes(other['no_break_seen'])]).toEqual(['6:30', true]);
    },
  },
  {
    name: 'what was really worked keeps its own times, whatever was planned',
    play: async (stage) => {
      const jon = await alone(stage, 'Jon H15');
      await stage.shift(jon.A, wall('2026-12-14 14:00'), wall('2026-12-14 22:00'));
      await stage.shift(jon.A, wall('2026-12-15 09:00'), wall('2026-12-15 17:00'));
      await stage.tap(jon.A, 'in', wall('2026-12-14 14:00'));
      await stage.tap(jon.A, 'out', wall('2026-12-15 00:10'));
      await stage.tap(jon.A, 'in', wall('2026-12-15 08:55'));
      const [first, second] = await stage.stints(jon.A);
      expect([day(first!['day']), said(first!['minutes'])]).toEqual(['2026-12-14', '10:10']);
      expect(day(second!['day'])).toBe('2026-12-15');
      expect(said((Date.parse(instant(second!['in_at'])!) - Date.parse(instant(first!['out_at'])!)) / 60_000)).toBe('8:45');
    },
  },
  {
    name: 'two places are two sheets, and a stay belongs to the place it began at',
    play: async (stage) => {
      const mia = await stage.person('Mia H16', ['A', 'B']);
      for (const date of ['2026-12-14', '2026-12-15', '2026-12-16']) await shiftWithBreak(stage, mia.A, wall(`${date} 09:00`), wall(`${date} 12:00`), wall(`${date} 12:30`), wall(`${date} 15:30`));
      await shiftWithBreak(stage, mia.B, wall('2026-12-18 09:00'), wall('2026-12-18 12:00'), wall('2026-12-18 12:30'), wall('2026-12-18 15:30'));
      expect((await stage.sheets(mia.A)).map((sheet) => said(sheet['minutes']))).toEqual(['18:00']);
      expect((await stage.sheets(mia.B)).map((sheet) => said(sheet['minutes']))).toEqual(['6:00']);
      await stage.approve((await stage.sheets(mia.A))[0]!['id']);
      expect((await stage.sheets(mia.B))[0]!['state']).toBe('open');
      await stage.tap(mia.A, 'in', wall('2026-12-19 09:00'));
      expect([(await stage.member(mia.A))['clock_state'], (await stage.member(mia.B))['clock_state']]).toEqual(['in', 'in']);
      await stage.tap(mia.B, 'out', wall('2026-12-19 12:00'));
      expect((await stage.stints(mia.A)).slice(-1).map((stint) => [stint['state'], said(stint['minutes'])])).toEqual([['done', '3:00']]);
      expect((await stage.stints(mia.B)).length).toBe(1);
      expect([(await stage.member(mia.A))['clock_state'], (await stage.member(mia.B))['clock_state']]).toEqual(['out', 'out']);
      // A stay more after the lead said yes: they are asked again.
      expect((await stage.sheets(mia.A)).map((sheet) => [sheet['state'], said(sheet['minutes'])])).toEqual([['changed', '21:00']]);
    },
  },
  {
    name: 'a tablet whose clock was turned back is written, and marked',
    play: async (stage) => {
      const jon = await alone(stage, 'Jon H18');
      await stage.at(wall('2026-12-14 08:41'));
      await stage.tap(jon.A, 'in', wall('2026-12-14 07:55'), { doubt: 'before-seen' });
      const stint = only(await stage.stints(jon.A));
      expect([instant(stint['in_at']), yes(stint['unsure']), stint['state']]).toEqual([wall('2026-12-14 07:55'), true, 'running']);
    },
  },
  {
    name: 'out twice in one second is one stay',
    play: async (stage) => {
      const mia = await stage.person('Mia H19', ['A', 'B']);
      await stage.at(wall('2026-12-14 12:01'));
      await stage.tap(mia.A, 'in', wall('2026-12-14 09:00'));
      await stage.tap(mia.A, 'out', wall('2026-12-14 12:00'), { via: 'tablet' });
      await stage.tap(mia.A, 'out', wall('2026-12-14 12:00'), { via: 'phone', late: true });
      const stint = only(await stage.stints(mia.A));
      expect([said(stint['minutes']), stint['version'], stint['state']]).toEqual(['3:00', 1, 'done']);
      expect((await stage.taps(mia.A)).length).toBe(3);
    },
  },

  // ── what is not among the first nineteen, and happens all the same ──
  {
    name: 'taps that arrive in the wrong order give the hours of the right one',
    play: async (stage) => {
      const jon = await alone(stage, 'Jon late');
      await stage.at(wall('2026-12-14 18:00'));
      const late = { via: 'phone', late: true } as const;
      await stage.tap(jon.A, 'out', wall('2026-12-14 17:30'), late);
      expect(only(await stage.stints(jon.A))['question']).toBe('no-in');
      await stage.tap(jon.A, 'back', wall('2026-12-14 12:30'), late);
      await stage.tap(jon.A, 'in', wall('2026-12-14 09:00'), late);
      await stage.tap(jon.A, 'break', wall('2026-12-14 12:00'), late);
      const stint = only(await stage.stints(jon.A));
      expect([stint['state'], said(stint['minutes']), Number(stint['break_minutes']), instant(stint['in_at']), instant(stint['out_at'])]).toEqual(['done', '8:00', 30, wall('2026-12-14 09:00'), wall('2026-12-14 17:30')]);
      expect((await stage.sheets(jon.A)).map((sheet) => [said(sheet['minutes']), Number(sheet['questions'])])).toEqual([['8:00', 0]]);
      expect((await stage.member(jon.A))['clock_state']).toBe('out');
    },
  },
  {
    name: 'a break still open ends with the stay',
    play: async (stage) => {
      const jon = await alone(stage, 'Jon break');
      await stage.tap(jon.A, 'in', wall('2026-12-14 09:00'));
      await stage.tap(jon.A, 'break', wall('2026-12-14 12:00'));
      const pausing = await stage.member(jon.A);
      expect([pausing['clock_state'], instant(pausing['since'])]).toEqual(['break', wall('2026-12-14 12:00')]);
      await stage.tap(jon.A, 'out', wall('2026-12-14 12:45'));
      const stint = only(await stage.stints(jon.A));
      expect([said(stint['minutes']), Number(stint['break_minutes']), stint['break_since'] ?? null]).toEqual(['3:00', 45, null]);
    },
  },
  {
    name: 'in a second time later in the day leaves the first stay a question',
    play: async (stage) => {
      const jon = await alone(stage, 'Jon twice');
      await stage.at(wall('2026-12-14 09:00'));
      await stage.tap(jon.A, 'in', wall('2026-12-14 09:00'));
      await stage.at(wall('2026-12-14 15:00'));
      await stage.tap(jon.A, 'in', wall('2026-12-14 15:00'));
      expect((await stage.stints(jon.A)).map((stint) => [stint['state'], stint['question'] ?? null])).toEqual([['asks', 'no-out'], ['running', null]]);
    },
  },
  {
    name: 'a phone that is online counts by the server’s clock when its own is wrong',
    play: async (stage) => {
      const jon = await alone(stage, 'Jon clock');
      await stage.at(wall('2026-12-14 09:00'));
      await stage.tap(jon.A, 'in', wall('2026-12-14 08:20'), { via: 'phone' });
      expect(Math.abs(Date.parse(instant(only(await stage.stints(jon.A))['in_at'])!) - Date.parse(wall('2026-12-14 09:00')))).toBeLessThan(180_000);
      // One that says it is later than it is counts when it came, with a mark.
      const mia = await alone(stage, 'Mia clock');
      await stage.tap(mia.A, 'in', wall('2026-12-14 11:00'), { via: 'phone', late: true });
      const stint = only(await stage.stints(mia.A));
      expect(Date.parse(instant(stint['in_at'])!)).toBeLessThan(Date.parse(wall('2026-12-14 09:05')));
      expect(yes(stint['unsure'])).toBe(true);
    },
  },
  {
    name: 'a wrong day from the sender is worked out by the moment, and marked',
    play: async (stage) => {
      const jon = await alone(stage, 'Jon day');
      await stage.tap(jon.A, 'in', wall('2026-12-14 23:30'), { on: '2026-12-15' });
      const stint = only(await stage.stints(jon.A));
      expect([day(stint['began_on']), day(stint['day']), yes(stint['unsure'])]).toEqual(['2026-12-14', '2026-12-14', true]);
      // One far off is a question of its own, and never lost.
      await stage.tap(jon.A, 'out', wall('2026-12-14 23:50'), { on: '2026-11-02' });
      expect((await stage.stints(jon.A)).filter((one) => one['question'] === 'time').length).toBe(1);
    },
  },
  {
    name: 'a day somebody forgot to clock in at all is added by a correction, and taps that come later change nothing',
    play: async (stage) => {
      const jon = await alone(stage, 'Jon forgot');
      await stage.at(wall('2026-12-16 09:00'));
      await stage.correct(jon.A, { day: '2026-12-14', in: wall('2026-12-14 14:00'), out: wall('2026-12-14 20:00'), pause: 0, reason: 'The tablet was off' });
      expect(said(only(await stage.stints(jon.A))['minutes'])).toBe('6:00');
      const told = await stage.member(jon.A);
      expect([day(told['changed_day']), Number(told['changed_minutes']), told['changed_why']]).toEqual(['2026-12-14', 360, 'The tablet was off']);
      const late = { via: 'phone', late: true } as const;
      await stage.tap(jon.A, 'in', wall('2026-12-14 13:58'), late);
      await stage.tap(jon.A, 'out', wall('2026-12-14 20:12'), late);
      const stint = only(await stage.stints(jon.A));
      expect([said(stint['minutes']), yes(stint['tap_since'])]).toEqual(['6:00', true]);
      // The next tap has shown them what was changed.
      expect((await stage.member(jon.A))['changed_day'] ?? null).toBeNull();
    },
  },
  {
    name: 'this was not work: nothing counts, and what it was stays',
    play: async (stage) => {
      const jon = await alone(stage, 'Jon void');
      await stage.at(wall('2026-12-14 13:00'));
      await stage.tap(jon.A, 'in', wall('2026-12-14 09:00'));
      await stage.tap(jon.A, 'out', wall('2026-12-14 12:00'));
      const stint = only(await stage.stints(jon.A));
      await stage.correct(jon.A, { stint: stint['id'], what: 'not-work', day: '2026-12-14', reason: 'Only tried the tablet' });
      const [after] = await stage.stints(jon.A);
      expect([after!['state'], Number(after!['minutes']), after!['version']]).toEqual(['void', 0, 2]);
      expect((await stage.versions(stint['id'])).map((version) => [version['version'], version['state'], said(version['minutes'])])).toEqual([[1, 'done', '3:00'], [2, 'void', '0:00']]);
      expect((await stage.sheets(jon.A)).map((sheet) => Number(sheet['minutes']))).toEqual([0]);
    },
  },
  {
    name: 'there was no break: the minutes come back, and the rule asks',
    play: async (stage) => {
      const jon = await alone(stage, 'Jon no break');
      await stage.at(wall('2026-12-14 15:00'));
      await stage.tap(jon.A, 'in', wall('2026-12-14 08:00'));
      await stage.tap(jon.A, 'out', wall('2026-12-14 14:30'), { breakSaid: true });
      const stint = only(await stage.stints(jon.A));
      await stage.correct(jon.A, { stint: stint['id'], what: 'no-break', day: '2026-12-14', reason: 'Nobody came to take over' });
      const after = only(await stage.stints(jon.A));
      expect([said(after['minutes']), Number(after['break_minutes']), yes(after['no_break_seen'])]).toEqual(['6:30', 0, true]);
    },
  },
  {
    name: 'somebody under 18 is asked about a break sooner',
    play: async (stage) => {
      const tim = await stage.person('Tim young', ['A'], '2027-05-01');
      await stage.tap(tim.A, 'in', wall('2026-12-14 09:00'));
      await stage.tap(tim.A, 'out', wall('2026-12-14 14:00'));
      expect(yes(only(await stage.stints(tim.A))['no_break_seen'])).toBe(true);
    },
  },
  {
    name: 'the tablet can say the hours of the week and when a break is due',
    play: async (stage) => {
      const jon = await alone(stage, 'Jon week');
      await stage.at(wall('2026-12-15 15:00'));
      await shiftWithBreak(stage, jon.A, wall('2026-12-14 09:00'), wall('2026-12-14 12:00'), wall('2026-12-14 12:30'), wall('2026-12-14 15:30'));
      await stage.tap(jon.A, 'in', wall('2026-12-15 08:00'));
      const at = await stage.member(jon.A);
      expect([day(at['week_of']), said(at['week_minutes']), instant(at['break_due_at']), instant(at['since'])]).toEqual(['2026-12-14', '6:00', wall('2026-12-15 14:00'), wall('2026-12-15 08:00')]);
      await stage.tap(jon.A, 'out', wall('2026-12-15 14:30'), { breakSaid: true });
      const after = await stage.member(jon.A);
      expect([said(after['week_minutes']), after['clock_state'], after['break_due_at'] ?? null, after['ask_at'] ?? null]).toEqual(['12:00', 'out', null, null]);
    },
  },
];
