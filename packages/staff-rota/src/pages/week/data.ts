/**
 * THE WEEK AS THE SCREENS KNOW IT, read from Adminium's rows. Every id is
 * text, every moment a number, every day `YYYY-MM-DD` on the place's own
 * calendar.
 */
import type { WorkNumbers } from '../../shared/numbers.ts';
import { workNumbers, type Values as SettingValues } from '../../shared/numbers.ts';
import { addDays, dayAt, dayIn, momentOf, weekOf, type WeekStart } from '../../shared/time.ts';
import type { Absence, CannotWork, PlannedShift } from '../../rules/index.ts';
import type { DataFilter, DataRow } from '../shared/host.ts';
import type { Ports } from './ports.ts';

export interface Place {
  id: string;
  name: string;
  zone: string;
  starts: WeekStart;
}
export interface Job {
  id: string;
  name: string;
  /** Its place in the list: the first is drawn without a tint. */
  order: number;
  active: boolean;
}
export interface Template {
  id: string;
  placeId: string | null;
  jobId: string | null;
  name: string;
  starts: string;
  ends: string;
  breakMinutes: number;
}
/** One person at one place. */
export interface Member {
  id: string;
  placeId: string;
  personId: string;
  name: string;
  userId: string | null;
  lead: boolean;
  active: boolean;
  /** Agreed minutes a week at this place; null where nothing is agreed. */
  agreed: number | null;
  under18Until: string | null;
  /** The jobs somebody is trained for; none at all means nobody wrote it down, and nothing is said. */
  jobs: readonly string[];
  /** The last day at work, for those who may read it. */
  leftOn: string | null;
}
export type ShiftState = 'draft' | 'open' | 'assigned' | 'cancelled';
export interface Shift extends PlannedShift {
  weekId: string;
  placeId: string;
  jobId: string | null;
  jobName: string | null;
  state: ShiftState;
  /** Without its break, as Adminium counts it. */
  minutes: number;
  seenAt: number | null;
}
export type WeekState = 'draft' | 'published' | 'past';
/** A warning somebody passed with "I know". */
export interface Known {
  key: string;
  by: string;
  at: string;
}
/** A shift as it stood when the week was published: what a change is measured against. */
export interface Sent {
  id: string;
  member: string;
  from: number;
  to: number;
  job: string | null;
  pause: number;
}
export interface Week {
  id: string;
  placeId: string;
  weekOf: string;
  state: WeekState;
  publishedAt: number | null;
  publishedBy: string | null;
  known: readonly Known[];
  /** Null before the week was published. */
  sent: readonly Sent[] | null;
}
export interface Note {
  id: string;
  shiftId: string;
  memberId: string | null;
  forWhom: 'lead' | 'person';
  what: 'note' | 'seen';
  text: string;
  at: number;
}

/** Who is looking: only what the screens decide by. Rights are Adminium's to judge. */
export interface Reader {
  userId: string;
  /** Reaches every place, and may read when somebody leaves. */
  planner: boolean;
}

export interface SetUp {
  reader: Reader;
  settings: SettingValues;
  /** The places this person makes the week of. */
  places: readonly Place[];
  jobs: readonly Job[];
  templates: readonly Template[];
  /** Everybody at these places, those who left included. */
  members: readonly Member[];
}

/** One place's week, and everything a warning about it needs. */
export interface PlaceWeek {
  place: Place;
  weekOf: string;
  /** Null until the first shift is made. */
  week: Week | null;
  shifts: readonly Shift[];
}
export interface WeekData {
  weeks: readonly PlaceWeek[];
  /** Shifts around these weeks and at other places, as far as this person may read them. */
  around: readonly Shift[];
  away: readonly (Absence & { memberId: string })[];
  cannot: readonly CannotWork[];
  notes: readonly Note[];
}

const id = (value: unknown): string | null => (value === null || value === undefined || value === '' ? null : String(value));
const words = (value: unknown): string => (typeof value === 'string' ? value : value === null || value === undefined ? '' : String(value));
const yes = (value: unknown): boolean => value === true || value === 1 || value === '1' || value === 'true';
const number = (value: unknown): number => (Number.isFinite(Number(value)) ? Number(value) : 0);

export const placeIn = (row: DataRow): Place => ({ id: String(row['id']), name: words(row['name']), zone: words(row['time_zone']) || 'UTC', starts: (['mon', 'sat', 'sun'] as const).find((one) => one === row['week_starts']) ?? 'mon' });

export function shiftIn(row: DataRow, zoneOf: (placeId: string) => string): Shift {
  const placeId = String(row['place_id']);
  const startsAt = momentOf(row['starts_at']) ?? 0;
  const endsAt = momentOf(row['ends_at']) ?? startsAt;
  return {
    id: String(row['id']),
    weekId: String(row['week_id']),
    placeId,
    zone: zoneOf(placeId),
    memberId: id(row['member_id']),
    personId: id(row['person_id']),
    jobId: id(row['job_id']),
    jobName: id(row['job_name']),
    day: dayIn(row['day']) ?? '',
    startsAt,
    endsAt,
    breakMinutes: number(row['break_minutes']),
    minutes: number(row['planned_minutes']),
    state: (['draft', 'open', 'assigned', 'cancelled'] as const).find((one) => one === row['state']) ?? 'draft',
    seenAt: momentOf(row['seen_at']),
  };
}

