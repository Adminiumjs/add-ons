/** The one thing every page of this add-on is handed. */
import type { BooksService } from '@adminium/add-on-books-console';

import { byHand, taxName, useAccounts, whyNot } from './accounts.tsx';
import { MonthNote } from './month.tsx';
import { Setup } from './setup.tsx';
import { sayIn } from './words.ts';

export const DATEV: BooksService = {
  key: 'accounting-datev',
  name: 'DATEV',
  kind: 'file',
  file: { Setup, setupTitle: (tag) => sayIn(tag)('title'), rateNote: (tag) => sayIn(tag)('rateNote'), byHand, whyNot, taxName, MonthNote, useAccounts },
};
