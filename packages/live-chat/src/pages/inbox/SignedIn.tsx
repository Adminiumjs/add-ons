/**
 * A SIGNED-IN VISITOR: what one of the business's own websites said of the
 * person in a chat, as Adminium checked it.
 *
 * Where Adminium knows signed-in visitors, a website the chat shows on may
 * vouch for the person signed in there, and Adminium writes the website, the
 * account and when it first and last checked into the chat's row. The inbox
 * row and the side rail then say "Signed in at shop.meridian.example as
 * ana@example.com": never more than a sign-in on that website.
 *
 * - No first check (an older Adminium, a table made before the columns, or a
 *   stranger's chat): nothing.
 * - The address masked for this reader, or none: "Signed in at
 *   shop.meridian.example".
 * - The website masked too: "Signed in".
 */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../shared/host.ts';
import { SmallIcon } from '../shared/parts.tsx';
import { siteOf, type Conversation } from '../shared/rows.ts';
import { Segs } from '../shared/Segs.tsx';

/** The line, or null when no website vouched for the visitor. */
export function signedInLine(t: AddOnTranslate, conversation: Pick<Conversation, 'verifiedAt' | 'verifiedSite' | 'email'>): string | null {
  if (conversation.verifiedAt === null) return null;
  if (conversation.verifiedSite === null) return t('inbox.signedIn.only', 'Signed in');
  const site = siteOf(conversation.verifiedSite);
  return conversation.email === null ? t('inbox.signedIn.at', 'Signed in at {site}', { site }) : t('inbox.signedIn.as', 'Signed in at {site} as {email}', { site, email: conversation.email });
}

/** The badge: the line with its icon, or nothing. On one line in a row of the list; wrapped in the rail. */
export function SignedInBadge({ t, conversation, wrap = false }: { t: AddOnTranslate; conversation: Pick<Conversation, 'verifiedAt' | 'verifiedSite' | 'email'>; wrap?: boolean }): ReactNode {
  const line = signedInLine(t, conversation);
  if (line === null) return null;
  const icon = (
    <span className="inline-flex shrink-0 text-pos">
      <SmallIcon name="user-check" />
    </span>
  );
  return wrap ? (
    <span className="flex min-w-0 items-start gap-1.5 text-[12.5px] font-semibold text-fg">
      <span className="inline-flex pt-0.5">{icon}</span>
      <span className="min-w-0 [overflow-wrap:anywhere]">
        <Segs text={line} />
      </span>
    </span>
  ) : (
    <span className="flex min-w-0 items-center gap-1 text-[11.5px] font-semibold text-fg-muted">
      {icon}
      <span className="min-w-0 truncate">
        <Segs text={line} />
      </span>
    </span>
  );
}
