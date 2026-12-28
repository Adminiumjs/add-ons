/**
 * WHAT SOMEBODY DOES TO HOURS. Nothing here writes over a time: a correction
 * is a row of its own with its reason, and the ledger makes a new version
 * out of it. Every act looks once more at what it is about to answer, and
 * stops when somebody else was faster (`Meanwhile`): two people clear up the
 * same place on a Monday morning.
 */
import { isoOf } from '../../shared/time.ts';
import type { DataError, DataValue } from '../shared/host.ts';
import { keptIn, type Known } from '../week/data.ts';
import { correctionIn, sheetIn, stayIn, type Correction, type Sheet, type Stay } from './data.ts';
import { key, listIn, Refusal, refusalOf, type Ports, type Values } from './ports.ts';

/** Somebody else was here first. Nothing was saved. */
export class Meanwhile extends Error {
  /** What stands there now: their correction, or only that the hours are others than those on the screen. */
  readonly by: Correction | null;
  readonly stay: Stay | null;
  constructor(by: Correction | null, stay: Stay | null = null) {
    super('changed meanwhile');
    this.name = 'Meanwhile';
    this.by = by;
    this.stay = stay;
  }
}

export interface Answer {
  memberId: string;
  /** The stay as it stands on the screen; null for hours nobody clocked. */
  stay: Stay | null;
  what: Correction['what'];
  day: string;
  inAt?: number;
  outAt?: number;
  pause?: number;
  reason: string;
}

const stampOf = (stay: Stay): string => [stay.version, stay.state, stay.inAt, stay.outAt, stay.pause, stay.minutes, stay.tapSince].join(' ');
export const lastOf = (corrections: readonly Correction[]): Correction | null => [...corrections].sort((a, b) => Number(b.id) - Number(a.id))[0] ?? null;

/** The corrections on a stay, or on a day of somebody who has none. */
async function correctionsOn(ports: Ports, answer: Pick<Answer, 'memberId' | 'day'>, stayId: string | null): Promise<readonly Correction[]> {
  const rows =
    stayId !== null
      ? await ports.list('corrections', [{ column: 'stint_id', op: 'eq', value: key(stayId) }])
      : await ports.list('corrections', [{ column: 'member_id', op: 'eq', value: key(answer.memberId) }, { column: 'day', op: 'eq', value: answer.day }, { column: 'stint_id', op: 'empty' }]);
  return rows.map(correctionIn);
}

/** The stay as it is now; stops when it is not the one on the screen. */
async function asSeen(ports: Ports, seen: Stay, corrections: readonly Correction[]): Promise<void> {
  const row = await ports.get('stints', seen.id);
  const now = row === null ? null : stayIn(row);
  if (now === null || stampOf(now) !== stampOf(seen)) throw new Meanwhile(lastOf(corrections.filter((one) => one.state === 'applied')), now);
}

async function move(ports: Ports, id: string, values: Values): Promise<void> {
  const [result] = await ports.changeEach('corrections', [id], values, 'asked');
  if (result?.ok === true) return;
  const row = await ports.get('corrections', id);
  const now = row === null ? null : correctionIn(row);
  // It is not waiting any more: somebody has answered it.
  if (now !== null && now.state !== 'asked') throw new Meanwhile(now);
  throw new Refusal(result?.error ?? { code: 'CLIENT_ERROR', message: '' });
}

/**
 * Says what the hours were, with the reason. Asked first and said yes to at
 * once: the row is there before the hours move, so that no change can stand
 * without its reason. Of two people who answer in the same second the first
 * one's row counts, and the second takes theirs back.
 */
export async function correct(ports: Ports, answer: Answer): Promise<void> {
  const before = await correctionsOn(ports, answer, answer.stay?.id ?? null);
  const waiting = before.find((one) => one.state === 'asked');
  if (waiting !== undefined) throw new Meanwhile(waiting, answer.stay);
  if (answer.stay !== null) await asSeen(ports, answer.stay, before);
  const times: Values = answer.what === 'times' ? { in_at: isoOf(answer.inAt!), out_at: isoOf(answer.outAt!), break_minutes: answer.pause ?? 0 } : {};
  const mine = correctionIn(await ports.create('corrections', { member_id: key(answer.memberId), stint_id: key(answer.stay?.id ?? null), what: answer.what, day: answer.day, ...times, reason: answer.reason.trim() }));
  const known = new Set(before.map((one) => one.id));
  const withdraw = (): Promise<unknown> => ports.changeEach('corrections', [mine.id], { state: 'withdrawn' }, 'asked').catch(() => undefined);
  try {
    const others = (await correctionsOn(ports, answer, answer.stay?.id ?? null)).filter((one) => !known.has(one.id) && Number(one.id) < Number(mine.id) && (one.state === 'asked' || one.state === 'applied'));
    if (others.length > 0) throw new Meanwhile(lastOf(others));
    await move(ports, mine.id, { state: 'applied' });
  } catch (caught) {
    if (!(caught instanceof Meanwhile && caught.by?.id === mine.id)) await withdraw();
    throw caught;
  }
}

/** Yes to what somebody asked for, on the hours as they stand on the screen. */
export async function sayYes(ports: Ports, correction: Correction, stay: Stay | null): Promise<void> {
  if (stay !== null) {
    const all = await correctionsOn(ports, correction, stay.id);
    const now = all.find((one) => one.id === correction.id);
    if (now !== undefined && now.state !== 'asked') throw new Meanwhile(now);
    await asSeen(ports, stay, all);
  }
  await move(ports, correction.id, { state: 'applied' });
}

