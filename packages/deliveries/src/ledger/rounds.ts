/**
 * What a round and the door write onto the stops, each stop a row of its own:
 * a customer's message and an order's answer both wait for the stop itself to
 * be written, and hear nothing of a round that only changed its own state.
 */
import type { PostingInput, PostingOutput } from '@adminium/add-on-contracts';

import { isYes, type Read, safely } from './book.ts';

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
      if (what === 'over' && isYes(stop['recalled']) && ['planned', 'on_way', 'failed'].includes(String(stop['state']))) book.update(line, 'stops', stop, { state: 'withdrawn' });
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
