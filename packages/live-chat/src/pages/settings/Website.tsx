/**
 * PUTTING THE CHAT ON A WEBSITE (comp 3a/3b "Put it on your website", 3d).
 *
 * The one line a website pastes: Adminium's loader, told which chat to draw
 * (`data-adminium-chat`), from this server's public address. In its place,
 * whatever keeps the chat off a website, each in a card of its own, worded
 * from the reason Adminium gives, as the forms builder words them:
 * - no privacy notice: the chat's first line links to it;
 * - strangers cannot reach this server (each reach state its own words),
 *   and a doubt about the proxy in front of it;
 * - no mail goes out: e-mail replies to a visitor who left wait;
 * - new chats paused by the breaker, with Resume.
 *
 * "Try the chat" opens the window as it is set now, writing nothing.
 *
 * Signed-in visitors, where Adminium knows them (its status read's
 * `identity`), read-only: each listed website holding a key, with the key's
 * fingerprint to compare with the website's own; the audience a website puts
 * in its tokens, to copy; a card when this chat's table cannot keep a
 * signed-in visitor yet ("Update Live chat…"); and the sign-ins refused over
 * the last day, by reason, since a refusal is silent to the visitor. The key
 * itself is set in Privacy and public pages, never here. An older Adminium
 * says nothing of it, and nothing is drawn.
 */
import { useState, type ReactNode } from 'react';

import { Button, Link, Sheet, SheetBody, SheetHeader, useAppToasts, type AddOnTranslate } from '../shared/host.ts';
import { Icon } from '../shared/parts.tsx';
import { ADD_ON, PRIVACY, EMAIL_SETTINGS } from '../shared/paths.ts';
import { hostOf, snippetOf, type ChatIdentity, type ChatStatus } from './status.ts';
import { Section, SectionTitle } from './parts.tsx';

const NO_ADDRESS = new Set(['not-set', 'this-computer', 'private-network', 'dot-local', 'not-https']);

/** Why strangers cannot open the chat, and what fixes it: the reach state's own words. */
export function reachWords(t: AddOnTranslate, state: string): { title: string; text: string; link: 'privacy' | null } {
  if (state === 'network-off') return { title: t('settings.block.off', 'Public pages are switched off on this server.'), text: t('settings.block.offFix', 'Set ADMINIUM_NETWORK_FEATURES=on on the server, restart it, then check again.'), link: null };
  if (state === 'desktop') return { title: t('settings.block.desktop', 'This server runs on this computer only.'), text: t('settings.block.desktopFix', 'Run Adminium on a server with a public https address to chat with visitors.'), link: null };
  if (state === 'proxy-hidden') return { title: t('settings.block.proxy', 'This server is behind a proxy that hides visitors’ addresses, so limits on the chat can’t work.'), text: t('settings.block.proxyFix', 'Ask whoever runs this server to set ADMINIUM_TRUST_PROXY=on and restart.'), link: null };
  if (NO_ADDRESS.has(state)) return { title: t('settings.block.noAddress', 'This server has no public https address.'), text: t('settings.block.noAddressFix', 'Forms, chat and unsubscribe links need one. Set it in Privacy and public pages.'), link: 'privacy' };
  return { title: t('settings.block.unreached', 'Visitors can’t reach this server’s public pages.'), text: t('settings.block.unreachedFix', 'Check the address in Privacy and public pages.'), link: 'privacy' };
}

/** Why a website's sign-in was refused, in plain words; a reason this page does not know is shown as Adminium gave it. */
export function refusalWords(t: AddOnTranslate, reason: string): string {
  switch (reason) {
    case 'shape':
    case 'header':
      return t('settings.identity.reason.token', 'not a sign-in token');
    case 'issuer':
      return t('settings.identity.reason.issuer', 'from a website that is not listed or has no key');
    case 'site':
      return t('settings.identity.reason.site', 'made by another website than the page it came from');
    case 'origin':
      return t('settings.identity.reason.origin', 'sent from a page that is not on a listed website');
    case 'signature':
      return t('settings.identity.reason.signature', 'the signature does not match the key');
    case 'audience':
      return t('settings.identity.reason.audience', 'made for another address than this chat’s');
    case 'expired':
      return t('settings.identity.reason.expired', 'expired');
    case 'early':
      return t('settings.identity.reason.early', 'dated in the future, so check the website’s clock');
    case 'lifetime':
      return t('settings.identity.reason.lifetime', 'valid for longer than 10 minutes');
    case 'claims':
      return t('settings.identity.reason.claims', 'the account or e-mail address in it is missing or not valid');
    case 'replay':
      return t('settings.identity.reason.replay', 'used more than once');
    case 'columns':
      return t('settings.identity.reason.columns', 'Live chat needs an update');
    default:
      return reason;
  }
}

