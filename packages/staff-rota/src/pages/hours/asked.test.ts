/** What is asked of a lead, and what is not: shifts nobody clocked, hours that came late or without a shift, and a whole ordinary week. */
import { beforeEach, describe, expect, it } from 'vitest';

import { openEmpty } from '../../cases/bakery-page.ts';
import { wall, type Bakery } from '../../cases/bakery.ts';
import type { DataFilter, DataRow } from '../shared/host.ts';
import { loadHours, loadOpen, loadSetUp, type SetUp } from './data.ts';
import { absentKey, rightKey } from './doubt.ts';
import { oneByOne, questionsIn, type Question } from './questions.ts';
import { piecesIn, withoutQuestions, type Line, type Piece } from './weeks/rows.ts';

const WEEK = '2027-06-07';
const MONDAY = Date.parse(wall('2027-06-14 08:00'));
let bakery: Bakery;

const meets = (row: DataRow, { column, op, value }: DataFilter): boolean => {
  const held = row[column] === null || row[column] === undefined ? '' : String(row[column]);
  const said = /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? held.slice(0, 10) : held;
  if (op === 'in') return (value as readonly unknown[]).map(String).includes(held);
  if (op === 'empty') return held === '';
  if (op === 'notEmpty') return held !== '';
  if (op === 'gte') return said >= String(value);
  if (op === 'lte') return said <= String(value);
  if (op === 'gt') return Number(held) > Number(value);
  if (op === 'lt') return said < String(value);
  return held === String(value);
};
const ports = { list: async (table: string, filter: readonly DataFilter[] = []) => (bakery.tables[table] as DataRow[]).filter((row) => filter.every((one) => meets(row, one))) };
const shift = async (name: string, date: string, from: string, to: string): Promise<string> => {
  const id = await bakery.little.shift(bakery.who[name], wall(`${date} ${from}`), wall(`${date} ${to}`));
  const place = name.endsWith('@B') || name === 'Kai B.' ? 2 : 1;
  Object.assign(bakery.little.all('shifts').find((row) => row['id'] === id)!, { place_id: place, job_name: 'Counter', break_minutes: 30, planned_minutes: (Date.parse(wall(`${date} ${to}`)) - Date.parse(wall(`${date} ${from}`))) / 60_000 - 30 });
  return String(id);
};
/** A day pressed in time: the person, the day, in, out, and the break in the middle where there was one. */
const day = (name: string, date: string, from: string, to: string, pause: readonly [string, string] | null = ['10:00', '10:31']): Promise<void> => bakery.day(name, date, from, to, pause ?? undefined);
const know = (week: string, ...keys: readonly string[]): void => {
  bakery.tables['weeks']!.push({ id: 90, place_id: 1, week_of: week, state: 'published' });
  bakery.tables['week_private']!.push({ id: 90, week_id: 90, known: JSON.stringify(keys.map((key) => ({ key, by: 'u-lena', at: '2027-06-14T06:00:00Z' }))) });
};
const look = async (week = WEEK, now = MONDAY): Promise<{ setUp: SetUp; asked: readonly Question[]; open: readonly Question[]; pieces: readonly Piece[]; line: (name: string) => Line }> => {
  const setUp = await loadSetUp(ports, { userId: 'u-selin', planner: true });
  const data = await loadHours(ports, setUp, setUp.members, week, new Date(Date.parse(`${week}T00:00:00Z`) + 6 * 86_400_000).toISOString().slice(0, 10));
  const pieces = piecesIn(setUp, setUp.places, week, data, now);
  return {
    setUp,
    pieces,
    asked: pieces.flatMap((one) => one.lines).flatMap((one) => one.questions),
    open: questionsIn(setUp, setUp.places, await loadOpen(ports, setUp, setUp.places, now), now).questions.filter((one) => one.kind !== 'rule'),
    line: (name) => pieces.flatMap((one) => one.lines).find((one) => one.member.id === String(bakery.who[name]))!,
  };
};
const said = (questions: readonly Question[]): string[] => questions.map((one) => `${one.kind} ${one.member.name} ${one.kind === 'unclocked' ? one.shifts.map((shift) => shift.day.slice(8)).join(',') : one.kind === 'doubt' ? one.stays.map((stay) => stay.day.slice(8)).join(',') : one.day.slice(8)}`);

