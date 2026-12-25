/**
 * The week, through the same code its screens run, as each role: the planner,
 * the lead of one place, the lead of another, and the staff who read it. No
 * test here signs in as an administrator to do what a planner does.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { candidatesFor, differencesIn, gapsIn, isKnown, warningsIn } from '../pages/week/check.ts';
import { addShift, changeShift, copyWeek, emptyWeek, Meanwhile, noteOf, passWarnings, publishWeek, saveNote, takeAway, type Draft } from '../pages/week/acts.ts';
import { loadSetUp, loadWeek, noteIn, type PlaceWeek, type SetUp, type Shift, type WeekData } from '../pages/week/data.ts';
import { busyThen } from '../pages/week/elsewhere.ts';
import { busyIn, Refusal, type Changed, type Ports } from '../pages/week/ports.ts';
import { clockAt, spanOf } from '../pages/week/when.ts';
import { crewOf, type Crew } from './crew.ts';
import { ENGINES, openWorld, type Caller, type Reply, type Row, type World } from './harness.ts';

/** Thursday evening. The clocks go forward in the night to Sunday 28 March. */
const NOW = Date.parse('2027-03-18T18:00:00Z');
const [THIS, NEXT, AFTER] = ['2027-03-15', '2027-03-22', '2027-03-29'];
const ZONE = 'Europe/Berlin';

/** The ports as the dashboard's data kit makes them, for somebody signed in over HTTP. */
function portsOf(world: World, caller: Caller): Ports {
  const read = <T>(reply: Reply<T>): T => {
    if (reply.status >= 200 && reply.status < 300) return reply.body;
    throw new Refusal({ code: reply.code ?? String(reply.status), message: JSON.stringify(reply.body).slice(0, 600), details: reply.details });
  };
  const OPS: Record<string, string> = { empty: 'is_null', notEmpty: 'not_null' };
  const linkOf = async (from: string, to: string): Promise<string> => {
    const { model } = read(await caller.send<{ model: { relations: { id: string; from: { tableId: string }; to: { tableId: string } }[] } }>('GET', `/api/v1/connections/${world.connection}/schema`));
    return model.relations.find((one) => one.from.tableId === world.idOf(from) && one.to.tableId === world.idOf(to))!.id;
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
    createWeek: async (values, shifts) => {
      const relation = await linkOf('shifts', 'weeks');
      return read(await caller.send<{ data: Row }>('POST', world.at('weeks'), { values, children: { [relation]: shifts.map((one) => ({ values: one })) } })).data as never;
    },
    update: async (table, key, values) => read(await caller.send<{ data: Row }>('PATCH', `${world.at(table)}/${key}`, { values })).data as never,
    changeEach: async (table, keys, values, from) => {
      const { results } = read(await caller.send<{ results: { ok: boolean; error?: { code: string; message?: string } }[] }>('POST', `${world.at(table)}/one-by-one`, { ids: keys, values, from }));
      return keys.map((key, i): Changed => {
        const result = results[i];
        return result?.ok === true ? { key, ok: true } : { key, ok: false, ...(result?.error === undefined || result.error.code === 'NOT_RUN' ? {} : { error: { code: result.error.code, message: result.error.message ?? '' } }) };
      });
    },
    remove: async (table, key) => void read(await caller.send('DELETE', `${world.at(table)}/${key}?confirm=true`)),
    busy: async (placeId, lines) => busyIn(read(await caller.send('POST', `${world.at('busy_asks')}/dry-run`, { values: { place_id: placeId }, children: { [await linkOf('busy_lines', 'busy_asks')]: lines.map((one) => ({ values: one })) } }))),
  };
}

const refused = async (act: Promise<unknown>): Promise<string> => act.then(() => 'done', (caught: unknown) => (caught instanceof Meanwhile ? `meanwhile ${caught.what}` : caught instanceof Refusal ? caught.said.code : String(caught)));

