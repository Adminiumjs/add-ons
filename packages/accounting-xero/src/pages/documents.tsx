/** The page `accounting-xero-documents` of the manifest. */
import { DocumentsPage } from '@adminium/add-on-books-console';
import type { ReactNode } from 'react';

import { XERO } from '../service.ts';

export default function XeroPage(): ReactNode {
  return <DocumentsPage service={XERO} />;
}
