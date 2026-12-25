/**
 * WHAT THE PHONE KNOWS, read from Adminium's rows. Whatever rights the person
 * has besides, this page is about their own memberships and nothing else.
 */
import { addDays, dayAt, dayIn, HOUR, momentOf, weekOf, type WeekStart } from '../../shared/time.ts';
import type { DataRow } from '../shared/host.ts';
import { answerIn, noteIn, shiftIn, type Note, type Shift } from '../week/data.ts';

export type { Note, Shift };
export type ClockState = 'out' | 'in' | 'break';

/** The person at one of their places. */
export interface Mine {
  id: string;
  placeId: string;
  personId: string;
  name: string;
  lead: boolean;
  active: boolean;
  zone: string;
  starts: WeekStart;
  /** The clock is the same at each of their places. */
  clock: { state: ClockState; since: number | null; askAt: number | null; breakDueAt: number | null };
}
export interface Me {
  userId: string;
  name: string;
  /** Where they work now. */
  mine: readonly Mine[];
  /** Those they have left too: old hours stay theirs to read. */
  all: readonly Mine[];
}

const text = (value: unknown): string => (value === null || value === undefined ? '' : String(value));
const id = (value: unknown): string | null => (value === null || value === undefined || value === '' ? null : String(value));
const yes = (value: unknown): boolean => value === true || value === 1 || value === '1' || value === 'true';
const count = (value: unknown): number => (Number.isFinite(Number(value)) ? Number(value) : 0);

export function meIn(userId: string, rows: readonly DataRow[]): Me {
  const all = rows
    // Once more here: a list that answered wider than it was asked changes nothing.
    .filter((row) => String(row['user_id']) === userId)
    .map((row): Mine => ({
      id: String(row['id']),
      placeId: String(row['place_id']),
      personId: String(row['person_id']),
      name: text(row['short_name']),
      lead: yes(row['lead']),
      active: yes(row['active']),
      zone: text(row['time_zone']) || phoneZone(),
      starts: (['mon', 'sat', 'sun'] as const).find((one) => one === row['week_starts']) ?? 'mon',
      clock: {
        state: (['out', 'in', 'break'] as const).find((one) => one === row['clock_state']) ?? 'out',
        since: momentOf(row['since']),
        askAt: momentOf(row['ask_at']),
        breakDueAt: momentOf(row['break_due_at']),
      },
    }));
  return { userId, name: all[0]?.name ?? '', mine: all.filter((one) => one.active), all };
}

export const membershipIds = (me: Me): readonly string[] => me.mine.map((one) => one.id);
export const everyId = (me: Me): readonly string[] => me.all.map((one) => one.id);
export const placeIds = (me: Me): readonly string[] => [...new Set(me.mine.map((one) => one.placeId))];
export const isMine = (me: Me, memberId: string | null): boolean => memberId !== null && me.all.some((one) => one.id === memberId);
/** The person's own clock: that of the first place where they work, for days no shift says. */
/** The clock of this phone, where no place says which one counts. */
export const phoneZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
export const zoneIn = (me: Me): string => me.mine[0]?.zone ?? me.all[0]?.zone ?? phoneZone();
export const zoneOf = (me: Me, placeId: string): string => me.all.find((one) => one.placeId === placeId)?.zone ?? zoneIn(me);
export const todayIn = (me: Me, now: number): string => dayAt(zoneIn(me), now) ?? dayAt('UTC', now)!;
export const weekIn = (me: Me, day: string): string => weekOf(day, me.mine[0]?.starts ?? 'mon');

export const shiftsIn = (me: Me, rows: readonly DataRow[]): readonly Shift[] => rows.filter((row) => row['week_state'] === 'published' || row['week_state'] === 'past').map((row) => shiftIn(row, (placeId) => zoneOf(me, placeId)));
/** The person's shifts: those that stand, by their beginning. */
export const standing = (me: Me, shifts: readonly Shift[]): readonly Shift[] => shifts.filter((shift) => shift.state === 'assigned' && isMine(me, shift.memberId)).sort((a, b) => a.startsAt - b.startsAt || Number(a.id) - Number(b.id));

