/**
 * WHAT IS SENT, to whom and when: mails, bell notices and texts. The
 * manifest takes these blocks as they stand here (`src/manifest/index.ts`).
 * Empty until the first message is written; the outbox table is there.
 */
export const OUTBOX: Readonly<Record<string, unknown>> | null = null;
export const EMAIL_TEMPLATES: readonly Readonly<Record<string, unknown>>[] = [];