beforeEach(async () => {
  bakery = await openEmpty();
});

describe('a shift nobody clocked', () => {
  beforeEach(async () => {
    for (const date of ['2027-06-07', '2027-06-08', '2027-06-09']) await shift('Olga P.', date, '08:00', '14:00');
    await day('Olga P.', '2027-06-07', '08:00', '14:00');
  });

  it('is asked about once for the week, on both screens, and keeps the person out of "all without questions"', async () => {
    const { asked, open, pieces, line } = await look();
    expect([said(asked), said(open)]).toEqual([['unclocked Olga P. 08,09'], ['unclocked Olga P. 08,09']]);
    expect([line('Olga P.').standing, line('Olga P.').can, withoutQuestions(pieces)]).toEqual(['question', false, []]);
    expect(oneByOne(asked[0]!).map((one) => one.day)).toEqual(['2027-06-08', '2027-06-09']);
  });

  it('is asked about where the person clocked nothing in the whole week, too', async () => {
    await shift('Ali D.', '2027-06-10', '08:00', '14:00');
    const { asked, line } = await look();
    expect(said(asked)).toContain('unclocked Ali D. 10');
    expect(line('Ali D.').sheet).toBeNull();
  });

  it('"was not here" ends it, and the page says so', async () => {
    const [two, three] = bakery.tables['shifts']!.slice(1).map((row) => String(row['id']));
    know(WEEK, absentKey(two!), absentKey(three!));
    const { asked, open, line } = await look();
    expect([asked, open, line('Olga P.').can]).toEqual([[], [], true]);
  });

  it('nobody is asked about somebody who is away, about today, or about a place that does not clock', async () => {
    bakery.tables['away']!.push({ id: 1, member_id: bakery.who['Olga P.']!, state: 'active', first_day: '2027-06-08', last_day: '2027-06-09', first_part: 'full', last_part: 'full', from_time: null, to_time: '14:00', by_hand: true });
    await shift('Kai B.', '2027-06-08', '08:00', '14:00');
    await shift('Ali D.', '2027-06-14', '05:00', '07:00');
    expect((await look()).asked).toEqual([]);
    expect((await look()).open).toEqual([]);
    // Back at noon, and the shift went on until two.
    bakery.tables['away']![0]!['to_time'] = '12:00';
    expect(said((await look()).asked)).toEqual(['unclocked Olga P. 09']);
  });

  it('somebody who worked at another time of that day is asked about once, and not twice', async () => {
    await day('Olga P.', '2027-06-08', '17:30', '20:00', null);
    expect(said((await look()).asked).sort()).toEqual(['doubt Olga P. 08', 'unclocked Olga P. 09']);
  });

  it('the first days of a place are not asked about: nobody clocked yet', async () => {
    await shift('Olga P.', '2027-06-01', '08:00', '14:00');
    const { asked } = await look('2027-05-31');
    expect(asked).toEqual([]);
  });

  it('weeks that are approved for everybody else still ask about the one who has no hours there', async () => {
    for (const row of bakery.tables['sheets']!) row['state'] = 'approved';
    await shift('Tom R.', '2027-06-08', '08:00', '14:00');
    // Two weeks later: nothing is open any more, so no page reads those weeks again but for this.
    const { open } = await look('2027-06-21', MONDAY + 15 * 86_400_000);
    expect(said(open)).toEqual(['unclocked Tom R. 08']);
  });
});

