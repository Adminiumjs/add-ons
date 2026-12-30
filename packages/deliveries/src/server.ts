/**
 * The file that decides: what an order, a round and a hand-over write into the
 * add-on's tables. Built to one classic script (`dist/server.js`), run by
 * Adminium inside the save that asked, with no clock and no way out.
 */
import type { PostingInput, PostingOutput, PostingRowsProvider } from '@adminium/add-on-contracts';

import { nextRound } from './ledger/next.ts';
import { doubt, end, forget, round } from './ledger/rounds.ts';
import { address, lines, stop } from './ledger/stop.ts';

const ACTIONS: Readonly<Record<string, (input: PostingInput) => PostingOutput>> = { 'stops.stop': stop, 'stops.address': address, 'stops.line': lines, 'yard.next': nextRound, 'rounds.round': round, 'rounds.end': end, 'rounds.doubt': doubt, 'details.forget': forget };

function rows(input: PostingInput): PostingOutput {
  if (input.mode === 'words') return { rows: [], words: [] };
  const action = ACTIONS[`${input.ledger}.${input.action}`];
  if (action === undefined) throw new Error(`Deliveries knows no action "${input.ledger}.${input.action}"`);
  return action(input);
}

const provider: PostingRowsProvider = { rows };
export default provider;
