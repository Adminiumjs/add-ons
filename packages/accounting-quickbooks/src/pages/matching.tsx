/** The page `accounting-quickbooks-matching` of the manifest. */
import { MatchingPage } from '@adminium/add-on-books-console';
import type { ReactNode } from 'react';

import { QUICKBOOKS } from '../service.ts';

export default function QuickBooksPage(): ReactNode {
  return <MatchingPage service={QUICKBOOKS} />;
}
