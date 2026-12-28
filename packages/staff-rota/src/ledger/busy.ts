/**
 * IS SOMEBODY ALREADY BUSY THEN, SOMEWHERE ELSE? Asked by a lead, who reads
 * no other place. The answer is one mark on the line or none: not where, not
 * from when to when, not whether it is out yet. What is at the asked place
 * itself is left out, since the lead sees that.
 *
 * Only ever tried. A save is refused, so nobody can keep a list of it.
 */
import type { PostingInput, PostingOutput } from '@adminium/add-on-contracts';

import { momentOf } from '../shared/time.ts';
import { same, type Raw } from './read.ts';

export function busy(input: PostingInput): PostingOutput {
  if (input.mode !== 'dry') return { rows: [], refusals: input.lines.slice(0, 1).map(({ line }) => ({ line, reason: 'not-valid' })) };
  // Both sides are read the same way, so they compare on a database that hands moments over without a zone too.
  const spanOf = (row: Raw): [number, number] | null => {
    const [from, to] = [momentOf(row['starts_at']), momentOf(row['ends_at'])];
    return from === null || to === null ? null : [from, to];
  };
  const shifts = input.reads['shifts'] ?? [];
  const isBusy = (asked: Raw): boolean => {
    const span = spanOf(asked);
    return span !== null && shifts.some((shift) => {
      const theirs = same(shift['person_id'], asked['person_id']) && !same(shift['place_id'], asked['place_id']) ? spanOf(shift) : null;
      return theirs !== null && theirs[0] < span[1] && span[0] < theirs[1];
    });
  };
  const asked = input.reads['lines'] ?? [];
  const notes = input.lines.filter(({ line }) => asked.some((row) => same(row['id'], line) && isBusy(row))).map(({ line }) => ({ line, note: 'to-check' as const }));
  return { rows: [], notes };
}
