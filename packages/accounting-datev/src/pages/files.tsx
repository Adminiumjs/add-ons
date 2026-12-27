/** The page `accounting-datev-files` of the manifest. */
import { FilesPage } from '@adminium/add-on-books-console';
import type { ReactNode } from 'react';

import { DATEV } from '../screens/service.ts';

export default function DatevPage(): ReactNode {
  return <FilesPage service={DATEV} />;
}
