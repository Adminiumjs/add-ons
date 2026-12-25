/**
 * THE HOURS AS THE SCREENS KNOW THEM, read from Adminium's rows. Every id is
 * text, every moment a number, every day `YYYY-MM-DD` on the place's own
 * calendar.
 */
import { counted, yes, type Kind } from '../../ledger/read.ts';
import { workNumbers, type Values as SettingValues, type WorkNumbers } from '../../shared/numbers.ts';
import { addDays, dayAt, dayIn, momentOf, monthEnd, weekOf } from '../../shared/time.ts';
import type { DataFilter, DataRow } from '../shared/host.ts';
import { keptIn, placeIn, type Known, type Place } from '../week/data.ts';
import { listIn, type Ports } from './ports.ts';

export type { Known, Place } from '../week/data.ts';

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
  staffNumber: string;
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
  /** The places whose hours this person clears up. */
  places: readonly Place[];
  /** Everybody at these places, those who left included. */
  members: readonly Member[];
}

export type StayState = 'running' | 'done' | 'asks' | 'void';
export type SheetState = 'open' | 'approved' | 'changed';

/** A stay at work, with the times that count now. */
export interface Stay {
  id: string;
  memberId: string;
  personId: string;
  sheetId: string;
  sheetState: SheetState;
  shiftId: string | null;
  tapId: string | null;
  beganOn: string;
  day: string;
  inAt: number | null;
  outAt: number | null;
  pause: number;
  breakSince: number | null;
  minutes: number;
  noBreakSeen: boolean;
  state: StayState;
  question: string | null;
  askAt: number | null;
  version: number;
  corrected: boolean;
  tapSince: boolean;
  unsure: boolean;
}

/** What a stay's times were at some time, and why. */
export interface Version {
  id: string;
  stayId: string;
  memberId: string;
  version: number;
  state: StayState;
  day: string;
  inAt: number | null;
  outAt: number | null;
  pause: number;
  minutes: number;
  correctionId: string | null;
  madeAt: number;
}

export interface Correction {
  id: string;
  memberId: string;
  stayId: string | null;
  what: 'times' | 'no-break' | 'not-work';
  day: string;
  inAt: number | null;
  outAt: number | null;
  pause: number;
  reason: string;
  state: 'asked' | 'applied' | 'refused' | 'withdrawn';
  askedBy: string | null;
  decidedBy: string | null;
  decidedAt: number | null;
  refusedWhy: string;
}

/** The hours of one person at one place in one week, cut at the end of a month. */
export interface Sheet {
  id: string;
  memberId: string;
  personId: string;
  from: string;
  to: string;
  minutes: number;
  questions: number;
  running: number;
  state: SheetState;
  approvedBy: string | null;
  approvedAt: number | null;
}

export interface Tap {
  id: string;
  memberId: string;
  personId: string;
  kind: Kind;
  /** The moment that counts, and its day at the place. */
  at: number;
  day: string;
  /** What the device said, and when it arrived here. */
  saidAt: number;
  receivedAt: number | null;
  late: boolean;
  breakSaid: boolean;
  unsure: boolean;
  via: string;
  codeRound: string | null;
}

/** A shift as far as hours are concerned. */
export interface Planned {
  id: string;
  placeId: string;
  memberId: string | null;
  personId: string | null;
  jobName: string | null;
  day: string;
  startsAt: number;
  endsAt: number;
  minutes: number;
}

/** A week of a place whose warnings somebody passed. */
export interface PassedIn {
  placeId: string;
  weekOf: string;
  known: readonly Known[];
}

const id = (value: unknown): string | null => (value === null || value === undefined || value === '' ? null : String(value));
const words = (value: unknown): string => (value === null || value === undefined ? '' : String(value));
const whole = (value: unknown): number => (Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0);
const among = <T extends string>(all: readonly T[], value: unknown, otherwise: T): T => all.find((one) => one === value) ?? otherwise;

