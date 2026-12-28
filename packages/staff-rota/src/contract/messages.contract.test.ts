/**
 * WHO IS TOLD WHAT, on a real Adminium with a post box behind it: every
 * mail as it arrived, and nothing in the box that belongs to somebody else.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { templates } from '../messages/templates.ts';
import { templateOf } from '../messages/outbox.ts';
import { addShift, changeShift, Meanwhile, offerShift, publishWeek, takeAway, type Draft } from '../pages/week/acts.ts';
import { loadSetUp, loadWeek, type PlaceWeek, type SetUp, type Shift } from '../pages/week/data.ts';
import type { Ports } from '../pages/week/ports.ts';
import { spanOf } from '../pages/week/when.ts';
import { crewOf, type Crew, type Name } from './crew.ts';
import { type Caller, ENGINES, ok, openWorld, type Row, until, type World } from './harness.ts';
import { portsOf } from './ports.ts';

const ZONE = 'Europe/Berlin';
/** Thursday, one in the afternoon. */
const NOW = Date.parse('2027-03-11T12:00:00Z');
const at = (day: string, clock: string): number => spanOf(ZONE, day, clock, '23:59').startsAt;
const WEEK = '2027-03-15';
/** Everybody the sheet at A has: five of the crew and twenty-five more. */
const MORE = 25;
const box = (name: string): string => `${name}@early-shift.dev`;

const subject = (kind: string, tag = 'en-US'): RegExp => {
  const { locales } = templates.find((one) => one['key'] === templateOf(kind)) as { locales: Record<string, { subject: string }> };
  return new RegExp(`^${locales[tag]!.subject.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\{[^}]*\}\}/g, '.+')}$`);
};