/** Who is there with somebody: everybody who shares at least half of the shift. */
export function withWhom(shift: Shift, others: readonly Shift[], nameOf: (personId: string) => string | null): readonly string[] {
  const half = (shift.endsAt - shift.startsAt) / 2;
  const shared = new Map<string, number>();
  for (const one of others) {
    if (one.placeId !== shift.placeId || one.personId === null || one.personId === shift.personId || one.state !== 'assigned') continue;
    const both = Math.min(one.endsAt, shift.endsAt) - Math.max(one.startsAt, shift.startsAt);
    if (both > 0) shared.set(one.personId, (shared.get(one.personId) ?? 0) + both);
  }
  return [...shared].filter(([, both]) => both >= half).flatMap(([personId]) => nameOf(personId) ?? []).sort((a, b) => a.localeCompare(b));
}

/** Something about a shift that its person has not said they have seen. */
export interface Change {
  shiftId: string;
  memberId: string;
  /** What it was when they last knew of it, and what became of it. */
  note: Pick<Note, 'change' | 'was'>;
  /** As it is now, where it is still theirs. */
  now: Shift | null;
  day: string;
}

/** A shift changed three times since somebody looked is one change: from what they knew to what it is. */
export function changesIn(me: Me, noteRows: readonly DataRow[], answerRows: readonly DataRow[], shifts: readonly Shift[], today: string): readonly Change[] {
  const seen = new Map<string, number>();
  for (const answer of answerRows.map(answerIn)) if (answer.what === 'seen') seen.set(`${answer.shiftId} ${answer.memberId}`, Math.max(seen.get(`${answer.shiftId} ${answer.memberId}`) ?? 0, answer.at));
  const open = new Map<string, Note[]>();
  for (const note of noteRows.map(noteIn)) {
    if (note.what !== 'changed' || note.forWhom !== 'person' || !isMine(me, note.memberId)) continue;
    const key = `${note.shiftId} ${note.memberId}`;
    if ((seen.get(key) ?? -1) >= note.at) continue;
    open.set(key, [...(open.get(key) ?? []), note]);
  }
  const out: Change[] = [];
  for (const notes of open.values()) {
    const [first, last] = [notes, notes].map((list, i) => [...list].sort((a, b) => a.at - b.at || Number(a.id) - Number(b.id)).at(i === 0 ? 0 : -1)!) as [Note, Note];
    const now = shifts.find((shift) => shift.id === first.shiftId && shift.memberId === first.memberId && shift.state === 'assigned') ?? null;
    const gone = last.change === 'taken' || last.change === 'cancelled';
    const day = now?.day ?? last.was?.day ?? first.was?.day ?? '';
    if (day < today) continue;
    if (now === null) {
      // Given and taken back before they looked: they never knew of it.
      if (first.change === 'given' && gone) continue;
      // Its new time stands in a week further on than this page reads; the note alone says that something is new.
      out.push({ shiftId: first.shiftId, memberId: first.memberId!, note: { change: gone ? last.change : first.change, was: gone ? (first.was ?? last.was) : first.was }, now: null, day });
      continue;
    }
    const was = first.was;
    const same = first.change !== 'given' && was !== null && was.startsAt === now.startsAt && was.endsAt === now.endsAt && was.jobName === now.jobName && was.breakMinutes === now.breakMinutes;
    if (same) continue;
    out.push({ shiftId: first.shiftId, memberId: first.memberId!, note: { change: first.change === 'given' ? 'given' : 'changed', was }, now, day });
  }
  return out.sort((a, b) => a.day.localeCompare(b.day) || Number(a.shiftId) - Number(b.shiftId));
}

/** What the lead wrote for the person of this shift. */
export const noteFor = (me: Me, noteRows: readonly DataRow[], shiftId: string): string | null => noteRows.map(noteIn).find((note) => note.shiftId === shiftId && note.what === 'note' && note.forWhom === 'person' && isMine(me, note.memberId) && note.text.trim() !== '')?.text ?? null;

