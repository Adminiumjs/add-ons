/** The page `accounting-datev-matching` of the manifest. */
import { MatchingPage } from '@adminium/add-on-books-console';
import type { ReactNode } from 'react';

import { DATEV } from '../screens/service.ts';

export default function DatevPage(): ReactNode {
  return <MatchingPage service={DATEV} />;
}