export const sayNo = (ports: Ports, correction: Correction, why: string): Promise<void> => move(ports, correction.id, { state: 'refused', refused_why: why.trim() });

/* ── approving ────────────────────────────────────────────────────────── */

export interface Approved {
  /** Approved, with the hours that were on the screen. */
  done: readonly string[];
  /** Not approved: the hours, or the state, are others by now. */
  meanwhile: readonly string[];
  /** Approved, and in the same moment somebody changed the hours. */
  moved: readonly Sheet[];
  refused: readonly { id: string; error: DataError }[];
}

/** What a sheet is made of, for telling whether it is still what was looked at. */
export const sheetStamp = (sheet: Sheet, stays: readonly Stay[]): string =>
  `${sheet.state} ${String(sheet.minutes)} ${stays.filter((stay) => stay.sheetId === sheet.id).map((stay) => `${stay.id}:${stampOf(stay)}`).sort().join(' ')}`;

/** Approves what was looked at, and nothing else: each sheet is read once more, and one that changed is left. */
export async function approve(ports: Ports, sheets: readonly Sheet[], stays: readonly Stay[]): Promise<Approved> {
  const ids = sheets.map((one) => one.id);
  const read = async (): Promise<{ sheets: Sheet[]; stays: Stay[] }> => {
    const [sheetRows, stayRows] = await Promise.all([listIn(ports, 'sheets', 'id', ids), listIn(ports, 'stints', 'sheet_id', ids)]);
    return { sheets: sheetRows.map(sheetIn), stays: stayRows.map(stayIn) };
  };
  const before = await read();
  const same = sheets.filter((seen) => {
    const now = before.sheets.find((one) => one.id === seen.id);
    return now !== undefined && sheetStamp(now, before.stays) === sheetStamp(seen, stays);
  });
  const results = [];
  for (const state of ['open', 'changed'] as const) {
    const part = same.filter((one) => one.state === state).map((one) => one.id);
    if (part.length > 0) results.push(...(await ports.changeEach('sheets', part, { state: 'approved' }, state)));
  }
  const done = results.filter((one) => one.ok).map((one) => one.key);
  const after = done.length === 0 ? [] : (await listIn(ports, 'sheets', 'id', done)).map(sheetIn);
  const refused = results.filter((one) => !one.ok);
  const raced = refused.filter((one) => one.error === undefined || one.error.code === 'STATE_MOVE_REFUSED').map((one) => one.key);
  return {
    done,
    meanwhile: [...ids.filter((id) => !same.some((one) => one.id === id)), ...raced],
    moved: after.filter((now) => now.state !== 'approved' || now.minutes !== sheets.find((one) => one.id === now.id)?.minutes),
    refused: refused.filter((one) => !raced.includes(one.key)).map((one) => ({ id: one.key, error: one.error! })),
  };
}

/* ── "I know" ─────────────────────────────────────────────────────────── */

const weekRow = async (ports: Ports, placeId: string, weekOf: string): Promise<DataValue> => {
  const [row] = await ports.list('weeks', [{ column: 'place_id', op: 'eq', value: key(placeId) }, { column: 'week_of', op: 'eq', value: weekOf }]);
  return (row?.['id'] ?? null) as DataValue;
};

/** Keeps that somebody has seen a warning over worked hours: with its numbers, who and when. What others kept stays. */
export async function know(ports: Ports, placeId: string, weekOf: string, keys: readonly string[], userId: string, now: number): Promise<void> {
  let week = await weekRow(ports, placeId, weekOf);
  if (week === null) {
    try {
      week = (await ports.create('weeks', { place_id: key(placeId), week_of: weekOf }))['id'] as DataValue;
    } catch (caught) {
      if (refusalOf(caught).code !== 'UNIQUE_VIOLATION') throw caught;
      week = await weekRow(ports, placeId, weekOf);
    }
  }
  // The list is one value: of two people who write it at once one would be lost, so it is looked at again.
  for (let round = 0; round < 4; round += 1) {
    const [row] = await ports.list('week_private', [{ column: 'week_id', op: 'eq', value: week }]);
    const known: readonly Known[] = keptIn(row).known;
    const missing = keys.filter((one) => !known.some((had) => had.key === one));
    if (missing.length === 0) return;
    const next = JSON.stringify([...known, ...missing.map((one) => ({ key: one, by: userId, at: isoOf(now) }))]);
    try {
      if (row === undefined) await ports.create('week_private', { week_id: week, known: next });
      else await ports.update('week_private', String(row['id']), { known: next });
    } catch (caught) {
      if (refusalOf(caught).code !== 'UNIQUE_VIOLATION') throw caught;
    }
  }
  throw new Refusal({ code: 'WRITE_CONFLICT', message: '' });
}

/** A reason somebody can be told: at least three words. */
export const reasonEnough = (text: string): boolean =>
  text.trim().split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length >= 3 ||
  // Chinese has no spaces between its words: four characters say as much ("forgot to clock out").
  (text.match(/\p{Script=Han}/gu) ?? []).length >= 4;

/** Shifts without hours that need no answer: no list names them. */
export const nothingToAsk = (ports: Pick<Ports, 'changeEach'>, shiftIds: readonly string[]): Promise<void> => ports.changeEach('shifts', shiftIds, { settled: true }, 'assigned').then(() => undefined, () => undefined);
