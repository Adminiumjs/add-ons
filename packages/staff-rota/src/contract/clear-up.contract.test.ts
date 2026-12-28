/**
 * The hours, through the same code their screens run, as each role: two
 * leads, the planner, whoever does the payroll, and the staff whose hours
 * they are. No test here signs in as an administrator to do what one of them
 * does. A night in which the clocks go forward, two places in one day, a
 * week cut by the end of a month, and somebody who left.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { wall } from '../cases/stage.ts';
import { csvOf, type FileLine, type Headings } from '../export/index.ts';
import { approve, correct, know, Meanwhile, sayNo, type Answer } from '../pages/hours/acts.ts';
import { loadHours, loadOpen, loadSetUp, type SetUp } from '../pages/hours/data.ts';
import { addAll, loadPay, makeFile, Moved, type PayRead, type Range } from '../pages/hours/pay.ts';
import { Refusal, type Changed, type FilePorts, type Ports } from '../pages/hours/ports.ts';
import { questionsIn } from '../pages/hours/questions.ts';
import { agree, loadOld } from '../pages/hours/old-hours/old.ts';
import { piecesIn, type Line } from '../pages/hours/weeks/rows.ts';
import { clockAt } from '../pages/week/when.ts';
import { crewOf, type At, type Crew } from './crew.ts';
import { ENGINES, openWorld, type Caller, type Reply, type Row, type World, until } from './harness.ts';

/** Thursday 1 April. The clocks went forward in the night to Sunday 28 March. */
const NOW = Date.parse(wall('2027-04-01 09:00'));
const WEEK = '2027-03-22';
const MARCH: Range = { from: '2027-03-01', to: '2027-03-31', placeId: null };

type All = Ports & FilePorts & { fetched: (ref: string) => Promise<string | null> };

