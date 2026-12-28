/**
 * WHO IS TOLD WHAT, AND WHO IS NOT: somebody who has left, who gave a shift
 * away, who wants no offers, who asked themselves; and that nobody is told of
 * something that is settled by the time the mail goes.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { templates } from '../messages/templates.ts';
import { templateOf } from '../messages/outbox.ts';
import { correct } from '../pages/hours/acts.ts';
import { loadHours, loadSetUp as loadHoursSetUp } from '../pages/hours/data.ts';
import { questionsIn } from '../pages/hours/questions.ts';
import { forget, leave, loadCrew } from '../pages/setup/crew.ts';
import { addShift, changeShift, publishWeek, type Draft } from '../pages/week/acts.ts';
import { loadSetUp, loadWeek, type PlaceWeek, type SetUp, type Shift } from '../pages/week/data.ts';
import type { Ports } from '../pages/week/ports.ts';
import { spanOf } from '../pages/week/when.ts';
import { wanted } from '../shared/mails.ts';
import { crewOf, type Crew } from './crew.ts';
import { ENGINES, ok, openWorld, until, type World } from './harness.ts';
import { portsOf, setupPortsOf } from './ports.ts';

const ZONE = 'Europe/Berlin';
/** Thursday, one in the afternoon. */
const NOW = Date.parse('2027-03-11T12:00:00Z');
const at = (day: string, clock: string): number => spanOf(ZONE, day, clock, '23:59').startsAt;
const box = (name: string): string => `${name}@early-shift.dev`;
const subject = (kind: string, tag = 'en-US'): RegExp => {
  const { locales } = templates.find((one) => one['key'] === templateOf(kind)) as { locales: Record<string, { subject: string }> };
  return new RegExp(`^${locales[tag]!.subject.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\{[^}]*\}\}/g, '.+')}$`);
};
const KIND = ['week', 'changed', 'changed-soon', 'open', 'swap', 'decide', 'yes', 'no', 'missing', 'hours', 'hours-no'];
const kindOf = (mail: { subject: string }): string => KIND.find((kind) => subject(kind).test(mail.subject)) ?? mail.subject;

