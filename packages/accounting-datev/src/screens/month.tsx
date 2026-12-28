/** Said under every month's files: what DATEV does with the tax, and that nobody at a tax adviser's has read one in yet. */
import { Alert, useTalk, type FileNote } from '@adminium/add-on-books-console/parts';
import type { ReactNode } from 'react';

import { useSay } from './words.ts';

export function MonthNote({ notes }: { notes: readonly FileNote[] }): ReactNode {
  const { say } = useSay();
  const { money } = useTalk();
  // The writer's own reckoning of each file: the cents DATEV's tax comes out above what the apps charged.
  const cents = notes.filter((one) => one.code === 'cents-apart').reduce((sum, one) => sum + Number(one.ref ?? 0), 0);
  return (
    <>
      <Alert tone="info" title={say('taxTitle')} body={cents === 0 ? say('taxText') : <>{say('taxText')} <b>{say(cents > 0 ? 'taxMore' : 'taxLess', { d: money(Math.abs(cents), 'EUR', 2) })}</b></>} />
      <Alert tone="info" title={say('notReadTitle')} body={say('notReadText')} />
    </>
  );
}
