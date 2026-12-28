/**
 * WHAT A PLANNER DOES TO A WEEK. Every act reads what it is about to change
 * once more and stops when somebody else was faster (`Meanwhile`): two people
 * make the same week on two tablets, and neither writes over the other
 * without knowing.
 *
 * A week that is out is changed at once, shift by shift, and each change is a
 * note to the person it concerns. Colleagues read the week as it is now, and
 * nothing that says it was another one before.
 */
import { addDays, dayAt, dayNumber } from '../../shared/time.ts';
import type { DataFilter, DataRow, DataValue } from '../shared/host.ts';
import { memberOf, signatureOf } from './check.ts';
import { keptIn, shiftIn, weekIn, type ChangeKind, type Known, type Note, type Place, type Sent, type SetUp, type Shift, type Week } from './data.ts';
import { Refusal, refusalOf, type Ports, type Values } from './ports.ts';
import { onDay } from './when.ts';

/** Somebody else changed it first. Nothing was saved. */
export class Meanwhile extends Error {
  readonly what: 'shift' | 'week' | 'published' | 'gone';
  readonly by: string | null;
  readonly at: number | null;
  constructor(what: Meanwhile['what'], week?: Week) {
    super(`changed meanwhile: ${what}`);
    this.name = 'Meanwhile';
    this.what = what;
    this.by = week?.publishedBy ?? null;
    this.at = week?.publishedAt ?? null;
  }
}

/** What a shift is: whose, when, doing what. */
export interface Draft {
  memberId: string | null;
  jobId: string | null;
  day: string;
  startsAt: number;
  endsAt: number;
  breakMinutes: number;
}
export type Edit = Partial<Draft>;

const iso = (at: number): string => new Date(at).toISOString();
const key = (id: string | null): DataValue => (id === null ? null : /^\d+$/.test(id) ? Number(id) : id);
const valuesOf = (edit: Edit): Record<string, DataValue> => ({
  ...(edit.memberId === undefined ? {} : { member_id: key(edit.memberId) }),
  ...(edit.jobId === undefined ? {} : { job_id: key(edit.jobId) }),
  ...(edit.day === undefined ? {} : { day: edit.day }),
  ...(edit.startsAt === undefined ? {} : { starts_at: iso(edit.startsAt) }),
  ...(edit.endsAt === undefined ? {} : { ends_at: iso(edit.endsAt) }),
  ...(edit.breakMinutes === undefined ? {} : { break_minutes: edit.breakMinutes }),
});

export const draftOf = (shift: Shift): Draft => ({ memberId: shift.memberId, jobId: shift.jobId, day: shift.day, startsAt: shift.startsAt, endsAt: shift.endsAt, breakMinutes: shift.breakMinutes });
const fresh = (row: DataRow, zone: string): Shift => shiftIn(row, () => zone);

async function weekRow(ports: Ports, placeId: string, weekOf: string): Promise<Week | null> {
  const [row] = await ports.list('weeks', [{ column: 'place_id', op: 'eq', value: key(placeId) }, { column: 'week_of', op: 'eq', value: weekOf }]);
  return row === undefined ? null : weekIn(row);
}

const shiftsOf = async (ports: Ports, week: Week, place: Place): Promise<Shift[]> => (await ports.list('shifts', [{ column: 'week_id', op: 'eq', value: key(week.id) }])).map((row) => fresh(row, place.zone));

/** The week's row, made with its first shift. Two people beginning at once make one week. */
async function theWeek(ports: Ports, place: Place, weekOf: string, seen: Week | null): Promise<Week> {
  let week = await weekRow(ports, place.id, weekOf);
  if (week === null) {
    if (seen !== null) throw new Meanwhile('gone');
    try {
      week = weekIn(await ports.create('weeks', { place_id: key(place.id), week_of: weekOf }));
    } catch (caught) {
      if (refusalOf(caught).code !== 'UNIQUE_VIOLATION') throw caught;
      week = await weekRow(ports, place.id, weekOf);
      if (week === null) throw caught;
    }
  }
  if (week.state !== (seen?.state ?? 'draft')) throw new Meanwhile('published', week);
  return week;
}

