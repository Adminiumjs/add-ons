/** The page `accounting-datev-switches` of the manifest. */
import { SwitchesPage } from '@adminium/add-on-books-console';
import type { ReactNode } from 'react';

import { DATEV } from '../screens/service.ts';

export default function DatevPage(): ReactNode {
  return <SwitchesPage service={DATEV} />;
}
