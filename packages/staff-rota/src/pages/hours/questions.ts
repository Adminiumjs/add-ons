/**
 * WHAT IS TO CLEAR UP. One list out of the rows, the oldest first, each entry
 * with the one or two answers that fit it. What is fine is not in it, and an
 * evening is asked about once: whoever wrote what happened has the row, and
 * the open end, the missing break and the late tap behind it are answered
 * with the same press.
 */
import type { Warning } from '../../rules/index.ts';
import { addDays, dayAt, HOUR, MINUTE, weekOf } from '../../shared/time.ts';
import { doubtOf, knownFor, rightKey, unclockedIn, type Doubt } from './doubt.ts';
import { isOwn, memberOf, piecesOf, placeOf, todayAt, type Correction, type HoursData, type Member, type Place, type Planned, type SetUp, type Stay, type Tap, type Version } from './data.ts';
import type { Noted } from './doors.ts';
import { isAsked, knownKey, rulesOver, shiftOf, tapsSay, tapsWithoutStay, type Times } from './work.ts';

interface About {
  key: string;
  member: Member;
  place: Place;
  /** The day it is about, and the moment it is sorted by. */
  day: string;
  at: number;
  /** It is about the reader: somebody else answers it. */
  own: boolean;
}
export type Question = About &
  (
    | { kind: 'forgot'; stay: Stay; shift: Planned | null; missing: 'in' | 'out' | 'both'; suggest: number | null; tap: Tap | null; doubt: Doubt | null }
    | { kind: 'break'; stay: Stay; shift: Planned | null; doubt: Doubt | null }
    | { kind: 'asked'; correction: Correction; stay: Stay | null; shift: Planned | null }
    | { kind: 'both'; stay: Stay; shift: Planned | null; taps: Times | null }
    | { kind: 'time'; stay: Stay; shift: Planned | null; tap: Tap | null }
    /** Shifts of one piece of a week that nobody clocked. */
    | { kind: 'unclocked'; shifts: readonly Planned[]; weekOf: string }
    /** Hours that arrived long after they were worked, or that no shift is near; several only where all that is odd is the missing shift. */
    | { kind: 'doubt'; stay: Stay; stays: readonly Stay[]; shift: Planned | null; doubt: Doubt; doubts: readonly Doubt[]; weekOf: string }
    | { kind: 'rule'; warning: Warning; weekOf: string }
    /** `tries`: the same person's wrong PINs right after it, at the same tablet. */
    | { kind: 'noted'; noted: Noted; tries: readonly Noted[]; stay: Stay | null; shift: Planned | null }
    | { kind: 'raw'; taps: readonly Tap[] }
  );
export type QuestionOf<K extends Question['kind']> = Extract<Question, { kind: K }>;

/** Somebody whose shift is over and who has not tapped out: nobody is asked yet. */
export interface Still {
  key: string;
  member: Member;
  place: Place;
  stay: Stay;
  shift: Planned;
}

/** Whether a stay has something open that is answered with its times. */
export const asksAbout = (stay: Stay): boolean => stay.state === 'asks' || stay.tapSince || (stay.state === 'done' && !stay.corrected && (stay.noBreakSeen || stay.unsure));

/** The first day of the piece of a week a day is approved with. */
const pieceOf = (week: string, day: string): string => piecesOf(week).find((one) => day >= one.from && day <= one.to)?.from ?? week;

export interface Found {
  questions: readonly Question[];
  still: readonly Still[];
}

/** Somebody who types a wrong PIN types it again: of what they pressed after it nothing is known, so it is one question and not one for each try. */
const AGAIN = 15 * 60_000;
function triesIn(noted: readonly Noted[]): { one: Noted; tries: Noted[] }[] {
  const out: { one: Noted; tries: Noted[] }[] = [];
  for (const press of [...noted].sort((a, b) => a.saidAt - b.saidAt)) {
    const same = press.act !== null || press.why === 'inactive' ? undefined : out.find(({ one, tries }) => one.act === null && one.why !== 'inactive' && one.memberId === press.memberId && one.tablet.id === press.tablet.id && press.saidAt - (tries.at(-1) ?? one).saidAt <= AGAIN);
    if (same === undefined) out.push({ one: press, tries: [] });
    else same.tries.push(press);
  }
  return out;
}