describe('hours nobody would notice', () => {
  const late = async (name: string, date: string, from: string, to: string, arrives: string): Promise<void> => {
    for (const [kind, time] of [['in', from], ['out', to]] as const) {
      await bakery.tap(name, kind, `${date} ${time}`, { late: true, via: 'phone' });
      bakery.tables['taps']!.at(-1)!['received_at'] = wall(arrives);
    }
  };

  it('a day claimed a week later is asked about, with how late it came', async () => {
    await shift('Mia K.', '2027-06-08', '08:00', '14:00');
    await late('Jon P.', '2027-06-07', '16:00', '21:30', '2027-06-14 07:30');
    const { asked, line } = await look();
    const question = asked.find((one) => one.kind === 'doubt');
    expect(question).toMatchObject({ day: '2027-06-07', doubt: { late: 159, paid: false } });
    expect(line('Jon P.').can).toBe(false);
  });

  it('a shift in the cellar, sent when the phone comes up, asks nobody', async () => {
    await shift('Jon P.', '2027-06-08', '16:00', '21:30');
    await late('Jon P.', '2027-06-08', '16:00', '21:30', '2027-06-08 22:10');
    expect((await look()).asked).toEqual([]);
  });

  it('several days without a shift are one question, and "yes" ends it until the hours change', async () => {
    await shift('Jon P.', '2027-06-07', '08:00', '12:00');
    await day('Jon P.', '2027-06-07', '08:00', '12:00', null);
    await day('Jon P.', '2027-06-09', '08:00', '12:00', null);
    await day('Jon P.', '2027-06-10', '08:00', '12:00', null);
    const { asked } = await look();
    expect(said(asked)).toEqual(['doubt Jon P. 09,10']);
    const stays = asked[0]!.kind === 'doubt' ? asked[0]!.stays : [];
    know(WEEK, ...stays.map(rightKey));
    expect((await look()).asked).toEqual([]);
    bakery.stay('Jon P.', '2027-06-09')['version'] = 2;
    expect(said((await look()).asked)).toEqual(['doubt Jon P. 09']);
  });

  it('a tablet without a signal over a weekend is one question a person, not one a shift', async () => {
    for (const date of ['2027-06-07', '2027-06-08']) {
      await shift('Jon P.', date, '16:00', '21:30');
      await late('Jon P.', date, '16:00', '21:30', '2027-06-09 12:00');
    }
    const { asked } = await look();
    expect(said(asked)).toEqual(['doubt Jon P. 07,08']);
    expect(oneByOne(asked[0]!).map((one) => one.kind === 'doubt' && [one.day, one.doubt.late])).toEqual([['2027-06-07', 44], ['2027-06-08', 20]]);
  });

  it('whoever is never on the rota is not asked about for having no shift', async () => {
    await shift('Mia K.', '2027-06-07', '08:00', '12:00');
    await day('Mia K.', '2027-06-07', '08:00', '12:00', null);
    for (const date of ['2027-06-07', '2027-06-08']) await day('Viktor M.', date, '05:00', '10:30', null);
    expect((await look()).asked).toEqual([]);
  });

  it('a press after the pay file of its day was made says so', async () => {
    await shift('Jon P.', '2027-06-07', '16:00', '21:30');
    bakery.tables['exports']!.push({ id: 1, from_day: '2027-06-01', to_day: '2027-06-30', place_id: null, file: 'ref', created_at: wall('2027-06-07 22:00') });
    await late('Jon P.', '2027-06-07', '16:00', '21:30', '2027-06-07 23:00');
    expect((await look()).asked).toMatchObject([{ kind: 'doubt', doubt: { late: null, paid: true } }]);
  });
});

