/**
 * WHAT STANDS BEFORE EVERY SCREEN: whether this person is signed in, may see
 * the books, and whether there are any here. A screen begins only once that is
 * known, so none of them has to ask.
 */
import { useEffect, type ReactNode } from 'react';

import { useAsk } from '../ask.ts';
import type { BooksState, Company, Me } from '../doors.ts';
import { ApiError, Button, EmptyState, PageActions, PageSurface, Skeleton, useNavigate, useParams } from '../kit.ts';
import { ownerOf } from '../model.ts';
import type { BooksPage, BooksService } from '../service.ts';
import { Frame } from './look.tsx';
import { Card } from './parts.tsx';
import { useTalk } from './talk.tsx';

/** What the address says after the page's own part. */
export function useWhere(): readonly string[] {
  const rest = useParams({ strict: false })['_splat'] ?? '';
  return rest.split('/').slice(1).filter((part) => part !== '').map((part) => {
    try {
      return decodeURIComponent(part);
    } catch {
      return part;
    }
  });
}
export const pathOf = (key: string, page: BooksPage, ...rest: readonly string[]): string => [`/add-ons/${key}/${key}-${page}`, ...rest.map(encodeURIComponent)].join('/');
/** The addresses of an add-on's screens. A copy of the add-on has an address of its own, which stands in this page's: every way on keeps it. */
export function usePath(service: Pick<BooksService, 'key'>): (page: BooksPage, ...rest: readonly string[]) => string {
  const address = useParams({ strict: false })['key'];
  const mine = address !== undefined && (address === service.key || address.startsWith(`${service.key}~`)) ? address : service.key;
  return (page, ...rest) => pathOf(service.key, page, ...rest).replace(`/add-ons/${service.key}/`, `/add-ons/${mine}/`);
}
/** Goes to another screen of the same add-on. */
export function useGo(service: Pick<BooksService, 'key'>): (page: BooksPage, ...rest: readonly string[]) => void {
  const navigate = useNavigate();
  const path = usePath(service);
  return (page, ...rest) => void navigate({ to: path(page, ...rest) });
}

export interface View {
  service: BooksService;
  state: BooksState;
  me: Me;
}
export interface OpenView extends View {
  company: Company;
}

export function Page({ title, sub, back, width, actions, children }: { title: string; sub?: string; back?: string; width?: number; actions?: ReactNode; children: ReactNode }): ReactNode {
  const { tag } = useTalk();
  return (
    <PageSurface>
      <PageActions title={title} {...(sub === undefined ? {} : { subtitle: sub })} {...(back === undefined ? {} : { backTo: back })}>{actions}</PageActions>
      <Frame tag={tag} {...(width === undefined ? {} : { width })}>{children}</Frame>
    </PageSurface>
  );
}

export function Loading({ title, back }: { title: string; back?: string }): ReactNode {
  const { t } = useTalk();
  return (
    <Page title={title} {...(back === undefined ? {} : { back })}>
      <div role="status" aria-busy="true">
        <span className="bc-hidden">{t('loading')}</span>
        <div aria-hidden="true" style={{ display: 'grid', gap: 14 }}>
          <Card><Skeleton height={28} width="45%" /><Skeleton height={14} width="70%" /></Card>
          <Card><Skeleton height={18} /><Skeleton height={18} /><Skeleton height={18} width="80%" /></Card>
        </div>
      </div>
    </Page>
  );
}

/** Nothing can be shown, and why: signed out, no right to it, or no answer. */
export function NoView({ title, error, again, back }: { title: string; error: unknown; again: () => Promise<void>; back?: string }): ReactNode {
  const { t } = useTalk();
  const status = error instanceof ApiError ? error.status : 0;
  const shut = status === 403 || status === 404;
  return (
    <Page title={title} {...(back === undefined ? {} : { back })}>
      <Card>
        {status === 401 ? (
          <EmptyState title={t('signedOut')} body={t('signedOutText')} actions={<Button variant="primary" onClick={() => window.location.assign('/login')}>{t('signIn')}</Button>} />
        ) : shut ? (
          <EmptyState title={t('noRight')} body={t('noRightText')} />
        ) : (
          <EmptyState title={t('noAnswer')} body={t('noAnswerText')} actions={<Button onClick={() => void again()}>{t('tryAgain')}</Button>} />
        )}
      </Card>
    </Page>
  );
}

export function Gate({ service, title, children }: { service: BooksService; title: string; children: (view: View) => ReactNode }): ReactNode {
  const state = useAsk('state', (doors) => doors.state());
  const me = useAsk('me', (doors) => doors.me());
  const { again } = state;
  // Somebody comes back to a page that stood open: what it says may be of yesterday.
  useEffect(() => {
    const back = (): void => void (document.visibilityState === 'visible' ? again() : undefined);
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [again]);
  // Who may no longer see the books sees none of what stood here before.
  const shut = state.error instanceof ApiError && [401, 403, 404].includes(state.error.status);
  if (shut || (state.data === undefined && state.error !== undefined)) return <NoView title={title} error={state.error} again={again} />;
  if (me.data === undefined && me.error !== undefined) return <NoView title={title} error={me.error} again={me.again} />;
  if (state.data === undefined || me.data === undefined) return <Loading title={title} />;
  const may = { ...me.data, manage: state.data.mayDecide };
  return children({ service, state: state.data, me: may });
}

/** A screen that is about open books of this add-on. Without them it says where to begin. */
export function OpenGate({ service, title, children }: { service: BooksService; title: string; children: (view: OpenView) => ReactNode }): ReactNode {
  const { t } = useTalk();
  const go = useGo(service);
  return (
    <Gate service={service} title={title}>
      {(view) => {
        const { company } = view.state;
        if (company !== null && ownerOf(view.state, service).mine) return children({ ...view, company });
        return (
          <Page title={title}>
            <Card>
              <EmptyState title={t('nothingOpen')} body={t('nothingOpenText')} actions={<Button variant="primary" onClick={() => go('start')}>{t('toStart')}</Button>} />
            </Card>
          </Page>
        );
      }}
    </Gate>
  );
}

/** Under a page that a person may read and not change. */
export function ReadOnly({ me }: { me: Me }): ReactNode {
  const { t } = useTalk();
  return me.manage ? null : <p className="bc-mut">{t('readOnly')}</p>;
}