describe.each(ENGINES)('the week: %s', (engine) => {
  let world: World;
  let crew: Crew;
  let ports: Record<'pia' | 'lena' | 'kai' | 'mia' | 'jon', Ports>;
  let own: Record<'pia' | 'lena' | 'kai' | 'mia', SetUp>;
  const look = async (who: 'pia' | 'lena' | 'kai', day: string, place = 'A' as 'A' | 'B'): Promise<{ setUp: SetUp; data: WeekData; at: PlaceWeek; now: number }> => {
    const setUp = own[who];
    const data = await loadWeek(ports[who], setUp, setUp.places.filter((one) => one.id === String(crew.places[place]['id'])), day);
    return { setUp, data, at: data.weeks[0]!, now: NOW };
  };
  const member = (at: Parameters<Crew['id']>[0]): string => String(crew.id(at));
  const draft = (who: string | null, day: string, from: string, to: string, more: Partial<Draft> = {}): Draft => ({ memberId: who, jobId: String(crew.jobs.bar['id']), day, ...spanOf(ZONE, day, from, to), breakMinutes: 0, ...more });

  beforeAll(async () => {
    world = await openWorld({ engine, file: 16, now: NOW });
    crew = await crewOf(world);
    ports = { pia: portsOf(world, crew.pia), lena: portsOf(world, crew.lena), kai: portsOf(world, crew.kai), mia: portsOf(world, crew.mia), jon: portsOf(world, crew.jon) };
    own = {
      pia: await loadSetUp(ports.pia, { userId: crew.pia.id, planner: true }),
      lena: await loadSetUp(ports.lena, { userId: crew.lena.id, planner: false }),
      kai: await loadSetUp(ports.kai, { userId: crew.kai.id, planner: false }),
      mia: await loadSetUp(ports.mia, { userId: crew.mia.id, planner: false }),
    };
  });
  afterAll(async () => world?.close());

  it('a planner has every place, a lead the one they lead, staff none', () => {
    const names = (setUp: SetUp) => setUp.places.map((one) => one.name);
    expect([names(own.pia), names(own.lena), names(own.kai), names(own.mia)]).toEqual([['Harbour', 'Mill Lane'], ['Mill Lane'], ['Harbour'], []]);
    expect(own.lena.members.map((one) => one.name)).toEqual(['Jon B.', 'Kai W.', 'Lena P.', 'Mia K.', 'Olga S.']);
  });

  it('two people begin the same week at once: one week, both shifts', async () => {
    const [a, b] = await Promise.all([
      addShift(ports.pia, own.pia.places.find((one) => one.name === 'Mill Lane')!, THIS, null, draft(member('mia@A'), '2027-03-16', '10:00', '16:00')),
      addShift(ports.lena, own.lena.places[0]!, THIS, null, draft(member('jon@A'), '2027-03-16', '14:00', '20:00')),
    ]);
    expect(a.shift.weekId).toBe(b.shift.weekId);
    const { at } = await look('lena', '2027-03-18');
    expect(at.shifts.map((shift) => [shift.memberId, shift.state, shift.minutes])).toEqual([[member('mia@A'), 'draft', 360], [member('jon@A'), 'draft', 360]]);
    // A night, for the copy over the change of the clocks; one for somebody who will have left; and a gap.
    const place = own.lena.places[0]!;
    await addShift(ports.lena, place, THIS, at.week, draft(member('jon@A'), '2027-03-20', '22:00', '06:00', { breakMinutes: 30 }));
    await addShift(ports.lena, place, THIS, at.week, draft(member('olga@A'), '2027-03-17', '08:00', '14:00'));
    await addShift(ports.lena, place, THIS, at.week, draft(null, '2027-03-18', '08:00', '14:00'));
  });

  it('of a week that is not out staff read nothing', async () => {
    for (const name of ['mia', 'jon'] as const) for (const table of ['weeks', 'shifts', 'shift_notes']) expect(await ports[name].list(table), `${name} ${table}`).toEqual([]);
  });

  it('a copy keeps the times on the clock, and a leaver’s shift is open', async () => {
    await world.change('members', crew.id('olga@A'), { active: false }, crew.pia);
    own.lena = await loadSetUp(ports.lena, own.lena.reader);
    own.pia = await loadSetUp(ports.pia, own.pia.reader);
    const place = own.lena.places[0]!;
    const results = await Promise.allSettled([copyWeek(ports.pia, own.pia, place, THIS, NEXT, null), copyWeek(ports.lena, own.lena, place, THIS, NEXT, null)]);
    const won = results.filter((one) => one.status === 'fulfilled');
    expect(won.length, JSON.stringify(results.map((one) => (one.status === 'rejected' ? String(one.reason) : 'made')))).toBe(1);
    expect((won[0] as PromiseFulfilledResult<unknown>).value).toMatchObject({ shifts: { length: 5 }, left: ['Olga S.'] });
    expect((results.find((one) => one.status === 'rejected') as PromiseRejectedResult).reason).toBeInstanceOf(Meanwhile);
    const { at } = await look('lena', NEXT);
    expect(at.shifts.map((shift) => [shift.day, shift.memberId, clockAt(ZONE, shift.startsAt), clockAt(ZONE, shift.endsAt), shift.minutes])).toEqual([
      ['2027-03-23', member('mia@A'), '10:00', '16:00', 360],
      ['2027-03-23', member('jon@A'), '14:00', '20:00', 360],
      ['2027-03-24', null, '08:00', '14:00', 360],
      ['2027-03-25', null, '08:00', '14:00', 360],
      // Eight hours on the clock, seven in the night it goes forward.
      ['2027-03-27', member('jon@A'), '22:00', '06:00', 390],
    ]);
    expect(gapsIn(at).length).toBe(2);
  });

  it('a week with a shift in it is never copied over, and a copy can be taken back', async () => {
    const place = own.lena.places[0]!;
    const { at } = await look('lena', NEXT);
    expect(await refused(copyWeek(ports.lena, own.lena, place, THIS, NEXT, at.week))).toBe('meanwhile week');
    expect((await look('lena', NEXT)).at.shifts.length).toBe(5);
    const copied = await copyWeek(ports.lena, own.lena, place, NEXT, AFTER, null);
    // While somebody else has planned in it, it is not taken back.
    const theirs = await look('pia', AFTER);
    const gap = gapsIn(theirs.at)[0]!;
    await changeShift(ports.pia, theirs.at.week!, gap, { memberId: member('lena@A') });
    expect(await refused(emptyWeek(ports.lena, place, copied!))).toBe('meanwhile week');
    expect((await look('lena', AFTER)).at.shifts.length).toBe(5);
    await changeShift(ports.pia, theirs.at.week!, { ...gap, memberId: member('lena@A') }, { memberId: null });
    await emptyWeek(ports.lena, place, copied!);
    const empty = (await look('lena', AFTER)).at;
    expect([empty.shifts.length, empty.week?.state]).toEqual([0, 'draft']);
    // The empty week makes room for another copy.
    expect((await copyWeek(ports.pia, own.pia, place, NEXT, AFTER, empty.week))?.shifts.length).toBe(5);
    expect(await copyWeek(ports.pia, own.pia, own.pia.places.find((one) => one.name === 'Harbour')!, THIS, NEXT, null)).toBeNull();
  });

  it('whoever was slower is told, and nothing is written over', async () => {
    const [mine, theirs] = [await look('lena', NEXT), await look('pia', NEXT)];
    const [here, there] = [mine.at.shifts[0]!, theirs.at.shifts[0]!];
    await changeShift(ports.pia, theirs.at.week!, there, { memberId: member('lena@A') });
    expect(await refused(changeShift(ports.lena, mine.at.week!, here, { memberId: member('jon@A') }))).toBe('meanwhile shift');
    expect(await refused(takeAway(ports.lena, mine.at.week!, here))).toBe('meanwhile shift');
    const after = (await look('lena', NEXT)).at.shifts[0]!;
    expect(after.memberId).toBe(member('lena@A'));
    await changeShift(ports.lena, mine.at.week!, after, { memberId: member('mia@A') });
  });

  it('a lead changes nothing at a place they do not lead, and staff change nothing at all', async () => {
    const { at } = await look('lena', NEXT);
    const shift = at.shifts[0]!;
    const place = own.lena.places[0]!;
    for (const name of ['kai', 'mia'] as const) {
      expect(await refused(changeShift(ports[name], at.week!, shift, { memberId: null })), name).not.toBe('done');
      expect(await refused(ports[name].update('shifts', shift.id, { member_id: null })), name).not.toBe('done');
      expect(await refused(ports[name].remove('shifts', shift.id)), name).not.toBe('done');
      expect(await refused(passWarnings(ports[name], at.week!, ['mine'], crew[name].id, NOW)), name).not.toBe('done');
      expect(await refused(publishWeek(ports[name], { place, week: at.week!, shifts: at.shifts, offer: true })), name).not.toBe('done');
      expect(await refused(copyWeek(ports[name], own.lena, place, NEXT, '2027-04-05', null).then((copied) => (copied === null ? Promise.reject(new Error('nothing to copy')) : copied))), name).not.toBe('done');
    }
    expect((await look('lena', NEXT)).at.shifts[0]!.memberId).toBe(shift.memberId);
  });

  it('two places: the planner reads both shifts, the lead of one is told that the person is busy and no more', async () => {
    const harbour = own.pia.places.find((one) => one.name === 'Harbour')!;
    await addShift(ports.kai, harbour, NEXT, null, draft(member('mia@B'), '2027-03-23', '12:00', '18:00'));
    const rules = async (who: 'pia' | 'lena') => warningsIn(await look(who, NEXT)).map((one) => one.rule);
    expect(await rules('pia')).toContain('twice');
    expect(await rules('pia')).not.toContain('busy');
    // An answer holds a minute on one screen: this is another one.
    ports.lena = portsOf(world, crew.lena);
    const lena = await look('lena', NEXT);
    const [busy, ...more] = warningsIn(lena).filter((one) => ['twice', 'busy'].includes(one.rule));
    expect([busy, more.length]).toMatchObject([{ rule: 'busy', level: 'red', values: {} }, 0]);
    expect(lena.data.around.filter((shift) => shift.placeId !== lena.at.place.id)).toEqual([]);
    // Asked again a moment later the answer is still there; asked about another time it is another one.
    const ask = async (from: string, to: string): Promise<readonly boolean[]> => busyThen(ports.lena, lena.at.place.id, [{ memberId: member('mia@A'), day: '2027-03-23', ...spanOf(ZONE, '2027-03-23', from, to) }]);
    expect([await ask('17:00', '19:00'), await ask('18:00', '20:00'), await ask('17:00', '19:00')]).toEqual([[true], [false], [true]]);
    const group = (then: ReadonlySet<string>): string | undefined => candidatesFor(lena, { ...gapsIn(lena.at)[0]!, day: '2027-03-23', ...spanOf(ZONE, '2027-03-23', '17:00', '19:00') }, then).find((one) => one.member.name === 'Mia K.')?.group;
    expect([group(new Set()), group(new Set([member('mia@A')]))]).toEqual(['open', 'cannot']);
    const pia = await look('pia', NEXT);
    const gap = gapsIn(pia.at)[0]!;
    const groups = Object.fromEntries(candidatesFor(pia, { ...gap, ...spanOf(ZONE, '2027-03-23', '16:30', '19:00'), day: '2027-03-23' }).map((one) => [one.member.name, one.group]));
    expect(groups).toMatchObject({ 'Mia K.': 'cannot', 'Jon B.': 'cannot', 'Lena P.': 'open', 'Kai W.': 'open' });
  });

  it('away is a warning without a reason, and "I know" is kept with who said it', async () => {
    await world.save('away', { member_id: crew.id('jon@A'), first_day: '2027-03-23', last_day: '2027-03-24' }, undefined, crew.pia);
    const { at, ...rest } = await look('lena', NEXT);
    const away = warningsIn({ at, ...rest }).find((one) => one.rule === 'away')!;
    expect(away.values).toEqual({ shifts: 1 });
    const read = await ports.lena.list('away');
    expect(read.length).toBe(1);
    for (const hidden of ['who', 'person_row', 'person_table', 'receipt_id']) expect(read[0], hidden).not.toHaveProperty(hidden);
    const late = warningsIn({ at, ...rest }).find((one) => one.rule === 'late');
    expect(late).toBeUndefined();
    await passWarnings(ports.lena, at.week!, [away.key], crew.lena.id, NOW);
    await passWarnings(ports.pia, at.week!, ['another'], crew.pia.id, NOW);
    const now = (await look('lena', NEXT)).at;
    expect(now.week!.known.map((one) => [one.key, one.by])).toEqual([[away.key, crew.lena.id], ['another', crew.pia.id]]);
    expect(isKnown(now, away)).toBe(true);
  });

  it('a note for leads is never read by staff, and one for the person by nobody else', async () => {
    const { at } = await look('lena', NEXT);
    const shift = at.shifts.find((one) => one.memberId === member('mia@A'))!;
    await saveNote(ports.lena, shift, 'lead', 'The till is being repaired.', undefined);
    await saveNote(ports.lena, shift, 'person', 'The cake is collected at 15:00.', undefined);
    const { data } = await look('lena', NEXT);
    expect([noteOf(data.notes, shift, 'lead')?.text, noteOf(data.notes, shift, 'person')?.text]).toEqual(['The till is being repaired.', 'The cake is collected at 15:00.']);
    expect((await ports.mia.list('shift_notes')).map((one) => one['text'])).toEqual(['The cake is collected at 15:00.']);
    expect(await ports.jon.list('shift_notes')).toEqual([]);
    await saveNote(ports.lena, shift, 'lead', '', noteOf(data.notes, shift, 'lead'));
    expect(noteOf((await look('lena', NEXT)).data.notes, shift, 'lead')).toBeUndefined();
  });

  it('what was looked at goes out, or nothing does', async () => {
    const seen = await look('lena', NEXT);
    const place = own.lena.places[0]!;
    const shift = seen.at.shifts.find((one) => one.day === '2027-03-25')!;
    await changeShift(ports.pia, seen.at.week!, shift, { memberId: member('kai@A') });
    expect(await refused(publishWeek(ports.lena, { place, week: seen.at.week!, shifts: seen.at.shifts, offer: true }))).toBe('meanwhile week');
    // The line goes dead after the shifts and before the week: staff still see nothing.
    const cut: Ports = { ...ports.lena, changeEach: (table, ...rest) => (table === 'weeks' ? Promise.reject(new Refusal({ code: 'CLIENT_ERROR', message: 'gone' })) : ports.lena.changeEach(table, ...rest)) };
    const again = await look('lena', NEXT);
    expect(await refused(publishWeek(cut, { place, week: again.at.week!, shifts: again.at.shifts, offer: true }))).toBe('CLIENT_ERROR');
    expect((await ports.mia.list('shifts')).length).toBe(0);
  });

  it('two publish at once: the week goes out once', async () => {
    const [mine, theirs] = [await look('lena', NEXT), await look('pia', NEXT)];
    const place = own.lena.places[0]!;
    const results = await Promise.allSettled([publishWeek(ports.lena, { place, week: mine.at.week!, shifts: mine.at.shifts, offer: true }), publishWeek(ports.pia, { place, week: theirs.at.week!, shifts: theirs.at.shifts, offer: true })]);
    expect(results.filter((one) => one.status === 'fulfilled').length, JSON.stringify(results.map((one) => (one.status === 'rejected' ? String(one.reason) : 'out')))).toBe(1);
    expect((results.find((one) => one.status === 'rejected') as PromiseRejectedResult).reason).toMatchObject({ name: 'Meanwhile' });
    const { at } = await look('lena', NEXT);
    expect([at.week!.state, at.shifts.map((shift) => shift.state)]).toEqual(['published', ['assigned', 'assigned', 'open', 'assigned', 'assigned']]);
    expect([crew.lena.id, crew.pia.id]).toContain(at.week!.publishedBy);
    expect(at.week!.known.length).toBe(2);
    // Everybody at the place reads it now, with names and without what was known.
    const read = await ports.jon.list('weeks');
    expect(read.map((one) => Object.keys(one).sort())).toEqual([['id', 'place_id', 'published_at', 'state', 'week_of']]);
    expect((await ports.jon.list('shifts')).length).toBe(5);
    expect(await refused(ports.jon.list('week_private'))).toBe('TABLE_FORBIDDEN');
  });

  it('a change after that reaches the person it is about, and tells no colleague', async () => {
    const before = await look('lena', NEXT);
    expect(differencesIn(before.setUp, before.data, before.at)).toEqual([]);
    const theirs = before.at.shifts.find((one) => one.memberId === member('mia@A'))!;
    await changeShift(ports.lena, before.at.week!, theirs, spanOf(ZONE, '2027-03-23', '11:00', '16:00'));
    const jons = before.at.shifts.find((one) => one.day === '2027-03-27')!;
    await changeShift(ports.lena, before.at.week!, jons, { memberId: member('kai@A') });
    const jonsRows = await ports.jon.list('shifts');
    const changes = async (ports_: Ports) => (await ports_.list('shift_notes')).map(noteIn).filter((one) => one.what === 'changed').map((one) => [one.change, one.was === null ? null : `${one.was.day} ${clockAt(ZONE, one.was.startsAt)}-${clockAt(ZONE, one.was.endsAt)} ${String(one.was.jobName)}`]);
    expect(await changes(ports.mia)).toEqual([['changed', '2027-03-23 10:00-16:00 Bar']]);
    expect(await changes(ports.jon)).toEqual([['taken', '2027-03-27 22:00-06:00 Bar']]);
    expect(await changes(ports.kai)).toEqual([['given', null]]);
    // What a colleague reads of a changed shift says no more than of one that never changed.
    const [colleague, other] = [theirs.id, before.at.shifts.at(-2)!.id].map((id) => Object.keys(jonsRows.find((one) => String(one['id']) === id)!));
    expect(colleague).toEqual(other);
    const after = await look('lena', NEXT);
    const listed = () => differencesIn(after.setUp, after.data, after.at).map((one) => [one.memberId, one.before !== null, one.after !== null, one.seen]);
    expect(listed()).toEqual([[member('mia@A'), true, true, false], [member('jon@A'), true, false, false], [member('kai@A'), false, true, false]]);
    await ports.mia.create('shift_answers', { shift_id: Number(theirs.id), member_id: Number(member('mia@A')), what: 'seen' });
    const seen = await look('lena', NEXT);
    expect(differencesIn(seen.setUp, seen.data, seen.at)[0]).toMatchObject({ memberId: member('mia@A'), seen: true });
    // Of a shift that is somebody else's now, its former person says it too.
    await ports.jon.create('shift_answers', { shift_id: Number(jons.id), member_id: Number(member('jon@A')), what: 'seen' });
    const both = await look('lena', NEXT);
    expect(differencesIn(both.setUp, both.data, both.at).map((one) => one.seen)).toEqual([true, true, false]);
  });

  it('called off stays in the week and can be passed on no more; the person is told', async () => {
    const { at } = await look('lena', NEXT);
    const shift = at.shifts.find((one) => one.memberId === member('mia@A'))!;
    expect(await takeAway(ports.lena, at.week!, shift)).toEqual({ told: true });
    const after = (await look('lena', NEXT)).at.shifts.find((one) => one.id === shift.id)!;
    expect([after.state, after.memberId]).toEqual(['cancelled', member('mia@A')]);
    expect((await ports.mia.list('shift_notes')).map(noteIn).filter((one) => one.change === 'cancelled').map((one) => clockAt(ZONE, one.was!.startsAt))).toEqual(['11:00']);
    expect((await ports.jon.list('shifts')).some((one) => String(one['id']) === shift.id)).toBe(false);
    expect((await ports.mia.list('shifts')).some((one) => String(one['id']) === shift.id)).toBe(true);
    expect(await refused(ports.lena.remove('shifts', shift.id))).not.toBe('done');
  });

  it('a new shift in a week that is out is given at once, and one nobody has is open', async () => {
    const { at } = await look('lena', NEXT);
    const place = own.lena.places[0]!;
    const given = await addShift(ports.lena, place, NEXT, at.week, draft(member('jon@A'), '2027-03-26', '08:00', '12:00'));
    const open = await addShift(ports.lena, place, NEXT, at.week, draft(null, '2027-03-26', '12:00', '16:00'));
    expect([given.shift.state, given.told, open.shift.state]).toEqual(['assigned', true, 'open']);
    const opened = await changeShift(ports.lena, at.week!, given.shift, { memberId: null });
    expect([opened.shift.state, opened.shift.memberId]).toEqual(['open', null]);
    // Late: three full days are not between Thursday evening's note and Friday a week later, four are.
    const rules = warningsIn(await look('lena', NEXT)).filter((one) => one.rule === 'late');
    expect(rules).toEqual([]);
  });

  it('a screen that still shows a draft of a week that is out changes nothing', async () => {
    const { at } = await look('lena', NEXT);
    const stale = { ...at.week!, state: 'draft' as const };
    const shift = at.shifts.find((one) => one.state === 'assigned') as Shift;
    expect(await refused(changeShift(ports.lena, stale, { ...shift, state: 'draft' }, { memberId: null }))).toBe('meanwhile published');
    expect(await refused(addShift(ports.lena, own.lena.places[0]!, NEXT, stale, draft(null, '2027-03-26', '08:00', '12:00')))).toBe('meanwhile published');
  });
});
