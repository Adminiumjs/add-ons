/**
 * WHAT NOBODY WOULD NOTICE: a shift somebody was given and nobody clocked,
 * and hours that arrived long after they were worked, or that no shift is
 * near. Both are asked about once, in the week they belong to; an answer
 * that changes no hours is kept with who gave it. Pure.
 */
import { awayOnDay, clockAt } from '../../rules/index.ts';
import { addDays, dayAt, HOUR, MINUTE, weekOf } from '../../shared/time.ts';
import { ASKED_BACK, ROTA_BACK, memberOf, placeOf, todayAt, type Away, type HoursData, type Place, type Planned, type SetUp, type Stay } from './data.ts';
import { shiftOf, tapsOf } from './work.ts';

/** A phone without a signal for a shift is nothing to ask about. */
export const LATE_AFTER = 12 * HOUR;

/** "Was not here", and "yes, these hours are right": kept beside the week, like every "I know". */
export const absentKey = (shiftId: string): string => `absent|${shiftId}`;
export const rightKey = (stay: Pick<Stay, 'id' | 'version'>): string => `right|${stay.id}|${String(stay.version)}`;
export const knownFor = (data: Pick<HoursData, 'passed'>, placeId: string, week: string, key: string): { by: string } | null => data.passed.filter((one) => one.placeId === placeId && one.weekOf === week).flatMap((one) => one.known).find((one) => one.key === key) ?? null;

export interface Doubt {
  /** How long after it was made the last press arrived, in hours. */
  late: number | null;
  noShift: boolean;
  /** Before the person was on the rota at all. */
  before: boolean;
  /** The pay file for that day was made before the press arrived. */
  paid: boolean;
}

export function doubtOf(setUp: SetUp, stay: Stay, data: HoursData): Doubt | null {
  if (stay.corrected || stay.state === 'void' || stay.state === 'running' || stay.sheetState === 'approved') return null;
  const member = memberOf(setUp, stay.memberId);
  if (member === undefined) return null;
  // Pressed and taken back at once: nobody was at work.
  if (stay.inAt !== null && stay.outAt !== null && stay.outAt - stay.inAt <= 2 * MINUTE) return null;
  const place = placeOf(setUp, stay.memberId);
  const week = weekOf(stay.day, place.starts);
  const taps = tapsOf(stay, data.taps).filter((tap) => tap.receivedAt !== null);
  const longest = Math.max(0, ...taps.map((tap) => tap.receivedAt! - tap.at));
  const late = longest > LATE_AFTER ? Math.floor(longest / HOUR) : null;
  // Somebody who is never on the rota, like an owner who helps out, has no shift near on any day: that says nothing.
  const onRota = data.shifts.some((shift) => shift.placeId === place.id && memberOf(setUp, shift.memberId)?.personId === stay.personId && shift.day >= addDays(week, -ROTA_BACK) && shift.day <= addDays(week, 6));
  const noShift = stay.state === 'done' && stay.shiftId === null && shiftOf(stay, data.shifts) === null && onRota;
  const before = member.since !== null && stay.day < member.since && taps.some((tap) => tap.late);
  const paid = data.files.some((file) => file.from <= stay.day && file.to >= stay.day && (file.placeId === null || file.placeId === place.id) && taps.some((tap) => tap.receivedAt! > file.madeAt));
  return late === null && !noShift && !before && !paid ? null : { late, noShift, before, paid };
}

/** Away for the whole of a shift: then nobody wonders where they were. */
export function awayFor(shift: Planned, zone: string, away: Away): boolean {
  const last = dayAt(zone, shift.endsAt - 1) ?? shift.day;
  for (let day = shift.day; day <= last; day = addDays(day, 1)) {
    if (day < away.first || day > away.last) return false;
    const [from, to] = awayOnDay(away, day);
    if (from > (day === shift.day ? clockAt(zone, shift.startsAt) : '00:00') || to < (day === last && dayAt(zone, shift.endsAt) === day ? clockAt(zone, shift.endsAt) : '24:00')) return false;
  }
  return true;
}