describe('what went out in a pay file', () => {
  it('is said as it is: all of it, some of it, or nothing', async () => {
    for (const name of ['Jon P.', 'Tom R.']) {
      await shift(name, WEEK, '08:00', '12:00');
      await day(name, WEEK, '08:00', '12:00', null);
    }
    const file = async (): Promise<Piece['file']> => (await look()).pieces.find((one) => one.place.id === '1')!.file;
    expect(await file()).toBeNull();
    bakery.tables['exports']!.push({ id: 1, from_day: '2027-06-01', to_day: '2027-06-30', place_id: null, file: 'ref', created_at: wall('2027-06-14 07:00') });
    expect(await file()).toBeNull();
    const line = (name: string): void => void bakery.tables['export_lines']!.push({ id: bakery.tables['export_lines']!.length + 1, export_id: 1, member_id: bakery.who[name]!, stint_id: bakery.stay(name, WEEK)['id']!, version: 1, day: WEEK });
    line('Jon P.');
    expect(await file()).toEqual({ missing: 1 });
    line('Tom R.');
    expect(await file()).toEqual({ missing: 0 });
    // Changed since: what the file says is not what stands here.
    bakery.stay('Tom R.', WEEK)['version'] = 2;
    expect(await file()).toEqual({ missing: 1 });
  });
});

describe('an ordinary week of eight people', () => {
  it('asks what a planner would ask, and nothing else', async () => {
    const early: readonly string[] = ['Jon P.', 'Lena H.', 'Olga P.'];
    const later: readonly string[] = ['Ali D.', 'Sara C.', 'Mia K.', 'Tom R.'];
    const dates = ['2027-06-07', '2027-06-08', '2027-06-09', '2027-06-10', '2027-06-11', '2027-06-12'];
    // The week before, so that the place has a clock for some time.
    for (const name of [...early, ...later, 'Viktor M.']) {
      await shift(name, '2027-06-04', '06:00', '12:00');
      await day(name, '2027-06-04', '05:57', '12:03');
    }
    // Viktor bakes at night and has a shift every day; the others by turns.
    const events: { at: string; act: () => Promise<void> }[] = [];
    const clocked = async (name: string, date: string, from: string, to: string, pause: readonly [string, string]): Promise<void> => {
      for (const [kind, time] of [['in', from], ['break', pause[0]], ['back', pause[1]], ['out', to]] as const) events.push({ at: `${date} ${time}`, act: () => bakery.tap(name, kind, `${date} ${time}`) });
    };
    for (const [index, date] of dates.entries()) {
      await shift('Viktor M.', date, '02:00', '09:00');
      await clocked('Viktor M.', date, '01:56', '09:04', ['05:00', '05:31']);
      for (const [n, name] of early.entries()) {
        if (index === 5 && n > 0) continue;
        await shift(name, date, '06:00', '13:00');
        // Olga has no phone and forgot the tablet on Wednesday.
        if (name === 'Olga P.' && index === 2) continue;
        await clocked(name, date, `05:5${String(4 + n)}`, `13:0${String(2 + n)}`, ['09:30', '10:01']);
      }
      for (const [n, name] of later.entries()) {
        if ((index + n) % 2 === 1) continue;
        await shift(name, date, '12:30', '19:00');
        // Tom is ill for the end of the week, and it is written down.
        if (name === 'Tom R.' && index >= 3) continue;
        await clocked(name, date, '12:26', name === 'Sara C.' && index === 3 ? '19:48' : `19:0${String(1 + n)}`, ['15:30', '16:02']);
      }
    }
    // Sara steps in for Mia on Thursday: the shift is hers, as she took it over. Ali forgets to clock out once.
    const forgets = events.filter((one) => one.at === '2027-06-11 19:01');
    expect(forgets.length).toBe(1);
    bakery.tables['away']!.push({ id: 1, member_id: bakery.who['Tom R.']!, state: 'active', first_day: '2027-06-10', last_day: '2027-06-13', first_part: 'full', last_part: 'full', from_time: null, to_time: null, by_hand: true });
    for (const event of events.sort((a, b) => a.at.localeCompare(b.at))) if (event !== forgets[0]) await event.act();
    await bakery.little.at(new Date(MONDAY).toISOString());
    const { asked, open } = await look();
    expect([said(asked).sort(), said(open).sort()]).toEqual([['forgot Ali D. 11', 'unclocked Olga P. 09'], ['forgot Ali D. 11', 'unclocked Olga P. 09']]);
  });
});
