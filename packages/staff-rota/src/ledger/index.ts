/** The one door of the file that decides: which ledger, which action. */
import type { PostingInput, PostingOutput } from '@adminium/add-on-contracts';

import { away } from './away.ts';
import { busy } from './busy.ts';
import { correct } from './correct.ts';
import { tap } from './tap.ts';

/**
 * A TAP IS NEVER LOST TO A FAULT IN HERE. If this code throws, Adminium
 * refuses the save, and somebody stands at the door with nothing written. So
 * a tap answers "nothing worked out" instead: it is kept, its receipt counts
 * no row, and the person's next tap makes the stays that are missing.
 */
function safely(answer: () => PostingOutput): PostingOutput {
  try {
    return answer();
  } catch {
    return { rows: [] };
  }
}

export function rows(input: PostingInput): PostingOutput {
  if (input.mode === 'words') return { rows: [], words: [] };
  if (input.ledger === 'hours' && input.action === 'tap') return safely(() => tap(input));
  if (input.ledger === 'hours' && input.action === 'correct') return correct(input);
  if (input.ledger === 'days' && input.action === 'away') return away(input);
  if (input.ledger === 'days' && input.action === 'busy') return busy(input);
  throw new Error(`no such action: ${input.ledger}.${input.action}`);
}
