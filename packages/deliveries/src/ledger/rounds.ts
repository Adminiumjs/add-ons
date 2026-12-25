/**
 * What a round and the door write onto the stops, each stop a row of its own:
 * a customer's message and an order's answer both wait for the stop itself to
 * be written, and hear nothing of a round that only changed its own state.
 */
import type { PostingInput, PostingOutput } from '@adminium/add-on-contracts';

import { HOLDS_PEOPLE, MARKED } from '../shared/forget.ts';
import { heardIn, inOrder, lastOf } from '../shared/order-of-acts.ts';
import { isYes, type Read, safely, same } from './book.ts';

const isOpen = (stop: Read): boolean => (stop['state'] === 'planned' || stop['state'] === 'on_way') && !isYes(stop['recalled']);

export function round(input: PostingInput): PostingOutput {
  // Taken back into the yard: who was told the day keeps it. A stop whose day or window changes has `released_at` emptied by the page that changes it.
  if (input.phase === 'reverse') return { rows: [] };
  return safely(input, (book) => {
    const [line] = input.lines;
    const run = book.read('run')[0];
    if (line === undefined || run === undefined) return;
    const what = String(line.inputs['what']);
    for (const stop of book.read('stops')) {
      if (what === 'released' && isOpen(stop) && (stop['released_at'] ?? null) === null) book.update(line, 'stops', stop, { released_at: input.now });
      if (what === 'left' && isOpen(stop) && (stop['loaded_at'] ?? null) === null) {
        book.update(line, 'stops', stop, { loaded_at: input.now, ...(Number(run['left_fresh'] ?? 1) === 1 ? { left_news_at: input.now } : {}) });
      }
      // Back in the yard: what was called back out there is now with the shop.
      if (what === 'over' && isYes(stop['recalled']) && ['planned', 'on_way', 'in_doubt', 'failed'].includes(String(stop['state']))) book.update(line, 'stops', stop, { state: 'withdrawn' });
    }
  });
}

export function end(input: PostingInput): PostingOutput {
  return safely(input, (book) => {
    const [line] = input.lines;
    const stop = book.read('stop')[0];
    if (line === undefined || stop === undefined) return;
    const how = line.inputs['how'] ?? null;
    const row = book.read(how === null ? 'attempt' : 'handover')[0];
    const reason = book.read('reason')[0];
    // The phone's moment, unless its clock runs ahead of everybody's.
    const said = row === undefined || isYes(row['ahead']) ? null : (row['said_at'] ?? null);
    book.update(line, 'stops', stop, {
      ended_at: said ?? input.now,
      outcome: how === null ? String(reason?.['code'] ?? reason?.['name'] ?? '') || null : String(how as string),
    });
  });
}

/** Everything of a stop that says who somebody is. What was delivered, when and by whom stays; pictures and mails are taken away before, for no answer of a ledger deletes a row. */
export function forget(input: PostingInput): PostingOutput {
  return safely(input, (book) => {
    const [line] = input.lines;
    if (line === undefined) return;
    for (const table of ['stops', 'handovers', 'tries', 'late_acts'] as const) {
      const marked = (MARKED as readonly string[]).includes(table);
      for (const row of book.read(table)) {
        const full = HOLDS_PEOPLE[table].filter((column) => (row[column] ?? null) !== null);
        if (full.length === 0 && table !== 'stops') continue;
        book.update(line, table, row, { ...Object.fromEntries(full.map((column) => [column, null])), ...(marked ? { emptied: true } : {}) });
      }
    }
  });
}

/** So long after a hand-over was heard its driver may still take it back by themselves. */
export const DOUBTED_WITHIN_DAYS = 3;

/**
 * "Pressed by mistake", or "not handed over after all". The message names the
 * stop by its number, which anybody could make up. So it counts only from the
 * one whose own hand-over is the last word on that stop; any other is a line
 * for the office to read, and changes nothing.
 */
export function doubt(input: PostingInput): PostingOutput {
  return safely(input, (book) => {
    const [line] = input.lines;
    const [stop, act, last] = [book.read('stop')[0], book.read('act')[0], lastOf(book.read('handovers'), heardIn)];
    if (line === undefined || stop === undefined || act === undefined || last === null || stop['state'] !== 'delivered') return;
    if (isYes(last['by_office']) || (last['by_id'] ?? null) === null || !same(last['by_id'], act['by_id'])) return;
    const [then, now] = [heardIn(last), heardIn(act)];
    if (inOrder(then, now) > 0 || now.receivedAt - then.receivedAt > DOUBTED_WITHIN_DAYS * 86_400_000) return;
    book.update(line, 'stops', stop, { state: 'in_doubt', ended_at: null, outcome: null });
  });
}