/** What is kept beside a week: who knows of which warning, and the week as it went out. */
export interface Kept {
  known: readonly Known[];
  sent: readonly Sent[] | null;
}
export function keptIn(value: unknown): Kept {
  let read: unknown = value;
  if (typeof value === 'string') {
    try {
      read = JSON.parse(value);
    } catch {
      read = null;
    }
  }
  const kept = typeof read === 'object' && read !== null ? (read as { known?: unknown; sent?: unknown }) : {};
  const rows = (list: unknown): Record<string, unknown>[] => (Array.isArray(list) ? list.filter((one): one is Record<string, unknown> => typeof one === 'object' && one !== null) : []);
  return {
    known: rows(kept.known).map((one) => ({ key: words(one['key']), by: words(one['by']), at: words(one['at']) })),
    sent: Array.isArray(kept.sent) ? rows(kept.sent).map((one) => ({ id: words(one['id']), member: words(one['member']), from: number(one['from']), to: number(one['to']), job: id(one['job']), pause: number(one['pause']) })) : null,
  };
}
export const keptText = (kept: Kept): string => JSON.stringify(kept);

export const weekIn = (row: DataRow): Week => ({
  id: String(row['id']),
  placeId: String(row['place_id']),
  weekOf: dayIn(row['week_of']) ?? '',
  state: (['draft', 'published', 'past'] as const).find((one) => one === row['state']) ?? 'draft',
  publishedAt: momentOf(row['published_at']),
  publishedBy: id(row['published_by']),
  ...keptIn(row['warnings_known']),
});

const noteIn = (row: DataRow): Note => ({ id: String(row['id']), shiftId: String(row['shift_id']), memberId: id(row['member_id']), forWhom: row['for_whom'] === 'person' ? 'person' : 'lead', what: row['what'] === 'seen' ? 'seen' : 'note', text: words(row['text']), at: momentOf(row['created_at']) ?? 0 });

const inside = (column: string, ids: readonly string[]): DataFilter => ({ column, op: 'in', value: ids });