/** What somebody is told of a change to a week that is out: what the shift was, and never in words, so that each reads it in their own language. A note that cannot be saved does not take the change back. */
async function tellThem(ports: Ports, shiftId: string, before: Shift | null, after: Draft | null): Promise<boolean> {
  const was = (shift: Shift): Values => ({ was_day: shift.day, was_starts: iso(shift.startsAt), was_ends: iso(shift.endsAt), was_job: shift.jobName, was_break: shift.breakMinutes });
  const notes: { memberId: string; change: ChangeKind; values: Values }[] = [];
  if (before !== null && before.memberId !== null && before.memberId !== after?.memberId) notes.push({ memberId: before.memberId, change: after === null ? 'cancelled' : 'taken', values: was(before) });
  if (after !== null && after.memberId !== null) notes.push(before?.memberId === after.memberId ? { memberId: after.memberId, change: 'changed', values: was(before) } : { memberId: after.memberId, change: 'given', values: {} });
  try {
    for (const note of notes) await ports.create('shift_notes', { shift_id: key(shiftId), member_id: key(note.memberId), for_whom: 'person', what: 'changed', change: note.change, ...note.values });
    return true;
  } catch {
    return false;
  }
}

export interface Saved {
  shift: Shift;
  /** False where the change stands and its note to the person could not be saved. */
  told: boolean;
}

export async function addShift(ports: Ports, place: Place, weekOf: string, seen: Week | null, draft: Draft): Promise<Saved> {
  const week = await theWeek(ports, place, weekOf, seen);
  const out = week.state !== 'draft';
  const values: Values = { week_id: key(week.id), place_id: key(place.id), ...valuesOf(draft), ...(!out ? {} : draft.memberId !== null ? { state: 'assigned' } : { state: 'open', ...(await offerOf(ports, place.id, draft.jobId, null)) }) };
  const shift = fresh(await ports.create('shifts', values), place.zone);
  return { shift, told: out ? await tellThem(ports, shift.id, null, draft) : true };
}

/** The shift as it is now; stops when it is no longer as it was seen. */
async function asSeen(ports: Ports, seen: Shift, week: Week): Promise<void> {
  const row = await ports.get('shifts', seen.id);
  if (row === null) throw new Meanwhile('gone');
  const now = fresh(row, seen.zone);
  if (String(row['week_state'] ?? week.state) !== week.state) throw new Meanwhile('published', (await weekRow(ports, week.placeId, week.weekOf)) ?? undefined);
  if (signatureOf([now]) !== signatureOf([seen])) throw new Meanwhile('shift');
}

async function one(ports: Ports, table: 'shifts' | 'weeks', id: string, values: Values, from: string): Promise<void> {
  const [result] = await ports.changeEach(table, [id], values, from);
  if (result?.ok === true) return;
  if (result?.error?.code === 'STATE_MOVE_REFUSED') throw new Meanwhile('shift');
  throw new Refusal(result?.error ?? { code: 'CLIENT_ERROR', message: '' });
}

/**
 * The mail an open shift of a week that is out is told with: one for those of
 * a job that open within the hour, and another where somebody gave it away.
 * Without one it is open all the same, and stands on the phones.
 */
async function offerOf(ports: Ports, placeId: string, jobId: string | null, givenUpBy: DataValue): Promise<{ offer_id: DataValue } | Record<string, never>> {
  if (jobId === null) return {};
  const filter = (column: string, value: DataValue): DataFilter => (value === null ? { column, op: 'empty' } : { column, op: 'eq', value });
  try {
    const had = await ports.list('offers', [filter('state', 'gathering'), filter('place_id', key(placeId)), filter('job_id', key(jobId)), filter('given_up_by', givenUpBy)]);
    const offer = had.at(-1) ?? (await ports.create('offers', { place_id: key(placeId), job_id: key(jobId), given_up_by: givenUpBy, always: 1 }));
    return { offer_id: offer['id'] as DataValue };
  } catch {
    return {};
  }
}

/** Whoever said they cannot work it, and was told yes: it is not offered to them. Unknown where the requests cannot be read. */
async function cannotWork(ports: Ports, shift: Pick<Shift, 'id' | 'memberId'>): Promise<DataValue> {
  if (shift.memberId === null) return null;
  const filter: DataFilter[] = [
    { column: 'shift_id', op: 'eq', value: key(shift.id) },
    { column: 'from_member', op: 'eq', value: key(shift.memberId) },
    { column: 'kind', op: 'eq', value: 'drop' },
    { column: 'state', op: 'eq', value: 'approved' },
  ];
  const [asked] = await ports.list('requests', filter).catch(() => []);
  return asked === undefined ? null : ((asked['from_person'] as DataValue | undefined) ?? null);
}

