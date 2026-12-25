/**
 * THE WEEK AS THE SCREENS KNOW IT, read from Adminium's rows. Every id is
 * text, every moment a number, every day `YYYY-MM-DD` on the place's own
 * calendar.
 */
import type { WorkNumbers } from '../../shared/numbers.ts';
import { workNumbers, type Values as SettingValues } from '../../shared/numbers.ts';
import { addDays, dayAt, dayIn, hereZone, momentOf, weekOf, type WeekStart } from '../../shared/time.ts';
import type { Absence, CannotWork, PlannedShift } from '../../rules/index.ts';
import { absenceIn } from '../shared/away.ts';
import type { DataFilter, DataRow } from '../shared/host.ts';
import { shiftsElsewhere } from './elsewhere.ts';
import type { Ports } from './ports.ts';

export interface Place {
  id: string;
  name: string;
  zone: string;
  starts: WeekStart;
  /** The first day people clocked there; null where nobody does. */
  clocksSince?: string | null;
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
  /** The last day at work. */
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
  /** How many ask for it and have no answer yet; never who. */
  asked: number;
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
/** What became of somebody's shift after the week went out: given to them, other than before, not theirs any more, or cancelled. */
export type ChangeKind = 'given' | 'changed' | 'taken' | 'cancelled';
/** A shift as it was before a change. What it is now stands in the shift itself. */
export interface Was {
  day: string;
  startsAt: number;
  endsAt: number;
  breakMinutes: number;
  jobName: string | null;
}
export interface Note {
  id: string;
  shiftId: string;
  memberId: string | null;
  forWhom: 'lead' | 'person';
  /** `seen` and what staff write are answers of theirs (`shift_answers`); the rest a lead or a planner wrote. */
  what: 'note' | 'changed' | 'seen';
  text: string;
  at: number;
  /** Of a `changed` one only. */
  change: ChangeKind | null;
  was: Was | null;
}

/** Who is looking: only what the screens decide by. Rights are Adminium's to judge. */
export interface Reader {
  userId: string;
  /** Reaches every place. */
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
  away: readonly (Absence & { id: string; memberId: string; byHand: boolean })[];
  cannot: readonly CannotWork[];
  notes: readonly Note[];
  /** The shifts of these weeks whose person has another one then at a place this person may not read. */
  elsewhere: ReadonlySet<string>;
}

const id = (value: unknown): string | null => (value === null || value === undefined || value === '' ? null : String(value));
const words = (value: unknown): string => (typeof value === 'string' ? value : value === null || value === undefined ? '' : String(value));
const yes = (value: unknown): boolean => value === true || value === 1 || value === '1' || value === 'true';
const number = (value: unknown): number => (Number.isFinite(Number(value)) ? Number(value) : 0);

export const placeIn = (row: DataRow): Place => ({ id: String(row['id']), name: words(row['name']), zone: words(row['time_zone']) || hereZone(), starts: (['mon', 'sat', 'sun'] as const).find((one) => one === row['week_starts']) ?? 'mon', clocksSince: dayIn(row['clocks_since']) });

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
    asked: number(row['asked']),
    state: (['draft', 'open', 'assigned', 'cancelled'] as const).find((one) => one === row['state']) ?? 'draft',
  };
}

/** What is kept beside a week (`week_private`): who knows of which warning, and the week as it went out. Whoever reads the week does not read this. */
export interface Kept {
  known: readonly Known[];
  sent: readonly Sent[] | null;
}
export function keptIn(row: DataRow | undefined): Kept {
  const rows = (value: unknown): Record<string, unknown>[] | null => {
    let read: unknown = value;
    if (typeof value === 'string') {
      try {
        read = JSON.parse(value);
      } catch {
        read = null;
      }
    }
    return Array.isArray(read) ? read.filter((one): one is Record<string, unknown> => typeof one === 'object' && one !== null) : null;
  };
  return {
    known: (rows(row?.['known']) ?? []).map((one) => ({ key: words(one['key']), by: words(one['by']), at: words(one['at']) })),
    sent: rows(row?.['published_as'])?.map((one) => ({ id: words(one['id']), member: words(one['member']), from: number(one['from']), to: number(one['to']), job: id(one['job']), pause: number(one['pause']) })) ?? null,
  };
}

/** A week with what is kept beside it, where that was read too. A week that is not out was sent to nobody, whatever a publishing that was cut short left behind. */
export const weekIn = (row: DataRow, kept?: DataRow): Week => ({
  id: String(row['id']),
  placeId: String(row['place_id']),
  weekOf: dayIn(row['week_of']) ?? '',
  state: (['draft', 'published', 'past'] as const).find((one) => one === row['state']) ?? 'draft',
  publishedAt: momentOf(row['published_at']),
  publishedBy: id(row['published_by']),
  known: keptIn(kept).known,
  sent: row['state'] === 'published' || row['state'] === 'past' ? keptIn(kept).sent : null,
});

