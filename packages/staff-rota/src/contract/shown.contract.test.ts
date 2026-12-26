/**
 * WHAT A ROTA GIVES AWAY BESIDE THE SHIFTS, asked by each person signed in as
 * themselves: that a shift was another one before, that somebody has seen it,
 * what was called off, whom a lead gave a shift to by mistake, what is wrong
 * with a week, and where else a colleague works. Kai is the hard case: he
 * leads one place and only works at the other, and his roles add up.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { crewOf, LEAD, PAYROLL, PLANNER, STAFF, type At, type Crew } from './crew.ts';
import { ENGINES, ok, openWorld, until, type Caller, type Reply, type Row, type World } from './harness.ts';

const refused = (reply: Reply): void => {
  expect([400, 403, 404, 409, 422], JSON.stringify(reply.body).slice(0, 600)).toContain(reply.status);
};
const SHIFT = ['asked', 'break_minutes', 'day', 'ends_at', 'id', 'job_id', 'job_name', 'member_id', 'person_id', 'place_id', 'planned_minutes', 'starts_at', 'state', 'week_id', 'week_state'];

describe.each(ENGINES)('what a rota gives away: %s', (engine) => {
  let world: World;
  let crew: Crew;
  let week: Row;
  /** Mia's, changed twice; Mia's, called off; Jon's, given to Kai; open; never offered; Jon's, as it was. */
  const shifts: Record<'moved' | 'off' | 'passed' | 'open' | 'draft' | 'still', Row> = {} as never;
  const note = (shift: Row, at: At | null, more: Row): Row => ({ shift_id: shift['id'], ...(at === null ? {} : { member_id: crew.id(at) }), ...more });
  const changed = (more: Row = {}): Row => ({ for_whom: 'person', what: 'changed', change: 'changed', was_day: '2026-12-29', was_starts: '2026-12-29T13:00:00.000Z', was_ends: '2026-12-29T19:00:00.000Z', was_job: 'Bar', was_break: 0, ...more });

  beforeAll(async () => {
    world = await openWorld({ engine, file: 17, now: Date.parse('2026-12-21T08:00:00Z') });
    crew = await crewOf(world);
    week = ok(await world.save('weeks', { place_id: crew.places.A['id'], week_of: '2026-12-28' }, undefined, crew.lena)).data;
    const make = async (at: At | null, day: string): Promise<Row> => ok(await world.save('shifts', { week_id: week['id'], member_id: at === null ? null : crew.id(at), job_id: crew.jobs.bar['id'], day, starts_at: `${day}T13:00:00.000Z`, ends_at: `${day}T19:00:00.000Z`, state: 'draft' }, undefined, crew.lena)).data;
    for (const [name, at, day] of [['moved', 'mia@A', '2026-12-29'], ['off', 'mia@A', '2026-12-30'], ['passed', 'jon@A', '2026-12-31'], ['open', null, '2027-01-01'], ['draft', null, '2027-01-02'], ['still', 'jon@A', '2027-01-03']] as const) shifts[name] = await make(at, day);
    for (const name of ['moved', 'off', 'passed', 'open', 'still'] as const) ok(await world.change('shifts', shifts[name]['id'], { state: name === 'open' ? 'open' : 'assigned' }, crew.lena));
    expect(await world.rows('shifts', crew.jon), 'a week that is not out').toEqual([]);
    ok(await world.save('week_private', { week_id: week['id'], known: JSON.stringify([{ key: 'away|jon' }]) }, undefined, crew.lena));
    ok(await world.change('weeks', week['id'], { state: 'published' }, crew.lena));
    ok(await world.change('shifts', shifts.moved['id'], { starts_at: '2026-12-29T14:00:00.000Z' }, crew.lena));
    ok(await world.change('shifts', shifts.off['id'], { state: 'cancelled' }, crew.lena));
    ok(await world.change('shifts', shifts.passed['id'], { member_id: crew.id('kai@A') }, crew.lena));
  });
  afterAll(async () => world?.close());

  const read = async (caller: Caller): Promise<string[]> => (await world.rows('shifts', caller)).map((row) => Object.entries(shifts).find(([, one]) => String(one['id']) === String(row['id']))?.[0] ?? '?').sort();

  it('staff read the open and the given shifts of a week that is out, and their own that were called off', async () => {
    expect(await read(crew.jon)).toEqual(['moved', 'open', 'passed', 'still']);
    expect(await read(crew.mia)).toEqual(['moved', 'off', 'open', 'passed', 'still']);
    expect(await read(crew.kai)).toEqual(['moved', 'open', 'passed', 'still']);
    expect(await read(crew.lena)).toEqual(['draft', 'moved', 'off', 'open', 'passed', 'still']);
    expect(await read(crew.pia)).toEqual(['draft', 'moved', 'off', 'open', 'passed', 'still']);
    for (const name of ['draft', 'off'] as const) for (const caller of [crew.jon, crew.kai]) expect((await caller.send('GET', `${world.at('shifts')}/${String(shifts[name]['id'])}`)).status, name).toBe(404);
  });

  it('a changed shift reads like one that never changed', async () => {
    for (const caller of [crew.jon, crew.kai, crew.mia]) {
      const rows = await world.rows('shifts', caller);
      const of = (name: 'moved' | 'still'): Row => rows.find((row) => String(row['id']) === String(shifts[name]['id']))!;
      for (const name of ['moved', 'still'] as const) expect(Object.keys(of(name)).sort()).toEqual(SHIFT);
    }
    // Asked for by name, it is refused and not empty.
    for (const column of ['user_id', 'shown']) refused(await crew.jon.send('GET', `${world.at('shifts')}?limit=10&where=${encodeURIComponent(JSON.stringify({ column, op: 'not_null' }))}`));
  });

  it('its history holds no earlier time and no earlier person', async () => {
    for (const caller of [crew.jon, crew.kai]) {
      for (const name of ['moved', 'passed'] as const) {
        const reply = await caller.send<{ entries: { changes: unknown }[] }>('GET', `${world.at('shifts')}/${String(shifts[name]['id'])}/history`);
        const said = JSON.stringify(reply.body);
        expect(said).not.toContain('13:00:00');
        expect(said).not.toMatch(/"(member_id|person_id|user_id|starts_at|day|state)"/);
      }
    }
  });

  it('its history does not say that it was changed', async () => {
    const entries = async (name: 'moved' | 'still'): Promise<number> => ((await crew.jon.send<{ entries?: unknown[] }>('GET', `${world.at('shifts')}/${String(shifts[name]['id'])}/history`)).body.entries ?? []).length;
    expect(await entries('moved')).toBe(await entries('still'));
  });

  it('who makes the week reads what it was before, each at their own place', async () => {
    for (const caller of [crew.lena, crew.pia]) expect(JSON.stringify(ok(await caller.send('GET', `${world.at('shifts')}/${String(shifts.moved['id'])}/history`))), caller === crew.lena ? 'lena' : 'pia').toMatch(/13:00:00/);
    // Mia had it when it was changed, and Kai leads another place.
    for (const caller of [crew.mia, crew.kai]) expect(JSON.stringify((await caller.send('GET', `${world.at('shifts')}/${String(shifts.moved['id'])}/history`)).body)).not.toMatch(/13:00:00/);
  });

  it('what was changed, and whether it was seen, is read by its person, the lead and the planner', async () => {
    ok(await world.save('shift_notes', note(shifts.moved, 'mia@A', changed()), undefined, crew.lena));
    ok(await world.save('shift_notes', note(shifts.passed, 'jon@A', changed({ change: 'taken' })), undefined, crew.lena));
    ok(await world.save('shift_notes', note(shifts.passed, 'kai@A', changed({ change: 'given', was_day: null, was_starts: null, was_ends: null, was_job: null, was_break: null })), undefined, crew.lena));
    const seen = async (caller: Caller): Promise<string[]> => (await world.rows('shift_notes', caller)).map((row) => `${String(row['what'])} ${crew.whose([row])[0]!}`).sort();
    expect(await seen(crew.mia)).toEqual(['changed mia@A']);
    expect(await seen(crew.jon)).toEqual(['changed jon@A']);
    expect(await seen(crew.kai)).toEqual(['changed kai@A']);
    for (const caller of [crew.lena, crew.pia]) expect(await seen(caller)).toEqual(['changed jon@A', 'changed kai@A', 'changed mia@A']);
    ok(await world.save('shift_answers', note(shifts.moved, 'mia@A', { what: 'seen' }), undefined, crew.mia));
    // Also of a shift that is no longer theirs, and by somebody who leads another place.
    ok(await world.save('shift_answers', note(shifts.passed, 'jon@A', { what: 'seen' }), undefined, crew.jon));
    ok(await world.save('shift_answers', note(shifts.passed, 'kai@A', { what: 'seen' }), undefined, crew.kai));
    ok(await world.save('shift_answers', note(shifts.passed, 'kai@A', { what: 'note', text: 'I come ten minutes later' }), undefined, crew.kai));
    const said = async (caller: Caller): Promise<string[]> => crew.whose(await world.rows('shift_answers', caller));
    expect([await said(crew.mia), await said(crew.jon), await said(crew.kai)]).toEqual([['mia@A'], ['jon@A'], ['kai@A']]);
    for (const caller of [crew.lena, crew.pia]) expect(await said(caller)).toEqual(['jon@A', 'kai@A', 'mia@A']);
    for (const table of ['shift_notes', 'shift_answers']) refused(await crew.pat.send('GET', world.at(table)));
    const [mine] = await world.rows('shift_notes', crew.mia);
    expect([mine!['was_day'], mine!['was_job'], mine!['change']]).toEqual(['2026-12-29', 'Bar', 'changed']);
  });

  it('a change is told by who makes the week, and "seen" said by nobody for somebody else', async () => {
    // Kai leads another place: here he is staff, and his two roles together give him no word to a colleague.
    refused(await world.save('shift_notes', note(shifts.still, 'jon@A', changed()), undefined, crew.kai));
    refused(await world.save('shift_notes', note(shifts.still, 'jon@A', { for_whom: 'person', text: 'Come earlier' }), undefined, crew.kai));
    refused(await world.save('shift_notes', note(shifts.still, 'jon@A', changed()), undefined, crew.mia));
    refused(await world.save('shift_notes', note(shifts.still, 'mia@A', changed()), undefined, crew.mia));
    // Nor in nobody's name, where it would read like the lead's own.
    for (const caller of [crew.mia, crew.kai, crew.jon]) for (const forWhom of ['lead', 'person']) refused(await world.save('shift_notes', note(shifts.open, null, { for_whom: forWhom, text: 'From nobody' }), undefined, caller));
    for (const caller of [crew.mia, crew.kai, crew.lena, crew.pia]) for (const more of [{ what: 'seen' }, { what: 'note', text: 'In his name' }]) refused(await world.save('shift_answers', note(shifts.still, 'jon@A', more), undefined, caller));
    refused(await world.save('shift_answers', note(shifts.still, null, { what: 'note', text: 'From nobody' }), undefined, crew.mia));
    const [mine] = await world.rows('shift_answers', crew.mia);
    for (const caller of [crew.mia, crew.lena, crew.pia]) refused(await world.change('shift_answers', mine!['id'], { text: 'Something else' }, caller));
    refused(await world.save('shift_notes', note(shifts.still, 'jon@A', { for_whom: 'person', what: 'changed' }), undefined, crew.lena));
  });

  it('what a lead writes about somebody is not read by that person, who leads another place', async () => {
    const about = ok(await world.save('shift_notes', note(shifts.passed, 'kai@A', { for_whom: 'lead', text: 'Came late twice' }), undefined, crew.lena)).data;
    expect(JSON.stringify(await world.rows('shift_notes', crew.kai))).not.toContain('late twice');
    refused(await world.change('shift_notes', about['id'], { text: 'Never late' }, crew.kai));
    refused(await crew.kai.send('DELETE', `${world.at('shift_notes')}/${String(about['id'])}?confirm=true`));
  });

  it('what is kept beside a week is for the lead of the place and the planner', async () => {
    for (const caller of [crew.lena, crew.pia]) expect((await world.rows('week_private', caller)).length).toBe(1);
    expect(await world.rows('week_private', crew.kai)).toEqual([]);
    for (const caller of [crew.jon, crew.mia, crew.pat]) refused(await caller.send('GET', world.at('week_private')));
    const kept = (await world.rows('week_private', crew.lena))[0]!;
    refused(await world.change('week_private', kept['id'], { known: '[]' }, crew.kai));
    for (const caller of [crew.jon, crew.kai]) expect(Object.keys((await world.rows('weeks', caller)).find((row) => String(row['id']) === String(week['id']))!)).not.toContain('known');
  });

  it('a live listener at the place hears that something changed, and not what', async () => {
    const jon = await crew.jon.listen(`widget-data:${world.connection}:${world.idOf('shifts')}`);
    ok(await world.change('shifts', shifts.still['id'], { break_minutes: 15 }, crew.lena));
    await until(async () => (jon.frames.length > 0 ? true : undefined), 'a live frame', 15_000).catch(() => undefined);
    for (const frame of jon.frames) {
      const said = JSON.parse(frame) as { data?: { row?: unknown; pk?: unknown } };
      expect([said.data?.row ?? null, said.data?.pk ?? null], frame).toEqual([null, null]);
    }
    jon.stop();
  });

  it('an account linked later, or a shift passed on, is somebody else’s to read at once', async () => {
    ok(await world.change('shifts', shifts.draft['id'], { member_id: crew.id('olga@A'), state: 'assigned' }, crew.lena));
    ok(await world.change('shifts', shifts.draft['id'], { state: 'cancelled' }, crew.lena));
    ok(await world.save('shift_notes', note(shifts.draft, 'olga@A', changed({ change: 'cancelled' })), undefined, crew.lena));
    const olga = await world.hire(STAFF);
    ok(await world.change('people', crew.people.olga['id'], { user_id: olga.id }, crew.pia));
    expect(await read(olga)).toEqual(['draft', 'moved', 'open', 'passed', 'still']);
    expect((await world.rows('shift_notes', olga)).map((row) => row['change'])).toEqual(['cancelled']);
    expect(await read(crew.mia)).toEqual(['moved', 'off', 'open', 'passed', 'still']);
  });

  describe('already busy', () => {
    const line = (at: At, day: string, from: string, to: string): Row => {
      const beside = (by: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);
      return { member_id: crew.id(at), day, day_before: beside(-1), day_after: beside(1), starts_at: `${day}T${from}:00.000Z`, ends_at: `${day}T${to}:00.000Z` };
    };
    let relation = '';
    const ask = async (caller: Caller, place: 'A' | 'B', lines: Row[], door = '/dry-run'): Promise<Reply<{ postings?: { state: string; notes?: { line: number; note: string }[] }[] }>> => {
      if (relation === '') {
        const { model } = ok(await world.root.send<{ model: { relations: { id: string; from: { tableId: string }; to: { tableId: string } }[] } }>('GET', `/api/v1/connections/${world.connection}/schema`));
        relation = model.relations.find((one) => one.from.tableId === world.idOf('busy_lines') && one.to.tableId === world.idOf('busy_asks'))!.id;
      }
      return caller.send('POST', `${world.at('busy_asks')}${door}`, { values: { place_id: crew.places[place]['id'] }, children: { [relation]: lines.map((values) => ({ values })) } });
    };
    beforeAll(async () => {
      const there = ok(await world.save('weeks', { place_id: crew.places.B['id'], week_of: '2026-12-28' }, undefined, crew.kai)).data;
      ok(await world.save('shifts', { week_id: there['id'], member_id: crew.id('mia@B'), job_id: crew.jobs.till['id'], day: '2026-12-30', starts_at: '2026-12-30T10:07:00.000Z', ends_at: '2026-12-30T12:22:00.000Z' }, undefined, crew.kai));
    });

    it('a lead learns that somebody has a shift elsewhere then, and not where or from when to when', async () => {
      const reply = await ask(crew.lena, 'A', [line('mia@A', '2026-12-30', '12:00', '18:00'), line('mia@A', '2026-12-30', '12:22', '18:00'), line('jon@A', '2026-12-30', '12:00', '18:00'), line('mia@A', '2026-12-29', '14:00', '19:00')]);
      expect(ok(reply).postings, JSON.stringify(reply.body)).toEqual([{ ledger: 'days', state: 'ok', notes: [{ line: 0, note: 'to-check' }] }]);
      const said = JSON.stringify(reply.body);
      for (const hidden of ['10:07', '12:22:00.000Z","place', 'Harbour', 'Till', `"member_id":${String(crew.id('mia@B'))}`]) expect(said).not.toContain(hidden);
      expect((await world.rows('shifts', crew.lena)).every((row) => String(row['place_id']) === String(crew.places.A['id']))).toBe(true);
      expect(ok(await ask(crew.pia, 'A', [line('mia@A', '2026-12-30', '12:00', '18:00')])).postings?.[0]?.notes?.length).toBe(1);
    });

    it('nothing of it is kept: a save is refused', async () => {
      refused(await ask(crew.lena, 'A', [line('mia@A', '2026-12-30', '12:00', '18:00')], ''));
      for (const table of ['busy_asks', 'busy_lines']) expect(await world.rows(table)).toEqual([]);
    });

    it('nobody asks about people of a place they do not lead', async () => {
      const mia = line('mia@A', '2026-12-30', '12:00', '18:00');
      for (const caller of [crew.jon, crew.mia, crew.pat]) refused(await ask(caller, 'A', [mia]));
      refused(await ask(crew.kai, 'A', [mia]));
      refused(await ask(crew.kai, 'B', [mia]));
      refused(await ask(crew.lena, 'A', [line('mia@B', '2026-12-30', '12:00', '18:00')]));
    });
  });

  it('a lead reads the last day of somebody at their place, and no other personal detail', async () => {
    ok(await world.save('person_private', { person_id: crew.people.jon['id'], full_name: 'Jon Berger' }, undefined, crew.pia));
    ok(await world.change('people', crew.people.jon['id'], { left_on: '2027-02-28' }, crew.pia));
    const leaves = async (caller: Caller): Promise<unknown[]> => (await world.rows('members', caller)).filter((row) => row['left_on'] !== null).map((row) => [crew.whose([row], 'id')[0], row['left_on']]);
    expect(await leaves(crew.lena)).toEqual([['jon@A', '2027-02-28']]);
    expect(await leaves(crew.jon)).toEqual([['jon@A', '2027-02-28']]);
    for (const caller of [crew.kai, crew.mia]) expect(await leaves(caller)).toEqual([]);
    for (const caller of [crew.lena, crew.mia, crew.kai, crew.pat]) for (const row of await world.rows('people', caller)) expect(row).not.toHaveProperty('left_on');
  });

  it('payroll reads the hours of approved weeks, and of no other, also together with another role', async () => {
    for (const at of ['jon@A', 'mia@A'] as const) {
      const person = crew.members[at]['person_id'];
      const sheet = await world.make('sheets', { member_id: crew.id(at), person_id: person, from_day: '2026-12-14', to_day: '2026-12-20' });
      await world.make('stints', { member_id: crew.id(at), person_id: person, sheet_id: sheet['id'], began_on: '2026-12-14', day: '2026-12-14', in_at: '2026-12-14T08:00:00.000Z', out_at: '2026-12-14T16:00:00.000Z', minutes: 480, state: 'done', version: 1 });
      if (at === 'mia@A') ok(await world.change('sheets', sheet['id'], { state: 'approved' }, crew.lena));
    }
    const both = await world.hire(STAFF, PAYROLL);
    for (const caller of [crew.pat, both]) for (const table of ['sheets', 'stints']) expect(crew.whose(await world.rows(table, caller)), table).toEqual(['mia@A']);
    // The clock of everybody stands in the memberships: payroll has no way there, and staff only to their own.
    for (const table of ['members', 'stint_versions', 'corrections', 'taps']) refused(await crew.pat.send('GET', world.at(table)));
    for (const table of ['members', 'stint_versions', 'corrections', 'taps']) expect(await world.rows(table, both), table).toEqual([]);
    const [stint] = await world.rows('stints', crew.pat);
    const file = ok(await world.save('exports', { from_day: '2026-12-01', to_day: '2026-12-31' }, undefined, crew.pat)).data;
    const sent = ok(await world.save('export_lines', { export_id: file['id'], stint_id: stint!['id'], version: 1, day: '2026-12-14', in_at: stint!['in_at'], out_at: stint!['out_at'], minutes: 480 }, undefined, crew.pat)).data;
    expect(crew.whose([sent])).toEqual(['mia@A']);
  });

  it('staff learn how many ask for a shift and never who, whom to ask at their place, and how long hours are kept', async () => {
    const asked = async (caller: Caller): Promise<unknown> => (await world.rows('shifts', caller)).find((row) => String(row['id']) === String(shifts.open['id']))!['asked'];
    const ask = async (at: At, caller: Caller): Promise<Row> => ok(await world.save('requests', { kind: 'take', shift_id: shifts.open['id'], from_member: crew.id(at) }, undefined, caller)).data;
    const mia = await ask('mia@A', crew.mia);
    await ask('jon@A', crew.jon);
    for (const caller of [crew.jon, crew.kai, crew.lena, crew.pia]) expect(Number(await asked(caller))).toBe(2);
    // Kai works there and leads elsewhere: the number is all he gets.
    expect(await world.rows('requests', crew.kai)).toEqual([]);
    expect(crew.whose(await world.rows('requests', crew.jon), 'from_member')).toEqual(['jon@A']);
    expect(crew.whose(await world.rows('requests', crew.lena), 'from_member')).toEqual(['jon@A', 'mia@A']);
    ok(await world.change('requests', mia['id'], { state: 'withdrawn' }, crew.mia));
    expect(Number(await asked(crew.kai))).toBe(1);
    // A number somebody types is left aside.
    await world.change('shifts', shifts.open['id'], { asked: 7 }, crew.lena);
    expect(Number(await asked(crew.kai))).toBe(1);

    ok(await world.change('places', crew.places.A['id'], { contact_id: crew.people.lena['id'] }, crew.pia));
    for (const caller of [crew.lena, crew.jon]) refused(await world.change('places', crew.places.A['id'], { contact_id: crew.people.jon['id'] }, caller));
    const [place] = await world.rows('places', crew.jon);
    expect((await world.rows('people', crew.jon)).find((row) => String(row['id']) === String(place!['contact_id']))).toMatchObject({ short_name: 'Lena P.' });

    const [settings] = await world.rows('settings', crew.jon);
    expect(Object.keys(settings!).sort()).toEqual(['id', 'keep_years']);
    refused(await world.change('settings', settings!['id'], { keep_years: 9 }, crew.jon));
  });

  it('the planner’s role on top opens nothing about oneself that is for others to say', async () => {
    const all = await world.hire(STAFF, LEAD, PLANNER);
    refused(await world.save('shift_answers', note(shifts.still, 'jon@A', { what: 'seen' }), undefined, all));
  });
});
