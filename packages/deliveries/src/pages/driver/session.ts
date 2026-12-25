/** How what the phone keeps reaches Adminium: once, in order, and with a word to the office about what was not taken. */
import type { OfAct } from './acts.ts';
import { momentOf } from './clock.ts';
import type { FollowUp, QueueLine, QueueSaved, QueueSession, Row } from './kept/offline.ts';
import { heardIn, lastOf } from '../../shared/order-of-acts.ts';
import { newKey } from './ports.ts';
import { idOf, metaOf, text, type Why } from './round.ts';

/** Nothing was heard back: it may have been saved, or not. The waiting list knows it by this name. */
export class NoAnswer extends Error {
  override readonly name = 'NoAnswerError';
}
const LOST = new Set(['NoAnswerError', 'LostReply', 'TypeError']);
export const unheard = (caught: unknown): boolean => LOST.has(String((caught as { name?: unknown } | null)?.name)) || (typeof caught === 'object' && caught !== null && Number((caught as { status?: unknown }).status) >= 500);

/** One bar of signal lets a call hang for minutes. After this it counts as not answered; what it saved is found again by its key. */
const PATIENCE = { save: 20_000, file: 240_000 };
function inTime<T>(call: Promise<T>, within: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([call, new Promise<never>((_resolve, reject) => (timer = setTimeout(() => reject(new NoAnswer('no answer')), within)))]).finally(() => clearTimeout(timer));
}

/** Adminium could not work it out just then, or two saves met: nothing was saved, and nothing is wrong with the press. */
const LATER = new Set(['planner-failed', 'add-on-unavailable']);
const later = (saved: QueueSaved): QueueSaved =>
  saved.state === 'refused' && (saved.error.code === 'WRITE_CONFLICT' || LATER.has(String((saved.error.details as Readonly<Record<string, unknown>> | undefined)?.['reason']))) ? { state: 'unknown' } : saved;

/** The host's session with patience. */
export function sessionFor(host: QueueSession): QueueSession {
  const heard = async (call: Promise<QueueSaved>): Promise<QueueSaved> => {
    try {
      return later(await inTime(call, PATIENCE.save));
    } catch (caught) {
      if (caught instanceof NoAnswer) return { state: 'unknown' };
      throw caught;
    }
  };
  return {
    connectionId: host.connectionId,
    now: () => host.now(),
    create: (table, values, key) => heard(host.create(table, values, key)),
    update: (table, id, values, more) => heard(host.update(table, id, values, more)),
    act: (table, id, action, from, more) => heard(host.act(table, id, action, from, more)),
    get: (table, id) => inTime(host.get(table, id), PATIENCE.save),
    list: (table, query) => inTime(host.list(table, query), PATIENCE.save),
    call: <T,>(method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: unknown, headers?: Record<string, string>) => inTime(host.call<T>(method, path, body, headers), PATIENCE.file),
  };
}

/**
 * The pictures' own session. A picture names the act it is of, and the row's
 * number is looked up when it goes: from the act's line, or from Adminium
 * where that line is no longer kept.
 */
export function pictureSession(session: QueueSession, acts: () => readonly QueueLine[]): QueueSession {
  const rowOf = async (act: OfAct): Promise<unknown> => {
    const line = acts().find((one) => one.id === act.line);
    if (line?.state === 'refused') return null;
    if (line !== undefined) {
      if (line.state !== 'sent') throw new NoAnswer('its act waits');
      return line.row?.['id'] ?? null;
    }
    const { rows } = await session.list(act.table, { where: { column: 'stop_id', op: 'eq', value: act.stop }, limit: 200 });
    return rows.find((row) => momentOf(row['said_at']) === momentOf(act.saidAt))?.['id'] ?? null;
  };
  return {
    ...session,
    create: async (table, values, key) => {
      const { of, ...rest } = values as Row & { of?: OfAct };
      if (of === undefined) return session.create(table, values, key);
      let row: unknown;
      try {
        row = await rowOf(of);
      } catch (caught) {
        if (unheard(caught)) return { state: 'unknown' };
        throw caught;
      }
      if (row === null) return { state: 'refused', error: { status: 409, code: 'ACT_REFUSED', message: 'What the picture is of was not taken.' } };
      return session.create(table, { ...rest, [of.table === 'tries' ? 'try_id' : 'handover_id']: row }, key);
    },
  };
}

const TOLD: Readonly<Record<string, string>> = { start: 'start', finish: 'finish', handover: 'handover', try: 'try', mistake: 'try', goods: 'handover' };

/**
 * After a refusal: why, looked up as the driver may read it, and a late
 * message that keeps what was said, with its time. Where the state is already
 * what the driver wanted, nothing was lost and nobody is told.
 */
export async function afterRefused(line: QueueLine, session: QueueSession): Promise<FollowUp | null> {
  const { run, stop } = metaOf(line);
  const kind = TOLD[line.kind];
  if (kind === undefined || line.kind === 'late') return null;
  let why: Why = 'other';
  let found: Record<string, unknown> = {};
  const round = await session.get('runs', run);
  if (round === null) why = 'moved';
  else if (line.kind === 'start' ? round['state'] !== 'ready' : line.kind === 'finish' && round['state'] !== 'out') return { meta: { why: 'over' } };
  else {
    if (stop !== undefined && (line.kind === 'handover' || line.kind === 'try')) {
      const said = await Promise.all((['handovers', 'tries'] as const).map((table) => session.list(table, { where: { column: 'stop_id', op: 'eq', value: stop }, limit: 200 })));
      const other = lastOf(said.flatMap((one) => one.rows).filter((row) => idOf(row['run_id']) === run), heardIn);
      if (other !== null) {
        why = 'already';
        found = { by: text(other['by_name']), at: text(other['said_at']) };
      }
    }
    if (why === 'other' && stop !== undefined && (await session.get('stops', stop)) === null) why = 'moved';
    if (why === 'other' && round['state'] === 'done') why = 'over';
  }
  const values: Row = { run_ref: Number(run), kind, why, said_at: line.op.values?.['said_at'] ?? line.op.values?.['left_said_at'] ?? line.op.values?.['back_said_at'] ?? line.madeAt };
  if (stop !== undefined) values['stop_ref'] = Number(stop);
  // What was entered, in its parts: the office can then count it as it was meant, and reads it in its own language.
  const { kind: how, by_customer, short_paid, reason_id, note, ...parts } = line.op.values ?? {};
  if (note !== undefined) values['words'] = note;
  for (const one of ['no_proof', ...(line.kind === 'handover' ? ['to_name', 'left_at', 'left_where'] : [])]) if (parts[one] !== undefined) values[one] = parts[one];
  if (line.kind === 'handover') Object.assign(values, { how, by_customer: by_customer === true, short_paid: short_paid === true });
  if (line.kind === 'try' && reason_id !== undefined) values['reason_ref'] = Number(reason_id);
  return { meta: { why, ...found }, lines: [{ kind: 'late', op: { type: 'create', table: 'late_acts', values, key: newKey() }, meta: { run, ...(stop === undefined ? {} : { stop }), of: line.id }, quiet: true }] };
}