export function questionsIn(setUp: SetUp, places: readonly Place[], data: HoursData, now: number, noted: readonly Noted[] = []): Found {
  const out: Question[] = [];
  const reach = new Set(places.map((one) => one.id));
  const about = (memberId: string, day: string, at: number, key: string): About | null => {
    const member = memberOf(setUp, memberId);
    if (member === undefined || !reach.has(member.placeId)) return null;
    return { key, member, place: placeOf(setUp, memberId), day, at, own: isOwn(setUp, memberId) };
  };
  const asked = data.corrections.filter((one) => one.state === 'asked');

  for (const correction of asked) {
    const stay = correction.stayId === null ? null : (data.stays.find((one) => one.id === correction.stayId) ?? null);
    const base = about(correction.memberId, stay?.day ?? correction.day, stay?.inAt ?? correction.inAt ?? stay?.outAt ?? 0, `asked ${correction.id}`);
    if (base !== null) out.push({ ...base, kind: 'asked', correction, stay, shift: stay === null ? null : shiftOf(stay, data.shifts) });
  }

  for (const stay of data.stays) {
    if (!asksAbout(stay) || asked.some((one) => one.stayId === stay.id)) continue;
    const base = about(stay.memberId, stay.day, stay.inAt ?? stay.outAt ?? 0, `stay ${stay.id}`);
    if (base === null) continue;
    const shift = shiftOf(stay, data.shifts);
    if (stay.tapSince) out.push({ ...base, kind: 'both', stay, shift, taps: tapsSay(setUp, stay, data.taps, data.shifts, now) });
    else if (stay.state === 'asks') {
      const missing = stay.inAt === null ? (stay.outAt === null ? 'both' : 'in') : 'out';
      const end = missing === 'out' && shift !== null && shift.endsAt > stay.inAt! && shift.endsAt <= now ? shift.endsAt : null;
      const start = missing === 'in' && shift !== null && shift.startsAt < stay.outAt! ? shift.startsAt : null;
      const first = data.taps.find((tap) => tap.id === stay.tapId);
      out.push({ ...base, at: base.at !== 0 ? base.at : (first?.at ?? 0), kind: 'forgot', stay, shift, missing, suggest: end ?? start, tap: first ?? null, doubt: doubtOf(setUp, stay, data) });
    } else if (stay.unsure) out.push({ ...base, kind: 'time', stay, shift, tap: data.taps.find((tap) => tap.unsure && tap.personId === stay.personId && (tap.id === stay.tapId || tap.at === stay.outAt || tap.at === stay.inAt)) ?? null });
    else out.push({ ...base, kind: 'break', stay, shift, doubt: doubtOf(setUp, stay, data) });
  }

  // Hours that would go through unseen. One question for each person and piece of a week, as it is approved, unless there is more to say about one of them.
  const plain = new Map<string, QuestionOf<'doubt'>>();
  for (const stay of data.stays) {
    if (stay.state !== 'done' || asksAbout(stay) || asked.some((one) => one.stayId === stay.id)) continue;
    const doubt = doubtOf(setUp, stay, data);
    const base = doubt === null ? null : about(stay.memberId, stay.day, stay.inAt ?? 0, `doubt ${stay.id}`);
    if (doubt === null || base === null) continue;
    const week = weekOf(stay.day, base.place.starts);
    if (knownFor(data, base.place.id, week, rightKey(stay)) !== null) continue;
    const question: QuestionOf<'doubt'> = { ...base, kind: 'doubt', stay, stays: [stay], shift: shiftOf(stay, data.shifts), doubt, doubts: [doubt], weekOf: week };
    if (doubt.before || doubt.paid) out.push(question);
    else {
      // What is odd about them is said once, so it has to be the same: a tablet without a signal over a weekend is one question a person.
      const key = `doubt ${stay.memberId} ${stay.sheetId} ${doubt.late === null ? '' : 'late'} ${doubt.noShift ? 'no shift' : ''}`;
      const had = plain.get(key);
      const all = [...(had?.stays ?? []).map((one, index) => [one, had!.doubts[index]!] as const), [stay, doubt] as const].sort(([a], [b]) => (a.inAt ?? 0) - (b.inAt ?? 0));
      const [first, own] = all[0]!;
      plain.set(key, { ...question, key, stays: all.map(([one]) => one), doubts: all.map(([, one]) => one), stay: first, doubt: own, shift: shiftOf(first, data.shifts), day: first.day, at: first.inAt ?? 0 });
    }
  }
  out.push(...plain.values());

  // The rules over worked hours: in the weeks nobody has approved yet.
  const open = new Set(data.sheets.filter((one) => one.state !== 'approved').map((one) => one.id));
  for (const place of places) {
    const today = todayAt(place, now);
    const days = data.stays.filter((stay) => open.has(stay.sheetId) && stay.day <= today && placeOf(setUp, stay.memberId).id === place.id).map((stay) => weekOf(stay.day, place.starts));
    for (const week of [...new Set(days)].sort()) {
      const passed = data.passed.filter((one) => one.placeId === place.id && one.weekOf === week).flatMap((one) => one.known.map((known) => known.key));
      for (const warning of rulesOver(setUp, place, week, data)) {
        if (!isAsked(setUp, warning) || passed.includes(knownKey(warning))) continue;
        const stays = warning.shiftIds.flatMap((id) => data.stays.filter((stay) => stay.id === id));
        const here = stays.filter((stay) => placeOf(setUp, stay.memberId).id === place.id);
        const last = here.at(-1);
        // A question about a week somebody has approved is no question any more.
        if (last === undefined || !here.some((stay) => open.has(stay.sheetId))) continue;
        const base = about(last.memberId, warning.until, Math.max(...stays.map((stay) => stay.inAt ?? 0)), `rule ${place.id} ${week} ${warning.key}`);
        if (base !== null) out.push({ ...base, kind: 'rule', warning, weekOf: week });
      }
    }
  }

  const people = new Set(setUp.members.filter((one) => reach.has(one.placeId)).map((one) => one.personId));
  for (const personId of people) {
    const taps = tapsWithoutStay(setUp, personId, data, now);
    const byDay = new Map<string, Tap[]>();
    for (const tap of taps) byDay.set(`${tap.memberId} ${tap.day}`, [...(byDay.get(`${tap.memberId} ${tap.day}`) ?? []), tap]);
    for (const [key, list] of byDay) {
      const base = about(list[0]!.memberId, list[0]!.day, list[0]!.at, `raw ${key}`);
      if (base !== null) out.push({ ...base, kind: 'raw', taps: list });
    }
  }

  for (const { one, tries } of triesIn(noted)) {
    if (one.memberId === null || memberOf(setUp, one.memberId) === undefined) continue;
    const base = about(one.memberId, dayAt(placeOf(setUp, one.memberId).zone, one.saidAt) ?? '', one.saidAt, `noted ${one.id}`);
    if (base === null) continue;
    const stay = data.stays.find((stay) => stay.memberId === one.memberId && stay.state !== 'void' && stay.state !== 'done' && stay.inAt !== null && stay.inAt < one.saidAt && one.saidAt - stay.inAt < 16 * HOUR) ?? null;
    out.push({ ...base, kind: 'noted', noted: one, tries, stay, shift: stay === null ? null : shiftOf(stay, data.shifts) });
  }
  // A shift nobody clocked, unless something else about that day is asked already.
  const spoken = new Set(out.flatMap((one) => (one.kind === 'noted' || one.kind === 'raw' ? [`${one.member.personId} ${one.day}`] : [])));
  const missed = new Map<string, QuestionOf<'unclocked'>>();
  for (const shift of unclockedIn(setUp, places, data, now)) {
    const member = memberOf(setUp, shift.memberId)!;
    if (spoken.has(`${member.personId} ${shift.day}`)) continue;
    const week = weekOf(shift.day, placeOf(setUp, member.id).starts);
    const key = `unclocked ${member.id} ${pieceOf(week, shift.day)}`;
    const shifts = [...(missed.get(key)?.shifts ?? []), shift].sort((a, b) => a.startsAt - b.startsAt);
    const base = about(member.id, shifts[0]!.day, shifts[0]!.startsAt, key);
    if (base !== null) missed.set(key, { ...base, kind: 'unclocked', shifts, weekOf: week });
  }
  out.push(...missed.values());

  // The press that did not count and the stay it left open are one question.
  const waited = new Set(out.flatMap((one) => (one.kind === 'noted' && one.noted.act === 'out' && one.stay !== null ? [one.stay.id] : [])));
  const questions = out.filter((one) => !(one.kind === 'forgot' && waited.has(one.stay.id))).sort((a, b) => a.day.localeCompare(b.day) || a.at - b.at || a.key.localeCompare(b.key));

  const still = data.stays.flatMap((stay): Still[] => {
    const member = memberOf(setUp, stay.memberId);
    const shift = shiftOf(stay, data.shifts);
    if (stay.state !== 'running' || member === undefined || !reach.has(member.placeId) || shift === null || now < shift.endsAt + 10 * MINUTE) return [];
    return [{ key: `still ${stay.id}`, member, place: placeOf(setUp, member.id), stay, shift }];
  });
  return { questions, still };
}

