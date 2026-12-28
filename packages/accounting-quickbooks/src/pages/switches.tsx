/** The page `accounting-quickbooks-switches` of the manifest. */
import { SwitchesPage } from '@adminium/add-on-books-console';
import type { ReactNode } from 'react';

import { QUICKBOOKS } from '../service.ts';

export default function QuickBooksPage(): ReactNode {
  return <SwitchesPage service={QUICKBOOKS} />;
}
