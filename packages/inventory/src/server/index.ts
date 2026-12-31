/**
 * WHAT A POSTING INTO THE STOCK LEDGER WRITES.
 *
 * Adminium calls `rows(input)` inside the save of a row that posts here, with
 * the lines to work out, the rows it read for them and the one settings row.
 * The answer is the rows to insert or update, or the lines that are refused;
 * Adminium checks it and writes it with the row, or saves nothing.
 *
 * It is pure: the same input gives the same answer. The moment is `input.now`
 * and `input.today`, never a clock of its own. When a row it needs was not
 * handed to it, it throws: it never guesses.
 */
import type { PostingInput, PostingOutput } from '@adminium/add-on-contracts';

import { adopt } from './adopt.ts';
import { releaseItem, reserveItem, serveWaiting, useItem } from './aside.ts';
import { Book } from './book.ts';
import { count, countItem, countMark, countReverse } from './count.ts';
import { movePallet, newPallet, numberIn, numberInReverse, numberOut, numberOutReverse, owner } from './floor.ts';
import { giveBack } from './give-back.ts';
import { make } from './make.ts';
import { onOrder, onOrderClose, onOrderReopened, orderProgress } from './orders.ts';
import { receive, receiveReverse, sendBack } from './receive.ts';
import { reorder } from './reorder.ts';
import { batchState } from './state.ts';
import { takeFor, takeReverse } from './take.ts';
import { transfer } from './transfer.ts';
import { reverse, use } from './use.ts';
import { words } from './words.ts';

function rows(input: PostingInput): PostingOutput {
  const book = new Book(input);
  if (input.mode === 'words') {
    words(book, input.action === 'use-item');
    return book.output();
  }
  // Whatever the action, a round is undone by the opposite of what it wrote: nothing is worked out again.
  if (input.phase === 'reverse') {
    if (input.action === 'receive' || input.action === 'make') receiveReverse(book);
    else if (input.action === 'take') takeReverse(book);
    else if (input.action === 'count') countReverse(book);
    else if (input.action === 'hold-item') releaseItem(book);
    else if (input.action === 'serve-waiting') serveWaiting(book);
    else if (input.action === 'number-in') numberInReverse(book);
    else if (input.action === 'number-out') numberOutReverse(book);
    // An owner's name is handed over again: what it was before needs no undoing.
    else if (input.action === 'owner') return book.output();
    else {
      reverse(book);
      if (input.action === 'on-order-close') onOrderReopened(book);
    }
    return book.output();
  }
  switch (input.action) {
    case 'use':
    case 'hold':
      use(book, false);
      break;
    case 'use-item':
      use(book, true);
      break;
    case 'hold-item':
      if (input.phase === 'reserve') reserveItem(book);
      else useItem(book);
      break;
    case 'serve-waiting':
      serveWaiting(book);
      break;
    case 'return':
      giveBack(book);
      break;
    case 'transfer':
      for (const line of input.lines) transfer(book, line);
      break;
    case 'receive':
      receive(book);
      break;
    case 'make':
      make(book);
      break;
    case 'take':
      takeFor(book);
      break;
    case 'batch-state':
      batchState(book);
      break;
    case 'send-back':
      sendBack(book);
      break;
    case 'order-progress':
      orderProgress(book);
      break;
    case 'on-order':
      onOrder(book);
      break;
    case 'on-order-close':
      onOrderClose(book);
      break;
    case 'count-mark':
      countMark(book);
      break;
    case 'count':
      count(book);
      break;
    case 'count-item':
      countItem(book);
      break;
    case 'new-pallet':
      newPallet(book);
      break;
    case 'move-pallet':
      movePallet(book);
      break;
    case 'number-in':
      numberIn(book);
      break;
    case 'number-out':
      numberOut(book);
      break;
    case 'owner':
      owner(book);
      break;
    case 'reorder':
      reorder(book);
      break;
    case 'adopt':
      adopt(book);
      break;
    default:
      throw new Error(`Inventory's ledgers have no action "${input.action}"`);
  }
  return book.output();
}

export default { rows };
