/** The page `accounting-xero-switches` of the manifest. */
import { SwitchesPage } from '@adminium/add-on-books-console';
import type { ReactNode } from 'react';

import { XERO } from '../service.ts';

export default function XeroPage(): ReactNode {
  return <SwitchesPage service={XERO} />;
}