/** `givenUpBy`: the person it is taken from because they will not be here; else it is looked up. */
export async function changeShift(ports: Ports, week: Week, seen: Shift, edit: Edit, notes: readonly Note[] = [], givenUpBy: string | null = null): Promise<Saved> {
  await asSeen(ports, seen, week);
  const before = draftOf(seen);
  const after: Draft = { ...before, ...edit };
  const out = week.state !== 'draft';
  // In a week that is not out every shift is a draft; in one that is, a shift is somebody's or open to be asked for.
  const state = seen.state === 'draft' && (!out || after.memberId === null) ? 'draft' : after.memberId === null ? 'open' : 'assigned';
  const offer = state !== 'open' || seen.state === 'open' ? {} : await offerOf(ports, week.placeId, after.jobId, key(givenUpBy) ?? (await cannotWork(ports, seen)));
  await one(ports, 'shifts', seen.id, { ...valuesOf(edit), ...(state === seen.state ? {} : { state }), ...offer }, seen.state);
  // What was written for whoever gets an open shift is now for the one who has it.
  if (before.memberId === null && after.memberId !== null) {
    for (const note of notes) if (note.shiftId === seen.id && note.forWhom === 'person' && note.memberId === null) await ports.update('shift_notes', note.id, { member_id: key(after.memberId) }).catch(() => undefined);
  }
  const row = await ports.get('shifts', seen.id);
  return { shift: row === null ? { ...seen, ...after } : fresh(row, seen.zone), told: out ? await tellThem(ports, seen.id, seen, after) : true };
}

/** A gap in a week that is out, shown to those who can ask for it. */
export async function offerShift(ports: Ports, week: Week, seen: Shift): Promise<void> {
  await asSeen(ports, seen, week);
  if (seen.state === 'draft') await one(ports, 'shifts', seen.id, { state: 'open', ...(week.state === 'published' ? await offerOf(ports, week.placeId, seen.jobId, null) : {}) }, 'draft');
}

/** Out of a week nobody has seen a shift goes for good; out of one that is out it stays, called off, and its person is told. */
export async function takeAway(ports: Ports, week: Week, seen: Shift): Promise<{ told: boolean }> {
  await asSeen(ports, seen, week);
  if (seen.state === 'draft') {
    for (const note of await ports.list('shift_notes', [{ column: 'shift_id', op: 'eq', value: key(seen.id) }])) await ports.remove('shift_notes', String(note['id']));
    await ports.remove('shifts', seen.id);
    return { told: true };
  }
  // Nobody has seen it, though it can no longer be removed: a week whose publishing was cut short.
  await one(ports, 'shifts', seen.id, { state: 'cancelled' }, seen.state);
  return { told: week.state === 'draft' ? true : await tellThem(ports, seen.id, seen, null) };
}

export interface Copied {
  week: Week;
  /** The copy as it was made: what taking it back takes away. */
  shifts: readonly Shift[];
  /** Whose shifts are open now, because they no longer work here. */
  left: readonly string[];
}

/**
 * Another week's shifts, on the same weekdays and at the same times on the
 * clock. The week and all its shifts are one save: of two people who copy at
 * once, one makes the week and the other is told.
 */
export async function copyWeek(ports: Ports, setUp: SetUp, place: Place, from: string, to: string, seen: Week | null): Promise<Copied | null> {
  const source = await weekRow(ports, place.id, from);
  const rows = source === null ? [] : (await shiftsOf(ports, source, place)).filter((shift) => shift.state !== 'cancelled');
  if (rows.length === 0) return null;
  const target = await weekRow(ports, place.id, to);
  if (target !== null) {
    if (target.state !== 'draft') throw new Meanwhile('published', target);
    if (seen === null) throw new Meanwhile('week');
    // An empty week makes room for the copy. One that has a shift by now stays, with what is kept beside it.
    if ((await shiftsOf(ports, target, place)).length > 0) throw new Meanwhile('week');
    try {
      const kept = await keptRow(ports, target.id);
      if (kept !== null) await ports.remove('week_private', String(kept['id']));
      await ports.remove('weeks', target.id);
    } catch {
      throw new Meanwhile('week');
    }
  }
  const later = dayNumber(to) - dayNumber(from);
  const left = new Set<string>();
  const shifts = rows.map((shift): Values => {
    const day = addDays(shift.day, later);
    const member = memberOf(setUp, shift.memberId);
    const stays = member !== undefined && member.active && (member.leftOn === null || member.leftOn >= day);
    if (!stays && member !== undefined) left.add(member.name);
    return { place_id: key(place.id), ...valuesOf({ memberId: stays ? shift.memberId : null, jobId: shift.jobId, day, ...onDay(shift, day), breakMinutes: shift.breakMinutes }) };
  });
  try {
    const week = weekIn(await ports.createWeek({ place_id: key(place.id), week_of: to }, shifts));
    return { week, shifts: await shiftsOf(ports, week, place), left: [...left].sort((a, b) => a.localeCompare(b)) };
  } catch (caught) {
    if (refusalOf(caught).code === 'UNIQUE_VIOLATION') throw new Meanwhile('week');
    throw caught;
  }
}

