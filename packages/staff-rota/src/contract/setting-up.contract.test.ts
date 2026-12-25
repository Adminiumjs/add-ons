/**
 * From nothing to a rota, by the planner alone and with the code the pages
 * run; then who reads what of it, and somebody who leaves and comes back.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { itIs, unknownAway } from '../pages/setup/people/away.ts';
import { addPerson, addToPlace, close, here, isBack, keepDetail, keepEmail, keepFull, keepPayrollNo, leave, leavePlace, loadCrew, overdue, setJob, type Crew, type Person } from '../pages/setup/crew.ts';
import type { SetupPorts } from '../pages/setup/ports.ts';
import { checkedIn, checkValues, changedValues, presetValues } from '../pages/setup/settings/numbers.ts';
import { reach, savePlace, setContact, stepOf } from '../pages/setup/settings/place.ts';
import { addShift, publishWeek, type Draft } from '../pages/week/acts.ts';
import { loadSetUp, loadWeek, type Place } from '../pages/week/data.ts';
import { Refusal, type Ports } from '../pages/week/ports.ts';
import { spanOf } from '../pages/week/when.ts';
import { LEAD, PAYROLL, PLANNER, STAFF } from './crew.ts';
import { ENGINES, ok, openWorld, type Caller, type Row, type World } from './harness.ts';
import { portsOf, setupPortsOf } from './ports.ts';

const NOW = Date.parse('2027-05-02T09:00:00Z');
const TODAY = '2027-05-02';
const MONDAY = '2027-05-03';
const morning = (place: Place, day: string, memberId: string): Draft => ({ memberId, jobId: null, day, ...spanOf(place.zone, day, '08:00', '14:00'), breakMinutes: 0 });
const outcome = (act: Promise<unknown>): Promise<string> => act.then(() => 'done', (caught: unknown) => (caught instanceof Refusal ? caught.said.code : String(caught)));

describe.each(ENGINES)('setting up: %s', (engine) => {
  let world: World;
  let who: Record<'pia' | 'pat' | 'lena' | 'mia' | 'jon', Caller>;
  let ports: Record<keyof typeof who, SetupPorts>;
  let week: Ports;
  const crew = (): Promise<Crew> => loadCrew(ports.pia);
  const person = async (short: string): Promise<Person> => (await crew()).people.find((one) => one.short === short)!;

  beforeAll(async () => {
    world = await openWorld({ engine, file: 22, now: NOW });
    who = { pia: await world.hire(PLANNER), pat: await world.hire(PAYROLL), lena: await world.hire(STAFF, LEAD), mia: await world.hire(STAFF), jon: await world.hire(STAFF) };
    ports = Object.fromEntries(Object.entries(who).map(([name, caller]) => [name, setupPortsOf(world, caller)])) as typeof ports;
    week = portsOf(world, who.pia);
  });
  afterAll(async () => world?.close());

  it('the place first, and where somebody stopped is kept', async () => {
    let now = await crew();
    expect([stepOf(now), now.places, now.people]).toEqual(['place', [], []]);
    await savePlace(ports.pia, now, { name: ' Markt ', zone: 'Europe/Berlin', starts: 'mon', jobs: 'Counter, Kitchen, counter' });
    await reach(ports.pia, now, 'people');
    now = await crew();
    expect([stepOf(now), now.settings!['preset'], now.jobs.map((one) => one.name)]).toEqual(['people', 'de', ['Counter', 'Kitchen']]);
    expect(now.places).toMatchObject([{ name: 'Markt', zone: 'Europe/Berlin', starts: 'mon', contactId: null }]);
    // Once more, changed: no second place, no second job.
    await savePlace(ports.pia, now, { name: 'Market', zone: 'Europe/Berlin', starts: 'mon', jobs: 'counter,Kitchen' });
    await reach(ports.pia, await crew(), 'place');
    now = await crew();
    expect([stepOf(now), now.places.map((one) => one.name), now.jobs.length]).toEqual(['people', ['Market'], 2]);
  });

  it('the planner comes onto the list with their account, and others with everything in one save', async () => {
    const me = await ports.pia.me();
    expect(me.id).toBe(who.pia.id);
    expect((await ports.pia.accounts()).some((one) => one.id === who.mia.id)).toBe(true);
    expect((await ports.pia.namesOf([who.pia.id])).get(who.pia.id)).toBe(me.name);
    const { places, jobs } = await crew();
    const placeId = places[0]!.id;
    const pia = await addPerson(ports.pia, { full: 'Pia Planner', short: 'Pia P.', userId: me.id, jobIds: [], at: [{ placeId, agreed: null, lead: true }] });
    await setContact(ports.pia, placeId, String(pia['id']));
    await addPerson(ports.pia, { full: 'Lena Hartmann', short: 'Lena H.', email: 'lena@example.com', userId: who.lena.id, phone: '0170 1', jobIds: [jobs[0]!.id], at: [{ placeId, agreed: 2400, lead: true }] });
    await addPerson(ports.pia, { full: 'Mia Keller', short: 'Mia K.', email: 'mia@example.com', userId: who.mia.id, phone: '0170 2', staffNo: 12, under18Until: '2028-02-14', jobIds: jobs.map((one) => one.id), at: [{ placeId, agreed: 860 }] });
    await addPerson(ports.pia, { full: 'Jon Petersen', short: 'Jon P.', userId: who.jon.id, phone: '0170 3', jobIds: [], at: [{ placeId, agreed: 440 }] });
    await addPerson(ports.pia, { full: 'Olga Petrova', short: 'Olga P.', payrollNo: 'L-7', jobIds: [], at: [{ placeId, agreed: null }] });
    const now = await crew();
    expect(now.places[0]!.contactId).toBe(String(pia['id']));
    expect(now.people.length).toBe(5);
    expect(now.people.find((one) => one.short === 'Mia K.')).toMatchObject({ full: 'Mia Keller', email: 'mia@example.com', userId: who.mia.id, active: true, leftOn: null, at: [{ active: true, lead: false, staffNo: 12, agreed: 860, under18Until: '2028-02-14', phone: '0170 2' }] });
    expect((await person('Mia K.')).at[0]!.jobs.length).toBe(2);
    expect((await person('Olga P.')).at[0]!.payrollNo).toBe('L-7');
    // 7:20 a week is still 7:20 when it comes back.
    expect((await person('Jon P.')).at[0]!.agreed).toBe(440);
  });

  it('one that is refused leaves nothing behind, and an account belongs to one person', async () => {
    const { places } = await crew();
    const again = { full: 'Mia Two', short: 'Mia T.', userId: who.mia.id, jobIds: [], at: [{ placeId: places[0]!.id, agreed: null }] };
    expect(await outcome(addPerson(ports.pia, again))).not.toBe('done');
    expect(await outcome(addPerson(ports.pia, { ...again, userId: null, at: [{ placeId: '99999', agreed: null }] }))).not.toBe('done');
    expect((await crew()).people.length).toBe(5);
    expect((await world.rows('person_private')).length).toBe(5);
  });

  it('the numbers are looked at by somebody, and a change afterwards is told with both numbers', async () => {
    const settings = async (): Promise<Row> => (await world.rows('settings', who.pia))[0]!;
    const save = async (values: Parameters<SetupPorts['update']>[2]): Promise<void> => void (await ports.pia.update('settings', String((await settings())['id']), values));
    await save(presetValues('uk'));
    expect([(await settings())['preset'], Number((await settings())['break_1_minutes'])]).toEqual(['uk', 20]);
    await save(presetValues('de'));
    await save(checkValues((await settings()) as never, TODAY));
    expect(checkedIn((await settings()) as never)).toEqual({ on: TODAY, by: who.pia.id, since: [] });
    await save(changedValues((await settings()) as never, 'day_hours', 7.5));
    expect((await settings())['preset']).toBe('own');
    const since = checkedIn((await settings()) as never)!.since;
    expect(since.map((one) => [one.column, Number(one.then), Number(one.now)])).toEqual([['day_hours', 8, 7.5]]);
    // Another planner looks on the same day: it is they who did.
    const other = await world.hire(PLANNER);
    await setupPortsOf(world, other).update('settings', String((await settings())['id']), checkValues((await settings()) as never, TODAY));
    expect(checkedIn((await settings()) as never)).toEqual({ on: TODAY, by: other.id, since: [] });
    await reach(ports.pia, await crew(), 'done', { tablet: false });
    expect(stepOf(await crew())).toBe('done');
  });

  it('a second place: the jobs and the birthday come along, and each place has its own hours', async () => {
    await ports.pia.create('places', { name: 'Weststadt', time_zone: 'Europe/Berlin', week_starts: 'mon' });
    const west = (await crew()).places.find((one) => one.name === 'Weststadt')!;
    await addToPlace(ports.pia, await person('Mia K.'), { placeId: west.id, agreed: 360 });
    const mia = await person('Mia K.');
    expect(mia.at.map((one) => [one.agreed, one.under18Until, one.jobs.length])).toEqual([[860, '2028-02-14', 2], [360, '2028-02-14', 2]]);
    const at = mia.at.find((one) => one.placeId === west.id)!;
    await keepDetail(ports.pia, at, { phone: '0170 22' });
    await keepPayrollNo(ports.pia, at, '103');
    await keepFull(ports.pia, mia, 'Mia Keller');
    await keepEmail(ports.pia, mia, '');
    await setJob(ports.pia, mia, (await crew()).jobs[1]!.id, false);
    const after = await person('Mia K.');
    expect([after.email, after.at.map((one) => [one.phone, one.jobs.length])]).toEqual(['', [['0170 2', 1], ['0170 22', 1]]]);
  });

  /** What a caller finds in a table: nothing where it is closed to them. */
  const found = async (table: string, caller: Caller): Promise<Row[]> => {
    const reply = await caller.send<{ data?: Row[] }>('GET', `${world.at(table)}?limit=200`);
    return reply.status === 200 ? reply.body.data! : [];
  };
  it('a phone number is for planners, the lead of the place and the person, whatever other role they have', async () => {
    const phones = async (caller: Caller): Promise<unknown[]> => (await found('member_private', caller)).map((row) => row['phone'] ?? null).filter((phone) => phone !== null).sort();
    expect(await phones(who.pia)).toEqual(['0170 1', '0170 2', '0170 22', '0170 3']);
    expect(await phones(who.lena)).toEqual(['0170 1', '0170 2', '0170 3']);
    expect(await phones(who.mia)).toEqual(['0170 2', '0170 22']);
    expect(await phones(who.jon)).toEqual(['0170 3']);
    for (const roles of [[PAYROLL], [PAYROLL, STAFF], [PAYROLL, STAFF, LEAD], [STAFF]]) expect(await phones(await world.hire(...roles)), roles.join()).toEqual([]);
  });

  it('the pay office reads names and numbers, also together with another role, and no way to reach anybody', async () => {
    for (const caller of [who.pat, await world.hire(PAYROLL, STAFF, LEAD)]) {
      expect((await found('person_private', caller)).map((row) => row['full_name'])).toContain('Mia Keller');
      expect((await found('member_pay', caller)).some((row) => row['personnel_no'] === '103')).toBe(true);
      expect(await found('person_contact', caller)).toEqual([]);
    }
  });

  it('full names and e-mail of others are for planners', async () => {
    // A row for everybody, so that the list of messages can name whoever has no address. Mia took hers back.
    const contacts = await found('person_contact', who.pia);
    expect([contacts.length, contacts.filter((row) => (row['email'] ?? '') !== '').length]).toEqual([5, 1]);
    expect((await found('person_contact', who.lena)).map((row) => row['email'])).toEqual(['lena@example.com']);
    expect((await found('person_private', who.lena)).map((row) => row['full_name'])).toEqual(['Lena Hartmann']);
    for (const caller of [who.mia, who.jon]) expect((await found('person_private', caller)).length).toBe(1);
    for (const row of await world.rows('people', who.jon)) for (const column of ['user_id', 'left_on', 'source_row']) expect(row).not.toHaveProperty(column);
  });

  it('nobody but a planner sets anything up', async () => {
    const now = await crew();
    const [place, mia] = [now.places[0]!, await person('Mia K.')];
    for (const name of ['lena', 'mia', 'jon', 'pat'] as const) {
      const own = ports[name];
      const tried = {
        place: () => ports[name].create('places', { name: 'Mine', time_zone: 'Europe/Berlin' }),
        contact: () => setContact(own, place.id, mia.id),
        person: () => addPerson(own, { full: 'X Y', short: 'X Y.', jobIds: [], at: [{ placeId: place.id, agreed: null }] }),
        numbers: () => own.update('settings', String(now.settings!['id']), presetValues('uk')),
        lead: () => own.update('members', mia.at[0]!.id, { lead: true }),
        hours: () => own.update('member_private', mia.at[0]!.detailId!, { hours_week: 40 }),
        account: () => own.update('people', mia.id, { user_id: null }),
        job: () => own.create('member_jobs', { member_id: Number(mia.at[0]!.id), job_id: Number(now.jobs[1]!.id) }),
      };
      for (const [what, act] of Object.entries(tried)) expect(await outcome(act()), `${name}: ${what}`).not.toBe('done');
    }
    expect((await crew()).people.length).toBe(5);
    expect((await person('Mia K.')).at.map((one) => [one.lead, one.agreed])).toEqual([[false, 860], [false, 360]]);
  });

  it('the first week is made and published by the planner alone', async () => {
    const now = await crew();
    const [mia, jon] = [await person('Mia K.'), await person('Jon P.')];
    const place = now.places[0]!;
    const west = now.places[1]!;
    const at = (one: Person, placeId: string): string => one.at.find((line) => line.placeId === placeId)!.id;
    await addShift(week, place, MONDAY, null, morning(place, '2027-05-04', at(mia, place.id)));
    await addShift(week, place, MONDAY, null, morning(place, '2027-05-06', at(mia, place.id)));
    await addShift(week, place, MONDAY, null, morning(place, '2027-05-06', at(jon, place.id)));
    await addShift(week, west, MONDAY, null, morning(west, '2027-05-07', at(mia, west.id)));
    expect(await world.rows('shifts', who.jon)).toEqual([]);
    const setUp = await loadSetUp(week, { userId: who.pia.id, planner: true });
    for (const one of setUp.places) {
      const [seen] = (await loadWeek(week, setUp, [one], MONDAY)).weeks;
      await publishWeek(week, { place: one, week: seen!.week!, shifts: seen!.shifts, offer: true });
    }
    expect((await world.rows('shifts', who.jon)).filter((row) => String(row['place_id']) === place.id).length).toBe(3);
  });

  it('one place less: only the shifts there are open afterwards', async () => {
    const now = await crew();
    const west = now.places[1]!;
    const mia = await person('Mia K.');
    const at = mia.at.find((one) => one.placeId === west.id)!;
    expect(await leavePlace(ports.pia, week, now, mia, at, TODAY)).toBe(1);
    const shifts = await world.rows('shifts');
    expect(shifts.filter((row) => String(row['place_id']) === west.id).map((row) => row['member_id'])).toEqual([null]);
    expect(shifts.filter((row) => String(row['member_id']) === String((now.people.find((one) => one.short === 'Mia K.')!).at[0]!.id)).length).toBe(2);
    expect(here(await person('Mia K.')).length).toBe(1);
  });

  it('a last day to come opens the shifts after it and ends nothing yet; once it is over the account finds their own and nobody else’s', async () => {
    const now = await crew();
    const mia = await person('Mia K.');
    const { id } = here(mia)[0]!;
    expect(await leave(ports.pia, week, now, mia, '2027-05-04', TODAY)).toBe(1);
    expect((await world.rows('shifts')).filter((row) => String(row['member_id']) === id).map((row) => String(row['day']).slice(0, 10))).toEqual(['2027-05-04']);
    expect(await person('Mia K.')).toMatchObject({ active: true, leftOn: '2027-05-04', userId: who.mia.id });
    expect(overdue(await crew(), '2027-05-04')).toEqual([]);
    expect((await world.rows('members', who.mia)).length).toBeGreaterThan(0);
    const gone = overdue(await crew(), '2027-05-05');
    expect(gone.map((one) => one.short)).toEqual(['Mia K.']);
    await close(ports.pia, gone[0]!);
    expect(await person('Mia K.')).toMatchObject({ active: false, userId: who.mia.id });
    const own = mia.at.map((one) => one.id);
    for (const table of ['shifts', 'member_private']) expect((await world.rows(table, who.mia)).filter((row) => !own.includes(String(row['member_id']))), table).toEqual([]);
    expect((await world.rows('members', who.mia)).filter((row) => !own.includes(String(row['id'])))).toEqual([]);
    // The hours agreed and the shifts worked are the business's to keep.
    expect((await world.rows('shifts')).filter((row) => String(row['member_id']) === id).length).toBe(1);
  });

  it('and is back, where the planner says, with the same account', async () => {
    const mia = await person('Mia K.');
    await isBack(ports.pia, mia, [mia.at[0]!.placeId]);
    expect(await person('Mia K.')).toMatchObject({ active: true, leftOn: null, userId: who.mia.id });
    expect(here(await person('Mia K.')).length).toBe(1);
    expect((await world.rows('members', who.mia)).filter((row) => Boolean(row['active'])).length).toBe(1);
  });

  it('days away of somebody nobody was linked to find their person', async () => {
    const day = '2027-05-20';
    await world.make('away', { member_id: null, first_day: day, last_day: day, who: 'Jon Petersen', person_table: 'staff', person_row: '7', state: 'active' });
    const [unknown] = await unknownAway(ports.pia);
    expect(unknown).toMatchObject({ who: 'Jon Petersen', table: 'staff', row: '7' });
    const jon = await person('Jon P.');
    expect(await outcome(itIs(ports.lena, unknown!, jon))).not.toBe('done');
    await itIs(ports.pia, unknown!, jon);
    expect(await unknownAway(ports.pia)).toEqual([]);
    expect((await world.rows('away')).map((row) => String(row['member_id']))).toEqual([here(jon)[0]!.id]);
    expect((await world.rows('people')).find((row) => String(row['id']) === jon.id)).toMatchObject({ source_table: 'staff', source_row: '7' });
  });

  it('only whoever looks after Adminium reads how the server’s clock and its database stand', async () => {
    const kit = ok(await who.pia.send<{ connectionId: string }>('GET', '/api/v1/add-ons/staff-rota/kit'));
    expect(kit.connectionId).toBe(world.connection);
    expect((await who.pia.send('GET', '/api/v1/connections')).status).toBe(403);
    const { connections } = ok(await world.root.send<{ connections: Row[] }>('GET', '/api/v1/connections'));
    const own = connections.find((one) => one['id'] === kit.connectionId)!;
    expect(own['engine']).toBe(engine);
    expect(typeof own['serverTimezone']).toBe('string');
  });

  it('an Adminium without a shared tablet answers as the page expects', async () => {
    const reply = await who.pia.send('GET', '/api/v1/pin-devices?addOn=staff-rota&door=clock');
    expect([reply.status, reply.code]).toEqual([404, 'NOT_FOUND']);
  });
});