/** The ports as the dashboard's data kit makes them, for somebody signed in over HTTP. */
function portsOf(world: World, caller: Caller): All {
  const read = <T>(reply: Reply<T>): T => {
    if (reply.status >= 200 && reply.status < 300) return reply.body;
    throw new Refusal({ code: reply.code ?? String(reply.status), message: JSON.stringify(reply.body).slice(0, 600), details: reply.details });
  };
  const OPS: Record<string, string> = { empty: 'is_null', notEmpty: 'not_null' };
  const linkOf = async (from: string, to: string): Promise<string> => {
    const { model } = read(await caller.send<{ model: { relations: { id: string; from: { tableId: string }; to: { tableId: string } }[] } }>('GET', `/api/v1/connections/${world.connection}/schema`));
    return model.relations.find((one) => one.from.tableId === world.idOf(from) && one.to.tableId === world.idOf(to))!.id;
  };
  const addressOf = async (ref: string): Promise<string | null> => {
    const { data } = read(await caller.send<{ data: Record<string, { id?: string } | null> }>('POST', '/api/v1/files/resolve', { refs: [ref] }));
    const id = data[ref]?.id;
    return id === undefined ? null : `/api/v1/files/${encodeURIComponent(id)}/content`;
  };
  return {
    list: async (table, filter = []) => {
      const where = filter.map(({ column, op, value }) => ({ column, op: OPS[op] ?? op, ...(value === undefined ? {} : { value }) }));
      const all: Row[] = [];
      for (;;) {
        const { data } = read(await caller.send<{ data: Row[] }>('GET', `${world.at(table)}?limit=200&offset=${String(all.length)}&order=${encodeURIComponent('id.asc')}${where.length === 0 ? '' : `&where=${encodeURIComponent(JSON.stringify(where.length === 1 ? where[0] : { and: where }))}`}`));
        all.push(...data);
        if (data.length < 200) return all as never;
      }
    },
    get: async (table, key) => {
      const reply = await caller.send<{ data: Row }>('GET', `${world.at(table)}/${key}`);
      return reply.status === 404 ? null : (read(reply).data as never);
    },
    create: async (table, values) => read(await caller.send<{ data: Row }>('POST', world.at(table), { values })).data as never,
    update: async (table, key, values) => read(await caller.send<{ data: Row }>('PATCH', `${world.at(table)}/${key}`, { values })).data as never,
    changeEach: async (table, keys, values, from) => {
      const { results } = read(await caller.send<{ results: { ok: boolean; error?: { code: string; message?: string } }[] }>('POST', `${world.at(table)}/one-by-one`, { ids: keys, values, from }));
      return keys.map((key, i): Changed => {
        const result = results[i];
        return result?.ok === true ? { key, ok: true } : { key, ok: false, ...(result?.error === undefined || result.error.code === 'NOT_RUN' ? {} : { error: { code: result.error.code, message: result.error.message ?? '' } }) };
      });
    },
    createFile: async (values, lines) => read(await caller.send<{ data: Row }>('POST', world.at('exports'), { values, children: { [await linkOf('export_lines', 'exports')]: lines.map((one) => ({ values: one })) } })).data as never,
    addLines: async (lines) => {
      const { results } = read(await caller.send<{ results: { ok: boolean; error?: { code: string } }[] }>('POST', `${world.at('export_lines')}/one-by-one`, { creates: lines }));
      for (const one of results) if (!one.ok && one.error?.code !== 'NOT_RUN') throw new Refusal({ code: one.error?.code ?? 'CLIENT_ERROR', message: '' });
      return lines.filter((_line, index) => results[index]?.ok !== true);
    },
    keepFile: async (exportId, name, text) => {
      const sent = read(await caller.send<{ ref?: string; data: { id: string } }>('POST', `/api/v1/files?${new URLSearchParams({ filename: name, connectionId: world.connection, table: world.idOf('exports'), recordId: exportId, column: 'file' }).toString()}`, Buffer.from(text, 'utf8')));
      read(await caller.send('PATCH', `${world.at('exports')}/${exportId}`, { values: { file: sent.ref ?? sent.data.id } }));
    },
    addressOf,
    fetched: async (ref) => {
      const address = await addressOf(ref);
      return address === null ? null : String(read(await caller.send<unknown>('GET', address)));
    },
  };
}

const HEADINGS: Headings = { number: 'Payroll number', name: 'Name', place: 'Place', day: 'Day', start: 'Start', end: 'End', pause: 'Break', hours: 'Hours', minutes: 'Minutes', change: 'Since the last file', before: 'Hours before', kinds: { new: 'new', changed: 'changed', removed: 'removed' } };
const written = (read: PayRead) => (lines: readonly FileLine[]) => ({
  name: 'hours-2027-03.csv',
  text: csvOf(lines, HEADINGS, { staffNumber: (id) => read.people.names.get(id)?.staffNumber ?? '', name: (id) => read.people.names.get(id)?.name ?? '', place: (id) => read.people.places.find((one) => one.id === id)?.name ?? '', zone: (id) => read.people.places.find((one) => one.id === id)?.zone ?? 'UTC', clock: clockAt }, ';'),
});
const outcome = async (act: Promise<unknown>): Promise<string> => act.then(() => 'done', (caught: unknown) => (caught instanceof Meanwhile ? 'meanwhile' : caught instanceof Moved ? 'moved' : caught instanceof Refusal ? caught.said.code : String(caught)));

