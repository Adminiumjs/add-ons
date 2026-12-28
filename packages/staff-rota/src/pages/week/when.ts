/** TIMES ON A PLACE'S CLOCK: from what somebody types to a moment and back. */
import { addDays, dayNumber, HOUR, MINUTE, offsetAt } from '../../shared/time.ts';
import { clockAt } from '../../rules/index.ts';

export { clockAt };

/** `7`, `730`, `7:30`, `7.30`, `07:30` are times; anything else is null. 24:00 is midnight at a shift's end. */
export function timeOf(typed: string): string | null {
  const found = /^\s*(\d{1,2})(?:\s*[:.h]\s*(\d{2})|(\d{2}))?\s*$/i.exec(typed);
  if (found === null) return null;
  const hour = Number(found[1]);
  const minute = Number(found[2] ?? found[3] ?? 0);
  if (minute > 59 || hour > 24 || (hour === 24 && minute > 0)) return null;
  return `${String(hour % 24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/**
 * The moment a clock at the place shows a time on a day. In the night the
 * clocks go back a time is there twice: the first one is meant. In the night
 * they go forward one is missing: it is as long after midnight as it says.
 */
export function momentAt(zone: string, day: string, time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  const plain = dayNumber(day) * 24 * HOUR + hours * HOUR + minutes * MINUTE;
  const offsets = [offsetAt(zone, plain - 24 * HOUR) ?? 0, offsetAt(zone, plain + 24 * HOUR) ?? 0];
  const found = offsets.map((offset) => plain - offset * MINUTE).filter((at) => clockAt(zone, at) === time);
  return found.length > 0 ? Math.min(...found) : plain - offsets[0]! * MINUTE;
}

/** From one time to another: an end that is not after the start is on the day after. */
export function spanOf(zone: string, day: string, from: string, to: string): { startsAt: number; endsAt: number } {
  return { startsAt: momentAt(zone, day, from), endsAt: momentAt(zone, to <= from ? addDays(day, 1) : day, to) };
}

/** The same shift on another day: the same times on the clock, however long that night is. */
export function onDay(shift: { zone: string; startsAt: number; endsAt: number }, day: string): { startsAt: number; endsAt: number } {
  return spanOf(shift.zone, day, clockAt(shift.zone, shift.startsAt), clockAt(shift.zone, shift.endsAt));
}

/** `6:30`, `40:00`: hours and minutes, never a decimal. */
export function hm(minutes: number): string {
  const sign = minutes < 0 ? '-' : '';
  const whole = Math.abs(Math.round(minutes));
  return `${sign}${String(Math.floor(whole / 60))}:${String(whole % 60).padStart(2, '0')}`;
}

/** A length as somebody types it: `0:30`, `30` (minutes), `1:15`. */
export function lengthOf(typed: string): number | null {
  const text = typed.trim();
  if (text === '') return 0;
  const parts = /^(\d{1,2}):(\d{2})$/.exec(text);
  if (parts !== null) return Number(parts[2]) > 59 ? null : Number(parts[1]) * 60 + Number(parts[2]);
  return /^\d{1,3}$/.test(text) ? Number(text) : null;
}
