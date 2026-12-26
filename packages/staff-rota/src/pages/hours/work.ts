/**
 * WHAT FOLLOWS FROM THE ROWS, with nothing asked and nothing saved: when a
 * break was, what taps alone would say, what a stay was before, and what a
 * week comes to. Every length is worked out with the code the ledger uses, so
 * a figure shown before a save is the figure the save makes.
 */
import { replay, shiftFor, lengthOf, type Stay as Played } from '../../ledger/replay.ts';
import { warningsOf, type PlannedShift, type Warning } from '../../rules/index.ts';
import { workNumbers } from '../../shared/numbers.ts';
import { addDays, dayAt, HOUR, isoOf, MINUTE, minutesBetween, momentOf, offsetAt, weekOf } from '../../shared/time.ts';
import { memberOf, numbersOf, placeOf, under18, type Correction, type HoursData, type Place, type Planned, type SetUp, type Sheet, type Stay, type Tap, type Version } from './data.ts';

export interface Times {
  inAt: number | null;
  outAt: number | null;
  pause: number;
  minutes: number;
}

/** The person's taps between the beginning and the end of a stay. */
export function tapsOf(stay: Pick<Stay, 'personId' | 'inAt' | 'outAt' | 'askAt'> & { beganAt?: number }, taps: readonly Tap[], until?: number): readonly Tap[] {
  const from = stay.inAt ?? stay.beganAt ?? stay.outAt;
  if (from === null || from === undefined) return [];
  const to = stay.outAt ?? until ?? from + 16 * HOUR;
  return taps.filter((tap) => tap.personId === stay.personId && tap.at >= from - MINUTE && tap.at <= to + MINUTE);
}

/** When the breaks of a stay were, where the taps say it; null where they do not add up to the break that counts. */
export function breaksOf(stay: Stay, taps: readonly Tap[]): readonly (readonly [number, number])[] | null {
  if (stay.inAt === null) return null;
  const pieces: [number, number][] = [];
  let since: number | null = null;
  for (const tap of tapsOf(stay, taps)) {
    if (tap.kind === 'break') since ??= tap.at;
    else if (tap.kind === 'back' && since !== null) {
      pieces.push([since, tap.at]);
      since = null;
    }
  }
  if (since !== null && stay.outAt !== null) pieces.push([since, stay.outAt]);
  const taken = pieces.reduce((sum, [from, to]) => sum + minutesBetween(from, to), 0);
  return taken === stay.pause || stay.outAt === null ? pieces : null;
}

/** What times would come to: the hours, and whether a break is missing. */
export function lengthIf(setUp: SetUp, personId: string, day: string, inAt: number, outAt: number, pause: number): { minutes: number; noBreak: boolean } {
  const length = lengthOf(inAt, outAt, pause > 0 ? [pause] : [], false, setUp.settings, under18(setUp, personId, day));
  return { minutes: length.minutes, noBreak: length.noBreakSeen };
}

/** The day times would count to: the day their shift begins, else the day they began. */
export function dayIf(setUp: SetUp, shifts: readonly Planned[], memberId: string, inAt: number): string {
  const shift = shiftNear(shifts, memberId, inAt);
  return shift?.day ?? dayAt(placeOf(setUp, memberId).zone, inAt) ?? '';
}

export function shiftNear(shifts: readonly Planned[], memberId: string, at: number): Planned | null {
  const found = shiftFor(shifts.map((one) => ({ id: one.id, memberId: one.memberId ?? '', day: one.day, starts: one.startsAt, ends: one.endsAt })), memberId, at);
  return found === null ? null : (shifts.find((one) => one.id === String(found.id)) ?? null);
}
/** For a stay that has only an end: the shift that ended nearest to it. */
export function shiftEnding(shifts: readonly Planned[], memberId: string, at: number): Planned | null {
  return shifts.filter((one) => one.memberId === memberId && Math.abs(one.endsAt - at) <= 3 * HOUR && one.startsAt < at).sort((a, b) => Math.abs(a.endsAt - at) - Math.abs(b.endsAt - at))[0] ?? null;
}
export const shiftOf = (stay: Stay, shifts: readonly Planned[]): Planned | null =>
  (stay.shiftId === null ? undefined : shifts.find((one) => one.id === stay.shiftId)) ?? (stay.inAt !== null ? shiftNear(shifts, stay.memberId, stay.inAt) : stay.outAt !== null ? shiftEnding(shifts, stay.memberId, stay.outAt) : null);

function played(setUp: SetUp, personId: string, taps: readonly Tap[], shifts: readonly Planned[], now: number): readonly Played[] {
  const mine = taps.filter((tap) => tap.personId === personId);
  const members = setUp.members
    .filter((one) => one.personId === personId)
    .map((one) => ({ id: one.id, placeId: one.placeId, personId, zone: placeOf(setUp, one.id).zone, weekStarts: placeOf(setUp, one.id).starts, active: one.active, leftOn: null, clockState: 'out', since: null, weekOf: null, weekMinutes: 0, changedDay: null }));
  return replay(
    mine.map((tap) => ({ id: tap.id, memberId: tap.memberId, kind: tap.kind, at: tap.at, day: tap.day, breakSaid: tap.breakSaid, unsure: tap.unsure })),
    () => true,
    { members, shifts: shifts.filter((one) => one.memberId !== null).map((one) => ({ id: one.id, memberId: one.memberId!, day: one.day, starts: one.startsAt, ends: one.endsAt })), settings: setUp.settings, under18: (day) => under18(setUp, personId, day), now },
  );
}

