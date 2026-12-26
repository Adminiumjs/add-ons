import { describe, expect, it } from 'vitest';

import { candidatesFor, differencesIn, warningsIn } from './check.ts';
import type { AddOnTranslate } from '../shared/host.ts';
import { keptIn, type ChangeKind, type Member, type Note, type PlaceWeek, type Sent, type SetUp, type Shift, type WeekData } from './data.ts';
import { changeText, sayIn } from './say.ts';
import { spanOf } from './when.ts';

const ZONE = 'Europe/Berlin';
const NOW = Date.parse('2027-06-01T10:00:00Z');
const place = { id: '1', name: 'Markt', zone: ZONE, starts: 'mon' as const };
const member = (id: string, name: string, more: Partial<Member> = {}): Member => ({ id, placeId: '1', personId: id, name, userId: `u${id}`, lead: false, active: true, agreed: 1200, under18Until: null, jobs: [], leftOn: null, ...more });
const setUp: SetUp = {
  reader: { userId: 'u9', planner: true },
  settings: {},
  places: [place],
  jobs: [{ id: '1', name: 'Counter', order: 1, active: true }, { id: '2', name: 'Café', order: 2, active: true }],
  templates: [],
  members: [member('1', 'Ali'), member('2', 'Mia', { jobs: ['2'] }), member('3', 'Tom', { leftOn: '2027-06-15' }), member('4', 'Viktor', { userId: null })],
};
const shift = (id: string, who: string | null, day: string, from: string, to: string, more: Partial<Shift> = {}): Shift => ({ id, weekId: '1', placeId: '1', zone: ZONE, memberId: who, personId: who, jobId: '1', jobName: 'Counter', day, ...spanOf(ZONE, day, from, to), breakMinutes: 30, state: 'assigned', minutes: 0, asked: 0, ...more });
const sentOf = (one: Shift): Sent => ({ id: one.id, member: one.memberId!, from: one.startsAt, to: one.endsAt, job: one.jobId, pause: one.breakMinutes });
const weekWith = (shifts: readonly Shift[], sent: readonly Sent[] | null = null): PlaceWeek => ({ place, weekOf: '2027-06-14', week: { id: '1', placeId: '1', weekOf: '2027-06-14', state: sent === null ? 'draft' : 'published', publishedAt: null, publishedBy: null, known: [], sent }, shifts });
const dataWith = (at: PlaceWeek, more: Partial<WeekData> = {}): WeekData => ({ weeks: [at], around: [], away: [], cannot: [], notes: [], elsewhere: new Set(), ...more });

describe('who could take a gap', () => {
  it('those without a word against them first, then with a warning, then those who cannot, each with the reason', () => {
    const gap = shift('9', null, '2027-06-17', '10:00', '16:00', { state: 'draft' });
    const at = weekWith([gap, shift('1', '4', '2027-06-17', '12:00', '18:00', { state: 'draft' })]);
    const found = candidatesFor({ setUp, data: dataWith(at), at, now: NOW }, gap).map((one) => [one.member.name, one.group, one.warnings.map((warning) => warning.rule)]);
    expect(found).toEqual([['Ali', 'open', []], ['Mia', 'warned', ['untrained']], ['Tom', 'cannot', ['left']], ['Viktor', 'cannot', ['twice', 'dayMost']]]);
  });
  it('a shift at another place counts, and a cancelled one does not', () => {
    const gap = shift('9', null, '2027-06-17', '10:00', '16:00', { state: 'draft' });
    const at = weekWith([gap, shift('1', '4', '2027-06-17', '12:00', '18:00', { state: 'cancelled' })]);
    const around = [shift('5', '1', '2027-06-17', '15:00', '20:00', { placeId: '2', weekId: '7' })];
    const groups = Object.fromEntries(candidatesFor({ setUp, data: dataWith(at, { around }), at, now: NOW }, gap).map((one) => [one.member.name, one.group]));
    expect(groups).toMatchObject({ Ali: 'cannot', Viktor: 'open' });
  });
});

describe('busy at a place that is not to be read', () => {
  const mine = shift('1', '1', '2027-06-17', '10:00', '16:00', { state: 'draft' });
  const rules = (at: PlaceWeek, more: Partial<WeekData>) => warningsIn({ setUp, data: dataWith(at, more), at, now: NOW }).filter((one) => one.rule === 'twice' || one.rule === 'busy').map((one) => [one.rule, one.level]);
  it('is a warning by itself, and none where the other shift is there to be read', () => {
    const at = weekWith([mine]);
    expect(rules(at, { elsewhere: new Set(['1']) })).toEqual([['busy', 'red']]);
    expect(rules(at, { elsewhere: new Set(['1']), around: [shift('5', '1', '2027-06-17', '15:00', '20:00', { placeId: '2', weekId: '7' })] })).toEqual([['twice', 'red']]);
    expect(rules(at, {})).toEqual([]);
  });
  it('puts somebody among those who cannot, and leaves the others where they are', () => {
    const gap = shift('9', null, '2027-06-17', '10:00', '16:00', { state: 'draft' });
    const at = weekWith([gap]);
    const found = candidatesFor({ setUp, data: dataWith(at), at, now: NOW }, gap, new Set(['1'])).map((one) => [one.member.name, one.group, one.warnings.map((warning) => warning.rule)]);
    expect(found).toEqual([['Viktor', 'open', []], ['Mia', 'warned', ['untrained']], ['Ali', 'cannot', ['busy']], ['Tom', 'cannot', ['left']]]);
  });
});

