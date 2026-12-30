/**
 * ON THE NEXT ROUND BY ITSELF, for an order whose app asks for it: food that is
 * ready now does not wait for somebody at a desk.
 *
 * WHICH ROUND. One of today, by the shop's own calendar, that still stands in
 * the yard, has a van that may drive and room in it, and would be there in the
 * time the customer was promised, or later by no more than the shop lets pass:
 * then the stop says by how much. Of those the one that leaves first. Where
 * none fits the stop waits in the list as any other, and the office sees it
 * there: nobody is brought anything late without a person having decided so.
 *
 * WHERE ON IT. Last. So nobody else on that round is reached later than before,
 * and a stop called back leaves the others where they were.
 *
 * ONCE. It is asked as the stop is made and never again, so a stop the office
 * has taken off or put elsewhere stays where the office has it.
 *
 * AND WHAT GOES EARLY. An app that lets its own order's address go after some
 * weeks says so in the same breath (`forget`), and the stop is marked for it,
 * on a round or not.
 */
import type { PostingInput, PostingOutput, PostingScalar } from '@adminium/add-on-contracts';

import { putOn } from '../shared/on-a-round.ts';
import { momentOf, writtenOf } from '../shared/times.ts';
import { type Book, day, isYes, type Read, safely, same, type Values } from './book.ts';

const MINUTE = 60_000;
/** What each stop before it adds, the door itself and the way round by it, until the shop says otherwise. Rather too much than too little, for what does not fit waits where the office sees it. */
export const MINUTES_A_STOP = 8;
/** How much later than promised it may be there, until the shop says otherwise: its stop says so then. */
export const GRACE = 15;
const setTo = (value: PostingScalar | null | undefined, start: number): number => (value === null || value === undefined ? start : Number(value));
/** Those take up a place: one called back in the yard, or taken over by another round, has given it back. */
const RIDES = ['planned', 'on_way', 'in_doubt', 'delivered', 'failed'];

/** The order's stop, as the round's list reads it: the last it was given. */
const newest = (book: Book): Read | undefined => [...book.read('stops')].sort((a, b) => Number(b['turn'] ?? 0) - Number(a['turn'] ?? 0) || Number(b['id']) - Number(a['id']))[0];

/** When the van would be there, and from when on: null where that is after what was promised, by more than the shop lets pass. */
function there(run: Read, before: number, minutes: number, now: string, by: number | null, set: Read): { from: PostingScalar | null; at: string } | null {
  const starts = momentOf(run['starts_at']);
  if (starts === null) return null;
  const already = momentOf(now)!;
  const leaves = Math.max(starts, already);
  const comes = leaves + (minutes + before * setTo(set['round_minutes'], MINUTES_A_STOP)) * MINUTE;
  const back = momentOf(run['ends_at']);
  if (back !== null && comes > back) return null;
  return by !== null && comes > by + setTo(set['next_grace'], GRACE) * MINUTE ? null : { from: starts > already ? run['starts_at']! : now, at: writtenOf(comes) };
}

/** The round it goes on, and what is written with it; null where it waits in the list. */
function ride(book: Book, line: PostingInput['lines'][number], stop: Read, input: PostingInput): Values | null {
  const set = book.read('set')[0];
  if (set === undefined || !isYes(set['next_round'])) return null;
  if (stop['state'] !== 'waiting' || (stop['run_id'] ?? null) !== null || isYes(stop['needs_look']) || isYes(stop['recalled'])) return null;
  // For another day, or to nowhere: the office's.
  if (day(line.inputs['day']) !== input.today || (stop['line1'] ?? null) === null) return null;
  const said = Number(line.inputs['minutes'] ?? 0);
  const [by, minutes] = [momentOf(line.inputs['by']), Number.isFinite(said) && said > 0 ? said : 0];

  const rounds = book
    .read('runs')
    .filter((run) => String(run['day']).slice(0, 10) === input.today && ['planning', 'ready'].includes(String(run['state'])))
    .sort((a, b) => (momentOf(a['starts_at']) ?? 0) - (momentOf(b['starts_at']) ?? 0) || Number(a['id']) - Number(b['id']));
  for (const run of rounds) {
    const van = book.one('vans', run['vehicle_id']);
    if (van === undefined || !isYes(van['active']) || isYes(van['has_bar'])) continue;
    const riding = book.read('riding').filter((one) => same(one['run_id'], run['id']) && RIDES.includes(String(one['state'])) && !isYes(one['recalled']));
    const most = van['max_stops'] ?? null;
    if (most !== null && riding.length >= Number(most)) continue;
    const comes = there(run, riding.length, minutes, input.now, by, set);
    if (comes === null) continue;
    const last = Math.max(0, ...book.read('riding').filter((one) => same(one['run_id'], run['id'])).map((one) => Number(one['position'] ?? 0)));
    // The customer reads the time they were promised, not one laid round a guess.
    const window: Values = by === null || (stop['window_from'] ?? null) !== null ? {} : { window_from: comes.from, window_to: line.inputs['by'] as PostingScalar };
    // `again_said` is the page's to empty: a stop just made has no other day behind it.
    const { again_said: _none, ...save } = putOn({ id: run['id'] as number, state: String(run['state']) }, last + 1, input.now)[0]!;
    return { ...save, ...window, comes_at: comes.at };
  }
  return null;
}

export function nextRound(input: PostingInput): PostingOutput {
  // The order called back: `stop` answers for that, and gives the place back.
  if (input.phase === 'reverse') return { rows: [] };
  return safely(input, (book) => {
    const [line] = input.lines;
    const stop = newest(book);
    if (line === undefined || stop === undefined) return;
    const early = isYes(line.inputs['forget']) && !isYes(stop['details_early']);
    const save: Values = { ...(early ? { details_early: true } : {}), ...ride(book, line, stop, input) };
    if (Object.keys(save).length > 0) book.update(line, 'stops', stop, save);
  });
}
