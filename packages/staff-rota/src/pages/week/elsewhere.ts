/**
 * WHO IS ALREADY BUSY THEN, SOMEWHERE ELSE, for a lead, who reads no other
 * place. Adminium is asked about people of the lead's own place and times,
 * and says yes or nothing: not where, and not from when to when.
 *
 * It is a hint beside a choice. Where it cannot be asked, the week is shown
 * without it.
 */
import { addDays } from '../../shared/time.ts';
import type { PlaceWeek } from './data.ts';
import type { Ports, Values } from './ports.ts';

export interface AskedTime {
  memberId: string;
  day: string;
  startsAt: number;
  endsAt: number;
}

/** An answer holds a minute: a week is read again after every save, and only what is new in it is asked. */
const HOLDS = 60_000;
const MOST = 200;
const answers = new WeakMap<Ports, Map<string, { busy: boolean; at: number }>>();
const iso = (at: number): string => new Date(at).toISOString();
const keyOf = (id: string): string | number => (/^\d+$/.test(id) ? Number(id) : id);

/** For each time asked about, whether the person has a shift at another place then. */
export async function busyThen(ports: Ports, placeId: string, asked: readonly AskedTime[]): Promise<readonly boolean[]> {
  const had = answers.get(ports) ?? new Map<string, { busy: boolean; at: number }>();
  answers.set(ports, had);
  const now = Date.now();
  for (const [name, one] of had) if (now - one.at > HOLDS) had.delete(name);
  const nameOf = (one: AskedTime): string => [placeId, one.memberId, one.startsAt, one.endsAt].join('|');
  const open = [...new Map(asked.filter((one) => one.endsAt > one.startsAt && !had.has(nameOf(one))).map((one) => [nameOf(one), one])).values()];
  for (let from = 0; from < open.length; from += MOST) {
    const part = open.slice(from, from + MOST);
    const lines = part.map((one): Values => ({ member_id: keyOf(one.memberId), day: one.day, day_before: addDays(one.day, -1), day_after: addDays(one.day, 1), starts_at: iso(one.startsAt), ends_at: iso(one.endsAt) }));
    try {
      const busy = new Set(await ports.busy(keyOf(placeId), lines));
      part.forEach((one, i) => had.set(nameOf(one), { busy: busy.has(i), at: now }));
    } catch {
      break;
    }
  }
  return asked.map((one) => had.get(nameOf(one))?.busy === true);
}

/** The given shifts of these weeks whose person is busy at another place then. */
export async function shiftsElsewhere(ports: Ports, weeks: readonly PlaceWeek[]): Promise<ReadonlySet<string>> {
  const out = new Set<string>();
  for (const { place, week, shifts } of weeks) {
    const given = week?.state === 'past' ? [] : shifts.filter((shift) => shift.memberId !== null && shift.state !== 'cancelled');
    if (given.length === 0) continue;
    const busy = await busyThen(ports, place.id, given.map((shift) => ({ memberId: shift.memberId!, day: shift.day, startsAt: shift.startsAt, endsAt: shift.endsAt })));
    given.forEach((shift, i) => (busy[i] === true ? out.add(shift.id) : undefined));
  }
  return out;
}