describe.each(ENGINES)('the hours somebody is paid by: %s', (engine) => {
  let world: World;
  let crew: Crew;
  let ports: Record<'pia' | 'pat' | 'lena' | 'kai' | 'mia' | 'jon', All>;
  let own: Record<'pia' | 'lena' | 'kai', SetUp>;
  const member = (at: At): string => String(crew.id(at));
  const tap = async (at: At, kind: string, when: string): Promise<void> => {
    const day = when.slice(0, 10);
    const before = new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    // What a tablet hands in, which has no person of its own.
    await world.make('taps', { member_id: crew.id(at), kind, said_at: wall(when), said_on: day, said_prev: before, via: 'tablet', client_key: `${at} ${kind} ${when}` });
  };
  const look = async (who: 'pia' | 'lena' | 'kai', day = WEEK) => {
    const setUp = own[who];
    const data = await loadHours(ports[who], setUp, setUp.members, day, day === WEEK ? '2027-03-28' : '2027-04-04');
    return { setUp, data, pieces: piecesIn(setUp, setUp.places, day, data, NOW) };
  };
  const lineOf = async (who: 'pia' | 'lena' | 'kai', at: At, day = WEEK): Promise<Line> => (await look(who, day)).pieces.flatMap((one) => one.lines).find((one) => one.member.id === member(at))!;
  const stayOf = async (who: 'pia' | 'lena' | 'kai', at: At, day: string) => (await look(who)).data.stays.find((one) => one.memberId === member(at) && one.day === day && one.state !== 'void')!;
  const approveAs = async (who: 'pia' | 'lena' | 'kai', ...whose: At[]) => {
    const { data, pieces } = await look(who);
    const sheets = pieces.flatMap((one) => one.lines).filter((one) => whose.some((at) => member(at) === one.member.id)).map((one) => one.sheet!);
    return approve(ports[who], sheets, data.stays);
  };

  beforeAll(async () => {
    world = await openWorld({ engine, file: 18, now: Date.parse(wall('2027-03-22 07:00')) });
    crew = await crewOf(world);
    ports = { pia: portsOf(world, crew.pia), pat: portsOf(world, crew.pat), lena: portsOf(world, crew.lena), kai: portsOf(world, crew.kai), mia: portsOf(world, crew.mia), jon: portsOf(world, crew.jon) };
    for (const [at, personnel_no] of [['jon@A', '102'], ['mia@A', '103'], ['olga@A', '104'], ['lena@A', '101']] as const) expect((await world.save('member_pay', { member_id: crew.id(at), personnel_no }, undefined, crew.pia)).status).toBe(201);
    expect((await world.save('person_private', { person_id: crew.people.olga['id'], full_name: '=Olga;+Sommer' }, undefined, crew.pia)).status).toBe(201);
    for (const [at, kind, when] of [
      ['jon@A', 'in', '2027-03-22 08:00'], ['jon@A', 'break', '2027-03-22 12:00'], ['jon@A', 'back', '2027-03-22 12:30'], ['jon@A', 'out', '2027-03-22 16:30'],
      ['mia@A', 'in', '2027-03-23 08:00'], ['mia@A', 'out', '2027-03-23 12:00'], ['mia@B', 'in', '2027-03-23 13:00'], ['mia@B', 'out', '2027-03-23 17:00'],
      ['olga@A', 'in', '2027-03-24 08:00'], ['olga@A', 'out', '2027-03-24 14:00'],
      ['lena@A', 'in', '2027-03-25 08:00'], ['lena@A', 'out', '2027-03-25 12:00'],
      ['kai@A', 'in', '2027-03-26 08:00'],
      ['jon@A', 'in', '2027-03-27 22:00'], ['jon@A', 'break', '2027-03-28 01:00'], ['jon@A', 'back', '2027-03-28 01:30'], ['jon@A', 'out', '2027-03-28 06:00'],
      ['mia@A', 'in', '2027-03-31 08:00'], ['mia@A', 'out', '2027-03-31 12:00'],
    ] as const) {
      // Each arrives when it is pressed: what comes days later is a question of its own.
      await world.clock(Date.parse(wall(when)));
      await tap(at, kind, when);
    }
    await world.clock(NOW);
    // Adminium asks by itself about the Out that never came.
    await until(async () => ((await world.rows('stints')).some((one) => one['state'] === 'running') ? undefined : true), 'the question about a forgotten out', 90_000);
    for (const one of [crew.pia, crew.pat, crew.lena, crew.kai, crew.mia, crew.jon]) await one.stay();
    // Olga has left since.
    expect((await world.change('members', crew.id('olga@A'), { active: false }, crew.pia)).status).toBe(200);
    own = { pia: await loadSetUp(ports.pia, { userId: crew.pia.id, planner: true }), lena: await loadSetUp(ports.lena, { userId: crew.lena.id, planner: false }), kai: await loadSetUp(ports.kai, { userId: crew.kai.id, planner: false }) };
  });
  afterAll(async () => world?.close());

  it('each lead sees the hours of their own place, the planner all, and each sum is its stays', async () => {
    const sums = async (who: 'pia' | 'lena' | 'kai') => Object.fromEntries((await look(who)).pieces.flatMap((one) => one.lines).filter((one) => one.sheet !== null).map((one) => [Object.keys(crew.members).find((at) => member(at as At) === one.member.id), one.worked]));
    // Eight hours on the clock that night, seven at work, and half an hour of break.
    const a = { 'jon@A': 480 + 390, 'mia@A': 240, 'olga@A': 360, 'lena@A': 240, 'kai@A': 0 };
    expect(await sums('lena')).toEqual(a);
    expect(await sums('kai')).toEqual({ 'mia@B': 240 });
    expect(await sums('pia')).toEqual({ ...a, 'mia@B': 240 });
    const { data } = await look('pia');
    for (const sheet of data.sheets) expect(data.stays.filter((stay) => stay.sheetId === sheet.id && stay.state === 'done').reduce((all, stay) => all + stay.minutes, 0)).toBe(sheet.minutes);
  });

  it('staff clear up nothing, and payroll reads no tap, no correction, no absence and no open week', async () => {
    expect((await loadSetUp(ports.mia, { userId: crew.mia.id, planner: false })).places).toEqual([]);
    for (const table of ['members', 'taps', 'corrections', 'stint_versions', 'away', 'requests']) expect(await outcome(ports.pat.list(table)), table).toBe('TABLE_FORBIDDEN');
    expect([await ports.pat.list('sheets'), await ports.pat.list('stints')]).toEqual([[], []]);
    for (const name of ['mia', 'jon', 'lena', 'kai'] as const) for (const table of ['exports', 'export_lines']) expect(await outcome(ports[name].list(table)), `${name} ${table}`).toBe('TABLE_FORBIDDEN');
  });

  it('a forgotten tap is asked about, and of two who answer at once one is kept', async () => {
    const setUp = own.lena;
    const { questions } = questionsIn(setUp, setUp.places, await loadOpen(ports.lena, setUp, setUp.places, NOW), NOW);
    const forgot = questions.filter((one) => one.kind === 'forgot');
    expect(forgot.map((one) => [one.member.id, one.day])).toEqual([[member('kai@A'), '2027-03-26']]);
    const stay = await stayOf('lena', 'kai@A', '2027-03-26');
    const answer = (out: string, reason: string): Answer => ({ memberId: member('kai@A'), stay, what: 'times', day: '2027-03-26', inAt: Date.parse(wall('2027-03-26 08:00')), outAt: Date.parse(wall(`2027-03-26 ${out}`)), pause: 0, reason });
    const results = await Promise.all([outcome(correct(ports.lena, answer('13:00', 'Kai told me at noon'))), outcome(correct(ports.pia, answer('14:00', 'It was on the list')))]);
    expect(results.filter((one) => one === 'done').length, results.join(' ')).toBe(1);
    expect(results.filter((one) => one === 'meanwhile').length, results.join(' ')).toBe(1);
    const now = await stayOf('lena', 'kai@A', '2027-03-26');
    const kept = (await ports.lena.list('corrections', [{ column: 'stint_id', op: 'eq', value: Number(stay.id) }])).filter((row) => row['state'] === 'applied');
    expect(kept.length).toBe(1);
    const won = results[0] === 'done' ? { by: crew.lena.id, minutes: 300, reason: 'Kai told me at noon' } : { by: crew.pia.id, minutes: 360, reason: 'It was on the list' };
    expect([now.minutes, now.state, kept[0]!['reason'], String(kept[0]!['asked_by'])]).toEqual([won.minutes, 'done', won.reason, won.by]);
    expect(kept[0]!['decided_at']).not.toBeNull();
    // Kai, whose hours these are, reads who said what, when and why.
    expect((await ports.kai.list('corrections', [{ column: 'member_id', op: 'eq', value: Number(member('kai@A')) }, { column: 'state', op: 'eq', value: 'applied' }])).map((row) => row['reason'])).toEqual([won.reason]);
    // Nothing was written over: what stood there before still does.
    const versions = (await look('lena')).data.versions.filter((one) => one.stayId === stay.id);
    expect(versions.length).toBe(now.version);
    expect(versions.some((one) => one.correctionId === String(kept[0]!['id']) && one.minutes === won.minutes)).toBe(true);
  });

  it('nobody says yes to a correction of their own hours, or approves them', async () => {
    const stay = await stayOf('lena', 'lena@A', '2027-03-25');
    const longer: Answer = { memberId: member('lena@A'), stay, what: 'times', day: '2027-03-25', inAt: stay.inAt!, outAt: stay.outAt! + 3_600_000, pause: 0, reason: 'I stayed until one' };
    expect(await outcome(correct(ports.lena, longer))).not.toBe('done');
    expect((await stayOf('lena', 'lena@A', '2027-03-25')).minutes).toBe(240);
    const mine = await approveAs('lena', 'lena@A');
    expect([mine.done, mine.refused.length]).toEqual([[], 1]);
    // Kai leads the harbour only: at Mill Lane they are staff, and read no more than their own.
    expect((await look('kai')).setUp.places.map((one) => one.name)).toEqual(['Harbour']);
    const sheet = (await lineOf('lena', 'jon@A')).sheet!;
    for (const who of ['jon', 'kai'] as const) {
      const [result] = await ports[who].changeEach('sheets', [sheet.id], { state: 'approved' }, 'open').catch(() => [{ key: sheet.id, ok: false }]);
      expect(result?.ok, who).toBe(false);
    }
    expect((await lineOf('lena', 'jon@A')).sheet?.state).toBe('open');
  });

  it('what somebody asks for is refused with a reason they read', async () => {
    const stay = await stayOf('lena', 'jon@A', '2027-03-22');
    const row = await ports.jon.create('corrections', { member_id: Number(member('jon@A')), stint_id: Number(stay.id), what: 'times', day: '2027-03-22', in_at: new Date(stay.inAt!).toISOString(), out_at: wall('2027-03-22 18:00'), break_minutes: 30, reason: 'I closed the shop' });
    const open = await loadOpen(ports.lena, own.lena, own.lena.places, NOW);
    expect(questionsIn(own.lena, own.lena.places, open, NOW).questions.filter((one) => one.kind === 'asked').length).toBe(1);
    // Not approved over somebody's question.
    expect((await lineOf('lena', 'jon@A')).standing).toBe('question');
    await sayNo(ports.lena, open.corrections.find((one) => one.id === String(row['id']))!, 'Mia closed the shop');
    const said = await ports.jon.get('corrections', String(row['id']));
    expect([said?.['state'], said?.['refused_why'], String(said?.['decided_by'])]).toEqual(['refused', 'Mia closed the shop', crew.lena.id]);
    expect((await stayOf('lena', 'jon@A', '2027-03-22')).minutes).toBe(480);
  });

  it('two who keep "I know" at once lose neither', async () => {
    await Promise.all([know(ports.lena, own.lena.places[0]!.id, WEEK, ['worked|one'], crew.lena.id, NOW), know(ports.pia, own.lena.places[0]!.id, WEEK, ['worked|two'], crew.pia.id, NOW)]);
    const known = (await look('lena')).data.passed.find((one) => one.weekOf === WEEK)!.known.map((one) => one.key).sort();
    expect(known).toEqual(['worked|one', 'worked|two']);
  });

  it('a week is approved by two at once a single time, and by its own lead', async () => {
    const [a, b] = await Promise.all([approveAs('lena', 'jon@A', 'mia@A', 'olga@A', 'kai@A'), approveAs('pia', 'jon@A', 'mia@A', 'olga@A', 'kai@A')]);
    expect(a.done.length + b.done.length).toBe(4);
    expect([a.refused, b.refused, a.moved, b.moved]).toEqual([[], [], [], []]);
    expect((await approveAs('pia', 'lena@A')).done.length).toBe(1);
    const sheet = (await look('kai')).data.sheets[0]!;
    expect((await approveAs('kai', 'mia@B')).done).toEqual([sheet.id]);
    expect((await lineOf('pia', 'lena@A')).sheet?.approvedBy).toBe(crew.pia.id);
  });

  const kaiMinutes = async (): Promise<number> => (await lineOf('pia', 'kai@A')).worked;

  it('the pay file is the sum on the screen, each person once, for payroll and planner alike', async () => {
    const [pat, pia] = [await loadPay(ports.pat, MARCH, NOW, false), await loadPay(ports.pia, MARCH, NOW, true)];
    const onScreen = (await look('pia')).pieces.flatMap((one) => one.lines).reduce((all, one) => all + one.worked, 0);
    expect([pat.pay.minutes, pia.pay.minutes, pat.pay.people, pia.pay.people, pat.pay.broken]).toEqual([onScreen, onScreen, 5, 5, false]);
    expect(onScreen).toBe(870 + 240 + 240 + 360 + 240 + (await kaiMinutes()));
    // Mia's last day of March is not approved: the planner is told so, payroll which days have nothing.
    expect([pia.pay.open, pat.pay.open, pat.pay.bare.map((one) => one.days.at(-1))]).toEqual([[{ from: '2027-03-29', to: '2027-03-31' }], [], [{ from: '2027-03-29', to: '2027-03-31' }, { from: '2027-03-29', to: '2027-03-31' }]]);
    expect(pat.pay.lines).toEqual(pia.pay.lines);
  });

  let first = '';
  it('payroll makes it, and payroll and planner fetch the same bytes', async () => {
    const read = await loadPay(ports.pat, MARCH, NOW, false);
    first = await makeFile(ports.pat, MARCH, read, NOW, false, written(read));
    const again = await loadPay(ports.pia, MARCH, NOW, true);
    expect(again.files.map((one) => [one.id, one.minutes, one.people, one.by, one.file !== ''])).toEqual([[first, read.pay.minutes, 5, crew.pat.id, true]]);
    const [mine, theirs] = [await ports.pat.fetched(again.files[0]!.file), await ports.pia.fetched(again.files[0]!.file)];
    expect(mine).toBe(theirs);
    const rows = mine!.replace(/^\ufeff/, '').trimEnd().split('\r\n').slice(1);
    expect(rows.length).toBe(7);
    expect(rows.reduce((all, row) => all + Number(row.split(';').at(-3)), 0)).toBe(read.pay.minutes);
    // The night: the day it began, and the day it ended.
    expect(mine).toContain('102;Jon B.;Mill Lane;2027-03-27;2027-03-27 22:00;2027-03-28 06:00;0:30;6:30;390;;');
    // Everybody's lines stand together, two places or not.
    expect(rows.filter((row) => row.startsWith('103;')).map((row) => row.split(';')[2])).toEqual(['Mill Lane', 'Harbour']);
    expect(mine).toContain(`104;"'=Olga;+Sommer";`);
    expect((await ports.pat.list('export_lines')).length).toBe(7);
    expect((await loadPay(ports.pat, MARCH, NOW, false)).pay.changes).toEqual([]);
  });

  it('a lead makes no file, and nobody else fetches one', async () => {
    const read = await loadPay(ports.pat, MARCH, NOW, false);
    expect(await outcome(ports.lena.createFile({ from_day: MARCH.from, to_day: MARCH.to, people: 0, minutes: 0, left_out: 0 }, []))).toBe('TABLE_FORBIDDEN');
    for (const name of ['lena', 'mia'] as const) expect(await ports[name].fetched(read.files[0]!.file).catch(() => null), name).toBeNull();
  });

  it('hours that change after they were approved: payroll is told, with the difference', async () => {
    const stay = await stayOf('lena', 'jon@A', '2027-03-22');
    const seen = await loadPay(ports.pat, MARCH, NOW, false);
    await correct(ports.lena, { memberId: member('jon@A'), stay, what: 'times', day: '2027-03-22', inAt: stay.inAt!, outAt: stay.outAt! + 25 * 60_000, pause: 30, reason: 'Jon stayed for the delivery' });
    expect((await lineOf('lena', 'jon@A')).standing).toBe('changed');
    // A file of what was on the screen a moment ago is not made.
    expect(await outcome(makeFile(ports.pat, MARCH, seen, NOW, false, written(seen)))).toBe('moved');
    const waiting = await loadPay(ports.pat, MARCH, NOW, false);
    expect(waiting.pay.waiting.map((one) => [one.memberId, one.sent, one.now])).toEqual([[member('jon@A'), 870, 895]]);
    expect(waiting.pay.minutes).toBe(seen.pay.minutes);
    const line = await lineOf('lena', 'jon@A');
    expect([line.before, line.worked, line.changes.length]).toEqual([870, 895, 1]);
    // Taken out altogether, for somebody who has left.
    const olga = await stayOf('lena', 'olga@A', '2027-03-24');
    await correct(ports.lena, { memberId: member('olga@A'), stay: olga, what: 'not-work', day: '2027-03-24', reason: 'Olga was on training' });
    expect((await approveAs('lena', 'jon@A', 'olga@A')).done.length).toBe(2);
  });

  it('a second file says what is new since the first, and takes its place', async () => {
    const read = await loadPay(ports.pat, MARCH, NOW, false);
    expect(read.pay.changes.map((one) => [one.memberId, one.change, one.before, one.minutes]).sort()).toEqual([[member('jon@A'), 'changed', 480, 505], [member('olga@A'), 'removed', 360, 0]].sort());
    const second = await makeFile(ports.pat, MARCH, read, NOW, false, written(read));
    const after = await loadPay(ports.pia, MARCH, NOW, true);
    const row = (await ports.pia.get('exports', second))!;
    expect([String(row['replaces_id']), Number(row['minutes']), after.pay.changes]).toEqual([first, read.pay.minutes, []]);
    const text = (await ports.pia.fetched(String(row['file'])))!;
    expect(text).toContain(';8:25;505;changed;8:00');
    expect(text).toContain(';0:00;0;removed;6:00');
    const onScreen = (await look('pia')).pieces.flatMap((one) => one.lines).reduce((all, one) => all + one.worked, 0);
    expect(read.pay.minutes).toBe(onScreen);
  });

  it('a file of a large month, with more lines than one save takes, keeps every line', async () => {
    const [stay] = await ports.pat.list('stints', [{ column: 'day', op: 'eq', value: '2027-03-23' }]);
    const line = { stint_id: Number(stay!['id']), version: 1, day: '2027-01-04', in_at: wall('2027-01-04 08:00'), out_at: wall('2027-01-04 12:00'), break_minutes: 0, minutes: 240 };
    const row = await ports.pat.createFile({ from_day: '2027-01-01', to_day: '2027-01-31', people: 1, minutes: 900 * 240, left_out: 0 }, Array.from({ length: 200 }, (_, n) => ({ ...line, version: n + 1 })));
    await addAll(ports.pat, Array.from({ length: 700 }, (_, n) => ({ export_id: Number(row['id']), ...line, version: n + 201 })));
    expect((await ports.pat.list('export_lines', [{ column: 'export_id', op: 'eq', value: Number(row['id']) }])).length).toBe(900);
    // Its bytes never came: for the next file it was never sent.
    const january = await loadPay(ports.pat, { from: '2027-01-01', to: '2027-01-31', placeId: null }, NOW, false);
    expect([january.pay.changes, january.pay.replaces, january.files.find((one) => one.id === String(row['id']))?.file]).toEqual([[], null, '']);
  });

  it('what is kept of old hours is what the weeks come to', async () => {
    const read = await loadOld(ports.pia, NOW);
    const all = (await ports.pia.list('sheets')).reduce((sum, row) => sum + Number(row['minutes']), 0);
    expect([read.years.map((one) => [one.year, one.minutes]), read.next, read.agreed]).toEqual([[['2027', all]], [], null]);
  });

  it('every row of hours says whose it is and from when it is kept, all of a week from the same day', async () => {
    const day = (value: unknown): string => String(value).slice(0, 10);
    const by = async (table: string) => new Map((await world.rows(table)).map((row) => [String(row['id']), row]));
    const [sheets, stints, versions, lines, corrections, taps] = await Promise.all(['sheets', 'stints', 'stint_versions', 'export_lines', 'corrections', 'taps'].map(by));
    for (const row of sheets!.values()) expect(day(row['kept_from'])).toBe(day(row['to_day']));
    for (const row of stints!.values()) expect(day(row['kept_from'])).toBe(day(sheets!.get(String(row['sheet_id']))!['to_day']));
    for (const row of [...versions!.values(), ...lines!.values()]) {
      const stay = stints!.get(String(row['stint_id']))!;
      expect([day(row['kept_from']), row['person_id']]).toEqual([day(stay['kept_from']), stay['person_id']]);
    }
    for (const row of corrections!.values()) expect([day(row['kept_from']), row['person_id'] === null]).toEqual([day(row['day']), false]);
    for (const row of taps!.values()) expect([day(row['kept_from']), row['person_id'] === null]).toEqual([day(row['said_on']), false]);
    expect([versions!.size, lines!.size, corrections!.size, taps!.size].every((size) => size > 0)).toBe(true);
  });

  it('the yes to old hours is a planner’s, with who and when, and nobody writes either by hand', async () => {
    const { settingsId } = await loadOld(ports.pia, NOW);
    for (const name of ['lena', 'pat', 'mia'] as const) expect(await outcome(agree(ports[name], settingsId!, 2)), name).toMatch(/FORBIDDEN/);
    expect(await outcome(agree(ports.pia, settingsId!, 1))).not.toBe('done');
    await agree(ports.pia, settingsId!, 2);
    const said = await loadOld(ports.pia, NOW);
    expect([said.inForce, said.agreed?.years, Math.abs(said.agreed!.at! - NOW) < 3_600_000]).toEqual([true, 2, true]);
    expect(String((await world.row('settings', settingsId!))['keep_agreed_by'])).toBe(crew.pia.id);
    // A name or a day that is typed is left aside.
    await outcome(ports.pia.update('settings', settingsId!, { keep_agreed_by: crew.lena.id, keep_agreed_at: '2020-01-01T00:00:00.000Z' }));
    expect([String((await world.row('settings', settingsId!))['keep_agreed_by']), (await loadOld(ports.pia, NOW)).agreed!.at]).toEqual([crew.pia.id, said.agreed!.at]);
    // Other years: the yes was not to those.
    await ports.pia.update('settings', settingsId!, { keep_years: 4 });
    expect((await loadOld(ports.pia, NOW)).inForce).toBe(false);
    await agree(ports.pia, settingsId!, null);
    expect((await loadOld(ports.pia, NOW)).agreed).toBeNull();
  });
});