/** Signed-in visitors, read-only: the websites' keys, the audience, and what was refused. */
function SignedInVisitors({ t, identity, onCopy }: { t: AddOnTranslate; identity: ChatIdentity; onCopy: (text: string) => void }): ReactNode {
  return (
    <Section labelledBy="chat-identity-title">
      <SectionTitle id="chat-identity-title">{t('settings.identity.title', 'Signed-in visitors')}</SectionTitle>
      <p className="m-0 text-[12.5px] text-fg-muted">{t('settings.identity.intro', 'A website you list can tell the chat who is signed in there. The inbox then says the visitor is signed in at that website, with the e-mail address of their account.')}</p>
      {identity.websites.length === 0 ? (
        <p className="m-0 text-[12.5px] text-fg-muted">{t('settings.identity.none', 'No website has a key for signed-in visitors yet.')}</p>
      ) : (
        <div role="list" aria-label={t('settings.identity.websites', 'Websites with a key')} className="flex flex-col gap-2">
          {identity.websites.map((one) => (
            <div key={one.origin} role="listitem" className="flex flex-col gap-0.5">
              <bdi dir="ltr" className="font-mono text-[12.5px] text-fg">
                {hostOf(one.origin)}
              </bdi>
              <span className="text-[12.5px] text-fg-muted [overflow-wrap:anywhere]">{t('settings.identity.key', 'Signed-in visitors: key set ({fingerprint})', { fingerprint: one.fingerprint })}</span>
            </div>
          ))}
        </div>
      )}
      {identity.audience === null ? (
        <p className="m-0 text-[12.5px] text-fg-muted">{t('settings.identity.noAudience', 'A website can’t sign visitors in to the chat until this server has a public address.')}</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          <span className="text-[12.5px] text-fg-muted">{t('settings.identity.audience', 'The audience your website puts in its tokens:')}</span>
          <div className="flex items-center gap-2 rounded-[10px] border border-border bg-surface-2 py-1.5 pe-1.5 ps-3">
            <code dir="ltr" className="min-w-0 flex-1 font-mono text-[12.5px] text-fg [overflow-wrap:anywhere]">
              {identity.audience}
            </code>
            <Button variant="secondary" size="sm" iconLeft={<Icon name="copy" />} aria-label={t('settings.identity.copyAudience', 'Copy the audience')} onClick={() => onCopy(identity.audience ?? '')}>
              {t('settings.embed.copy', 'Copy')}
            </Button>
          </div>
        </div>
      )}
      {identity.refusals.length === 0 ? null : (
        <div role="list" aria-label={t('settings.identity.refusedList', 'Sign-ins refused in the last day')} className="flex flex-col gap-1">
          {identity.refusals.map((one) => (
            <p key={one.reason} role="listitem" className="m-0 text-[12.5px] text-warn">
              {t('settings.identity.refused', '{count, plural, one {# sign-in refused in the last day} other {# sign-ins refused in the last day}}: {reason}', { count: one.count, reason: refusalWords(t, one.reason) })}
            </p>
          ))}
        </div>
      )}
      <p className="m-0 text-[12.5px] text-fg-muted">
        {t('settings.identity.where', 'A website’s key is set in Privacy and public pages, under Your websites.')}{' '}
        <span className="font-bold">
          <Link to={PRIVACY}>{t('settings.block.privacyLink', 'Open Privacy and public pages')}</Link>
        </span>
      </p>
    </Section>
  );
}

function Blocked({ t, title, text, link }: { t: AddOnTranslate; title: string; text: string; link: ReactNode }): ReactNode {
  return (
    <section role="alert" className="flex items-start gap-3.5 rounded-[14px] border border-border-strong bg-surface p-5 shadow-sm">
      <span aria-hidden="true" className="inline-flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-warn-soft text-warn">
        <Icon name="lock" />
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-fg-subtle">{t('settings.embed.title', 'Put it on your website')}</span>
        <h3 className="m-0 text-[14.5px] font-bold tracking-[-0.01em]">{title}</h3>
        <p className="m-0 text-[12.5px] leading-normal text-fg-muted">{text}</p>
        {link === null ? null : <span className="mt-1 text-[13px] font-bold">{link}</span>}
      </div>
    </section>
  );
}