/** What the taps say of a stay somebody has answered for; null where they say nothing that has both an end and a beginning. */
export function tapsSay(setUp: SetUp, stay: Stay, taps: readonly Tap[], shifts: readonly Planned[], now: number): Times | null {
  const all = played(setUp, stay.personId, taps.filter((tap) => Math.abs(tap.at - (stay.inAt ?? stay.outAt ?? tap.at)) <= 36 * HOUR), shifts, now);
  const whole = all.filter((one) => one.inAt !== null && one.outAt !== null);
  const found = whole.find((one) => String(one.key) === stay.tapId) ?? whole.find((one) => stay.inAt !== null && stay.outAt !== null && one.inAt! < stay.outAt && one.outAt! > stay.inAt);
  return found === undefined ? null : { inAt: found.inAt, outAt: found.outAt, pause: found.breakMinutes, minutes: found.minutes };
}

/** Taps nobody's hours were made of: they are kept, and their hours are still to be worked out. */
export function tapsWithoutStay(setUp: SetUp, personId: string, data: Pick<HoursData, 'taps' | 'stays' | 'shifts'>, now: number): readonly Tap[] {
  const mine = data.taps.filter((tap) => tap.personId === personId);
  if (mine.length === 0) return [];
  const first = mine[0]!.day;
  const stays = data.stays.filter((stay) => stay.personId === personId);
  return played(setUp, personId, mine, data.shifts, now).flatMap((one) => {
    // A press early in the days that were read may belong to a stay from before them.
    if (one.beganOn <= addDays(first, 1) && one.inAt === null) return [];
    const known = stays.some((stay) => one.taps.some((tap) => String(tap) === stay.tapId) || (stay.inAt !== null && one.began >= stay.inAt - 3 * HOUR && one.began <= (stay.outAt ?? stay.askAt ?? stay.inAt + 16 * HOUR) + MINUTE));
    return known ? [] : mine.filter((tap) => one.taps.some((id) => String(id) === tap.id));
  });
}

/* ── versions ─────────────────────────────────────────────────────────── */

/** The versions of a stay, the first one first. */
export const versionsOf = (stayId: string, versions: readonly Version[]): readonly Version[] => versions.filter((one) => one.stayId === stayId).sort((a, b) => a.version - b.version);

export type Field = 'in' | 'out' | 'break' | 'work';
/** What differs between two sets of times. */
export function fieldsBetween(a: Pick<Version, 'inAt' | 'outAt' | 'pause' | 'state'>, b: Pick<Version, 'inAt' | 'outAt' | 'pause' | 'state'>): readonly Field[] {
  const minute = (at: number | null): number | null => (at === null ? null : Math.floor(at / MINUTE));
  return [...(minute(a.inAt) !== minute(b.inAt) ? ['in' as const] : []), ...(minute(a.outAt) !== minute(b.outAt) ? ['out' as const] : []), ...(a.pause !== b.pause ? ['break' as const] : []), ...((a.state === 'void') !== (b.state === 'void') ? ['work' as const] : [])];
}

/** What a sheet came to when somebody approved it. */
export function minutesThen(sheet: Sheet, versions: readonly Version[]): number | null {
  if (sheet.approvedAt === null) return null;
  const then = new Map<string, Version>();
  for (const one of versions) {
    if (one.memberId !== sheet.memberId || one.madeAt > sheet.approvedAt) continue;
    const had = then.get(one.stayId);
    if (had === undefined || one.version > had.version) then.set(one.stayId, one);
  }
  return [...then.values()].filter((one) => one.day >= sheet.from && one.day <= sheet.to && one.state === 'done').reduce((sum, one) => sum + one.minutes, 0);
}

/** What was changed since: the newest first, each beside what stood there before. */
export function changesSince(sheet: Sheet, versions: readonly Version[]): readonly { before: Version | null; after: Version }[] {
  if (sheet.approvedAt === null) return [];
  return versions
    .filter((one) => one.memberId === sheet.memberId && one.madeAt > sheet.approvedAt! && ((one.day >= sheet.from && one.day <= sheet.to) || versions.some((old) => old.stayId === one.stayId && old.version === one.version - 1 && old.day >= sheet.from && old.day <= sheet.to)))
    .sort((a, b) => b.madeAt - a.madeAt || b.version - a.version)
    .map((after) => ({ after, before: versions.find((one) => one.stayId === after.stayId && one.version === after.version - 1) ?? null }));
}

/* ── the rules, over hours that were worked ───────────────────────────── */

