/** How what the phone keeps reaches Adminium: once, in order, and with a word to the office about what was not taken. */
import type { DataError } from '../shared/host.ts';
import type { OfAct } from './acts.ts';
import { momentOf } from './clock.ts';
import type { FollowUp, QueueLine, QueueSaved, QueueSession, Row } from './kept/offline.ts';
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

/** A save of a table that keeps no key. */
export type Plain = (table: string, values: Row) => Promise<Row>;

const same = (a: unknown, b: unknown): boolean => String(a ?? '') === String(b ?? '') || (typeof b === 'boolean' && String(Number(a)) === String(Number(b)));

/** A fault keeps no key of what was sent, so the open ones of that van are looked through first. */
async function reportFault(host: QueueSession, plain: Plain, errorOf: (caught: unknown) => DataError, values: Row): Promise<QueueSaved> {
  try {
    const { rows } = await inTime(host.list('vehicle_faults', { where: { column: 'vehicle_id', op: 'eq', value: values['vehicle_id'] }, limit: 200 }), PATIENCE.save);
    const had = rows.find((row) => row['state'] !== 'fixed' && ['text', 'stops_use'].every((column) => same(row[column], values[column])));
    if (had !== undefined) return { state: 'saved', row: had };
    return { state: 'saved', row: await inTime(plain('vehicle_faults', values), PATIENCE.save) };
  } catch (caught) {
    if (unheard(caught)) return { state: 'unknown' };
    const status = Number((caught as { status?: unknown } | null)?.status);
    return { state: 'refused', error: { status: Number.isFinite(status) ? status : 400, ...errorOf(caught) } };
  }
}

/** The host's session with patience, and with the one table that has no key looked through first. */
export function sessionFor(host: QueueSession, plain: () => Plain, errorOf: (caught: unknown) => DataError): QueueSession {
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
    create: (table, values, key) => (table === 'vehicle_faults' ? reportFault(host, plain(), errorOf, values) : heard(host.create(table, values, key))),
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

/** What the office reads beside the driver's own words. */
export const WHY: Readonly<Record<Why, string>> = {
  already: 'Somebody else had said what became of this stop',
  moved: 'The round or the stop was no longer with this driver',
  over: 'The round had ended',
  other: 'Adminium did not take it',
};
const TOLD: Readonly<Record<string, string>> = { start: 'start', finish: 'finish', handover: 'handover', try: 'try', mistake: 'try', goods: 'handover' };

/**
 * After a refusal: why, looked up as the driver may read it, and a late
 * message that keeps what was said, with its time. Where the state is already
 * what the driver wanted, nothing was lost and nobody is told.
 */
export async function afterRefused(line: QueueLine, session: QueueSession): Promise<FollowUp | null> {
  const { run, stop, words } = metaOf(line);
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
      const rows = said.flatMap((one) => one.rows).filter((row) => idOf(row['run_id']) === run).sort((a, b) => (momentOf(b['received_at']) ?? 0) - (momentOf(a['received_at']) ?? 0));
      const other = rows[0];
      if (other !== undefined) {
        why = 'already';
        found = { by: text(other['by_name']), at: text(other['said_at']) };
      }
    }
    if (why === 'other' && stop !== undefined && (await session.get('stops', stop)) === null) why = 'moved';
    if (why === 'other' && round['state'] === 'done') why = 'over';
  }
  const values: Row = { run_ref: Number(run), kind, why: WHY[why], words: (words ?? '').slice(0, 500), said_at: line.op.values?.['said_at'] ?? line.op.values?.['left_said_at'] ?? line.op.values?.['back_said_at'] ?? line.madeAt };
  if (stop !== undefined) values['stop_ref'] = Number(stop);
  return { meta: { why, ...found }, lines: [{ kind: 'late', op: { type: 'create', table: 'late_acts', values, key: newKey() }, meta: { run, ...(stop === undefined ? {} : { stop }), of: line.id }, quiet: true }] };
}