/** The weeks a copy can be made of, the newest first: what the place had in the two months before. */
export async function weeksBefore(ports: Ports, placeId: string, weekOf: string): Promise<readonly string[]> {
  const rows = await ports.list('weeks', [{ column: 'place_id', op: 'eq', value: key(placeId) }, { column: 'week_of', op: 'lt', value: weekOf }, { column: 'week_of', op: 'gte', value: addDays(weekOf, -63) }]);
  return rows.map((row) => weekIn(row).weekOf).sort().reverse();
}

/** Takes a copy back, as long as it is as it was made: what somebody else planned in it since is never lost. */
export async function emptyWeek(ports: Ports, place: Place, { week, shifts }: Copied, onStep?: (done: number) => void): Promise<void> {
  const now = await weekRow(ports, week.placeId, week.weekOf);
  if (now === null) return;
  if (now.id !== week.id || now.state !== 'draft') throw new Meanwhile('published', now);
  if (signatureOf(await shiftsOf(ports, week, place)) !== signatureOf(shifts)) throw new Meanwhile('week');
  const shiftIds = shifts.map((shift) => shift.id);
  if (shiftIds.length === 0) return;
  for (const note of await ports.list('shift_notes', [{ column: 'shift_id', op: 'in', value: shiftIds.map(key) as never }])) await ports.remove('shift_notes', String(note['id']));
  let done = 0;
  for (const id of shiftIds) {
    await ports.remove('shifts', id);
    onStep?.((done += 1));
  }
}

/** The row beside a week, which nobody on the staff reads. */
const keptRow = async (ports: Ports, weekId: string): Promise<DataRow | null> => (await ports.list('week_private', [{ column: 'week_id', op: 'eq', value: key(weekId) }]))[0] ?? null;
async function keep(ports: Ports, weekId: string, values: Values): Promise<void> {
  let had = await keptRow(ports, weekId);
  if (had === null) {
    try {
      return void (await ports.create('week_private', { week_id: key(weekId), ...values }));
    } catch (caught) {
      // Two people at once: the row is there by now.
      if (refusalOf(caught).code !== 'UNIQUE_VIOLATION') throw caught;
      had = await keptRow(ports, weekId);
      if (had === null) throw new Meanwhile('gone');
    }
  }
  await ports.update('week_private', String(had['id']), values);
}

/** "I know": the rule with its numbers, who and when. What somebody else passed meanwhile stays. */
export async function passWarnings(ports: Ports, week: Week, keys: readonly string[], userId: string, now: number): Promise<readonly Known[]> {
  const { known } = keptIn((await keptRow(ports, week.id)) ?? undefined);
  const next = [...known, ...keys.filter((one) => !known.some((had) => had.key === one)).map((one) => ({ key: one, by: userId, at: iso(now) }))];
  await keep(ports, week.id, { known: JSON.stringify(next) });
  return next;
}

const STEP = 50;
async function moveAll(ports: Ports, shifts: readonly Shift[], state: 'open' | 'assigned', onStep: (count: number) => void): Promise<void> {
  let left = shifts.map((shift) => shift.id);
  for (let round = 0; left.length > 0; round += 1) {
    const part = left.slice(0, STEP);
    const results = await ports.changeEach('shifts', part, { state }, 'draft');
    const refused = results.filter((result) => !result.ok);
    // Somebody else is publishing the same week: where a shift is moved already, it is as it should be.
    const other = refused.find((result) => result.error !== undefined && result.error.code !== 'STATE_MOVE_REFUSED');
    if (other?.error !== undefined) throw new Refusal(other.error);
    const waiting = refused.filter((result) => result.error === undefined).map((result) => result.key);
    if (waiting.length === part.length && round > 40) throw new Refusal({ code: 'CLIENT_ERROR', message: '' });
    onStep(part.length - waiting.length);
    left = [...waiting, ...left.slice(STEP)];
  }
}

