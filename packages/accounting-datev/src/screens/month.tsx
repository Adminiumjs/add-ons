/** Said under every month's files: what DATEV does with the tax, and that nobody at a tax adviser's has read one in yet. */
import { Alert } from '@adminium/add-on-books-console/parts';
import type { ReactNode } from 'react';

import { useSay } from './words.ts';

export function MonthNote(): ReactNode {
  const { say } = useSay();
  return (
    <>
      <Alert tone="info" title={say('taxTitle')} body={say('taxText')} />
      <Alert tone="info" title={say('notReadTitle')} body={say('notReadText')} />
    </>
  );
}
