/** The page `accounting-quickbooks-documents` of the manifest. */
import { DocumentsPage } from '@adminium/add-on-books-console';
import type { ReactNode } from 'react';

import { QUICKBOOKS } from '../service.ts';

export default function QuickBooksPage(): ReactNode {
  return <DocumentsPage service={QUICKBOOKS} />;
}
