/**
 * WHICH ROWS A POSTING MAKES.
 *
 * Two ledgers. `points` has a file of its own (`points.ts`). The other is
 * `value`, and its actions: a use of an offer, a card paying,
 * money back to a card, value put on one (and the card a sale makes), a card
 * a sale loaded cancelled with the sale, a manager's hand, a card closed, a
 * voucher used or sold or made, an old card brought in, a batch of printed
 * cards made, one of them sold at the counter, and a person kept in a group.
 * Adminium calls with everything the answer may depend on and writes what
 * comes back itself.
 * Whether the call is a look ahead, a dry run or the save changes nothing:
 * the same question has the same answer.
 *
 * A reverse refuses nothing. What a round wrote to a card's ledger is taken
 * back row by row; what it wrote as uses is given back.
 */

import type { PostingInput, PostingOutput } from '@adminium/add-on-contracts';

import { activate, cardAction, close, issue, makeBatch, move, recall, refund, spend, takenBack, unissue, unrecall, unspend } from './cards.ts';
import { groupMember } from './groups.ts';
import { Answer, reverseCardRows } from './ledger.ts';
import { closing, earn, giveBack, join, keepRate, merge, swap, unbring, wipe } from './points.ts';
import { make, recallPack, redeem, sell, sellPack, voucherAction } from './uses.ts';

/** What a row that takes back another is called, by the action whose row it takes back. */
const TAKEN_BACK: Readonly<Record<string, string>> = { 'card-action': 'adjust', void: 'adjust', expire: 'adjust', move: 'adjust', 'make-cards': 'adjust', activate: 'adjust' };

/** The actions of the ledger for points, each by its name. */
const POINTS: Readonly<Record<string, (input: PostingInput, answer: Answer) => void>> = { 'points-earn': earn, 'points-return': giveBack, 'points-join': join, 'points-swap': swap, 'points-close': closing, 'points-unbring': unbring, 'points-rate': keepRate, 'points-merge': merge, 'points-wipe': wipe };

export function rows(input: PostingInput): PostingOutput {
  const answer = new Answer();
  const action = input.action;
  if (input.ledger === 'points') {
    const act = POINTS[action];
    if (act === undefined) throw new Error(`an action this ledger does not have: ${action}`);
    act(input, answer);
    return answer.out(input.phase);
  }
  if (action === 'redeem') redeem(input, answer);
  else if (action === 'sell') sell(input, answer);
  else if (action === 'sell-pack') sellPack(input, answer);
  else if (action === 'recall-pack') recallPack(input, answer);
  // A person kept in a group while a row of the app's holds them: joined on the post, left on the reverse.
  else if (action === 'group-member') groupMember(input, answer);
  // A sale undone gives back what it put on a till's card, and cancels a card it made whose order was never paid.
  else if (action === 'issue' && input.phase === 'reverse') unissue(input, answer);
  // A refund that did not go through puts back what it took off the card.
  else if (action === 'recall' && input.phase === 'reverse') unrecall(input, answer);
  // A payment by card called off: the card has its money again, and is one again where only a refund had ended it.
  else if (action === 'spend' && input.phase === 'reverse') unspend(input, answer);
  // Money given back to a card that did not go through: off the card again, also off one closed since.
  else if (action === 'refund' && input.phase === 'reverse') takenBack(input, answer);
  else if (input.phase === 'reverse') {
    const kind = TAKEN_BACK[action];
    if (kind === undefined && action !== 'voucher-action' && action !== 'make') throw new Error(`an action this ledger does not have: ${action}`);
    if (kind !== undefined) reverseCardRows(input, answer, kind);
  } else if (action === 'spend') spend(input, answer);
  else if (action === 'refund') refund(input, answer);
  else if (action === 'recall') recall(input, answer);
  else if (action === 'issue') issue(input, answer);
  else if (action === 'card-action') cardAction(input, answer);
  else if (action === 'void') close(input, answer, 'void');
  else if (action === 'expire') close(input, answer, 'expire');
  else if (action === 'voucher-action') voucherAction(input, answer);
  else if (action === 'make') make(input, answer);
  else if (action === 'move') move(input, answer);
  else if (action === 'make-cards') makeBatch(input, answer);
  else if (action === 'activate') activate(input, answer);
  else throw new Error(`an action this ledger does not have: ${action}`);
  return answer.out(input.phase);
}
