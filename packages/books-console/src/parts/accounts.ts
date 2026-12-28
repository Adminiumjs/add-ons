/** What the add-on that writes the files says about the accounts. For a service there is nothing to say: its own list was read. */
import type { BooksLine } from '../doors.ts';
import { isMatched } from '../model.ts';
import type { AccountsHelp, BooksService } from '../service.ts';
import type { OpenView } from './gate.tsx';

const NONE: AccountsHelp = { refuse: () => null, usual: () => null, usualWord: '', usualText: '', agreed: true, agreeFirst: { title: '', text: '' }, Last: null };

/** One service stands for a whole page, so the add-on's own questions are asked on every drawing of it, or on none. */
export function useAccounts({ service, company, me }: OpenView, lines: readonly BooksLine[] | undefined): AccountsHelp {
  return service.file === undefined ? NONE : service.file.useAccounts(lines, { company, may: me.manage && me.connect && company.open });
}

/** The lines that still need an account: one that is entered by hand anyway needs none. */
export const openLines = (service: Pick<BooksService, 'file'>, lines: readonly BooksLine[], tag: string): BooksLine[] => lines.filter((one) => !isMatched(one) && (service.file?.byHand(one, tag) ?? null) === null);
