/**
 * WHAT IS SENT, to whom and when. The manifest takes these blocks as they
 * stand here (`src/manifest/index.ts`): who is told what is in `outbox.ts`,
 * the two mails that are lists in `summaries.ts`, the words in `words/`.
 *
 * A bell notice is not among them: a rule's notice is written in one language
 * for everybody, the one this Adminium was installed in. A text waits for a
 * later Adminium.
 */
import { HOURS } from '../manifest/tables/hours.ts';
import type { Doc } from '../manifest/words.ts';
import { outbox } from './outbox.ts';
import { summaries } from './summaries.ts';
import { templates } from './templates.ts';

/** The outbox table says whose address a message goes to. Without that column there is nobody to send one to. */
const box = HOURS.find((table) => table['ref'] === 'messages');
export const READY = (box?.['columns'] as readonly Doc[] | undefined)?.some((column) => column['ref'] === outboxVia()) === true;

function outboxVia(): unknown {
  return (outbox['recipient'] as Doc)['via'];
}

export const OUTBOX: Readonly<Record<string, unknown>> | null = READY ? outbox : null;
export const EMAIL_TEMPLATES: readonly Readonly<Record<string, unknown>>[] = READY ? templates : [];
export const AUTOMATIONS: readonly Readonly<Record<string, unknown>>[] = READY ? summaries : [];
