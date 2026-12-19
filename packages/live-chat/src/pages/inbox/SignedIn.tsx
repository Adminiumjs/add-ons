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
 *
 * Adminium checks the sign-in again while the chat is open (every 10
 * minutes) and on every return of the visitor. Under the line:
 * - the last check over 15 minutes old: "Not checked since 09:20";
 * - no last check, because Adminium cleared it when another person or
 *   nobody was signed in on the next check: "Sign-in no longer checked".
 * A fresh check adds nothing here; the rail says when it was.
 */
import type { ReactNode } from 'react';

import { useLocaleTag, type AddOnTranslate } from '../shared/host.ts';
import { SmallIcon } from '../shared/parts.tsx';
import { siteOf, type Conversation } from '../shared/rows.ts';
import { Segs } from '../shared/Segs.tsx';
import { momentOf } from './decide.ts';

/** How old the last check may be before the chat says it was not checked since. */
export const STALE_AFTER_MS = 15 * 60_000;

type Checked = Pick<Conversation, 'verifiedAt' | 'verifiedLastAt'>;

/** Where the sign-in stands: checked lately, not lately, no longer, or never signed in. */
export function checkedOf(conversation: Checked, now: number): 'fresh' | 'stale' | 'cleared' | null {
  if (conversation.verifiedAt === null) return null;
  if (conversation.verifiedLastAt === null) return 'cleared';
  return now - conversation.verifiedLastAt > STALE_AFTER_MS ? 'stale' : 'fresh';
}

/** The words under the line when the sign-in was not checked lately or no longer is; null otherwise. */
export function doubtLine(t: AddOnTranslate, conversation: Checked, now: number, locale: string): string | null {
  const state = checkedOf(conversation, now);
  if (state === 'cleared') return t('inbox.signedIn.cleared', 'Sign-in no longer checked');
  if (state === 'stale') return t('inbox.signedIn.stale', 'Not checked since {time}', { time: momentOf(conversation.verifiedLastAt, now, locale) });
  return null;
}

/** The line, or null when no website vouched for the visitor. */
export function signedInLine(t: AddOnTranslate, conversation: Pick<Conversation, 'verifiedAt' | 'verifiedSite' | 'email'>): string | null {
  if (conversation.verifiedAt === null) return null;
  if (conversation.verifiedSite === null) return t('inbox.signedIn.only', 'Signed in');
  const site = siteOf(conversation.verifiedSite);
  return conversation.email === null ? t('inbox.signedIn.at', 'Signed in at {site}', { site }) : t('inbox.signedIn.as', 'Signed in at {site} as {email}', { site, email: conversation.email });
}

/** The badge: the line with its icon, or nothing. On one line in a row of the list; wrapped in the rail. */
export function SignedInBadge({ t, conversation, wrap = false }: { t: AddOnTranslate; conversation: Pick<Conversation, 'verifiedAt' | 'verifiedLastAt' | 'verifiedSite' | 'email'>; wrap?: boolean }): ReactNode {
  const locale = useLocaleTag();
  const line = signedInLine(t, conversation);
  if (line === null) return null;
  const doubt = doubtLine(t, conversation, Date.now(), locale);
  const doubted =
    doubt === null ? null : (
      <span className="text-[11.5px] font-semibold text-warn">
        <Segs text={doubt} />
      </span>
    );
  const icon = (
    <span className="inline-flex shrink-0 text-pos">
      <SmallIcon name="user-check" />
    </span>
  );
  return wrap ? (
    <>
      <span className="flex min-w-0 items-start gap-1.5 text-[12.5px] font-semibold text-fg">
        <span className="inline-flex pt-0.5">{icon}</span>
        <span className="min-w-0 [overflow-wrap:anywhere]">
          <Segs text={line} />
        </span>
      </span>
      {doubted}
    </>
  ) : (
    <>
      <span className="flex min-w-0 items-center gap-1 text-[11.5px] font-semibold text-fg-muted">
        {icon}
        <span className="min-w-0 truncate">
          <Segs text={line} />
        </span>
      </span>
      {doubted}
    </>
  );
}