export const stayIn = (row: DataRow): Stay => ({
  id: String(row['id']),
  memberId: String(row['member_id']),
  personId: String(row['person_id']),
  sheetId: String(row['sheet_id']),
  sheetState: among(['open', 'approved', 'changed'], row['sheet_state'], 'open'),
  shiftId: id(row['shift_id']),
  tapId: id(row['tap_id']),
  beganOn: dayIn(row['began_on']) ?? '',
  day: dayIn(row['day']) ?? '',
  inAt: momentOf(row['in_at']),
  outAt: momentOf(row['out_at']),
  pause: whole(row['break_minutes']),
  breakSince: momentOf(row['break_since']),
  minutes: whole(row['minutes']),
  noBreakSeen: yes(row['no_break_seen']),
  state: among(['running', 'done', 'asks', 'void'], row['state'], 'running'),
  question: id(row['question']),
  askAt: momentOf(row['ask_at']),
  version: whole(row['version']),
  corrected: yes(row['corrected']),
  tapSince: yes(row['tap_since']),
  unsure: yes(row['unsure']),
});

export const versionIn = (row: DataRow): Version => ({
  id: String(row['id']),
  stayId: String(row['stint_id']),
  memberId: String(row['member_id']),
  version: whole(row['version']),
  state: among(['running', 'done', 'asks', 'void'], row['state'], 'done'),
  day: dayIn(row['day']) ?? '',
  inAt: momentOf(row['in_at']),
  outAt: momentOf(row['out_at']),
  pause: whole(row['break_minutes']),
  minutes: whole(row['minutes']),
  correctionId: id(row['correction_id']),
  madeAt: momentOf(row['created_at']) ?? 0,
});

export const correctionIn = (row: DataRow): Correction => ({
  id: String(row['id']),
  memberId: String(row['member_id']),
  stayId: id(row['stint_id']),
  what: among(['times', 'no-break', 'not-work'], row['what'], 'times'),
  day: dayIn(row['day']) ?? '',
  inAt: momentOf(row['in_at']),
  outAt: momentOf(row['out_at']),
  pause: whole(row['break_minutes']),
  reason: words(row['reason']),
  state: among(['asked', 'applied', 'refused', 'withdrawn'], row['state'], 'asked'),
  askedBy: id(row['asked_by']),
  decidedBy: id(row['decided_by']),
  decidedAt: momentOf(row['decided_at']),
  refusedWhy: words(row['refused_why']),
});

export const sheetIn = (row: DataRow): Sheet => ({
  id: String(row['id']),
  memberId: String(row['member_id']),
  personId: String(row['person_id']),
  from: dayIn(row['from_day']) ?? '',
  to: dayIn(row['to_day']) ?? '',
  minutes: whole(row['minutes']),
  questions: whole(row['questions']),
  running: whole(row['running']),
  state: among(['open', 'approved', 'changed'], row['state'], 'open'),
  approvedBy: id(row['approved_by']),
  approvedAt: momentOf(row['approved_at']),
});

export function tapIn(row: DataRow, zone: string): Tap | null {
  const time = counted(row, momentOf);
  if (time === null) return null;
  return {
    id: String(row['id']),
    memberId: String(row['member_id']),
    personId: String(row['person_id']),
    kind: among(['in', 'break', 'back', 'out'], row['kind'], 'in'),
    at: time.at,
    day: dayAt(zone, time.at) ?? '',
    saidAt: momentOf(row['said_at']) ?? time.at,
    receivedAt: momentOf(row['received_at']),
    late: yes(row['late']),
    breakSaid: yes(row['break_said']),
    unsure: time.unsure,
    via: words(row['via']),
    codeRound: id(row['code_round']),
  };
}

