/**
 * WHO REACHES WHICH ROWS, asked by each person signed in as themselves, on
 * each database. Hours and absences are the most private thing here: a row a
 * person may not read is not in a list, not found by its key, not in a
 * search, not in an export, not in another row's references and not in a live
 * update.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { TABLES } from '../manifest/index.ts';
import { crewOf, LEAD, STAFF, type At, type Crew } from './crew.ts';
import { ENGINES, ok, openWorld, until, type Caller, type Reply, type Row, type World } from './harness.ts';

const DAY = '2026-12-14';
const ALL: At[] = ['lena@A', 'mia@A', 'jon@A', 'olga@A', 'kai@A', 'kai@B', 'mia@B'];
const AT_A = ALL.filter((at) => at.endsWith('A')).sort();
const HUNG = ['taps', 'sheets', 'corrections', 'stints', 'stint_versions', 'availability', 'away', 'member_private', 'member_pay'] as const;

/** Not taken, whatever it was called; and never because of a fault. */
const refused = (reply: Reply): void => {
  expect([403, 404, 409, 422], JSON.stringify(reply.body).slice(0, 600)).toContain(reply.status);
};
const tap = (member: unknown, key: string, kind = 'in'): Row => ({ member_id: member, via: 'phone', kind, said_at: `${DAY}T07:58:00.000Z`, said_on: DAY, said_prev: '2026-12-13', client_key: key });

