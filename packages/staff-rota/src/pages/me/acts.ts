/** WHAT SOMEBODY DOES ON THEIR PHONE, but for the clock: that they have seen a change, a request, and when they cannot work. */
import type { DataRow } from '../shared/host.ts';
import { Refusal } from '../week/ports.ts';
import { WEEKDAYS, type Cannot, type Change, type Mine, type Request } from './model.ts';
import { keyIn, type MePorts, type Question, type Values } from './ports.ts';

/** One answer covers every change of the shift until now. */
export async function haveSeen(ports: MePorts, change: Pick<Change, 'shiftId' | 'memberId'>): Promise<void> {
  await ports.create('shift_answers', { shift_id: keyIn(change.shiftId), member_id: keyIn(change.memberId), what: 'seen' });
}

export type Asking = { kind: 'take'; shiftId: string; memberId: string } | { kind: 'drop'; shiftId: string; memberId: string; note?: string } | { kind: 'swap'; shiftId: string; memberId: string; otherId: string };

const waitingOn = (memberId: string): Question => ({ table: 'requests', filter: [{ column: 'from_member', op: 'eq', value: keyIn(memberId) }, { column: 'state', op: 'in', value: ['asked', 'agreed'] }] });

/** Asks once: the key is the press's, and a request for the same that still waits (from the person's other phone, an hour ago) is the same request. */
export async function askFor(ports: MePorts, asking: Asking, key: string): Promise<DataRow> {
  const other = asking.kind === 'swap' ? asking.otherId : null;
  const had = (await ports.ask(waitingOn(asking.memberId))).find((row) => row['kind'] === asking.kind && String(row['shift_id']) === asking.shiftId && (other === null || String(row['other_shift_id']) === other));
  if (had !== undefined) return had;
  return ports.once('requests', { kind: asking.kind, shift_id: keyIn(asking.shiftId), from_member: keyIn(asking.memberId), ...(other === null ? {} : { other_shift_id: keyIn(other) }), ...(asking.kind === 'drop' && asking.note !== undefined && asking.note.trim() !== '' ? { note: asking.note.trim() } : {}) }, key);
}

/** Somebody else moved it first: the screen is read again and says how it stands. */
export class Moved extends Error {
  override readonly name = 'Moved';
}
export async function answer(ports: MePorts, request: Pick<Request, 'id' | 'state'>, to: 'agreed' | 'refused' | 'withdrawn', why = ''): Promise<void> {
  try {
    await ports.move(request.id, request.state, { state: to, ...(why.trim() === '' ? {} : { refused_why: why.trim() }) });
  } catch (caught) {
    if (caught instanceof Refusal && ['STATE_MOVE_REFUSED', 'ROW_CHANGED', 'NOT_FOUND'].includes(caught.said.code)) throw new Moved(caught.said.code);
    throw caught;
  }
}

export type Told = Pick<Cannot, 'weekday' | 'day' | 'from' | 'to' | 'until'>;
/** Told once for each place: a lead reads what stands at their own. */
export const cannotValues = (mine: readonly Mine[], told: Told): readonly Values[] =>
  mine.map((one) => ({
    member_id: keyIn(one.id),
    kind: 'cannot',
    weekday: told.weekday === null ? null : WEEKDAYS[told.weekday]!,
    day: told.day,
    from_time: told.from,
    to_time: told.to,
    until: told.until,
  }));
export async function forget(ports: MePorts, cannot: Pick<Cannot, 'ids'>): Promise<void> {
  for (const id of cannot.ids) await ports.remove('availability', id);
}
