/**
 * WHERE A PAGE STANDS FOR VISITORS, AROUND ADMINIUM'S CANVAS.
 *
 * The canvas publishes (its own Publish, through this add-on's write); what
 * stays here is what the canvas does not say:
 *
 * - What keeps a page from working is said above the canvas, in Forms' own
 *   words (`BlockedCards`): the privacy notice unset (publishing waits until
 *   it is set), strangers unable to reach the public pages (a page is still
 *   published, and nobody can reach it yet), or a proxy Adminium cannot see
 *   behind.
 * - The page's address on visitors' side (`addressOf`).
 * - "Show this page": switching a published page off and back on. Switching
 *   off a page that is a pages host's home asks first: the switch stays on
 *   until "Switch it off".
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import { Alert, Button, Link, Switch, type AddOnTranslate } from '../shared/host.ts';
import { PRIVACY } from '../shared/paths.ts';
import { pageAddress } from '../shared/rows.ts';
import { readStatus, type LandingStatus } from './engine.ts';

/** The status of the page, read when the editor opens and again after each publish. */
export function useLandingStatus(pageKey: string): { status: LandingStatus | null; loaded: boolean; refetch: () => Promise<void> } {
  const [status, setStatus] = useState<LandingStatus | null>(null);
  const [loaded, setLoaded] = useState(false);
  const live = useRef(true);
  const refetch = useCallback(async () => {
    try {
      const read = await readStatus(pageKey);
      if (live.current) setStatus(read);
    } catch {
      // An Adminium without the read, or a reader it refuses: no card shows and nothing is blocked here (Adminium still refuses).
      if (live.current) setStatus(null);
    } finally {
      if (live.current) setLoaded(true);
    }
  }, [pageKey]);
  useEffect(() => {
    live.current = true;
    void refetch();
    return () => {
      live.current = false;
    };
  }, [refetch]);
  return { status, loaded, refetch };
}

const NO_ADDRESS = new Set(['not-set', 'this-computer', 'private-network', 'dot-local', 'not-https']);

/** Why strangers cannot reach the public pages, as Forms' builder words it, and what fixes it. */
export function reachWords(t: AddOnTranslate, state: string): { a: string; note: ReactNode } {
  if (state === 'network-off') return { a: t('editor.block.off', 'Public pages are switched off on this server.'), note: t('editor.block.offFix', 'Set ADMINIUM_NETWORK_FEATURES=on on the server, restart it, then check again.') };
  if (state === 'desktop') return { a: t('editor.block.desktop', 'This server runs on this computer only.'), note: t('editor.block.desktopFix', 'Run Adminium on a server with a public https address to show pages to visitors.') };
  if (state === 'proxy-hidden') return { a: t('editor.block.proxy', 'This server is behind a proxy that hides visitors’ addresses.'), note: t('editor.block.proxyFix', 'Ask whoever runs this server to set ADMINIUM_TRUST_PROXY=on and restart.') };
  if (NO_ADDRESS.has(state))
    return {
      a: t('editor.block.noAddress', 'This server has no public https address.'),
      note: (
        <>
          {t('editor.block.noAddressFix', 'Pages, forms and chat need one. Set it in')} <Link to={PRIVACY}>{t('editor.block.privacyLink', 'Privacy & public pages')}</Link>
        </>
      ),
    };
  return { a: t('editor.block.unreached', 'Visitors can’t reach this server’s public pages.'), note: <Link to={PRIVACY}>{t('editor.block.privacyLink', 'Privacy & public pages')}</Link> };
}

/** What keeps the page from working, above the canvas. */
export function BlockedCards({ t, status }: { t: AddOnTranslate; status: LandingStatus | null }): ReactNode {
  if (status === null) return null;
  const reach = status.reach.state === 'reachable' ? null : reachWords(t, status.reach.state);
  return (
    <>
      {status.notice ? null : (
        <Alert
          tone="warn"
          role="alert"
          title={
            <>
              {t('editor.block.notice', 'Set your privacy notice first')} (<Link to={PRIVACY}>{t('editor.block.privacyLink', 'Privacy & public pages')}</Link>).
            </>
          }
          body={t('editor.block.noticeNote', 'Every public page links to it in the footer. Publish stays off until it is set.')}
        />
      )}
      {reach === null ? null : <Alert tone="danger" role="alert" title={`${reach.a} ${t('editor.block.pageB', 'Visitors can’t open this page.')}`} body={reach.note} />}
      {reach === null && status.reach.proxyUnchecked ? <Alert tone="info" role="status" title={t('editor.block.proxyUnchecked', 'If visitors reach this server through a proxy or a load balancer, they will see “not available” until the server is told to trust it. Your host’s guide says how.')} /> : null}
    </>
  );
}

/**
 * The page's address to show: its canonical one, else the first it answers
 * on, while the status speaks of this address; else the address on the
 * install's public address (an address just changed, before the status is
 * read again).
 */
export function addressOf(status: LandingStatus | null, slug: string): string {
  const page = status?.page;
  if (page !== undefined && page !== null && page.slug === slug) {
    const known = page.canonical ?? page.addresses[0]?.url;
    if (known !== undefined) return known;
  }
  return pageAddress(status?.publicOrigin ?? null, slug);
}

/** "Show this page": a switch, with the question first when the page is a host's home. */
export function ShowSwitch({ t, id, on, homeOf, mayMove, onTurn }: { t: AddOnTranslate; id: string; on: boolean; homeOf: readonly string[]; mayMove: boolean; onTurn: (on: boolean) => void }): ReactNode {
  const [asking, setAsking] = useState(false);
  const confirm = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (asking) confirm.current?.focus();
  }, [asking]);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[13px] font-bold">{t('editor.show.label', 'Show this page')}</span>
          <span className="text-[12px] text-fg-muted">{on ? t('editor.show.on', 'Visitors can open it at its address.') : t('editor.show.off', 'Visitors see “This page isn’t available.”')}</span>
        </span>
        <Switch
          id={id}
          label={<span className="sr-only">{t('editor.show.label', 'Show this page')}</span>}
          checked={on || asking}
          disabled={!mayMove || asking}
          onCheckedChange={(next) => {
            if (!next && homeOf.length > 0) setAsking(true);
            else onTurn(next);
          }}
        />
      </div>
      {asking ? (
        <div
          ref={confirm}
          role="alertdialog"
          aria-labelledby={`${id}-confirm`}
          tabIndex={-1}
          className="flex flex-col gap-2 rounded-lg border border-border-strong p-3"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.stopPropagation();
              setAsking(false);
            }
          }}
        >
          <p id={`${id}-confirm`} className="m-0 text-[13px]">
            {t('editor.show.home', 'This page is the home of {hosts}. Switch it off and visitors there see “This page isn’t available.”', { hosts: homeOf.join(', ') })}
          </p>
          <span className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => setAsking(false)}>
              {t('editor.show.keep', 'Keep it on')}
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                setAsking(false);
                onTurn(false);
              }}
            >
              {t('editor.show.switchOff', 'Switch it off')}
            </Button>
          </span>
        </div>
      ) : null}
    </div>
  );
}