export function Website({ t, status, pausedUntil, mayResume, onResume, locale }: { t: AddOnTranslate; status: ChatStatus | null; pausedUntil: string | null; mayResume: boolean; onResume: () => Promise<void>; locale: string }): ReactNode {
  const toasts = useAppToasts();
  const [trying, setTrying] = useState(false);
  const privacyLink = <Link to={PRIVACY}>{t('settings.block.privacyLink', 'Open Privacy and public pages')}</Link>;

  const cards: ReactNode[] = [];
  if (status !== null && status.notice === false) cards.push(<Blocked key="notice" t={t} title={t('settings.block.notice', 'Set your privacy notice first.')} text={t('settings.block.noticeText', 'The chat links to your privacy notice in its first line, so it can’t go on your website without one.')} link={privacyLink} />);
  if (status?.reach !== null && status?.reach !== undefined && status.reach !== 'reachable') {
    const words = reachWords(t, status.reach);
    cards.push(<Blocked key="reach" t={t} title={words.title} text={words.text} link={words.link === null ? null : privacyLink} />);
  }
  if (status?.mail !== null && status?.mail !== undefined)
    cards.push(
      <Blocked
        key="mail"
        t={t}
        title={status.mail === 'no-public-origin' ? t('settings.block.mailAddress', 'No mail goes out yet: this server has no public address.') : t('settings.block.mailServer', 'No mail goes out yet: no mail server is set.')}
        text={t('settings.block.mailText', 'The chat works, but a reply to a visitor who left the page can’t go by e-mail until it is set.')}
        link={status.mail === 'no-public-origin' ? privacyLink : <Link to={EMAIL_SETTINGS}>{t('settings.block.emailLink', 'Open the e-mail settings')}</Link>}
      />,
    );
  if (pausedUntil !== null) {
    const until = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(pausedUntil));
    cards.push(
      <Blocked
        key="paused"
        t={t}
        title={t('settings.pause.title', 'New chats are paused until {time}.', { time: until })}
        text={t('settings.pause.text', 'More new chats started in an hour than a website usually sees, so new visitors don’t see the chat for now. Chats already going carry on.')}
        link={
          mayResume ? (
            <Button variant="secondary" size="sm" iconLeft={<Icon name="play" />} onClick={() => void onResume()}>
              {t('settings.pause.resume', 'Resume')}
            </Button>
          ) : null
        }
      />,
    );
  }

  const identity = status?.identity ?? null;
  if (identity !== null && !identity.columns)
    cards.push(<Blocked key="identity" t={t} title={t('settings.identity.update', 'Update Live chat to know signed-in visitors.')} text={t('settings.identity.updateText', 'Until it is updated, a visitor signed in on your website chats as a stranger.')} link={null} />);

  const blockedOff = status !== null && (status.notice === false || (status.reach !== null && status.reach !== 'reachable'));
  const origin = status?.publicOrigin ?? null;
  const line = origin === null ? null : snippetOf(origin);
  const copy = async (text: string | null = line): Promise<void> => {
    if (text === null || text === '') return;
    try {
      await navigator.clipboard.writeText(text);
      toasts.push({ variant: 'success', title: t('settings.embed.copied', 'Copied') } as never);
    } catch {
      toasts.push({ variant: 'error', title: t('settings.embed.copyFailed', 'Couldn’t copy. Select the line and copy it.') } as never);
    }
  };

  return (
    <>
      {blockedOff || line === null ? null : (
        <Section labelledBy="chat-embed-title">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="flex-1">
              <SectionTitle id="chat-embed-title">{t('settings.embed.title', 'Put it on your website')}</SectionTitle>
            </span>
            {status === null || status.websites.length === 0 ? null : (
              <span className="inline-flex items-center gap-1.5 text-[12.5px] text-fg-muted">
                <Icon name="globe" />
                {t('settings.embed.showsOn', 'Shows on:')}
                <Link to={PRIVACY}>
                  <span className="font-mono text-fg">{status.websites.map(hostOf).join(', ')}</span>
                </Link>
              </span>
            )}
          </div>
          <p className="m-0 text-[12.5px] text-fg-muted">{t('settings.embed.paste', 'Paste this line into your website’s pages, just before </body>.')}</p>
          <div className="flex items-center gap-2 rounded-[10px] border border-border bg-surface-2 py-1.5 pe-1.5 ps-3">
            <code dir="ltr" className="min-w-0 flex-1 font-mono text-[12.5px] text-fg [overflow-wrap:anywhere]">
              {line}
            </code>
            <Button variant="secondary" size="sm" iconLeft={<Icon name="copy" />} aria-label={t('settings.embed.copyLabel', 'Copy the loader line')} onClick={() => void copy(line)}>
              {t('settings.embed.copy', 'Copy')}
            </Button>
          </div>
          {status !== null && status.proxyUnchecked ? <p className="m-0 text-[12.5px] text-fg-muted">{t('settings.block.proxyUnchecked', 'If visitors reach this server through a proxy or a load balancer, they will see “not available” until the server is told to trust it. Your host’s guide says how.')}</p> : null}
          <div>
            <Button variant="secondary" iconLeft={<Icon name="message-circle" />} onClick={() => setTrying(true)}>
              {t('settings.try.open', 'Try the chat')}
            </Button>
          </div>
        </Section>
      )}
      {cards}
      {identity === null ? null : <SignedInVisitors t={t} identity={identity} onCopy={(text) => void copy(text)} />}
      <Sheet open={trying} onOpenChange={setTrying} maxWidth={440}>
        <SheetHeader icon={<Icon name="message-circle" />} title={t('settings.try.open', 'Try the chat')} subtitle={t('settings.try.note', 'As visitors see it now. Nothing you write here is kept.')} closeLabel={t('shared.close', 'Close')} />
        <SheetBody>{trying ? <iframe title={t('settings.try.open', 'Try the chat')} src={`/x/chat/${ADD_ON}?preview=1`} className="h-[560px] w-full rounded-[20px] border border-border" /> : null}</SheetBody>
      </Sheet>
    </>
  );
}