export const plannedIn = (row: DataRow): Planned => ({
  id: String(row['id']),
  placeId: String(row['place_id']),
  memberId: id(row['member_id']),
  personId: id(row['person_id']),
  jobName: id(row['job_name']),
  day: dayIn(row['day']) ?? '',
  startsAt: momentOf(row['starts_at']) ?? 0,
  endsAt: momentOf(row['ends_at']) ?? 0,
  minutes: whole(row['planned_minutes']),
});

/** What changes rarely: read when the screen opens, and again when somebody comes back to it. */
export async function loadSetUp(ports: Pick<Ports, 'list'>, reader: Reader): Promise<SetUp> {
  const [places, members] = await Promise.all([ports.list('places'), ports.list('members')]);
  // A lead reaches the places they lead; what they read as a colleague elsewhere is not theirs to change.
  const led = new Set(members.filter((row) => id(row['user_id']) === reader.userId && yes(row['lead']) && yes(row['active'])).map((row) => String(row['place_id'])));
  const mine = places
    .filter((row) => reader.planner || led.has(String(row['id'])))
    // A place that is closed stays in the list, behind the others: its hours are kept as long as anybody's.
    .sort((a, b) => Number(yes(b['active'])) - Number(yes(a['active'])) || words(a['name']).localeCompare(words(b['name'])))
    .map(placeIn);
  if (mine.length === 0) return { reader, settings: {}, places: [], members: [] };
  const here = members.filter((row) => mine.some((place) => place.id === String(row['place_id'])));
  const ids = here.map((row) => String(row['id']));
  const [settings, details, pays] = await Promise.all([ports.list('settings'), listIn(ports, 'member_private', 'member_id', ids), listIn(ports, 'member_pay', 'member_id', ids)]);
  return {
    reader,
    settings: settings[0] ?? {},
    places: mine,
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
          staffNumber: words(pays.find((one) => String(one['member_id']) === String(row['id']))?.['personnel_no']),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name) || Number(a.id) - Number(b.id)),
  };
}

export const memberOf = (setUp: SetUp, memberId: string | null): Member | undefined => (memberId === null ? undefined : setUp.members.find((one) => one.id === memberId));
export const placeOf = (setUp: SetUp, memberId: string): Place => setUp.places.find((one) => one.id === memberOf(setUp, memberId)?.placeId) ?? setUp.places[0]!;
export const isOwn = (setUp: SetUp, memberId: string): boolean => setUp.reader.userId !== '' && memberOf(setUp, memberId)?.userId === setUp.reader.userId;
export const todayAt = (place: Place, now: number): string => dayAt(place.zone, now) ?? dayAt('UTC', now)!;
export const under18 = (setUp: SetUp, personId: string, day: string): boolean => setUp.members.some((one) => one.personId === personId && one.under18Until !== null && day < one.under18Until);
export const numbersOf = (setUp: SetUp): ((personId: string, day: string) => WorkNumbers) => {
  const [adult, young] = [workNumbers(setUp.settings, false), workNumbers(setUp.settings, true)];
  return (personId, day) => (under18(setUp, personId, day) ? young : adult);
};

/** The pieces a week is approved in: cut where a month ends. */
export function piecesOf(first: string): readonly { from: string; to: string }[] {
  const last = addDays(first, 6);
  const end = monthEnd(first);
  return end >= last ? [{ from: first, to: last }] : [{ from: first, to: end }, { from: addDays(end, 1), to: last }];
}

/** Everything the screens say about some days at some places. */
export interface HoursData {
  sheets: readonly Sheet[];
  stays: readonly Stay[];
  versions: readonly Version[];
  corrections: readonly Correction[];
  taps: readonly Tap[];
  shifts: readonly Planned[];
  passed: readonly PassedIn[];
}
export const NOTHING: HoursData = { sheets: [], stays: [], versions: [], corrections: [], taps: [], shifts: [], passed: [] };

