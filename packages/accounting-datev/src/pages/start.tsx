/** The page `accounting-datev-start` of the manifest. */
import { StartPage } from '@adminium/add-on-books-console';
import type { ReactNode } from 'react';

import { DATEV } from '../screens/service.ts';

export default function DatevPage(): ReactNode {
  return <StartPage service={DATEV} />;
}