export function noteIn(row: DataRow): Note {
  const what = row['what'] === 'changed' ? 'changed' : 'note';
  const [day, startsAt, endsAt] = [dayIn(row['was_day']), momentOf(row['was_starts']), momentOf(row['was_ends'])];
  return {
    id: String(row['id']),
    shiftId: String(row['shift_id']),
    memberId: id(row['member_id']),
    forWhom: row['for_whom'] === 'person' ? 'person' : 'lead',
    what,
    text: words(row['text']),
    at: momentOf(row['created_at']) ?? 0,
    change: what !== 'changed' ? null : ((['given', 'changed', 'taken', 'cancelled'] as const).find((one) => one === row['change']) ?? 'changed'),
    was: what !== 'changed' || day === null || startsAt === null || endsAt === null ? null : { day, startsAt, endsAt, breakMinutes: number(row['was_break']), jobName: id(row['was_job']) },
  };
}

/** What the person of a shift said to the lead. */
export const answerIn = (row: DataRow): Note => ({ id: `answer ${String(row['id'])}`, shiftId: String(row['shift_id']), memberId: id(row['member_id']), forWhom: 'lead', what: row['what'] === 'seen' ? 'seen' : 'note', text: words(row['text']), at: momentOf(row['created_at']) ?? 0, change: null, was: null });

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
  const [details, trained] = ids.length === 0 ? [[], []] : await Promise.all([ports.list('member_private', [inside('member_id', ids)]), ports.list('member_jobs', [inside('member_id', ids)])]);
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
          leftOn: dayIn(row['left_on']),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
  };
}

/** The week around a day at some places. `day` is any day of it: two places may begin their weeks on different days. */
export async function loadWeek(ports: Ports, setUp: SetUp, places: readonly Place[], day: string): Promise<WeekData> {
  if (places.length === 0) return { weeks: [], around: [], away: [], cannot: [], notes: [], elsewhere: new Set() };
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
  const keptRows = weekRows.length === 0 ? [] : await ports.list('week_private', [inside('week_id', weekRows.map((row) => String(row['id'])))]);
  const weeks = starts.map(({ place, weekOf: from }): PlaceWeek => {
    const row = weekRows.map((one) => weekIn(one, keptRows.find((kept) => String(kept['week_id']) === String(one['id'])))).find((week) => week.placeId === place.id && week.weekOf === from) ?? null;
    return { place, weekOf: from, week: row, shifts: row === null ? [] : shifts.filter((shift) => shift.weekId === row.id).sort((a, b) => a.startsAt - b.startsAt || Number(a.id) - Number(b.id)) };
  });
  const own = new Set(weeks.flatMap((one) => one.shifts.map((shift) => shift.id)));
  const numbers = [...own].map(Number);
  const onThese: DataFilter[] = numbers.length === 0 ? [] : [{ column: 'shift_id', op: 'gte', value: Math.min(...numbers) }, { column: 'shift_id', op: 'lte', value: Math.max(...numbers) }];
  const [noteRows, answerRows, elsewhere] = await Promise.all([
    numbers.length === 0 ? none : ports.list('shift_notes', onThese),
    numbers.length === 0 ? none : ports.list('shift_answers', onThese),
    // A planner reads every place, and sees for themselves.
    setUp.reader.planner ? new Set<string>() : shiftsElsewhere(ports, weeks),
  ]);
  const notes = [...noteRows.map(noteIn), ...answerRows.map(answerIn)].filter((note) => own.has(note.shiftId));
  const personOf = (memberId: unknown): string => members.find((one) => one.id === String(memberId))?.personId ?? '';
  const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  return {
    weeks,
    around: shifts.filter((shift) => !own.has(shift.id) && shift.state !== 'cancelled'),
    away: awayRows.map((row) => ({ id: String(row['id']), memberId: String(row['member_id']), personId: personOf(row['member_id']), ...absenceIn(row) })),
    cannot: cannotRows.map((row): CannotWork => {
      const [on, every, from, to, until] = [dayIn(row['day']), DAYS.indexOf(words(row['weekday'])), id(row['from_time']), id(row['to_time']), dayIn(row['until'])];
      return { personId: personOf(row['member_id']), ...(on !== null ? { day: on } : { weekday: every }), ...(from === null ? {} : { from }), ...(to === null ? {} : { to }), ...(until === null ? {} : { until }) };
    }),
    notes,
    elsewhere,
  };
}

export const under18 = (setUp: SetUp, personId: string, day: string): boolean => setUp.members.some((one) => one.personId === personId && one.under18Until !== null && day < one.under18Until);
export const numbersFor = (setUp: SetUp) => {
  const [adult, young] = [workNumbers(setUp.settings, false), workNumbers(setUp.settings, true)];
  return (personId: string, day: string): WorkNumbers => (under18(setUp, personId, day) ? young : adult);
};
export const todayAt = (place: Place, now: number): string => dayAt(place.zone, now) ?? dayAt('UTC', now)!;
export const daysOf = (from: string): readonly string[] => Array.from({ length: 7 }, (_, i) => addDays(from, i));