const span = (column: string, from: string, to: string): DataFilter[] => [{ column, op: 'gte', value: from }, { column, op: 'lte', value: to }];
/** Each row once, however many questions it answers. */
export const once = <T extends { id: string }>(rows: readonly T[]): T[] => [...new Map(rows.map((row) => [row.id, row])).values()];

/** What was passed with "I know", by place and week. */
export async function loadPassed(ports: Pick<Ports, 'list'>, places: readonly Place[], from: string, to: string): Promise<readonly PassedIn[]> {
  const weeks = await listIn(ports, 'weeks', 'place_id', places.map((one) => one.id), span('week_of', addDays(from, -6), to));
  const kept = await listIn(ports, 'week_private', 'week_id', weeks.map((row) => String(row['id'])));
  return weeks.map((row) => ({ placeId: String(row['place_id']), weekOf: dayIn(row['week_of']) ?? '', known: keptIn(kept.find((one) => String(one['week_id']) === String(row['id']))).known }));
}

const tapsIn = (setUp: SetUp, rows: readonly DataRow[]): Tap[] =>
  rows
    .map((row) => tapIn(row, placeOf(setUp, String(row['member_id'])).zone))
    .filter((tap): tap is Tap => tap !== null)
    .sort((a, b) => a.at - b.at || Number(a.id) - Number(b.id));

/** The hours of some memberships from one day to another, and a week around them: a rest reaches over the edge. */
export async function loadHours(ports: Pick<Ports, 'list'>, setUp: SetUp, members: readonly Member[], from: string, to: string): Promise<HoursData> {
  if (members.length === 0) return NOTHING;
  const ids = members.map((one) => one.id);
  const places = setUp.places.filter((place) => members.some((one) => one.placeId === place.id));
  // The same people elsewhere count for a rest and for the week: what this person reads of it.
  const everywhere = setUp.members.filter((one) => members.some((member) => member.personId === one.personId)).map((one) => one.id);
  const [sheets, stays, versions, asked, taps, shifts, passed] = await Promise.all([
    listIn(ports, 'sheets', 'member_id', ids, [{ column: 'from_day', op: 'lte', value: to }, { column: 'to_day', op: 'gte', value: from }]),
    listIn(ports, 'stints', 'member_id', everywhere, span('day', addDays(from, -7), addDays(to, 7))),
    listIn(ports, 'stint_versions', 'member_id', ids, span('day', addDays(from, -2), addDays(to, 2))),
    listIn(ports, 'corrections', 'member_id', ids, span('day', addDays(from, -2), addDays(to, 2))),
    listIn(ports, 'taps', 'member_id', everywhere, span('said_on', addDays(from, -1), addDays(to, 1))),
    listIn(ports, 'shifts', 'member_id', ids, [{ column: 'state', op: 'eq', value: 'assigned' }, ...span('day', addDays(from, -1), addDays(to, 1))]),
    loadPassed(ports, places, from, to),
  ]);
  return { sheets: sheets.map(sheetIn), stays: stays.map(stayIn), versions: versions.map(versionIn), corrections: asked.map(correctionIn), taps: tapsIn(setUp, taps), shifts: shifts.map(plannedIn), passed };
}

/** How far back open weeks are asked about; a stay without an end is asked about however old it is. */
const BACK = 70;
/** Taps are read for so many days: they say when a break was. */
const TAPS_BACK = 16;