describe.each(ENGINES)('who reaches which rows: %s', (engine) => {
  let world: World;
  let crew: Crew;
  /** One row of each table for each membership, made by an administrator as history. */
  const rowOf: Record<string, Record<string, Row>> = {};
  beforeAll(async () => {
    world = await openWorld({ engine, file: 1, now: Date.parse('2026-12-21T08:00:00Z') });
    crew = await crewOf(world);
    for (const at of ALL) {
      const member = crew.id(at);
      const person = crew.members[at]['person_id'];
      const put = async (table: string, values: Row): Promise<Row> => ((rowOf[table] ??= {})[at] = await world.make(table, { member_id: member, ...values }));
      const sheet = await put('sheets', { person_id: person, from_day: DAY, to_day: '2026-12-20' });
      const stint = await put('stints', { person_id: person, sheet_id: sheet['id'], began_on: DAY, day: DAY, in_at: `${DAY}T08:00:00.000Z`, out_at: `${DAY}T16:00:00.000Z`, minutes: 480, state: 'done', version: 1 });
      await put('stint_versions', { stint_id: stint['id'], version: 1, state: 'done', day: DAY, in_at: `${DAY}T08:00:00.000Z`, out_at: `${DAY}T16:00:00.000Z`, minutes: 480, source: 'taps' });
      await put('taps', { ...tap(member, `seed-${at}`), via: 'tablet' });
      await put('corrections', { stint_id: stint['id'], day: DAY, in_at: `${DAY}T08:00:00.000Z`, out_at: `${DAY}T15:00:00.000Z`, reason: `${at} left early` });
      await put('availability', { kind: 'cannot', weekday: 'mon' });
      await put('away', { first_day: '2026-12-28', last_day: '2026-12-30', who: `${at} given` });
      await put('member_private', { phone: '0561 0000', under_18_until: '2027-05-01' });
      await put('member_pay', { personnel_no: '101' });
    }
  });
  afterAll(async () => world?.close());

  const mine: [string, () => Caller, string[]][] = [
    ['Jon', () => crew.jon, ['jon@A']],
    ['Mia', () => crew.mia, ['mia@A', 'mia@B']],
    ['Lena, who leads A', () => crew.lena, AT_A],
    ['Kai, who leads B and only works at A', () => crew.kai, ['kai@A', 'kai@B', 'mia@B']],
    ['the planner', () => crew.pia, [...ALL].sort()],
  ];

  describe.each(HUNG)('%s', (table) => {
    it.each(mine)('%s reads theirs and nobody else’s, in a list and by its key', async (_who, caller, theirs) => {
      expect(crew.whose(await world.rows(table, caller()))).toEqual(theirs);
      for (const at of ALL) {
        const reply = await caller().send('GET', `${world.at(table)}/${String(rowOf[table]![at]!['id'])}`);
        expect(reply.status, `${at}`).toBe(theirs.includes(at) ? 200 : 404);
      }
    });

    it('cannot be asked about by a filter, a sort or a count either', async () => {
      const other = crew.id('mia@A');
      const asked = ok(await crew.jon.send<{ data: Row[]; meta?: Row }>('GET', `${world.at(table)}?limit=200&count=exact&filter=${encodeURIComponent(JSON.stringify([{ column: 'member_id', op: 'eq', value: other }]))}`));
      expect(crew.whose(asked.data).filter((at) => at !== 'jon@A')).toEqual([]);
      expect(JSON.stringify(asked.meta ?? {})).not.toContain('"total":7');
    });

    it('shows a history and what points at a row only to who reads the row', async () => {
      for (const [at, caller, status] of [['mia@A', crew.jon, 404], ['jon@A', crew.jon, 200], ['mia@B', crew.lena, 404], ['mia@B', crew.kai, 200], ['lena@A', crew.kai, 404]] as const) {
        for (const part of ['history', 'references']) expect((await caller.send('GET', `${world.at(table)}/${String(rowOf[table]![at]!['id'])}/${part}`)).status, `${part} of ${at}`).toBe(status);
      }
    });

    it('is exported by nobody who may only read some of it', async () => {
      for (const caller of [crew.jon, crew.lena, crew.kai, crew.pat]) refused(await caller.send('POST', '/api/v1/exports', { connectionId: world.connection, source: { kind: 'table', table: world.idOf(table) }, format: 'csv' }));
    });

    it('is not in what the row beside it counts or points at', async () => {
      const place = crew.places.A['id'];
      const reply = await crew.jon.send('GET', `${world.at('places')}/${String(place)}/references`);
      expect(reply.status).toBe(200);
      const members = await crew.jon.send('GET', `${world.at('members')}/${String(crew.id('mia@A'))}/references`);
      expect(members.status).toBe(404);
    });
  });

  it('finds nobody else’s words in a search', async () => {
    const seen = async (caller: Caller, q: string): Promise<string> => JSON.stringify(ok(await caller.send('GET', `/api/v1/search?types=record&q=${encodeURIComponent(q)}`)));
    expect(await seen(crew.jon, 'left early')).not.toContain('mia@A');
    expect(await seen(crew.jon, 'given')).not.toContain('given');
    expect(await seen(crew.kai, 'left early')).not.toContain('jon@A');
  });

  it('tells a live listener of their own rows and nobody else’s', async () => {
    const channel = `widget-data:${world.connection}:${world.idOf('taps')}`;
    const jon = await crew.jon.listen(channel);
    const lena = await crew.lena.listen(channel);
    const kai = await crew.kai.listen(channel);
    ok(await world.save('taps', tap(crew.id('mia@A'), 'live-mia-a'), undefined, crew.mia));
    ok(await world.save('taps', tap(crew.id('jon@A'), 'live-jon'), undefined, crew.jon));
    await until(async () => ([jon, lena].every((one) => one.frames.length > 1) ? true : undefined), 'the live frames', 15_000);
    // That something changed, and nothing of the row: a screen reads its own rows again.
    for (const one of [jon, lena, kai]) {
      for (const frame of one.frames) {
        const said = JSON.parse(frame) as { data?: { row?: unknown; pk?: unknown } };
        expect([said.data?.row ?? null, said.data?.pk ?? null], frame).toEqual([null, null]);
      }
    }
    for (const one of [jon, lena, kai]) one.stop();
  });

  it('shows a colleague a name and a colour, and nothing that is behind the name', async () => {
    const seen = await world.rows('people', crew.jon);
    expect(seen.map((one) => one['short_name']).sort()).toEqual(['Jon B.', 'Kai W.', 'Lena P.', 'Mia K.', 'Olga S.']);
    for (const one of seen) for (const column of ['user_id', 'source_table', 'source_row']) expect(one[column] ?? null).toBeNull();
    // The memberships hold the clock: a colleague's is not there at all.
    expect(crew.whose(await world.rows('members', crew.jon), 'id')).toEqual(['jon@A']);
    expect(crew.whose(await world.rows('members', crew.lena), 'id')).toEqual(AT_A);
    // The name an absence was handed over with is for whoever links it, and for nobody else.
    for (const caller of [crew.jon, crew.lena]) expect(JSON.stringify(await world.rows('away', caller))).not.toContain('given');
  });

  it('keeps the personal details from the lead and shows people their own', async () => {
    await world.make('person_private', { person_id: crew.people.mia['id'], full_name: 'Mia Krause' });
    await world.make('person_contact', { person_id: crew.people.mia['id'], email: 'mia@early-shift.dev' });
    expect((await world.rows('person_contact', crew.mia)).length).toBe(1);
    for (const caller of [crew.jon, crew.kai]) expect(await world.rows('person_contact', caller)).toEqual([]);
    refused(await crew.pat.send('GET', world.at('person_contact')));
    expect((await world.rows('person_private', crew.mia)).map((one) => one['full_name'])).toEqual(['Mia Krause']);
    expect(await world.rows('person_private', crew.jon)).toEqual([]);
    refused(await crew.lena.send('GET', world.at('person_private')).then(async (reply) => (reply.status === 200 && (reply.body as { data: Row[] }).data.length === 0 ? { ...reply, status: 403 } : reply)));
    expect((await world.rows('person_private', crew.pat)).length).toBe(1);
  });

  it('shows payroll what was approved, and no absence, no tap and no request', async () => {
    for (const table of ['sheets', 'stints']) expect(await world.rows(table, crew.pat), table).toEqual([]);
    for (const table of ['taps', 'away', 'availability', 'requests', 'shift_notes', 'shifts', 'members', 'stint_versions', 'corrections']) refused(await crew.pat.send('GET', world.at(table)));
  });

  describe('what somebody may write', () => {
    const cases: [string, () => Caller, At, boolean][] = [
      ['Jon for himself', () => crew.jon, 'jon@A', true],
      ['Jon for Mia', () => crew.jon, 'mia@A', false],
      ['Jon for Olga, who has no account', () => crew.jon, 'olga@A', false],
      ['Mia for herself at B', () => crew.mia, 'mia@B', true],
      ['Lena, who leads A, for Mia at B', () => crew.lena, 'mia@B', false],
      ['Kai, who leads B, for Jon at A', () => crew.kai, 'jon@A', false],
    ];
    it.each(cases)('a tap: %s', async (name, caller, at, may) => {
      const reply = await world.save('taps', tap(crew.id(at), `case ${name}`), undefined, caller());
      if (may) expect(reply.status, JSON.stringify(reply.body)).toBe(201);
      else refused(reply);
    });

    it('a lead enters no tap for somebody else: they write a correction, which says who and why', async () => {
      refused(await world.save('taps', tap(crew.id('mia@A'), 'lena for mia'), undefined, crew.lena));
      ok(await world.save('corrections', { member_id: crew.id('mia@A'), day: DAY, in_at: `${DAY}T18:00:00.000Z`, out_at: `${DAY}T19:00:00.000Z`, reason: 'Forgot to clock in' }, undefined, crew.lena));
      refused(await world.save('corrections', { member_id: crew.id('mia@B'), day: DAY, in_at: `${DAY}T18:00:00.000Z`, out_at: `${DAY}T19:00:00.000Z`, reason: 'Forgot to clock in' }, undefined, crew.lena));
      refused(await world.save('corrections', { member_id: crew.id('mia@A'), day: DAY, in_at: `${DAY}T18:00:00.000Z`, out_at: `${DAY}T19:00:00.000Z`, reason: 'Not mine to ask' }, undefined, crew.jon));
    });

    it('nobody changes or removes a tap, their own neither', async () => {
      const own = rowOf['taps']!['jon@A']!['id'];
      for (const caller of [crew.jon, crew.lena, crew.pia]) {
        refused(await world.change('taps', own, { kind: 'out' }, caller));
        refused(await caller.send('DELETE', `${world.at('taps')}/${String(own)}`));
      }
    });

    it('nobody writes a stay, a version or a sheet by hand', async () => {
      const sheet = rowOf['sheets']!['jon@A']!;
      const stint = rowOf['stints']!['jon@A']!;
      for (const caller of [crew.jon, crew.lena, crew.pia]) {
        refused(await world.save('stints', { member_id: crew.id('jon@A'), person_id: crew.people.jon['id'], sheet_id: sheet['id'], began_on: DAY, day: DAY, minutes: 600 }, undefined, caller));
        refused(await world.change('stints', stint['id'], { minutes: 600 }, caller));
        refused(await world.save('stint_versions', { member_id: crew.id('jon@A'), stint_id: stint['id'], version: 9, state: 'done', day: DAY, source: 'taps' }, undefined, caller));
        refused(await world.save('sheets', { member_id: crew.id('jon@A'), person_id: crew.people.jon['id'], from_day: '2026-11-02', to_day: '2026-11-08' }, undefined, caller));
      }
      // What the door shows about somebody is the ledger's to write, not a planner's.
      refused(await world.change('members', crew.id('jon@A'), { clock_state: 'break' }, crew.pia));
    });
  });

  describe('nobody says yes to their own', () => {
    it('Lena, who leads and works there, approves Mia’s week and not her own', async () => {
      refused(await world.change('sheets', rowOf['sheets']!['lena@A']!['id'], { state: 'approved' }, crew.lena));
      refused(await world.change('sheets', rowOf['sheets']!['mia@B']!['id'], { state: 'approved' }, crew.lena));
      refused(await world.change('sheets', rowOf['sheets']!['jon@A']!['id'], { state: 'approved' }, crew.jon));
      refused(await world.change('sheets', rowOf['sheets']!['jon@A']!['id'], { state: 'approved' }, crew.kai));
      // A week with an open question cannot be approved; Lena answers it first.
      refused(await world.change('sheets', rowOf['sheets']!['mia@A']!['id'], { state: 'approved' }, crew.lena));
      for (const stint of (await world.rows('stints', crew.lena)).filter((one) => one['state'] === 'asks' && String(one['member_id']) === String(crew.id('mia@A')))) {
        const answer = ok(await world.save('corrections', { member_id: crew.id('mia@A'), stint_id: stint['id'], what: 'not-work', day: DAY, reason: 'Pressed by mistake' }, undefined, crew.lena)).data;
        ok(await world.change('corrections', answer['id'], { state: 'applied' }, crew.lena));
      }
      ok(await world.change('sheets', rowOf['sheets']!['mia@A']!['id'], { state: 'approved' }, crew.lena));
      expect(crew.whose(await world.rows('sheets', crew.pat))).toEqual(['mia@A']);
    });

    it('nor applies her own correction, nor moves one to herself first', async () => {
      refused(await world.change('corrections', rowOf['corrections']!['lena@A']!['id'], { state: 'applied' }, crew.lena));
      refused(await world.change('corrections', rowOf['corrections']!['jon@A']!['id'], { state: 'applied' }, crew.jon));
      refused(await world.change('corrections', rowOf['corrections']!['mia@B']!['id'], { state: 'applied' }, crew.lena));
      refused(await world.change('corrections', rowOf['corrections']!['jon@A']!['id'], { member_id: crew.id('lena@A') }, crew.lena));
      // A new one never starts as applied, whoever makes it.
      refused(await world.save('corrections', { member_id: crew.id('lena@A'), day: DAY, in_at: `${DAY}T18:00:00.000Z`, out_at: `${DAY}T19:00:00.000Z`, reason: 'I stayed longer', state: 'applied' }, undefined, crew.lena));
    });

    it('not with the planner’s role on top either', async () => {
      const both = await world.hire(STAFF, LEAD, 'Rota planner');
      const person = await world.make('people', { short_name: 'Uta P.', user_id: both.id });
      const member = await world.make('members', { place_id: crew.places.A['id'], person_id: person['id'], lead: true });
      const sheet = await world.make('sheets', { member_id: member['id'], person_id: person['id'], from_day: DAY, to_day: '2026-12-20' });
      const correction = await world.make('corrections', { member_id: member['id'], day: DAY, in_at: `${DAY}T18:00:00.000Z`, out_at: `${DAY}T19:00:00.000Z`, reason: 'I stayed longer' });
      refused(await world.change('sheets', sheet['id'], { state: 'approved' }, both));
      refused(await world.change('corrections', correction['id'], { state: 'applied' }, both));
      ok(await world.change('sheets', sheet['id'], { state: 'approved' }, crew.lena));
    });
  });

  describe('requests', () => {
    let shiftOfMia: Row;
    let shiftOfJon: Row;
    beforeAll(async () => {
      const week = ok(await world.save('weeks', { place_id: crew.places.A['id'], week_of: '2026-12-28' }, undefined, crew.lena)).data;
      const shift = async (at: At, day: string): Promise<Row> => ok(await world.save('shifts', { week_id: week['id'], member_id: crew.id(at), job_id: crew.jobs.bar['id'], day, starts_at: `${day}T13:00:00.000Z`, ends_at: `${day}T19:00:00.000Z`, state: 'assigned' }, undefined, crew.lena)).data;
      shiftOfMia = await shift('mia@A', '2026-12-29');
      shiftOfJon = await shift('jon@A', '2026-12-30');
      expect(await world.rows('shifts', crew.jon), 'a draft week is nobody’s to read').toEqual([]);
      expect(await world.rows('weeks', crew.jon)).toEqual([]);
      ok(await world.change('weeks', week['id'], { state: 'published' }, crew.lena));
    });

    it('everybody at the place sees the published week, and nobody elsewhere', async () => {
      expect((await world.rows('shifts', crew.jon)).length).toBe(2);
      expect((await world.rows('shifts', crew.mia)).length).toBe(2);
      refused(await world.change('shifts', shiftOfJon['id'], { member_id: null, state: 'open' }, crew.jon));
      refused(await world.save('shifts', { week_id: shiftOfJon['week_id'], member_id: crew.id('jon@A'), day: '2026-12-31', starts_at: '2026-12-31T13:00:00.000Z', ends_at: '2026-12-31T19:00:00.000Z' }, undefined, crew.jon));
    });

    it('a swap is asked by who gives, agreed by who takes, and approved by the lead', async () => {
      const swap = { kind: 'swap', shift_id: shiftOfMia['id'], other_shift_id: shiftOfJon['id'] };
      refused(await world.save('requests', { ...swap, from_member: crew.id('mia@A') }, undefined, crew.jon));
      refused(await world.save('requests', { ...swap, from_member: crew.id('mia@A') }, undefined, crew.pia));
      const asked = ok(await world.save('requests', { ...swap, from_member: crew.id('mia@A') }, undefined, crew.mia)).data;
      expect(String(asked['to_member'])).toBe(String(crew.id('jon@A')));
      refused(await world.change('requests', asked['id'], { state: 'agreed' }, crew.mia));
      refused(await world.change('requests', asked['id'], { state: 'agreed' }, crew.lena));
      refused(await world.change('requests', asked['id'], { state: 'approved' }, crew.lena));
      expect(await world.rows('requests', crew.kai)).toEqual([]);
      ok(await world.change('requests', asked['id'], { state: 'agreed' }, crew.jon));
      refused(await world.change('requests', asked['id'], { state: 'approved' }, crew.jon));
      refused(await world.change('requests', asked['id'], { state: 'approved' }, crew.kai));
      const holders = async (): Promise<string[]> => Promise.all([shiftOfMia, shiftOfJon].map(async (shift) => String((await world.row('shifts', shift['id']))['member_id'])));
      expect(await holders()).toEqual([String(crew.id('mia@A')), String(crew.id('jon@A'))]);
      ok(await world.change('requests', asked['id'], { state: 'approved' }, crew.lena));
      // Both shifts change hands with the yes, or there is no yes.
      expect(await holders()).toEqual([String(crew.id('jon@A')), String(crew.id('mia@A'))]);
      [shiftOfMia, shiftOfJon] = [shiftOfJon, shiftOfMia];
    });

    it('no yes to a swap when one of the two shifts is somebody else’s by now', async () => {
      const asked = ok(await world.save('requests', { kind: 'swap', shift_id: shiftOfMia['id'], other_shift_id: shiftOfJon['id'], from_member: crew.id('mia@A') }, undefined, crew.mia)).data;
      ok(await world.change('requests', asked['id'], { state: 'agreed' }, crew.jon));
      ok(await world.change('shifts', shiftOfJon['id'], { member_id: crew.id('olga@A') }, crew.lena));
      const reply = await world.change('requests', asked['id'], { state: 'approved' }, crew.lena);
      expect([reply.status, reply.code]).toEqual([409, 'EXCHANGE_STALE']);
      expect([(await world.row('requests', asked['id']))['state'], String((await world.row('shifts', shiftOfMia['id']))['member_id'])]).toEqual(['agreed', String(crew.id('mia@A'))]);
      ok(await world.change('shifts', shiftOfJon['id'], { member_id: crew.id('jon@A') }, crew.lena));
      ok(await world.change('requests', asked['id'], { state: 'withdrawn' }, crew.mia));
    });

    it('nobody gives a colleague’s shift away', async () => {
      const asked = ok(await world.save('requests', { kind: 'drop', shift_id: shiftOfJon['id'], from_member: crew.id('mia@A') }, undefined, crew.mia)).data;
      refused(await world.change('requests', asked['id'], { state: 'approved' }, crew.lena));
    });

    it('a lead who is one of the two leaves the last word to somebody else', async () => {
      const own = ok(await world.save('shifts', { week_id: shiftOfJon['week_id'], member_id: crew.id('lena@A'), day: '2026-12-31', starts_at: '2026-12-31T13:00:00.000Z', ends_at: '2026-12-31T19:00:00.000Z', state: 'assigned' }, undefined, crew.lena)).data;
      const asked = ok(await world.save('requests', { kind: 'drop', shift_id: own['id'], from_member: crew.id('lena@A') }, undefined, crew.lena)).data;
      refused(await world.change('requests', asked['id'], { state: 'approved' }, crew.lena));
      ok(await world.change('requests', asked['id'], { state: 'approved' }, crew.pia));
    });

    it('a note for the lead is read by the lead, one for the person by the person', async () => {
      ok(await world.save('shift_notes', { shift_id: shiftOfJon['id'], member_id: crew.id('jon@A'), for_whom: 'person', text: 'Bring the keys' }, undefined, crew.lena));
      ok(await world.save('shift_notes', { shift_id: shiftOfJon['id'], member_id: crew.id('jon@A'), for_whom: 'lead', text: 'Only since Monday' }, undefined, crew.lena));
      const texts = async (caller: Caller): Promise<unknown[]> => (await world.rows('shift_notes', caller)).map((note) => note['text']).sort();
      expect(await texts(crew.jon)).toEqual(['Bring the keys']);
      expect(await texts(crew.mia)).toEqual([]);
      expect(await texts(crew.lena)).toEqual(['Bring the keys', 'Only since Monday']);
      // Staff write none: what they say is an answer of their own.
      for (const caller of [crew.jon, crew.mia, crew.kai]) for (const about of [{}, { member_id: crew.id('jon@A') }]) refused(await world.save('shift_notes', { shift_id: shiftOfJon['id'], ...about, for_whom: 'lead', text: 'About Jon' }, undefined, caller));
      const open = ok(await world.save('shifts', { week_id: shiftOfJon['week_id'], day: '2027-01-02', starts_at: '2027-01-02T13:00:00.000Z', ends_at: '2027-01-02T19:00:00.000Z', state: 'open' }, undefined, crew.lena)).data;
      ok(await world.save('shift_notes', { shift_id: open['id'], for_whom: 'lead', text: 'Needs two' }, undefined, crew.lena));
    });
  });

  describe('a role of the business on every table', () => {
    let boss: Caller;
    beforeAll(async () => {
      const name = 'Runs the whole house';
      const role = ok(await world.root.send<{ id: string }>('POST', '/api/v1/roles', { name }));
      ok(await world.root.send('PUT', `/api/v1/roles/${role.id}/permissions`, { grants: ['read', 'create', 'update', 'delete', 'export'].map((action) => `table:*:*:${action}`) }));
      boss = await world.hire(name);
    });

    it('reads who works where and when, and nobody’s hours, absences or details', async () => {
      const named = TABLES.filter((one) => one['access'] === 'named').map((one) => String(one['ref']));
      expect(named).toEqual(expect.arrayContaining(['stints', 'sheets', 'corrections', 'away', 'person_private', 'member_pay']));
      for (const table of [...named, 'hour_receipts']) {
        expect((await boss.send('GET', world.at(table))).status, table).toBe(403);
        // Only so many files are asked for in a minute.
        if (!['stints', 'sheets', 'corrections', 'away', 'person_private', 'hour_receipts'].includes(table)) continue;
        expect((await boss.send('POST', '/api/v1/exports', { connectionId: world.connection, source: { kind: 'table', table: world.idOf(table) }, format: 'csv' })).status, table).toBe(403);
      }
      for (const table of ['members', 'shifts', 'weeks']) expect((await boss.send('GET', world.at(table))).status, table).toBe(200);
    });

    // A shared tablet may not write a table that only named roles read (`src/manifest/pending.ts`).
    it.fails('nor when anybody came and went', async () => {
      expect((await boss.send('GET', world.at('taps'))).status).toBe(403);
    });
  });

  it('takes the reach away with the next request when the lead or the membership ends', async () => {
    ok(await world.change('members', crew.id('lena@A'), { lead: false }, crew.pia));
    expect(crew.whose(await world.rows('sheets', crew.lena))).toEqual(['lena@A']);
    ok(await world.change('members', crew.id('lena@A'), { lead: true }, crew.pia));
    ok(await world.change('members', crew.id('kai@B'), { active: false }, crew.pia));
    expect(crew.whose(await world.rows('taps', crew.kai)).filter((at) => at === 'mia@B')).toEqual([]);
    ok(await world.change('members', crew.id('jon@A'), { active: false }, crew.pia));
    expect(await world.rows('shifts', crew.jon)).toEqual([]);
  });
});
