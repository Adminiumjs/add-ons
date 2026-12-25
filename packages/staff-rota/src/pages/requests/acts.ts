/**
 * A YES AND A NO. A yes is said to the request first, and only from the state
 * it was seen in: of two leads who press at once one is told. Then the week is
 * changed, shift by shift, as a planner would change it, with a note to each
 * person. Where Adminium has moved the shifts itself with the yes, only the
 * notes are left to write; and where the line broke in between, "Finish"
 * does the rest.
 */
import type { DataFilter, DataRow, DataValue } from '../shared/host.ts';
import { requestIn, type Request } from '../me/mine.ts';
import { changeShift, Meanwhile } from '../week/acts.ts';
import { signatureOf } from '../week/check.ts';
import { noteIn, shiftIn, weekIn, type Shift } from '../week/data.ts';
import { Refusal, type Ports, type Values } from '../week/ports.ts';
import { holds, keyIn } from './data.ts';

export interface RequestPorts extends Ports {
  /** One request moved on, and only from the state it was seen in. */
  answer: (id: string, from: string, values: Values) => Promise<void>;
}

/** Somebody else answered it first, or the person took it back. */
export class Answered extends Error {
  override readonly name = 'Answered';
}
/** The shifts are not whose they were. Nothing was changed. */
export class Gone extends Error {
  override readonly name = 'Gone';
}

const is = (column: string, value: DataValue): DataFilter => ({ column, op: 'eq', value });
const read = async (ports: Ports, id: string, zone: string): Promise<Shift | null> => {
  const row: DataRow | null = await ports.get('shifts', id);
  return row === null ? null : shiftIn(row, () => zone);
};
const iso = (at: number): string => new Date(at).toISOString();

async function say(ports: RequestPorts, request: Request, values: Values): Promise<void> {
  try {
    await ports.answer(request.id, request.state, values);
  } catch (caught) {
    if (!(caught instanceof Refusal)) throw caught;
    const { code } = caught.said;
    if (code === 'EXCHANGE_STALE') throw new Gone(code);
    if (code === 'STATE_MOVE_REFUSED' || code === 'ROW_CHANGED' || code === 'NOT_FOUND') throw new Answered(code);
    throw caught;
  }
}

/** Gives a shift to somebody, or finds that they have it already and only tells the two it concerns. */
async function give(ports: Ports, seen: Shift, to: string): Promise<boolean> {
  const now = await read(ports, seen.id, seen.zone);
  if (now === null) throw new Meanwhile('gone');
  if (now.memberId !== to) {
    if (signatureOf([now]) !== signatureOf([seen])) throw new Meanwhile('shift');
    const row = await ports.get('weeks', seen.weekId);
    if (row === null) throw new Meanwhile('gone');
    const notes = (await ports.list('shift_notes', [is('shift_id', keyIn(seen.id))])).map(noteIn);
    return (await changeShift(ports, weekIn(row), now, { memberId: to }, notes)).told;
  }
  const notes = (await ports.list('shift_notes', [is('shift_id', keyIn(seen.id)), is('what', 'changed')])).map(noteIn).sort((a, b) => b.at - a.at || Number(b.id) - Number(a.id));
  const last = (memberId: string): string | null => notes.find((note) => note.memberId === memberId)?.change ?? null;
  try {
    if (seen.memberId !== null && seen.memberId !== to && last(seen.memberId) !== 'taken')
      await ports.create('shift_notes', { shift_id: keyIn(seen.id), member_id: keyIn(seen.memberId), for_whom: 'person', what: 'changed', change: 'taken', was_day: seen.day, was_starts: iso(seen.startsAt), was_ends: iso(seen.endsAt), was_job: seen.jobName, was_break: seen.breakMinutes });
    if (last(to) !== 'given') await ports.create('shift_notes', { shift_id: keyIn(seen.id), member_id: keyIn(to), for_whom: 'person', what: 'changed', change: 'given' });
    return true;
  } catch {
    return false;
  }
}

/** The shifts of a request, each with who gets it. `to`: who gets one that was given away. */
const movesOf = (request: Request, shift: Shift, other: Shift | null, to: string | null): readonly (readonly [Shift, string])[] =>
  request.kind === 'swap' ? [[shift, request.to!], [other!, request.from]] : request.kind === 'take' ? [[shift, request.from]] : to === null ? [] : [[shift, to]];

export interface Yes {
  request: Request;
  shift: Shift;
  other: Shift | null;
  /** Who gets a shift that was given away. */
  giveTo?: string | null;
}

/** Yes: to the request, and to the week. Answers whether everybody could be told. */
export async function approve(ports: RequestPorts, { request, shift, other, giveTo = null }: Yes): Promise<{ told: boolean }> {
  if (request.kind === 'drop' && giveTo === null) throw new Gone('nobody');
  // Looked at once more before anything is said: a yes to a shift that somebody else has by now helps nobody.
  const [now, otherNow] = await Promise.all([read(ports, shift.id, shift.zone), other === null ? null : read(ports, other.id, other.zone)]);
  if (now === null || !holds(request, now, otherNow)) throw new Gone('moved');
  if (signatureOf([now, ...(otherNow === null ? [] : [otherNow])]) !== signatureOf([shift, ...(other === null ? [] : [other])])) throw new Meanwhile('shift');
  await say(ports, request, { state: 'approved' });
  return finish(ports, { request, shift, other, giveTo });
}

/** The week after a yes. Pressed again after it was cut short it goes on where it stopped. */
export async function finish(ports: RequestPorts, { request, shift, other, giveTo = null }: Yes): Promise<{ told: boolean }> {
  let told = true;
  for (const [one, member] of movesOf(request, shift, other, giveTo)) told = (await give(ports, one, member)) && told;
  if (request.kind === 'take') await sayNoToTheRest(ports, request);
  return { told };
}

/** Everybody else who asked for the same shift has their answer at once. Where one cannot be given (a lead's own), the phone says the same from who has the shift. */
async function sayNoToTheRest(ports: RequestPorts, request: Request): Promise<void> {
  try {
    const rows = await ports.list('requests', [is('shift_id', keyIn(request.shiftId)), is('kind', 'take'), is('state', 'asked')]);
    for (const one of rows.map(requestIn)) if (one.id !== request.id) await say(ports, one, { state: 'refused' }).catch(() => undefined);
  } catch {
    // They are over when the shift begins.
  }
}

export const refuse = (ports: RequestPorts, request: Request, why: string): Promise<void> => say(ports, request, { state: 'refused', ...(why.trim() === '' ? {} : { refused_why: why.trim() }) });

/** A shift somebody cannot work, shown to everybody who could have it: it is nobody's until one of them asks and gets it. */
export async function offer(ports: RequestPorts, { request, shift }: Pick<Yes, 'request' | 'shift'>): Promise<{ told: boolean }> {
  const now = await read(ports, shift.id, shift.zone);
  if (now === null || !holds(request, now, null)) throw new Gone('moved');
  if (request.state !== 'approved') await say(ports, request, { state: 'approved' });
  const row = await ports.get('weeks', shift.weekId);
  if (row === null) throw new Meanwhile('gone');
  return { told: (await changeShift(ports, weekIn(row), now, { memberId: null })).told };
}