/** One question about several days, as one for each of them. */
export function oneByOne(question: Question): readonly Question[] {
  if (question.kind === 'unclocked' && question.shifts.length > 1) return question.shifts.map((shift) => ({ ...question, key: `${question.key} ${shift.id}`, shifts: [shift], day: shift.day, at: shift.startsAt }));
  if (question.kind === 'doubt' && question.stays.length > 1) return question.stays.map((stay, index) => ({ ...question, key: `${question.key} ${stay.id}`, stays: [stay], doubt: question.doubts[index]!, doubts: [question.doubts[index]!], stay, day: stay.day, at: stay.inAt ?? 0 }));
  return [question];
}

/** The questions that keep a sheet from being approved without a look. */
export const questionsOn = (questions: readonly Question[], sheet: { memberId: string; from: string; to: string }): readonly Question[] => questions.filter((one) => one.member.id === sheet.memberId && one.day >= sheet.from && one.day <= sheet.to);

/** The version that counts now, and who said it. */
export const standing = (stay: Stay, versions: readonly Version[]): Version | undefined => versions.find((one) => one.stayId === stay.id && one.version === stay.version);

/** So many, and the list is shown person by person. */
export const MANY = 15;
export function byPerson(questions: readonly Question[]): readonly { member: Member; questions: readonly Question[] }[] {
  const groups = new Map<string, { member: Member; questions: Question[] }>();
  for (const one of questions) {
    const group = groups.get(one.member.id) ?? { member: one.member, questions: [] };
    group.questions.push(one);
    groups.set(one.member.id, group);
  }
  return [...groups.values()].sort((a, b) => b.questions.length - a.questions.length || a.member.name.localeCompare(b.member.name));
}
export const weekBefore = (day: string): string => addDays(day, -7);