/** From which day of a week the clock is in use at a place; null where nobody clocked at all. */
function clockedFrom(setUp: SetUp, place: Place, week: string, data: HoursData): string | null {
  const days = data.stays.filter((stay) => stay.state !== 'void' && memberOf(setUp, stay.memberId)?.placeId === place.id).map((stay) => stay.day);
  const [from, to] = [addDays(week, -7), addDays(week, -1)];
  if (days.some((day) => day >= from && day <= to) || data.sheets.some((sheet) => sheet.minutes > 0 && sheet.from <= to && sheet.to >= from && memberOf(setUp, sheet.memberId)?.placeId === place.id)) return week;
  return days.filter((day) => day >= week && day <= addDays(week, 6)).sort()[0] ?? null;
}

/** Whether somebody was at work in a shift, or at another time of its day that no shift of theirs explains. */
function workedIn(shift: Planned, stays: readonly Stay[], shifts: readonly Planned[]): boolean {
  return stays.some((stay) => {
    if (stay.state === 'void') return stay.corrected && (stay.shiftId === shift.id || stay.day === shift.day);
    const its = stay.shiftId ?? shiftOf(stay, shifts)?.id ?? null;
    if (its === shift.id) return true;
    const begins = stay.inAt ?? stay.outAt;
    const ends = stay.outAt ?? stay.askAt ?? stay.inAt;
    if (begins !== null && ends !== null && begins < shift.endsAt && ends > shift.startsAt) return true;
    return its === null && stay.day === shift.day;
  });
}

/**
 * Shifts the list at eight would name, and this page does not ask about: their
 * person was away, or at work at another time of that day, or somebody has
 * answered. The list looks at one row at a time, so the page tells it.
 */
export function answeredFor(setUp: SetUp, places: readonly Place[], data: HoursData, now: number): readonly Planned[] {
  const asked = new Set(unclockedIn(setUp, places, data, now).map((shift) => shift.id));
  return places
    .flatMap((place) => {
      const [today, since] = [todayAt(place, now), place.clocksSince ?? null];
      if (since === null) return [];
      return data.shifts.filter(
        (shift) =>
          shift.placeId === place.id &&
          shift.memberId !== null &&
          shift.unclocked !== false &&
          shift.day >= since &&
          shift.day >= addDays(today, -ASKED_BACK) &&
          shift.day < today &&
          shift.endsAt <= now &&
          !asked.has(shift.id) &&
          !data.stays.some((stay) => stay.shiftId === shift.id) &&
          // Asked about, and not decided: a no would bring the question back.
          !data.corrections.some((one) => one.memberId === shift.memberId && one.stayId === null && one.day === shift.day && one.state === 'asked'),
      );
    });
}

/** Shifts that are over, of days before today, that nobody clocked and nobody has answered for. */
export function unclockedIn(setUp: SetUp, places: readonly Place[], data: HoursData, now: number): readonly Planned[] {
  return places.flatMap((place) => {
    const today = todayAt(place, now);
    const from = new Map<string, string | null>();
    return data.shifts.filter((shift) => {
      const member = memberOf(setUp, shift.memberId);
      if (member === undefined || member.placeId !== place.id || shift.day >= today || shift.endsAt > now || shift.day < addDays(today, -ASKED_BACK)) return false;
      const week = weekOf(shift.day, place.starts);
      if (!from.has(week)) from.set(week, clockedFrom(setUp, place, week, data));
      const first = from.get(week) ?? null;
      if (first === null || shift.day < first) return false;
      if (data.sheets.some((sheet) => sheet.memberId === member.id && sheet.from <= shift.day && sheet.to >= shift.day && sheet.state === 'approved')) return false;
      if (knownFor(data, place.id, week, absentKey(shift.id)) !== null) return false;
      // Somebody said they were here: that is answered, or was answered with no.
      if (data.corrections.some((one) => one.memberId === member.id && one.stayId === null && one.day === shift.day && (one.state === 'asked' || one.state === 'refused'))) return false;
      if (data.away.some((one) => memberOf(setUp, one.memberId)?.personId === member.personId && awayFor(shift, place.zone, one))) return false;
      return !workedIn(shift, data.stays.filter((stay) => stay.personId === member.personId), data.shifts);
    });
  });
}
