/** The page `accounting-xero-matching` of the manifest. */
import { MatchingPage } from '@adminium/add-on-books-console';
import type { ReactNode } from 'react';

import { XERO } from '../service.ts';

export default function XeroPage(): ReactNode {
  return <MatchingPage service={XERO} />;
}
