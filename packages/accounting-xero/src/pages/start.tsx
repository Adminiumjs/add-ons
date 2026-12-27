/** The page `accounting-xero-start` of the manifest. */
import { StartPage } from '@adminium/add-on-books-console';
import type { ReactNode } from 'react';

import { XERO } from '../service.ts';

export default function XeroPage(): ReactNode {
  return <StartPage service={XERO} />;
}