export interface Away {
  first: string;
  last: string;
  /** The hours of the first and of the last day, where they are not whole ones. */
  from?: string | null;
  to?: string | null;
}
export const awayIn = (me: Me, rows: readonly DataRow[]): readonly Away[] =>
  rows
    .filter((row) => row['state'] === 'active' && isMine(me, id(row['member_id'])))
    .map((row) => ({
      first: dayIn(row['first_day']) ?? '',
      last: dayIn(row['last_day']) ?? '',
      from: id(row['from_time'])?.slice(0, 5) ?? (row['first_part'] === 'pm' ? '12:00' : null),
      to: id(row['to_time'])?.slice(0, 5) ?? (row['last_part'] === 'am' ? '12:00' : null),
    }));
/** Whether they are away on a day: the hours of it, `''` for all of it, null for not at all. */
export function awayOn(away: readonly Away[], day: string): string | null {
  const on = away.filter((one) => one.first <= day && day <= one.last).map((one) => [day === one.first ? (one.from ?? '00:00') : '00:00', day === one.last ? (one.to ?? '24:00') : '24:00'] as const);
  if (on.length === 0) return null;
  return on.some(([from, to]) => from === '00:00' && to === '24:00') ? '' : on.map(([from, to]) => `${from}–${to}`)[0]!;
}
/** The days from this one on that they are away for the whole of, up to the last of them. */
export function awayUntil(away: readonly Away[], day: string): string | null {
  let last: string | null = null;
  for (let at = day; awayOn(away, at) === ''; at = addDays(at, 1)) last = at;
  return last;
}

export type RequestState = 'asked' | 'agreed' | 'approved' | 'refused' | 'withdrawn' | 'over';
export interface Request {
  id: string;
  kind: 'take' | 'drop' | 'swap';
  state: RequestState;
  shiftId: string;
  otherId: string | null;
  from: string;
  to: string | null;
  note: string;
  why: string;
  askedAt: number;
  answeredAt: number | null;
  /** When the shift begins, and with it the time for an answer ends. */
  beginsAt: number | null;
  agreedBy: string | null;
  agreedAt: number | null;
  answeredBy: string | null;
}
export const requestIn = (row: DataRow): Request => ({
  id: String(row['id']),
  kind: (['take', 'drop', 'swap'] as const).find((one) => one === row['kind']) ?? 'swap',
  state: (['asked', 'agreed', 'approved', 'refused', 'withdrawn', 'over'] as const).find((one) => one === row['state']) ?? 'asked',
  shiftId: String(row['shift_id']),
  otherId: id(row['other_shift_id']),
  from: String(row['from_member']),
  to: id(row['to_member']),
  note: text(row['note']),
  why: text(row['refused_why']),
  askedAt: momentOf(row['created_at']) ?? 0,
  answeredAt: momentOf(row['answered_at']),
  beginsAt: momentOf(row['begins_at']),
  agreedBy: id(row['agreed_by']),
  agreedAt: momentOf(row['agreed_at']),
  answeredBy: id(row['answered_by']),
});
/** Still waiting for somebody. One whose shift has begun is over, also in the minute before Adminium says so. */
export const waiting = (request: Request, now: number): boolean => (request.state === 'asked' || request.state === 'agreed') && (request.beginsAt === null || request.beginsAt > now);
/** Who said no: the colleague, or a lead. Null where the rows do not tell. */
export const refusedBy = (request: Request): 'colleague' | 'lead' | null => (request.kind !== 'swap' ? 'lead' : request.agreedBy === null ? 'colleague' : request.answeredBy === request.agreedBy ? 'colleague' : 'lead');