export const workedShift = (setUp: SetUp, stay: Stay, taps: readonly Tap[]): PlannedShift => {
  const breaks = breaksOf(stay, taps);
  const place = placeOf(setUp, stay.memberId);
  return { id: stay.id, memberId: stay.memberId, personId: stay.personId, day: stay.day, zone: place.zone, startsAt: stay.inAt!, endsAt: stay.outAt!, breakMinutes: stay.pause, placeId: place.id, ...(breaks === null ? {} : { breaks }) };
};

/** Every rule the worked hours of a week at a place break, with its numbers. */
export function rulesOver(setUp: SetUp, place: Place, week: string, data: Pick<HoursData, 'stays' | 'taps'>): readonly Warning[] {
  const done = data.stays.filter((stay) => stay.state === 'done' && stay.inAt !== null && stay.outAt !== null);
  const here = new Set(done.filter((stay) => placeOf(setUp, stay.memberId).id === place.id && memberOf(setUp, stay.memberId) !== undefined).map((stay) => stay.id));
  const people = new Set(done.filter((stay) => here.has(stay.id) && stay.day >= week && stay.day <= addDays(week, 6)).map((stay) => stay.personId));
  const found = warningsOf({ shifts: done.filter((stay) => people.has(stay.personId)).map((stay) => workedShift(setUp, stay, data.taps)), numbersOf: numbersOf(setUp), from: week, to: addDays(week, 6), about: (shift) => here.has(shift.id), worked: true, sundays: setUp.settings['preset'] === 'de' });
  const stay = (id: string): Stay | undefined => done.find((one) => one.id === id);
  return found.filter((warning) => {
    // A night between two weeks is said once: in the week of the day that came too early.
    if (warning.until < week || warning.until > addDays(week, 6)) return false;
    // Whether there was a break is a question of its own, with answers of its own.
    if (warning.rule === 'break') return false;
    return !(warning.rule === 'unbroken' && warning.shiftIds.some((id) => stay(id)?.noBreakSeen === true));
  });
}

/** How much a warning is over, in minutes; null where minutes say nothing about it. */
function over(warning: Warning): number | null {
  const [is, set] = [warning.values['is'], warning.values['set']];
  if (warning.rule === 'rest') return Number(set) - Number(is);
  if (warning.rule === 'youngFrom' || warning.rule === 'youngUntil') {
    const minutes = (text: unknown): number => Number(String(text).slice(0, 2)) * 60 + Number(String(text).slice(3, 5));
    const late = minutes(is) - minutes(set);
    // Past midnight is later than any evening.
    return warning.rule === 'youngFrom' ? -late : late < 0 ? late + 24 * 60 : late;
  }
  return ['day', 'dayMost', 'dayWithBreaks', 'unbroken', 'week'].includes(warning.rule) ? Number(is) - Number(set) : null;
}
/**
 * Whether a lead is asked about it. A clock is pressed a few minutes early or
 * late every day: what is over by no more than the minutes set for a break is
 * shown on the person's page and asked of nobody. More than a usual day is
 * no question either while it stays under the most there may be.
 */
export function isAsked(setUp: SetUp, warning: Warning): boolean {
  if (warning.rule === 'day' || warning.rule === 'sunday') return false;
  const by = over(warning);
  return by === null || by > workNumbers(setUp.settings, false).askAfter;
}

/** A key of its own: the numbers of a stay and of a shift may be the same. */
export const knownKey = (warning: Warning): string => `worked|${warning.key}`;

/* ── what a week comes to ─────────────────────────────────────────────── */

export const plannedFor = (shifts: readonly Planned[], memberId: string, from: string, to: string): number => shifts.filter((one) => one.memberId === memberId && one.day >= from && one.day <= to).reduce((sum, one) => sum + one.minutes, 0);
export const sum = <T>(rows: readonly T[], of: (row: T) => number): number => rows.reduce((all, row) => all + of(row), 0);

/** The night the clocks change: how many hours they went on (1) or back (-1) between two moments. */
export function clockMoved(zone: string, from: number, to: number): number {
  return ((offsetAt(zone, to) ?? 0) - (offsetAt(zone, from) ?? 0)) / 60;
}

/** What a correction would make of a stay. */
export function after(setUp: SetUp, stay: Stay | null, correction: Pick<Correction, 'what' | 'inAt' | 'outAt' | 'pause' | 'memberId' | 'day'>): Times | null {
  if (correction.what === 'not-work') return { inAt: stay?.inAt ?? null, outAt: stay?.outAt ?? null, pause: stay?.pause ?? 0, minutes: 0 };
  const [inAt, outAt, pause] = correction.what === 'no-break' ? [stay?.inAt ?? null, stay?.outAt ?? null, 0] : [correction.inAt, correction.outAt, correction.pause];
  if (inAt === null || outAt === null) return null;
  const personId = memberOf(setUp, correction.memberId)?.personId ?? '';
  return { inAt, outAt, pause, minutes: lengthIf(setUp, personId, correction.day, inAt, outAt, pause).minutes };
}

export const momentIso = (at: number): string => isoOf(at);
export { momentOf, weekOf };
