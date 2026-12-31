/**
 * HOURS AS THEY WERE WORKED, asked of a real Adminium: counted to the minute,
 * nobody forgotten who was planned and never clocked, nothing late taken
 * without a question, a pay file that stays as it went, whoever left with
 * their own hours, and days away that are read by those they are for.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { wall } from '../cases/stage.ts';
import { approve, correct } from '../pages/hours/acts.ts';
import { loadHours, loadSetUp } from '../pages/hours/data.ts';
import { questionsIn } from '../pages/hours/questions.ts';
import { piecesIn } from '../pages/hours/weeks/rows.ts';
import { letGo } from '../pages/shared/leaving.ts';
import { crewOf, type At, type Crew } from './crew.ts';
import { ENGINES, openWorld, type Caller, type Row, type World } from './harness.ts';
import { portsOf } from './ports.ts';

const NOW = Date.parse(wall('2027-04-05 09:00'));
const WEEK = '2027-03-22';

describe.each(ENGINES)('hours as they were worked: %s', (engine) => {
  let world: World;
  let crew: Crew;
  let n = 0;
  const tapAs = (caller: Caller | undefined, at: At, kind: string, when: string, more: Row = {}) => {
    const day = when.slice(0, 10);
    const before = new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    return world.save('taps', { member_id: crew.id(at), kind, said_at: more['said_at'] ?? wall(when), said_on: day, said_prev: before, via: caller === undefined ? 'tablet' : 'phone', late: caller !== undefined, client_key: `w${String((n += 1))}`, ...more }, undefined, caller);
  };
  const ports = (caller: Caller) => portsOf(world, caller) as never;
  const look = async (day = WEEK, to = '2027-03-28') => {
    const setUp = await loadSetUp(ports(crew.pia), { userId: crew.pia.id, planner: true });
    const data = await loadHours(ports(crew.pia), setUp, setUp.members, day, to);
    return { setUp, data, questions: questionsIn(setUp, setUp.places, data, NOW).questions, pieces: piecesIn(setUp, setUp.places, day, data, NOW) };
  };
  const shift = async (at: At, day: string, from: string, to: string): Promise<Row> => {
    const place = at.endsWith('A') ? crew.places.A : crew.places.B;
    const have = (await world.rows('weeks')).find((one) => String(one['place_id']) === String(place['id']) && String(one['week_of']).slice(0, 10) === WEEK);
    const week = have ?? (await world.make('weeks', { place_id: place['id'], week_of: WEEK }));
    return world.make('shifts', { week_id: week['id'], member_id: crew.id(at), job_id: crew.jobs.bar['id'], day, starts_at: wall(from), ends_at: wall(to), break_minutes: 30, state: 'assigned' });
  };

  beforeAll(async () => {
    world = await openWorld({ engine, file: 6, now: NOW });
    crew = await crewOf(world);
  });
  afterAll(async () => world?.close());

  it('counts to the minute: a night, the lost hour, two shifts a day, two places, the end of a month', async () => {
    const plays: [At, string, [string, string][], number, number][] = [
      ['mia@A', '2027-03-15', [['in', '2027-03-15 22:07'], ['break', '2027-03-16 01:58'], ['back', '2027-03-16 02:29'], ['out', '2027-03-16 06:11']], 453, 31],
      ['mia@A', '2027-03-27', [['in', '2027-03-27 21:58'], ['out', '2027-03-28 06:03']], 425, 0], // 8:05 on the clock, 7:05 at work
      ['jon@A', '2027-03-17', [['in', '2027-03-17 06:00'], ['out', '2027-03-17 10:01'], ['in', '2027-03-17 17:00'], ['out', '2027-03-17 21:59']], 241 + 299, 0],
      ['mia@A', '2027-03-18', [['in', '2027-03-18 06:00'], ['out', '2027-03-18 09:59']], 239, 0],
      ['mia@B', '2027-03-18', [['in', '2027-03-18 10:30'], ['out', '2027-03-18 14:31']], 241, 0],
      ['jon@A', '2027-03-31', [['in', '2027-03-31 21:00'], ['out', '2027-04-01 05:00']], 480, 0],
    ];
    for (const [at, , taps] of plays) for (const [kind, when] of taps) expect((await tapAs(undefined, at, kind, when)).status).toBe(201);
    const stints = await world.rows('stints');
    for (const [at, day, , minutes, pause] of plays) {
      const mine = stints.filter((one) => String(one['member_id']) === String(crew.id(at)) && String(one['day']).slice(0, 10) === day && one['state'] === 'done');
      expect([at, day, mine.reduce((all, one) => all + Number(one['minutes']), 0), mine.reduce((all, one) => all + Number(one['break_minutes']), 0)]).toEqual([at, day, minutes, pause]);
    }
    // The night into April belongs to March, and to the piece that ends on the 31st.
    const last = stints.find((one) => String(one['day']).slice(0, 10) === '2027-03-31')!;
    const sheet = await world.row('sheets', last['sheet_id'] as never);
    expect([String(sheet['from_day']).slice(0, 10), String(sheet['to_day']).slice(0, 10)]).toEqual(['2027-03-29', '2027-03-31']);
  });

  it('a week approved by two planners at once while a late press arrives: nothing is lost, nothing counted twice', async () => {
    const second = await world.hire('Rota planner');
    const at: At = 'kai@A';
    await tapAs(undefined, at, 'in', '2027-03-16 08:00');
    await tapAs(undefined, at, 'out', '2027-03-16 12:00');
    const { data, pieces } = await look('2027-03-15', '2027-03-21');
    const sheet = pieces.flatMap((one) => one.lines).find((one) => one.member.id === String(crew.id(at)))!.sheet!;
    const [one, two, late] = await Promise.all([approve(ports(crew.pia), [sheet], data.stays), approve(ports(second), [sheet], data.stays), Promise.all([tapAs(undefined, at, 'in', '2027-03-17 08:00'), tapAs(undefined, at, 'out', '2027-03-17 13:00')])]);
    expect(late.map((reply) => reply.status)).toEqual([201, 201]);
    expect(one.done.length + two.done.length).toBeLessThanOrEqual(2);
    const now = await world.row('sheets', sheet.id as never);
    expect(Number(now['minutes'])).toBe(540);
    const stays = (await world.rows('stints')).filter((row) => String(row['sheet_id']) === String(sheet.id) && row['state'] === 'done');
    expect(stays.reduce((all, row) => all + Number(row['minutes']), 0)).toBe(540);
  });

  it('whoever has left reads their own hours and nothing else, and what waited on their phone counts, and nothing new', async () => {
    expect((await tapAs(crew.jon, 'jon@A', 'in', '2027-04-03 11:58')).status).toBe(201);
    const change = (table: string) => async (key: string, values: Readonly<Record<string, unknown>>) => {
      const reply = await world.change(table, key, values as Row, crew.pia);
      expect(reply.status).toBe(200);
      return reply;
    };
    await letGo({ members: change('members') as never, people: change('people') as never }, { personId: String(crew.people.jon['id']), members: [String(crew.id('jon@A'))] });
    const own = await crew.jon.send<{ data: Row[] }>('GET', `${world.at('stints')}?limit=200`);
    const waited = await tapAs(crew.jon, 'jon@A', 'out', '2027-04-03 18:32');
    expect({ hoursRead: own.body.data.length > 0, waitedTaken: waited.status }).toEqual({ hoursRead: true, waitedTaken: 201 });
    expect(new Set(crew.whose(own.body.data))).toEqual(new Set(['jon@A']));
    // A press made now, after the end, is no work; and neither a colleague nor a week is theirs to read.
    const fresh = await tapAs(crew.jon, 'jon@A', 'in', '2027-04-05 09:00', { late: false });
    expect([fresh.status, fresh.code]).toEqual([409, 'POSTING_REFUSED']);
    for (const table of ['shifts', 'weeks', 'members']) expect(crew.whose((await crew.jon.send<{ data: Row[] }>('GET', `${world.at(table)}?limit=200`)).body.data.filter((row) => row['member_id'] !== undefined || row['person_id'] !== undefined), table === 'members' ? 'id' : 'member_id').filter((at) => at !== 'jon@A'), table).toEqual([]);
  });

  it('a shift somebody was given and nobody clocked is asked about before the week can be approved in one press', async () => {
    await shift('olga@A', '2027-03-22', '2027-03-22 08:00', '2027-03-22 14:00');
    await shift('olga@A', '2027-03-23', '2027-03-23 08:00', '2027-03-23 14:00');
    await tapAs(undefined, 'olga@A', 'in', '2027-03-22 08:00');
    await tapAs(undefined, 'olga@A', 'break', '2027-03-22 11:00');
    await tapAs(undefined, 'olga@A', 'back', '2027-03-22 11:30');
    await tapAs(undefined, 'olga@A', 'out', '2027-03-22 14:00');
    const asked = async () => (await look()).questions.filter((one) => one.member.id === String(crew.id('olga@A')) && one.day === '2027-03-23');
    const [question, ...more] = await asked();
    expect([question?.kind, more]).toEqual(['unclocked', []]);
    // Worked as planned: hours with who said it, and that nobody clocked them.
    const planned = { memberId: String(crew.id('olga@A')), day: '2027-03-23' };
    await correct(ports(crew.lena), { ...planned, stay: null, what: 'times', inAt: Date.parse(wall('2027-03-23 08:00')), outAt: Date.parse(wall('2027-03-23 14:00')), pause: 30, reason: 'Worked as planned, nobody clocked it' });
    expect(await asked()).toEqual([]);
    const stay = (await world.rows('stints')).find((one) => String(one['member_id']) === planned.memberId && String(one['day']).slice(0, 10) === planned.day)!;
    expect([Number(stay['minutes']), Boolean(stay['corrected'])]).toEqual([330, true]);
    const said = (await world.rows('corrections')).find((one) => String(one['stint_id'] ?? '') === String(stay['id']) || (String(one['member_id']) === planned.memberId && String(one['day']).slice(0, 10) === planned.day))!;
    expect([said['decided_by'], said['reason']]).toEqual([crew.lena.id, 'Worked as planned, nobody clocked it']);
  });

  it('a day without a shift, claimed from the phone twelve days later, is asked about', async () => {
    expect((await tapAs(crew.mia, 'mia@A', 'in', '2027-03-24 08:00')).status).toBe(201);
    expect((await tapAs(crew.mia, 'mia@A', 'out', '2027-03-24 13:30')).status).toBe(201);
    const { questions, data } = await look();
    expect(data.stays.find((one) => one.memberId === String(crew.id('mia@A')) && one.day === '2027-03-24')?.minutes).toBe(330);
    expect(questions.filter((one) => one.member.id === String(crew.id('mia@A')) && one.day === '2027-03-24')).toHaveLength(1);
  });

  it('what went out in a pay file stays as it went', async () => {
    const stay = (await world.rows('stints')).find((one) => one['state'] === 'done' && String(one['member_id']) === String(crew.id('kai@A')) && Number(one['minutes']) === 240)!;
    await world.change('sheets', stay['sheet_id'], { state: 'approved' }, crew.pia);
    const line = { stint_id: stay['id'], version: 1, day: '2027-03-16', in_at: stay['in_at'], out_at: stay['out_at'], break_minutes: 0, minutes: 240 };
    const file = await world.save('exports', { from_day: '2027-03-01', to_day: '2027-03-31', people: 1, minutes: 240 }, undefined, crew.pat);
    expect(file.status).toBe(201);
    const id = (file.body as { data: Row }).data['id'];
    expect((await world.save('export_lines', { ...line, export_id: id }, undefined, crew.pat)).status).toBe(201);
    const twice = await world.save('export_lines', { ...line, export_id: id, minutes: 9999 }, undefined, crew.pat);
    const rewritten = await world.change('exports', id, { minutes: 1 }, crew.pat);
    expect({ secondLineForTheSameStay: twice.status >= 400, totalsRewritten: rewritten.status >= 400 }).toEqual({ secondLineForTheSameStay: true, totalsRewritten: true });
  });

  it('days away: a planner writes them and takes them back, the lead there reads them without a reason, and no colleague does', async () => {
    const values = { member_id: crew.id('mia@A'), first_day: '2027-04-12', last_day: '2027-04-13', from_time: '14:00' };
    const kept = await world.save('away', values, undefined, crew.pia);
    expect(kept.status).toBe(201);
    const id = (kept.body as { data: Row }).data['id'];
    for (const caller of [crew.lena, crew.mia]) expect((await world.save('away', { ...values, first_day: '2027-04-14', last_day: '2027-04-14' }, undefined, caller)).status).toBe(403);
    expect((await world.save('away', { ...values, note: 'a word too many' }, undefined, crew.pia)).status).toBeGreaterThanOrEqual(400);
    const seen = async (caller: Caller) => (await caller.send<{ data: Row[] }>('GET', `${world.at('away')}?limit=200`)).body.data.filter((row) => String(row['id']) === String(id));
    for (const caller of [crew.lena, crew.mia]) {
      const [row] = await seen(caller);
      expect([String(row!['first_day']).slice(0, 10), String(row!['last_day']).slice(0, 10), String(row!['from_time']).slice(0, 5), row!['to_time']]).toEqual(['2027-04-12', '2027-04-13', '14:00', null]);
      expect(Object.keys(row!).filter((key) => /reason|kind|note|type|who$/.test(key))).toEqual([]);
    }
    expect(await seen(crew.kai)).toEqual([]);
    expect((await world.change('away', id as never, { state: 'withdrawn' }, crew.lena)).status).toBeGreaterThanOrEqual(400);
    expect((await world.change('away', id as never, { state: 'withdrawn' }, crew.pia)).status).toBe(200);
    expect((await world.row('away', id as never))['state']).toBe('withdrawn');
    // Taken back, it is gone for whoever plans and leads: written and taken back day by day, it would say more than the days.
    for (const caller of [crew.pia, crew.lena, crew.jon]) expect(await seen(caller)).toEqual([]);
    // Whoever it is about reads their own, taken back or not.
    expect((await seen(crew.mia)).map((row) => row['state'])).toEqual(['withdrawn']);
    for (const caller of [crew.pia, crew.lena]) for (const row of (await caller.send<{ data: Row[] }>('GET', `${world.at('away')}?limit=200`)).body.data) expect(row).not.toHaveProperty('created_at');
  });
});