export interface Stay {
  id: string;
  memberId: string;
  shiftId: string | null;
  sheetId: string | null;
  day: string;
  inAt: number | null;
  outAt: number | null;
  breakMinutes: number;
  breakSince: number | null;
  minutes: number;
  state: 'running' | 'done' | 'asks' | 'void';
  question: 'no-out' | 'no-in' | 'time' | null;
  askAt: number | null;
  corrected: boolean;
}
export const stayIn = (row: DataRow): Stay => ({
  id: String(row['id']),
  memberId: String(row['member_id']),
  shiftId: id(row['shift_id']),
  sheetId: id(row['sheet_id']),
  day: dayIn(row['day']) ?? '',
  inAt: momentOf(row['in_at']),
  outAt: momentOf(row['out_at']),
  breakMinutes: count(row['break_minutes']),
  breakSince: momentOf(row['break_since']),
  minutes: count(row['minutes']),
  state: (['running', 'done', 'asks', 'void'] as const).find((one) => one === row['state']) ?? 'done',
  question: (['no-out', 'no-in', 'time'] as const).find((one) => one === row['question']) ?? null,
  askAt: momentOf(row['ask_at']),
  corrected: yes(row['corrected']),
});
export const staysIn = (me: Me, rows: readonly DataRow[]): readonly Stay[] => rows.map(stayIn).filter((stay) => isMine(me, stay.memberId));
/** In and out again at once: a button pressed by mistake and taken back. No work, and nothing to be counted. */
export const takenBack = (stay: Stay): boolean => stay.state === 'done' && !stay.corrected && stay.inAt !== null && stay.outAt !== null && stay.outAt - stay.inAt <= 60_000 && stay.minutes <= 1;

export interface Correction {
  id: string;
  memberId: string;
  stintId: string | null;
  what: 'times' | 'no-break' | 'not-work';
  day: string;
  inAt: number | null;
  outAt: number | null;
  breakMinutes: number;
  reason: string;
  state: 'asked' | 'applied' | 'refused' | 'withdrawn';
  why: string;
  /** Asked by the person themselves; else a lead changed it. */
  own: boolean;
}
export const correctionsIn = (me: Me, rows: readonly DataRow[]): readonly Correction[] =>
  rows
    .filter((row) => isMine(me, id(row['member_id'])))
    .map((row) => ({
      id: String(row['id']),
      memberId: String(row['member_id']),
      stintId: id(row['stint_id']),
      what: (['times', 'no-break', 'not-work'] as const).find((one) => one === row['what']) ?? 'times',
      day: dayIn(row['day']) ?? '',
      inAt: momentOf(row['in_at']),
      outAt: momentOf(row['out_at']),
      breakMinutes: count(row['break_minutes']),
      reason: text(row['reason']),
      state: (['asked', 'applied', 'refused', 'withdrawn'] as const).find((one) => one === row['state']) ?? 'asked',
      why: text(row['refused_why']),
      own: String(row['asked_by']) === me.userId,
    }));

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
/** A time somebody cannot work, told once, however many places it was told to. */
export interface Cannot {
  ids: readonly string[];
  weekday: number | null;
  day: string | null;
  from: string | null;
  to: string | null;
  until: string | null;
}
export function cannotIn(me: Me, rows: readonly DataRow[], today: string): readonly Cannot[] {
  const out = new Map<string, Cannot>();
  for (const row of rows) {
    if (row['kind'] !== 'cannot' || !isMine(me, id(row['member_id']))) continue;
    const weekday = (WEEKDAYS as readonly string[]).indexOf(text(row['weekday']));
    const one = { weekday: weekday < 0 ? null : weekday, day: dayIn(row['day']), from: id(row['from_time'])?.slice(0, 5) ?? null, to: id(row['to_time'])?.slice(0, 5) ?? null, until: dayIn(row['until']) };
    // What is over says nothing any more.
    if ((one.until ?? one.day ?? today) < today) continue;
    const key = JSON.stringify(one);
    out.set(key, { ...one, ids: [...(out.get(key)?.ids ?? []), String(row['id'])] });
  }
  return [...out.values()].sort((a, b) => (a.day ?? '').localeCompare(b.day ?? '') || (a.weekday ?? 9) - (b.weekday ?? 9) || (a.from ?? '').localeCompare(b.from ?? ''));
}

/** A shift begins this near to a tap: the one somebody came for. The ledger decides by the same number. */
export const NEAR = 3 * HOUR;