describe('what changed since a week went out', () => {
  const monday = shift('1', '1', '2027-06-14', '10:00', '16:00');
  const friday = shift('2', '4', '2027-06-18', '10:00', '16:00');
  const later = { ...monday, ...spanOf(ZONE, '2027-06-14', '11:00', '17:00') };
  const note = (what: 'changed' | 'seen', at: number, memberId = '1'): Note => ({ id: `${what}${String(at)}`, shiftId: '1', memberId, forWhom: 'person', what, text: '', at, change: null, was: null });
  const seenAfter = (seenAt: number | null, told: number) => {
    const at = weekWith([later, friday], [sentOf(monday), sentOf(friday)]);
    return differencesIn(setUp, dataWith(at, { notes: [note('changed', told), note('seen', 90, '4'), ...(seenAt === null ? [] : [note('seen', seenAt)])] }), at).map((one) => [one.memberId, one.seen]);
  };
  it('nothing, where nothing did, and nothing before it was out', () => {
    const [out, draft] = [weekWith([monday, friday], [sentOf(monday), sentOf(friday)]), weekWith([later])];
    expect(differencesIn(setUp, dataWith(out), out)).toEqual([]);
    expect(differencesIn(setUp, dataWith(draft), draft)).toEqual([]);
  });
  it('seen counts only from the last change on', () => {
    expect([seenAfter(null, 50), seenAfter(40, 50), seenAfter(60, 50)]).toEqual([[['1', false]], [['1', false]], [['1', true]]]);
  });
  it('a shift given to somebody else is a change for both; of somebody without an account nobody knows', () => {
    const at = weekWith([{ ...monday, memberId: '4', personId: '4' }], [sentOf(monday)]);
    expect(differencesIn(setUp, dataWith(at), at).map((one) => [one.memberId, one.after === null, one.seen])).toEqual([['1', true, false], ['4', false, null]]);
  });
});

describe('warnings', () => {
  it('none about a week that is over, and none about a shift that was called off', () => {
    const long = shift('1', '1', '2027-06-14', '06:00', '19:00');
    const [over, off, out] = [weekWith([long], []), weekWith([{ ...long, state: 'cancelled' }]), weekWith([long], [sentOf(long)])];
    const rules = (at: PlaceWeek) => warningsIn({ setUp, data: dataWith(at), at, now: NOW }).map((one) => one.rule);
    expect(rules({ ...over, week: { ...over.week!, state: 'past' } })).toEqual([]);
    expect(rules(off)).toEqual([]);
    expect(rules(out)).toContain('dayMost');
  });
  it('what was passed and what went out are read from their own columns, and what nobody can read is nothing', () => {
    const kept = { known: [{ key: 'rest:1', by: 'u9', at: '2027-06-10T10:00:00Z' }], sent: [sentOf(shift('1', '1', '2027-06-14', '10:00', '16:00'))] };
    expect(keptIn({ known: JSON.stringify(kept.known), published_as: JSON.stringify(kept.sent) })).toEqual(kept);
    expect([keptIn(undefined), keptIn({ known: '{', published_as: null }), keptIn({ known: '{}', published_as: '1' })]).toEqual(Array.from({ length: 3 }, () => ({ known: [], sent: null })));
  });
});

describe('a change in words', () => {
  const t = ((_key: string, english: string, values: Record<string, string> = {}) => english.replace(/\{(\w+)\}/g, (_, name: string) => values[name] ?? '')) as AddOnTranslate;
  const [was, now] = [{ day: '2027-06-14', ...spanOf(ZONE, '2027-06-14', '10:00', '16:00'), breakMinutes: 0, jobName: 'Counter' }, { day: '2027-06-14', ...spanOf(ZONE, '2027-06-14', '11:00', '16:00'), jobName: null }];
  const said = (locale: string, change: ChangeKind, before: typeof was | null, after: typeof now | null) => changeText(t, sayIn(t, locale), ZONE, { change, was: before }, after);
  it('is written for whoever reads it, from what the shift was and is', () => {
    expect(said('en-GB', 'changed', was, now)).toBe('Your shift has changed: Mon 14 Jun, 11:00–16:00. It was: Mon 14 Jun, 10:00–16:00, Counter');
    expect(said('fr-FR', 'changed', was, now)).toContain('lun. 14 juin, 11:00–16:00');
    expect(said('en-GB', 'given', null, now)).toBe('You have a new shift: Mon 14 Jun, 11:00–16:00');
  });
  it('of a shift that is not theirs any more it says what it was, whoever has it now', () => {
    expect(said('en-GB', 'taken', was, now)).toBe('You do not have this shift any more: Mon 14 Jun, 10:00–16:00, Counter');
    expect(said('en-GB', 'cancelled', was, null)).toBe('This shift is cancelled: Mon 14 Jun, 10:00–16:00, Counter');
    expect(said('en-GB', 'given', null, null)).toBe('You do not have this shift any more.');
  });
});