/** Everything that may be a question at some places: the weeks nobody has approved yet, and what is asked. */
export async function loadOpen(ports: Pick<Ports, 'list'>, setUp: SetUp, places: readonly Place[], now: number): Promise<HoursData> {
  const members = setUp.members.filter((one) => places.some((place) => place.id === one.placeId));
  if (members.length === 0) return NOTHING;
  const ids = members.map((one) => one.id);
  const today = places.map((place) => todayAt(place, now)).sort().at(-1)!;
  const [sheetRows, askedRows, askingRows] = await Promise.all([
    listIn(ports, 'sheets', 'member_id', ids, [{ column: 'state', op: 'in', value: ['open', 'changed'] }, { column: 'to_day', op: 'gte', value: addDays(today, -BACK) }]),
    listIn(ports, 'corrections', 'member_id', ids, [{ column: 'state', op: 'eq', value: 'asked' }]),
    listIn(ports, 'stints', 'member_id', ids, [{ column: 'state', op: 'eq', value: 'asks' }]),
  ]);
  const sheets = sheetRows.map(sheetIn);
  const corrections = askedRows.map(correctionIn);
  const asking = askingRows.map(stayIn);
  const from = [today, ...sheets.map((one) => one.from)].sort()[0]!;
  const everywhere = setUp.members.filter((one) => members.some((member) => member.personId === one.personId)).map((one) => one.id);
  // The days before `from` that a question hangs on all the same.
  const older = [...new Set([...asking, ...corrections].map((one) => one.day))].filter((day) => day !== '' && day < from);
  const tapsFrom = from > addDays(today, -TAPS_BACK) ? from : addDays(today, -TAPS_BACK);
  const named = corrections.flatMap((one) => (one.stayId === null ? [] : [one.stayId]));
  const [stays, behind, taps, shifts, passed] = await Promise.all([
    listIn(ports, 'stints', 'member_id', everywhere, [{ column: 'day', op: 'gte', value: addDays(from, -7) }]),
    listIn(ports, 'stints', 'id', named),
    listIn(ports, 'taps', 'member_id', everywhere, [{ column: 'said_on', op: 'gte', value: addDays(tapsFrom, -1) }]),
    listIn(ports, 'shifts', 'member_id', ids, [{ column: 'state', op: 'eq', value: 'assigned' }, ...span('day', addDays(from, -1), addDays(today, 1))]),
    loadPassed(ports, places, from, today),
  ]);
  const seen = once([...stays, ...behind].map(stayIn));
  const known = once([...seen, ...asking]);
  // Where a question is older than what was read above: its own days, and no more.
  const about = known.filter((stay) => stay.beganOn < tapsFrom && (stay.state === 'asks' || stay.tapSince || stay.unsure || (stay.noBreakSeen && !stay.corrected) || corrections.some((one) => one.stayId === stay.id)));
  const olderDays = [...new Set([...about.flatMap((stay) => [addDays(stay.beganOn, -1), stay.beganOn, addDays(stay.beganOn, 1)])])];
  const [moreTaps, moreShifts] = await Promise.all([
    olderDays.length === 0 ? [] : listIn(ports, 'taps', 'said_on', olderDays, [{ column: 'member_id', op: 'in', value: [...new Set(about.map((stay) => stay.memberId))] }]),
    older.length === 0 ? [] : listIn(ports, 'shifts', 'day', older.flatMap((day) => [addDays(day, -1), day]), [{ column: 'state', op: 'eq', value: 'assigned' }]),
  ]);
  return { sheets, stays: known, versions: [], corrections, taps: once(tapsIn(setUp, [...taps, ...moreTaps])).sort((a, b) => a.at - b.at || Number(a.id) - Number(b.id)), shifts: once([...shifts, ...moreShifts].map(plannedIn)), passed };
}

/** The versions and corrections of some stays: what stood there before, and who said what. */
export async function loadHistory(ports: Pick<Ports, 'list'>, stayIds: readonly string[]): Promise<{ versions: readonly Version[]; corrections: readonly Correction[] }> {
  const [versions, corrections] = await Promise.all([listIn(ports, 'stint_versions', 'stint_id', stayIds), listIn(ports, 'corrections', 'stint_id', stayIds)]);
  return { versions: versions.map(versionIn), corrections: corrections.map(correctionIn) };
}

/** The week that is over: what somebody looks at on a Monday. */
export const lastWeek = (place: Place, now: number): string => addDays(weekOf(todayAt(place, now), place.starts), -7);
