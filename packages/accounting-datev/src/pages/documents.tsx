/** The page `accounting-datev-documents` of the manifest. */
import { DocumentsPage } from '@adminium/add-on-books-console';
import type { ReactNode } from 'react';

import { DATEV } from '../screens/service.ts';

export default function DatevPage(): ReactNode {
  return <DocumentsPage service={DATEV} />;
}