/** What changes rarely: read when the screen opens, and again when somebody comes back to it. */
export async function loadSetUp(ports: Ports, reader: Reader): Promise<SetUp> {
  const [places, members] = await Promise.all([ports.list('places', [{ column: 'active', op: 'eq', value: true }]), ports.list('members')]);
  // A lead reaches the places they lead; what they read as a colleague elsewhere is not theirs to change.
  const led = new Set(members.filter((row) => id(row['user_id']) === reader.userId && yes(row['lead']) && yes(row['active'])).map((row) => String(row['place_id'])));
  const mine = places.map(placeIn).filter((place) => reader.planner || led.has(place.id)).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  // Somebody who makes no week has no business with the numbers, and is not asked for them.
  if (mine.length === 0) return { reader, settings: {}, places: [], jobs: [], templates: [], members: [] };
  const [settings, jobs, templates] = await Promise.all([ports.list('settings'), ports.list('jobs'), ports.list('shift_templates', [{ column: 'active', op: 'eq', value: true }])]);
  const here = members.filter((row) => mine.some((place) => place.id === String(row['place_id'])));
  const ids = here.map((row) => String(row['id']));
  const [details, trained, persons] = ids.length === 0 ? [[], [], []] : await Promise.all([ports.list('member_private', [inside('member_id', ids)]), ports.list('member_jobs', [inside('member_id', ids)]), reader.planner ? ports.list('person_private', [{ column: 'left_on', op: 'notEmpty' }]) : Promise.resolve([])]);
  return {
    reader,
    settings: settings[0] ?? {},
    places: mine,
    jobs: jobs.map((row) => ({ id: String(row['id']), name: words(row['name']), order: number(row['position']), active: yes(row['active']) })).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)),
    templates: templates.map((row) => ({ id: String(row['id']), placeId: id(row['place_id']), jobId: id(row['job_id']), name: words(row['name']), starts: words(row['starts']), ends: words(row['ends']), breakMinutes: number(row['break_minutes']) })).sort((a, b) => a.starts.localeCompare(b.starts) || a.name.localeCompare(b.name)),
    members: here
      .map((row): Member => {
        const own = details.find((one) => String(one['member_id']) === String(row['id']));
        const agreed = own?.['hours_week'] ?? null;
        return {
          id: String(row['id']),
          placeId: String(row['place_id']),
          personId: String(row['person_id']),
          name: words(row['short_name']),
          userId: id(row['user_id']),
          lead: yes(row['lead']),
          active: yes(row['active']),
          agreed: agreed === null ? null : Math.round(Number(agreed) * 60),
          under18Until: dayIn(own?.['under_18_until']),
          jobs: trained.filter((one) => String(one['member_id']) === String(row['id'])).map((one) => String(one['job_id'])),
          leftOn: dayIn(persons.find((one) => String(one['person_id']) === String(row['person_id']))?.['left_on']),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
  };
}

/** The week around a day at some places. `day` is any day of it: two places may begin their weeks on different days. */
export async function loadWeek(ports: Ports, setUp: SetUp, places: readonly Place[], day: string): Promise<WeekData> {
  if (places.length === 0) return { weeks: [], around: [], away: [], cannot: [], notes: [] };
  const starts = places.map((place) => ({ place, weekOf: weekOf(day, place.starts) }));
  const first = starts.map((one) => one.weekOf).sort()[0]!;
  const last = addDays(starts.map((one) => one.weekOf).sort().at(-1)!, 6);
  const members = setUp.members.filter((one) => places.some((place) => place.id === one.placeId));
  const memberIds = members.map((one) => one.id);
  const personIds = [...new Set(members.map((one) => one.personId))];
  const placeIds = places.map((place) => place.id);
  const window: DataFilter[] = [{ column: 'day', op: 'gte', value: addDays(first, -7) }, { column: 'day', op: 'lte', value: addDays(last, 7) }];
  const none = Promise.resolve([] as readonly DataRow[]);
  const [weekRows, shiftRows, otherRows, awayRows, cannotRows] = await Promise.all([
    ports.list('weeks', [inside('place_id', placeIds), inside('week_of', [...new Set(starts.map((one) => one.weekOf))])]),
    ports.list('shifts', [inside('place_id', placeIds), ...window]),
    // Somebody with two places: their other shifts, as far as this person may read them.
    personIds.length === 0 ? none : ports.list('shifts', [inside('person_id', personIds), ...(placeIds.length === 1 ? [{ column: 'place_id', op: 'neq' as const, value: placeIds[0]! }] : []), ...window]),
    memberIds.length === 0 ? none : ports.list('away', [inside('member_id', memberIds), { column: 'state', op: 'eq', value: 'active' }, { column: 'last_day', op: 'gte', value: first }, { column: 'first_day', op: 'lte', value: last }]),
    memberIds.length === 0 ? none : ports.list('availability', [inside('member_id', memberIds), { column: 'kind', op: 'eq', value: 'cannot' }]),
  ]);
  const zoneOf = (placeId: string): string => setUp.places.find((place) => place.id === placeId)?.zone ?? places[0]!.zone;
  const seen = new Set<string>();
  const shifts = [...shiftRows, ...otherRows].map((row) => shiftIn(row, zoneOf)).filter((shift) => !seen.has(shift.id) && seen.add(shift.id) !== undefined);
  const weeks = starts.map(({ place, weekOf: from }): PlaceWeek => {
    const row = weekRows.map(weekIn).find((week) => week.placeId === place.id && week.weekOf === from) ?? null;
    return { place, weekOf: from, week: row, shifts: row === null ? [] : shifts.filter((shift) => shift.weekId === row.id).sort((a, b) => a.startsAt - b.startsAt || Number(a.id) - Number(b.id)) };
  });
  const own = new Set(weeks.flatMap((one) => one.shifts.map((shift) => shift.id)));
  const numbers = [...own].map(Number);
  const notes = numbers.length === 0 ? [] : (await ports.list('shift_notes', [{ column: 'shift_id', op: 'gte', value: Math.min(...numbers) }, { column: 'shift_id', op: 'lte', value: Math.max(...numbers) }])).map(noteIn).filter((note) => own.has(note.shiftId));
  const personOf = (memberId: unknown): string => members.find((one) => one.id === String(memberId))?.personId ?? '';
  const part = (value: unknown): 'full' | 'am' | 'pm' => (value === 'am' || value === 'pm' ? value : 'full');
  const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  return {
    weeks,
    around: shifts.filter((shift) => !own.has(shift.id) && shift.state !== 'cancelled'),
    away: awayRows.map((row) => ({ memberId: String(row['member_id']), personId: personOf(row['member_id']), first: dayIn(row['first_day']) ?? '', last: dayIn(row['last_day']) ?? '', firstPart: part(row['first_part']), lastPart: part(row['last_part']) })),
    cannot: cannotRows.map((row): CannotWork => {
      const [on, every, from, to, until] = [dayIn(row['day']), DAYS.indexOf(words(row['weekday'])), id(row['from_time']), id(row['to_time']), dayIn(row['until'])];
      return { personId: personOf(row['member_id']), ...(on !== null ? { day: on } : { weekday: every }), ...(from === null ? {} : { from }), ...(to === null ? {} : { to }), ...(until === null ? {} : { until }) };
    }),
    notes,
  };
}

export const under18 = (setUp: SetUp, personId: string, day: string): boolean => setUp.members.some((one) => one.personId === personId && one.under18Until !== null && day < one.under18Until);
export const numbersFor = (setUp: SetUp) => {
  const [adult, young] = [workNumbers(setUp.settings, false), workNumbers(setUp.settings, true)];
  return (personId: string, day: string): WorkNumbers => (under18(setUp, personId, day) ? young : adult);
};
export const todayAt = (place: Place, now: number): string => dayAt(place.zone, now) ?? dayAt('UTC', now)!;
export const daysOf = (from: string): readonly string[] => Array.from({ length: 7 }, (_, i) => addDays(from, i));