export interface Publishing {
  place: Place;
  week: Week;
  /** The shifts as they stood on the screen: what was looked at is what goes out. */
  shifts: readonly Shift[];
  /** Whether gaps are shown to those who can ask for them. */
  offer: boolean;
  onStep?: (done: number, of: number) => void;
}

/**
 * The shifts first, the week last: until the week itself is out nobody on the
 * staff sees any of it, so a publishing that was cut short shows nobody half
 * a week, and pressing again goes on where it stopped.
 */
export async function publishWeek(ports: Ports, { place, week, shifts, offer, onStep }: Publishing): Promise<Week> {
  const read = (): Promise<Shift[]> => shiftsOf(ports, week, place);
  const [now, stored] = await Promise.all([weekRow(ports, place.id, week.weekOf), read()]);
  if (now === null) throw new Meanwhile('gone');
  if (now.state !== 'draft') throw new Meanwhile('published', now);
  if (signatureOf(stored) !== signatureOf(shifts)) throw new Meanwhile('week');
  const drafts = stored.filter((shift) => shift.state === 'draft');
  const [given, gaps] = [drafts.filter((shift) => shift.memberId !== null), offer ? drafts.filter((shift) => shift.memberId === null) : []];
  let done = 0;
  const step = (count: number): void => onStep?.((done += count), given.length + gaps.length);
  await moveAll(ports, given, 'assigned', step);
  await moveAll(ports, gaps, 'open', step);
  const sent = stored.filter((shift) => shift.memberId !== null && shift.state !== 'cancelled').map((shift): Sent => ({ id: shift.id, member: shift.memberId!, from: shift.startsAt, to: shift.endsAt, job: shift.jobId, pause: shift.breakMinutes }));
  // Before the week itself: once it is out, every change is measured against this.
  await keep(ports, week.id, { published_as: JSON.stringify(sent) });
  const outAt = (await keptRow(ports, week.id))?.['went_out_at'] as DataValue | undefined;
  try {
    await one(ports, 'weeks', week.id, { state: 'published', out_at: outAt ?? null }, 'draft');
  } catch (caught) {
    if (caught instanceof Meanwhile) throw new Meanwhile('published', (await weekRow(ports, place.id, week.weekOf)) ?? undefined);
    throw caught;
  }
  // A shift somebody made in the seconds this took: given like the others.
  await moveAll(ports, (await read()).filter((shift) => shift.state === 'draft' && shift.memberId !== null), 'assigned', () => undefined);
  return (await weekRow(ports, place.id, week.weekOf)) ?? now;
}

/** The note a lead keeps on a shift, for its person or for leads only. An empty one is taken away. */
export async function saveNote(ports: Ports, shift: Shift, forWhom: Note['forWhom'], text: string, had: Note | undefined): Promise<void> {
  const words = text.trim();
  if (words === (had?.text ?? '')) return;
  if (had !== undefined && words === '') return ports.remove('shift_notes', had.id);
  if (had !== undefined) return void (await ports.update('shift_notes', had.id, { text: words }));
  await ports.create('shift_notes', { shift_id: key(shift.id), member_id: forWhom === 'person' ? key(shift.memberId) : null, for_whom: forWhom, text: words });
}
export const noteOf = (notes: readonly Note[], shift: Shift, forWhom: Note['forWhom']): Note | undefined => notes.find((note) => note.shiftId === shift.id && note.forWhom === forWhom && note.what === 'note' && (forWhom === 'lead' ? note.memberId === null : note.memberId === shift.memberId));
/** What staff wrote to the lead about this shift. */
export const notesFromStaff = (notes: readonly Note[], shift: Shift): readonly Note[] => notes.filter((note) => note.shiftId === shift.id && note.forWhom === 'lead' && note.memberId !== null && note.what === 'note' && note.text !== '');

export const dayOfMoment = (place: Place, at: number): string => dayAt(place.zone, at) ?? '';
