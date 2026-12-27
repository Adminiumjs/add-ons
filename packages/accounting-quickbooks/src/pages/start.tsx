/** The page `accounting-quickbooks-start` of the manifest. */
import { StartPage } from '@adminium/add-on-books-console';
import type { ReactNode } from 'react';

import { QUICKBOOKS } from '../service.ts';

export default function QuickBooksPage(): ReactNode {
  return <StartPage service={QUICKBOOKS} />;
}
