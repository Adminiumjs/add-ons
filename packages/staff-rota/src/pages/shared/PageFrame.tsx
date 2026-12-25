/**
 * THE FRAME EVERY SCREEN SITS IN: the dashboard's own surface and title, and
 * the three things a screen can be before it is itself — loading, refused,
 * failed. A status said to a screen reader goes through the one polite region
 * here.
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import { Alert, Button, EmptyState, PageActions, PageSurface, Skeleton, Stack, type AddOnTranslate, type DataError } from './host.ts';
import { refusal } from './refusal.ts';

export interface PageFrameProps {
  t: AddOnTranslate;
  title: string;
  subtitle?: string;
  backTo?: string;
  /** Beside the title: a status. */
  adornment?: ReactNode;
  /** Buttons for the dashboard's top bar. */
  actions?: ReactNode;
  loading?: boolean;
  /** The reader may not open this at all. */
  refused?: boolean;
  /** A read that failed. */
  error?: DataError | null;
  onRetry?: () => void;
  /** Said to a screen reader when it changes. */
  status?: string;
  width?: 'page' | 'wide' | 'content';
  testId?: string;
  children?: ReactNode;
}

export function PageFrame({ t, title, subtitle, backTo, adornment, actions, loading, refused, error, onRetry, status, width = 'page', testId, children }: PageFrameProps): ReactNode {
  // Cut in the bar, it stands once more at the head of the page, whole.
  const cut = useCut(title);
  let body: ReactNode = children;
  if (refused === true) {
    body = <EmptyState title={t('shared.refused.title', 'You do not have permission to open this')} body={t('shared.refused.body', 'Ask a manager if you need it.')} />;
  } else if (error !== undefined && error !== null) {
    body = (
      <Alert
        tone="danger"
        role="alert"
        title={t('shared.failed.title', 'This could not be loaded')}
        body={refusal(t, error).message}
        {...(onRetry === undefined ? {} : { action: <Button variant="secondary" size="sm" onClick={() => onRetry()}>{t('shared.retry', 'Try again')}</Button> })}
      />
    );
  } else if (loading === true) {
    body = (
      <Stack gap="sm">
        <span role="status" className="sr-only">
          {t('shared.loading', 'Loading')}
        </span>
        <Skeleton height={44} />
        <Skeleton height={44} />
        <Skeleton height={44} />
      </Stack>
    );
  }
  return (
    <PageSurface width={width} {...(testId === undefined ? {} : { testId })} className="leading-[normal]">
      <PageActions title={title} documentTitle={title} {...(subtitle === undefined ? {} : { subtitle })} {...(backTo === undefined ? {} : { backTo })} {...(adornment === undefined ? {} : { titleAdornment: adornment })}>
        {actions}
      </PageActions>
      {cut ? (
        <p aria-hidden="true" data-part="long-title" className="print:hidden" style={{ margin: '0 0 12px', fontSize: '1.25rem', fontWeight: 800, lineHeight: 1.25, overflowWrap: 'anywhere' }}>
          {title}
        </p>
      ) : null}
      <Stack gap="lg">{body}</Stack>
      <div role="status" aria-live="polite" className="sr-only" data-part="staff-rota-status">
        {status ?? ''}
      </div>
    </PageSurface>
  );
}

/** Whether the dashboard's bar cuts the title: on a small phone it has little room beside its buttons, less in some languages. */
function useCut(title: string): boolean {
  const [cut, setCut] = useState(false);
  useLayoutEffect(() => {
    const look = (): void => setCut([...document.querySelectorAll('h1')].some((head) => head.textContent === title && head.scrollWidth > head.clientWidth + 1));
    look();
    if (typeof ResizeObserver === 'undefined') return;
    // The bar takes the title after this page has drawn, and gives it other room when the phone is turned.
    const seen = new ResizeObserver(look);
    for (const head of document.querySelectorAll('h1')) seen.observe(head);
    const later = setTimeout(look, 300);
    return () => {
      clearTimeout(later);
      seen.disconnect();
    };
  }, [title]);
  return cut;
}

/**
 * A status line for the polite region: set it, and it is said once. Setting
 * the same words again says them again (two taps in the same minute).
 */
export function useSaid(): [string, (words: string) => void] {
  const [said, setSaid] = useState('');
  const turn = useRef(0);
  const say = (words: string): void => {
    turn.current += 1;
    // A zero-width mark makes equal words a new value, so they are announced again.
    setSaid(turn.current % 2 === 0 ? words : `${words}​`);
  };
  return [said, say];
}
