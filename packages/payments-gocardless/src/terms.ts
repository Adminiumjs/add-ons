/**
 * WHAT GOCARDLESS HAS NO PLACE FOR, WRITTEN DOWN SO IT CAN BE READ BACK. Pure.
 *
 * GoCardless keeps no prices: a subscription simply has an amount. So a price
 * is its own reference: the amount, the currency, how often, how many times,
 * a fingerprint of what it is for, and its name, spelled into one text. The
 * same terms are the same text, and nothing has to be stored for it.
 *
 * What a sign-up or a subscription must remember beside that (the number of
 * places, a first day asked for, a joining fee, an end asked for) is a small
 * JSON note in its metadata.
 */

import { createHash } from 'node:crypto';

import type { SubscriptionInterval } from '@adminium/add-on-host/contracts';

export type Every = Exclude<SubscriptionInterval, 'day'>;

export interface Terms {
  /** For one place, per period, in the smallest unit. */
  readonly minor: number;
  readonly currency: string;
  readonly every: Every;
  readonly count: number;
  /** How many payments, or null for no end. */
  readonly cycles: number | null;
  /** What it is for: a fingerprint of the member table and the offer. */
  readonly mark: string;
  readonly name: string;
}

const NAME_BYTES = 90;

/** Text cut to so many bytes, never inside a character. */
function clip(text: string, bytes: number): string {
  let out = '';
  for (const char of text) {
    if (Buffer.byteLength(out + char, 'utf8') > bytes) break;
    out += char;
  }
  return out;
}

export function markOf(...parts: readonly string[]): string {
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 16);
}

export function priceRefOf(terms: Terms): string {
  return ['gc1', String(terms.minor), terms.currency, terms.every, String(terms.count), String(terms.cycles ?? 0), terms.mark, Buffer.from(clip(terms.name, NAME_BYTES), 'utf8').toString('base64url')].join('.');
}

export function termsOf(priceRef: string | null): Terms | null {
  const match = /^gc1\.([1-9]\d{0,14})\.([A-Z]{3})\.(week|month|year)\.([1-9]\d?)\.(\d{1,3})\.([0-9a-f]{16})\.([A-Za-z0-9_-]*)$/.exec(priceRef ?? '');
  if (match === null) return null;
  const cycles = Number(match[5]);
  return { minor: Number(match[1]), currency: match[2]!, every: match[3] as Every, count: Number(match[4]), cycles: cycles === 0 ? null : cycles, mark: match[6]!, name: Buffer.from(match[7]!, 'base64url').toString('utf8') };
}

/** What a sign-up or a subscription remembers beside its price. */
export interface Notes {
  /** Places. */
  readonly q: number;
  /** The first day asked for (epoch ms), or null: as soon as the mandate allows. */
  readonly f: number | null;
  /** A joining fee, in the smallest unit, or null. */
  readonly j: number | null;
  /** The sign-up it came from (on a subscription). */
  readonly r?: string;
  /** An end asked for: a moment, or the end of what was paid when it was asked (`paid`). */
  readonly e?: { readonly at: number; readonly paid: boolean };
  /** A pause asked for, until it is taken back. */
  readonly p?: true;
  /** The joining fee was refused by GoCardless: it is collected another way, and not asked for again. */
  readonly x?: true;
}

const whole = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

export function notesText(notes: Notes): string {
  return JSON.stringify(notes);
}

export function notesOf(text: unknown): Notes | null {
  if (typeof text !== 'string') return null;
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (typeof body !== 'object' || body === null || !whole(body['q']) || body['q'] < 1) return null;
  const end = body['e'] as { at?: unknown; paid?: unknown } | undefined;
  return {
    q: body['q'],
    f: whole(body['f']) ? body['f'] : null,
    j: whole(body['j']) ? body['j'] : null,
    ...(typeof body['r'] === 'string' ? { r: body['r'] } : {}),
    ...(end !== undefined && end !== null && whole(end.at) ? { e: { at: end.at, paid: end.paid === true } } : {}),
    ...(body['p'] === true ? { p: true as const } : {}),
    ...(body['x'] === true ? { x: true as const } : {}),
  };
}

// ─── days ────────────────────────────────────────────────────────────────────

export const DAY_MS = 86_400_000;

/** A day GoCardless wrote (`2027-01-05`) as its first moment in UTC, or null. */
export function dayMs(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  const at = Date.parse(`${value.slice(0, 10)}T00:00:00.000Z`);
  return Number.isNaN(at) ? null : at;
}

/** The day a moment falls on, in UTC. */
export const dayText = (at: number): string => new Date(at).toISOString().slice(0, 10);

/**
 * The day a first charge asked for at a moment is taken on. A debit has a day
 * and no hour. A start is a day already; anything else (the end of days given
 * for nothing) must not be charged before its moment, so it is the next day
 * unless the moment is the very start of one.
 */
export function chargeDay(at: number, start: boolean): string {
  return dayText(start ? at : at + DAY_MS - 1);
}

/** So many periods later on the calendar; the last day of a month that has no such day. */
export function later(at: number, every: Every, count: number): number {
  if (every === 'week') return at + 7 * count * DAY_MS;
  const from = new Date(at);
  const months = from.getUTCMonth() + (every === 'year' ? 12 * count : count);
  const last = new Date(Date.UTC(from.getUTCFullYear(), months + 1, 0)).getUTCDate();
  return Date.UTC(from.getUTCFullYear(), months, Math.min(from.getUTCDate(), last), from.getUTCHours(), from.getUTCMinutes(), from.getUTCSeconds(), from.getUTCMilliseconds());
}