describe.each(ENGINES)('who is told what: %s', (engine) => {
  let world: World;
  let crew: Crew;
  let pia: Ports;
  let own: SetUp;
  let now = NOW;
  /** The server's clock runs on from where it was set. */
  let moved = Date.now();
  const there = (): number => now + Date.now() - moved;
  const others: { name: string; person: Row; member: Row }[] = [];
  const shifts = new Map<string, Shift>();
  const place = () => own.places.find((one) => one.name === 'Mill Lane')!;
  const look = async (): Promise<PlaceWeek> => (await loadWeek(pia, own, [place()], WEEK)).weeks.find((one) => one.weekOf === WEEK)!;
  const draft = (member: unknown, day: string, from = '08:00', to = '14:00', job: unknown = crew.jobs.bar['id']): Draft => ({ memberId: member === null ? null : String(member), jobId: String(job), day, ...spanOf(ZONE, day, from, to), breakMinutes: 0 });
  const add = async (member: unknown, day: string, from?: string, to?: string, job?: unknown): Promise<Shift> => (await addShift(pia, place(), WEEK, (await look())?.week ?? null, draft(member, day, from, to, job))).shift;
  const again = async (shift: Shift): Promise<Shift> => (await look()).shifts.find((one) => one.id === shift.id)!;

  let read = 0;
  /** An account's own address, which Adminium writes to: an invitation, and the two mails that are lists. */
  const toAccount = (address: string): boolean => /^([0-9a-f]{8}|contract)@/.test(address);
  /** What has come to anybody's box since the last time, once nothing that is due still waits and nothing more is being written. */
  const post = async (): Promise<{ to: string; subject: string; text: string }[]> => {
    let last = '';
    let since = Date.now();
    const settled = async (): Promise<true | undefined> => {
      const rows = await world.rows('messages');
      // `sent` says a mail was handed over; the box is where it has to be.
      const arrived = (await world.mails()).filter((mail) => !toAccount(mail.to[0]!)).length;
      const seen = JSON.stringify([arrived, rows.map((row) => [row['id'], row['status']])]);
      if (seen !== last) [last, since] = [seen, Date.now()];
      return Date.now() - since > 2500 && arrived >= rows.filter((row) => row['status'] === 'sent').length && !rows.some((row) => row['status'] === 'queued' && Date.parse(String(row['due'])) <= there()) ? true : undefined;
    };
    await until(settled, 'the mails that are due', 150_000).catch(async (error: unknown) => {
      throw new Error(`${String(error)}: ${JSON.stringify((await world.rows('messages')).filter((row) => row['status'] === 'queued'))}\n${world.log().slice(-1500)}`);
    });
    const mails = (await world.mails()).filter((mail) => !toAccount(mail.to[0]!));
    const fresh = mails.slice(read).map((mail) => {
      expect(mail.to, 'one person at a time').toHaveLength(1);
      return { to: mail.to[0]!.replace('@early-shift.dev', ''), subject: mail.subject, text: mail.text.replace(/\s+/g, ' ') };
    });
    read = mails.length;
    return fresh;
  };
  /** A list that went to accounts, by its subject. */
  const lists = async (kind: string): Promise<{ to: string[]; subject: string; text: string }[]> => (await world.mails()).filter((mail) => toAccount(mail.to[0]!) && subject(kind).test(mail.subject));
  const addressOf = async (caller: Caller): Promise<string> => ok(await caller.send<{ data: { user: { email: string } } }>('GET', '/api/v1/bootstrap')).data.user.email;
  const kinds = async (kind: string): Promise<Row[]> => (await world.rows('messages')).filter((row) => row['kind'] === kind);
  /** Adminium writes a message a moment after the save it is about: a busy server takes longer. */
  const written = async (kind: string): Promise<true> => until(async () => ((await kinds(kind)).length > 0 ? true : undefined), `a message of the kind ${kind}`);
  const move = async (moment: number): Promise<void> => {
    await world.clock(moment);
    [now, moved] = [moment, Date.now()];
  };
  const to = (mails: readonly { to: string }[]): string[] => mails.map((mail) => mail.to).sort();

  beforeAll(async () => {
    world = await openWorld({ engine, file: 23, now: NOW });
    moved = Date.now();
    crew = await crewOf(world);
    ok(await crew.pia.send('PATCH', `${world.at('settings')}/${String((await world.rows('settings'))[0]!['id'])}`, { values: { business_name: 'Mill & Harbour' } }));
    pia = portsOf(world, crew.pia);
    for (const [name, language] of [['lena', 'en-US'], ['mia', 'cs-CZ'], ['jon', 'de-DE'], ['kai', null], ['olga', 'fr-FR']] as const) {
      await pia.create('person_contact' as never, { person_id: crew.people[name]['id'] as number, email: box(name), ...(language === null ? {} : { language }) });
    }
    for (let i = 1; i <= MORE; i += 1) {
      const name = `crew${String(i)}`;
      const person = await pia.create('people' as never, { short_name: `Person ${String(i)}` });
      const member = await pia.create('members' as never, { place_id: crew.places.A['id'] as number, person_id: person['id'] as number });
      // The last one gave no address.
      await pia.create('person_contact' as never, { person_id: person['id'] as number, ...(i === MORE ? {} : { email: box(name) }) });
      others.push({ name, person, member });
    }
    for (const member of ['lena@A', 'mia@A', 'jon@A', 'olga@A'] as const) await pia.create('member_jobs' as never, { member_id: crew.id(member) as number, job_id: crew.jobs.bar['id'] as number });
    await pia.create('member_jobs' as never, { member_id: crew.id('kai@A') as number, job_id: crew.jobs.till['id'] as number });
    // At the harbour Mia is trained for the bar as well: another place, another list.
    await pia.create('member_jobs' as never, { member_id: crew.id('mia@B') as number, job_id: crew.jobs.bar['id'] as number });
    own = await loadSetUp(pia, { userId: crew.pia.id, planner: true });
  });
  afterAll(async () => world?.close());

  it('a week that is being made tells nobody', async () => {
    shifts.set('mia', await add(crew.id('mia@A'), '2027-03-16'));
    shifts.set('mia2', await add(crew.id('mia@A'), '2027-03-18'));
    shifts.set('mia3', await add(crew.id('mia@A'), '2027-03-20'));
    shifts.set('jon', await add(crew.id('jon@A'), '2027-03-17'));
    shifts.set('olga', await add(crew.id('olga@A'), '2027-03-19'));
    for (const other of others) shifts.set(other.name, await add(other.member['id'], '2027-03-17', '09:00', '15:00'));
    shifts.set('gap', await add(null, '2027-03-20', '10:00', '16:00'));
    expect(await world.rows('messages')).toEqual([]);
  });

  it('thirty people, one mail each, in their own language, and none of them reads about another', async () => {
    const data = await look();
    await publishWeek(pia, { place: place(), week: data.week!, shifts: data.shifts, offer: true });
    const mails = await post();
    // Not Lena and not Kai: they have no shift in it. Not whoever gave no address.
    expect(to(mails)).toEqual(['jon', 'mia', 'olga', ...others.slice(0, -1).map((one) => one.name)].sort());
    const of = (name: string) => mails.find((mail) => mail.to === name)!;
    expect(of('mia').subject).toMatch(subject('week', 'cs-CZ'));
    expect(of('jon').subject).toMatch(subject('week', 'de-DE'));
    expect(of('olga').subject).toMatch(subject('week', 'fr-FR'));
    expect(of('crew1').subject).toMatch(subject('week'));
    for (const mail of mails) {
      expect(mail.text).toContain('Mill Lane');
      expect(mail.text).toContain('Mill & Harbour');
      expect(mail.text, 'a colleague, a time, or a word that was not filled in').not.toMatch(/Mia|Jon|Olga|Lena|Kai|Person \d|\d:\d\d|\{\{|undefined|null/);
    }
    // Whoever signs in is sent to their screen, whoever does not to the paper.
    expect([/Meine Schichten/.test(of('jon').text), /sur papier/.test(of('olga').text), /Mes services/.test(of('olga').text)]).toEqual([true, true, false]);
  });

  it('whoever gave no address is named to whoever makes the week, and to nobody else', async () => {
    const [unsent, ...rest] = (await portsOf(world, crew.pia).list('messages' as never)).filter((row) => row['status'] === 'skipped');
    expect(rest).toEqual([]);
    expect(unsent).toMatchObject({ kind: 'week', to_address: null });
    expect(String(unsent!['person_id'])).toBe(String(others.at(-1)!.person['id']));
    for (const caller of [crew.mia, crew.lena, crew.pat]) expect((await caller.send('GET', world.at('messages'))).status).toBe(403);
  });

  it('published a second time, nobody hears of it again', async () => {
    const data = await look();
    await expect(publishWeek(pia, { place: place(), week: data.week!, shifts: data.shifts, offer: true })).rejects.toThrow(Meanwhile);
    await crew.pia.send('PATCH', `${world.at('weeks')}/${data.week!.id}`, { values: { state: 'published' } });
    await move(now + 2 * 60_000);
    expect(await post()).toEqual([]);
    expect(await kinds('week')).toHaveLength(MORE + 3);
  });

  it('three changes in an hour are one mail, to the one they are about', async () => {
    for (const name of ['mia', 'mia2', 'mia3']) {
      const seen = await again(shifts.get(name)!);
      expect((await changeShift(pia, (await look()).week!, seen, spanOf(ZONE, seen.day, '09:00', '15:00'))).told).toBe(true);
    }
    expect((await kinds('changed')).map((row) => [String(row['person_id']), row['status']])).toEqual([[String(crew.people.mia['id']), 'queued']]);
    await move(now + 61 * 60_000);
    const mails = await post();
    expect(to(mails)).toEqual(['mia']);
    expect(mails[0]!.subject).toMatch(subject('changed', 'cs-CZ'));
  });

  it('a shift given to somebody else tells the two of them', async () => {
    const seen = await again(shifts.get('mia3')!);
    await changeShift(pia, (await look()).week!, seen, { memberId: String(crew.id('jon@A')) });
    await move(now + 61 * 60_000);
    const mails = await post();
    expect(to(mails)).toEqual(['jon', 'mia']);
    // Neither learns who the other one is.
    for (const mail of mails) expect(mail.text).not.toMatch(/Mia|Jon|\d:\d\d/);
  });

  it('at night a change waits for the morning', async () => {
    await move(at('2027-03-11', '23:30'));
    await takeAway(pia, (await look()).week!, await again(shifts.get('olga')!));
    await move(at('2027-03-12', '03:00'));
    expect(await post()).toEqual([]);
    expect((await kinds('changed')).filter((row) => row['status'] === 'queued')).toHaveLength(1);
    await move(at('2027-03-12', '07:01'));
    expect(to(await post())).toEqual(['olga']);
  });

  it('but not a change to a shift of the next hours', async () => {
    await move(at('2027-03-15', '23:30'));
    const seen = await again(shifts.get('mia')!);
    await changeShift(pia, (await look()).week!, seen, spanOf(ZONE, seen.day, '06:00', '12:00'));
    await move(now + 3 * 60_000);
    const mails = await post();
    expect(to(mails)).toEqual(['mia']);
    expect(mails[0]!.subject).toMatch(subject('changed-soon', 'cs-CZ'));
    expect(await kinds('changed-soon')).toHaveLength(1);
    // Told to come tonight after all: that is a shift of the next hours as well, though it was next week's before.
    const later = await again(shifts.get('mia2')!);
    await changeShift(pia, (await look()).week!, later, { day: '2027-03-16', ...spanOf(ZONE, '2027-03-16', '16:00', '20:00') });
    await move(now + 3 * 60_000);
    expect((await post()).map((mail) => [mail.to, subject('changed-soon', 'cs-CZ').test(mail.subject)])).toEqual([['mia', true]]);
  });

  it('an open shift is offered to whoever is trained for it there and can answer, once an hour at most', async () => {
    await move(at('2027-03-16', '10:00'));
    // Jon would rather not hear of open shifts. He says so himself.
    const mine = (await portsOf(world, crew.jon).list('person_contact' as never))[0]!;
    ok(await crew.jon.send('PATCH', `${world.at('person_contact')}/${String(mine['id'])}`, { values: { mails: false } }));
    await add(null, '2027-03-19', '08:00', '12:00');
    await add(null, '2027-03-19', '12:00', '16:00');
    await move(now + 61 * 60_000);
    const mails = await post();
    // Olga is trained and has no account; Kai is trained for the till; Mia at the harbour is another list.
    expect(to(mails)).toEqual(['lena', 'mia']);
    expect(mails.find((mail) => mail.to === 'lena')!.text).toContain('Mill Lane');
    // For the till it is Kai alone, and in the language of this Adminium: he chose none.
    await add(null, '2027-03-20', '08:00', '12:00', crew.jobs.till['id']);
    await move(now + 61 * 60_000);
    expect((await post()).map((mail) => [mail.to, subject('open').test(mail.subject)])).toEqual([['kai', true]]);
  });

  it('nobody changes an address, or what somebody else wants', async () => {
    const [mine, ...rest] = await portsOf(world, crew.mia).list('person_contact' as never);
    expect(rest).toEqual([]);
    expect((await crew.mia.send('PATCH', `${world.at('person_contact')}/${String(mine!['id'])}`, { values: { email: box('nowhere') } })).status).toBeGreaterThanOrEqual(400);
    expect((await world.row('person_contact', mine!['id']))['email']).toBe(box('mia'));
    expect((await crew.jon.send('PATCH', `${world.at('person_contact')}/${String(mine!['id'])}`, { values: { mails: false } })).status).toBeGreaterThanOrEqual(400);
    expect((await world.row('person_contact', mine!['id']))['mails']).toSatisfy((one) => one === true || one === 1);
  });

  const ask = async (who: Caller, values: Row): Promise<Row> => ok(await world.save('requests', values, undefined, who)).data;
  const shiftOf = async (name: Name | 'open', job = 'Bar'): Promise<Shift> =>
    (await look()).shifts.filter((one) => one.jobName === job && one.day >= '2027-03-17' && (name === 'open' ? one.state === 'open' : one.state === 'assigned' && one.memberId === String(crew.id(`${name}@A` as never)))).sort((a, b) => a.startsAt - b.startsAt)[0]!;

  it('a request to take a shift goes to who leads there, and the answer to who asked', async () => {
    const open = await shiftOf('open');
    const asked = await ask(crew.mia, { kind: 'take', shift_id: Number(open.id), from_member: crew.id('mia@A') });
    await move(now + 11 * 60_000);
    expect((await post()).map((mail) => [mail.to, subject('decide').test(mail.subject), /Mia/.test(mail.text)])).toEqual([['lena', true, false]]);
    ok(await world.change('requests', asked['id'], { state: 'refused' }, crew.lena));
    await written('no');
    expect((await post()).map((mail) => [mail.to, subject('no', 'cs-CZ').test(mail.subject)])).toEqual([['mia', true]]);
  });

  it('a swap asks the other one alone, then the lead, then answers both', async () => {
    const mine = await add(crew.id('mia@A'), '2027-03-18', '08:00', '12:00');
    await move(now + 61 * 60_000);
    await post();
    const asked = await ask(crew.jon, { kind: 'swap', shift_id: Number((await shiftOf('jon')).id), other_shift_id: Number(mine.id), from_member: crew.id('jon@A') });
    await written('swap');
    const first = await post();
    expect(first.map((mail) => [mail.to, subject('swap', 'cs-CZ').test(mail.subject), /Jon/.test(mail.text)])).toEqual([['mia', true, false]]);
    ok(await world.change('requests', asked['id'], { state: 'agreed' }, crew.mia));
    await move(now + 11 * 60_000);
    expect(to(await post())).toEqual(['lena']);
    ok(await world.change('requests', asked['id'], { state: 'approved' }, crew.lena));
    await written('yes');
    // Jon switched such mails off: his screen has the answer. Mia is told.
    expect(to(await post())).toEqual(['mia']);
  });

  it('a clock-out that is missing asks the person, the next morning, and names only the day', async () => {
    await move(at('2027-03-17', '09:00'));
    const tap = (who: Caller, member: unknown, more: Row = {}) => ({ who, values: { member_id: member, kind: 'in', said_at: new Date(now).toISOString(), said_on: '2027-03-17', said_prev: '2027-03-16', via: 'phone', client_key: `phone-${String(member)}`, ...more } });
    for (const { who, values } of [tap(crew.jon, crew.id('jon@A')), tap(crew.mia, crew.id('mia@A'))]) ok(await world.save('taps', values, undefined, who));
    await move(at('2027-03-17', '14:00'));
    ok(await world.save('taps', { member_id: crew.id('mia@A'), kind: 'out', said_at: new Date(now).toISOString(), said_on: '2027-03-17', said_prev: '2027-03-16', via: 'phone', client_key: 'phone-out' }, undefined, crew.mia));
    await move(at('2027-03-18', '05:00'));
    await until(async () => ((await world.rows('stints')).some((row) => row['state'] === 'asks') ? true : undefined), 'the question', 150_000);
    expect(await post()).toEqual([]);
    await move(at('2027-03-18', '07:01'));
    // Jon wants no mails he can do without. This is not one of those.
    const mails = await post();
    expect(mails.map((mail) => [mail.to, subject('missing', 'de-DE').test(mail.subject)])).toEqual([['jon', true]]);
    expect(mails[0]!.text).not.toMatch(/\d:\d\d/);
  });

  it('at eight, whoever leads reads what waits at their place, and nobody else anything', async () => {
    await move(at('2027-03-18', '08:00'));
    // Adminium looks once a minute: where the clock jumped over the morning before, that morning's list came at its next look. Only this morning's counts.
    const readAt = (mail: { text: string }): string => /^Figures read on .*$/m.exec(mail.text)?.[0] ?? 'no line';
    const ofToday = async (): Promise<{ to: string[]; text: string }[]> => (await lists('clear-up')).filter((mail) => /March 18, 2027 at 8:/.test(readAt(mail)));
    const said = async (): Promise<string> => (await lists('clear-up')).map((mail) => `${mail.to[0]!}: ${readAt(mail)}`).join('\n');
    await until(async () => ((await ofToday()).length >= 3 ? true : undefined), 'the summary', 150_000).catch(async (error: unknown) => {
      throw new Error(`${String(error)}\n${await said()}\n${world.log().slice(-1500)}`);
    });
    // A second one to the same person would come right behind.
    await new Promise((done) => setTimeout(done, 2500));
    const found = await ofToday();
    // Whoever installed it sets up the rota as well. Kai leads the harbour, where nothing waits.
    expect(found.map((mail) => mail.to[0]).sort(), await said()).toEqual(['contract@early-shift.dev', await addressOf(crew.lena), await addressOf(crew.pia)].sort());
    // Adminium's own last line says when it looked; a time of somebody's work is in none.
    for (const mail of found) expect(mail.text.replace(/^Figures read on .*$/m, '')).not.toMatch(/Jon|Mia|\d:\d\d|\{\{/);
  });

  it('hours that were changed are told to the person, with nothing of what they are', async () => {
    const stint = (await world.rows('stints')).find((row) => row['state'] === 'asks')!;
    const asked = ok(await world.save('corrections', { member_id: crew.id('jon@A'), stint_id: stint['id'], what: 'times', day: '2027-03-17', in_at: new Date(at('2027-03-17', '09:00')).toISOString(), out_at: new Date(at('2027-03-17', '15:00')).toISOString(), break_minutes: 0, reason: 'Phone was empty' }, undefined, crew.jon)).data;
    ok(await world.change('corrections', asked['id'], { state: 'applied' }, crew.lena));
    await move(now + 61 * 60_000);
    const mails = await post();
    expect(mails.map((mail) => [mail.to, subject('hours', 'de-DE').test(mail.subject)])).toEqual([['jon', true]]);
    expect(mails[0]!.text).not.toMatch(/\d:\d\d|Phone was empty|Lena/);
  });

  it('and so is a no to other hours, with the day and without the reason', async () => {
    const stint = (await world.rows('stints')).find((row) => String(row['member_id']) === String(crew.id('mia@A')))!;
    const asked = ok(await world.save('corrections', { member_id: crew.id('mia@A'), stint_id: stint['id'], what: 'times', day: '2027-03-17', in_at: new Date(at('2027-03-17', '08:30')).toISOString(), out_at: new Date(at('2027-03-17', '14:00')).toISOString(), break_minutes: 0, reason: 'I was there before' }, undefined, crew.mia)).data;
    ok(await world.change('corrections', asked['id'], { state: 'refused', refused_why: 'The door was still shut' }, crew.lena));
    await move(now + 61 * 60_000);
    const mails = await post();
    expect(mails.map((mail) => [mail.to, subject('hours-no', 'cs-CZ').test(mail.subject)])).toEqual([['mia', true]]);
    expect(mails[0]!.text).not.toMatch(/\d:\d\d|before|shut|Lena/);
  });

  it('a pay file that is ready goes to payroll, without what is in it', async () => {
    const row = ok(await world.save('exports', { from_day: '2027-03-01', to_day: '2027-03-31' }, undefined, crew.pat)).data;
    const sent = ok(await crew.pat.send<{ ref?: string; data: { id: string } }>('POST', `/api/v1/files?${new URLSearchParams({ filename: 'march.csv', connectionId: world.connection, table: world.idOf('exports'), recordId: String(row['id']), column: 'file' }).toString()}`, Buffer.from('a;b\n1;2\n', 'utf8')));
    ok(await crew.pat.send('PATCH', `${world.at('exports')}/${String(row['id'])}`, { values: { file: sent.ref ?? sent.data.id } }));
    const found = await until(async () => ((await lists('pay-file')).length > 0 ? lists('pay-file') : undefined), 'the mail to payroll', 150_000);
    expect(found.map((mail) => mail.to[0]).sort()).toEqual([await addressOf(crew.pat)]);
    for (const mail of found) expect(mail.text).toMatch(/Mar|03/);
    expect(await post()).toEqual([]);
  });

  it('a gap that is opened after the week is out is offered like any other', async () => {
    const seen = await again(shifts.get('gap')!);
    if (seen.state === 'draft') await offerShift(pia, (await look()).week!, seen);
    // Opened again by taking somebody off it.
    const given = await add(crew.id('lena@A'), '2027-03-21', '08:00', '12:00');
    await move(now + 61 * 60_000);
    await post();
    await changeShift(pia, (await look()).week!, await again(given), { memberId: null });
    await move(now + 61 * 60_000);
    const mails = await post();
    expect(mails.filter((mail) => subject('open').test(mail.subject) || subject('open', 'cs-CZ').test(mail.subject)).map((mail) => mail.to).sort()).toEqual(['lena', 'mia']);
  });
});