describe.each(ENGINES)('who is told, and who is not: %s', (engine) => {
  let world: World;
  let crew: Crew;
  let pia: Ports;
  let own: SetUp;
  let now = NOW;
  let moved = Date.now();
  let read = 0;
  const there = (): number => now + Date.now() - moved;
  const place = () => own.places.find((one) => one.name === 'Mill Lane')!;
  const look = async (week: string): Promise<PlaceWeek> => (await loadWeek(pia, own, [place()], week)).weeks.find((one) => one.weekOf === week)!;
  const draft = (member: unknown, day: string, from = '08:00', to = '14:00', job: unknown = crew.jobs.bar['id']): Draft => ({ memberId: member === null ? null : String(member), jobId: String(job), day, ...spanOf(ZONE, day, from, to), breakMinutes: 0 });
  const add = async (week: string, member: unknown, day: string, from?: string, to?: string, job?: unknown): Promise<Shift> => (await addShift(pia, place(), week, (await look(week))?.week ?? null, draft(member, day, from, to, job))).shift;
  const again = async (week: string, shift: Shift): Promise<Shift> => (await look(week)).shifts.find((one) => one.id === shift.id)!;
  const publish = async (week: string, offer = true): Promise<void> => {
    const data = await look(week);
    await publishWeek(pia, { place: place(), week: data.week!, shifts: data.shifts, offer });
  };
  const toAccount = (address: string): boolean => /^([0-9a-f]{8}|contract)@/.test(address);
  const post = async (): Promise<{ to: string; kind: string; text: string }[]> => {
    let last = '';
    let since = Date.now();
    await until(async () => {
      const rows = await world.rows('messages');
      const arrived = (await world.mails()).filter((mail) => !toAccount(mail.to[0]!)).length;
      const seen = JSON.stringify([arrived, rows.map((row) => [row['id'], row['status']])]);
      if (seen !== last) [last, since] = [seen, Date.now()];
      return Date.now() - since > 3500 && arrived >= rows.filter((row) => row['status'] === 'sent').length && !rows.some((row) => row['status'] === 'queued' && Date.parse(String(row['due'])) <= there()) ? true : undefined;
    }, 'the mails that are due', 150_000);
    const mails = (await world.mails()).filter((mail) => !toAccount(mail.to[0]!));
    const fresh = mails.slice(read).map((mail) => ({ to: mail.to[0]!.replace('@early-shift.dev', ''), kind: kindOf(mail), text: mail.text.replace(/\s+/g, ' ') }));
    read = mails.length;
    return fresh;
  };
  const said = (mails: readonly { to: string; kind: string }[]): string[] => mails.map((mail) => `${mail.to}: ${mail.kind}`).sort();
  const lists = async (): Promise<string[]> => (await world.mails()).filter((mail) => toAccount(mail.to[0]!) && subject('clear-up').test(mail.subject)).map((mail) => mail.to[0]!);
  const move = async (moment: number): Promise<void> => {
    await world.clock(moment);
    [now, moved] = [moment, Date.now()];
  };
  const W1 = '2027-03-15';
  const W2 = '2027-03-22';

  beforeAll(async () => {
    world = await openWorld({ engine, file: 12, now: NOW });
    moved = Date.now();
    crew = await crewOf(world);
    ok(await crew.pia.send('PATCH', `${world.at('settings')}/${String((await world.rows('settings'))[0]!['id'])}`, { values: { business_name: 'Mill & Harbour' } }));
    pia = portsOf(world, crew.pia);
    for (const name of ['lena', 'mia', 'jon', 'kai', 'olga'] as const) await pia.create('person_contact' as never, { person_id: crew.people[name]['id'] as number, email: box(name), language: 'en-US' });
    for (const member of ['lena@A', 'mia@A', 'jon@A', 'kai@A'] as const) await pia.create('member_jobs' as never, { member_id: crew.id(member) as number, job_id: crew.jobs.bar['id'] as number });
    own = await loadSetUp(pia, { userId: crew.pia.id, planner: true });
  });
  afterAll(async () => world?.close());

  it('whoever is let go hears nothing of open shifts, and not of the one that was theirs', async () => {
    await add(W2, crew.id('jon@A'), '2027-03-24');
    await add(W2, crew.id('mia@A'), '2027-03-23');
    await publish(W2);
    expect.soft(said(await post())).toEqual(['jon: week', 'mia: week']);
    const setup = setupPortsOf(world, crew.pia);
    const all = await loadCrew(setup);
    const jon = all.people.find((one) => one.id === String(crew.people.jon['id']))!;
    // The button "Has left", with yesterday as the last day.
    await leave(setup, pia, all, jon, '2027-03-10', '2027-03-11');
    await move(now + 61 * 60_000);
    const mails = said(await post());
    expect.soft(mails.filter((one) => /open/.test(one))).toEqual(['kai: open', 'lena: open', 'mia: open']);
  });

  it('"Clear them" clears the address wherever this add-on keeps it', async () => {
    const setup = setupPortsOf(world, crew.pia);
    const jon = (await loadCrew(setup)).people.find((one) => one.id === String(crew.people.jon['id']))!;
    await forget(setup, jon);
    expect.soft((await world.rows('person_contact')).filter((row) => row['email'] === box('jon'))).toHaveLength(0);
    expect.soft((await world.rows('messages')).filter((row) => row['to_address'] === box('jon'))).toHaveLength(0);
  });

  it('whoever gives a shift away because they cannot work it is not offered it', async () => {
    const shift = await add(W2, crew.id('mia@A'), '2027-03-25');
    await move(now + 61 * 60_000);
    await post();
    const asked = ok(await world.save('requests', { kind: 'drop', shift_id: Number(shift.id), from_member: crew.id('mia@A') }, undefined, crew.mia)).data;
    await move(now + 11 * 60_000);
    expect.soft(said(await post())).toEqual(['lena: decide']);
    ok(await world.change('requests', asked['id'], { state: 'approved' }, crew.lena));
    const seen = await again(W2, shift);
    if (seen.memberId !== null) await changeShift(pia, (await look(W2)).week!, seen, { memberId: null });
    await move(now + 61 * 60_000);
    expect.soft(said(await post())).not.toContain('mia: open');
  });

  it('a shift that is open for a moment and given to somebody is offered to nobody', async () => {
    const open = await add(W2, null, '2027-03-26');
    await move(now + 5 * 60_000);
    await changeShift(pia, (await look(W2)).week!, await again(W2, open), { memberId: String(crew.id('mia@A')) });
    await move(now + 61 * 60_000);
    expect.soft(said(await post())).toEqual(['mia: changed']);
  });

  it('a request that is taken back is not brought to the lead', async () => {
    const open = await add(W2, null, '2027-03-27');
    await move(now + 61 * 60_000);
    await post();
    const asked = ok(await world.save('requests', { kind: 'take', shift_id: Number(open.id), from_member: crew.id('mia@A') }, undefined, crew.mia)).data;
    ok(await world.change('requests', asked['id'], { state: 'withdrawn' }, crew.mia));
    await move(now + 11 * 60_000);
    expect.soft(said(await post())).toEqual([]);
  });

  it('whoever leads a place and asks for something is not told to decide it themselves', async () => {
    const open = (await look(W2)).shifts.find((one) => one.state === 'open')!;
    ok(await world.save('requests', { kind: 'take', shift_id: Number(open.id), from_member: crew.id('lena@A') }, undefined, crew.lena));
    await move(now + 11 * 60_000);
    expect.soft(said(await post())).toEqual([]);
  });

  it('mails switched off in the evening are off when the morning comes', async () => {
    await move(at('2027-03-12', '22:00'));
    // Those told of before are out by themselves, a moment after the clock says so.
    await until(async () => ((await world.rows('offers')).every((row) => row['state'] === 'out') ? true : undefined), 'the offers of the day');
    await add(W2, null, '2027-03-28');
    await until(async () => ((await world.rows('messages')).some((row) => row['kind'] === 'open' && row['status'] === 'queued') ? true : undefined), 'an offer that waits');
    await crew.mia.stay();
    const mine = (await portsOf(world, crew.mia).list('person_contact' as never))[0]!;
    // Nobody can switch off somebody else's.
    expect.soft((await crew.mia.send('PATCH', `${world.at('person_contact')}/${String(mine['id'])}`, { values: wanted(false, crew.people.lena['id'] as number) })).status).toBeGreaterThanOrEqual(400);
    ok(await crew.mia.send('PATCH', `${world.at('person_contact')}/${String(mine['id'])}`, { values: wanted(false, Number(mine['id'])) }));
    await move(at('2027-03-13', '07:30'));
    expect.soft(said(await post())).toEqual(['kai: open', 'lena: open']);
  });

  it('a week that goes out on Sunday night reaches whoever begins on Monday at five before they begin', async () => {
    await crew.pia.stay();
    await move(at('2027-03-14', '21:30'));
    await crew.pia.stay();
    await add(W1, crew.id('mia@A'), '2027-03-15', '05:00', '11:00');
    await publish(W1);
    await move(at('2027-03-14', '22:30'));
    expect.soft(said(await post()).filter((one) => one.startsWith('mia')), 'before the shift begins').not.toEqual([]);
    await move(at('2027-03-15', '07:01'));
    await post();
  });

  it('hours written in by a planner are told to the person', async () => {
    await move(at('2027-03-16', '10:00'));
    await crew.pia.stay();
    await correct(pia as never, { memberId: String(crew.id('olga@A')), stay: null, what: 'times', day: '2027-03-15', inAt: at('2027-03-15', '08:00'), outAt: at('2027-03-15', '14:00'), pause: 0, reason: 'Worked as planned, nobody clocked it' });
    await move(now + 61 * 60_000);
    expect.soft(said(await post())).toEqual(['olga: hours']);
  });

  it('a shift nobody clocked, and nothing else, is in the list at eight', async () => {
    const setUp = await loadHoursSetUp(pia as never, { userId: crew.pia.id, planner: true });
    // Everything the list knows is answered.
    for (const row of await world.rows('requests')) if (row['state'] === 'asked') await world.change('requests', row['id'], { state: 'refused' }, crew.pia);
    await move(at('2027-03-17', '07:36'));
    const data = await loadHours(pia as never, setUp, setUp.members, W1, '2027-03-21');
    const { questions } = questionsIn(setUp, setUp.places, data, now);
    expect.soft(questions.map((one) => `${one.member.name} ${one.kind}`)).toEqual(['Mia K. unclocked']);
    await new Promise((done) => setTimeout(done, 3000));
    const before = (await lists()).length;
    // Written down before eight, looked at once more, and read at eight by the planner and by whoever leads the place.
    await until(async () => ((await world.rows('missed')).length > 0 ? true : undefined), 'the shift of Monday, written down', 120_000);
    await move(at('2027-03-17', '07:46'));
    await until(async () => ((await world.rows('missed')).some((row) => row['asked_on'] !== null) ? true : undefined), 'the shift of Monday, still asked', 120_000);
    await move(at('2027-03-17', '08:00'));
    const both = async (): Promise<string[]> => (await lists()).slice(before);
    await until(async () => {
      const all = await both();
      return [crew.pia, crew.lena].every(({ address }) => all.includes(address)) ? true : undefined;
    }, 'the lists', 120_000);
    const named = (await world.mails()).filter((mail) => mail.to[0] === crew.lena.address && subject('clear-up').test(mail.subject)).at(-1)!.text;
    expect(named).toContain('A shift nobody clocked');
    // It is written where only leads look: never reads it, nor somebody who leads another place.
    expect((await crew.jon.send('GET', world.at('missed'))).status).toBe(403);
    expect(await world.rows('missed', crew.kai)).toEqual([]);
    for (const who of [crew.mia, crew.kai]) expect(Object.keys((await world.rows('shifts', who))[0]!).filter((one) => ['unclocked', 'missed', 'missed_at', 'settled', 'stays'].includes(one))).toEqual([]);
  });
});
