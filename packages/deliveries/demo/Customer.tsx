/**
 * THE CUSTOMER'S PAGE, as Adminium draws it from what this add-on says of it:
 * the steps, what stands under them, and what is in the box. Nothing is on it
 * that the add-on's own list does not name.
 */
import type { ReactNode } from 'react';

import type { Doc } from '../src/manifest/build.ts';
import { momentOf } from '../src/shared/clock.ts';
import { NEWS } from '../src/status/news.ts';
import { statusPages } from '../src/status/page.ts';
import { Icon } from './host.tsx';
import type { Row } from './kernel.ts';
import titles from './titles.ts';

interface Step {
  in: string[];
  label: Record<string, string>;
  at?: string;
}
interface Shown {
  column: string;
  to?: string;
  label: Record<string, string>;
}
const [page] = statusPages as (Doc & { title: Record<string, string>; steps: { path: Step[]; stopped: Step[] }; show: Shown[]; lines: { show: Shown[] } })[];
const GONE = '1-gone';

/** What stands on it, as one text: when this changes, the page has changed before the reader's eyes. */
export const signOf = (stop: Row): string => ['state', 'on_way_at', ...page!.show.flatMap((one) => [one.column, one.to ?? ''])].map((name) => String(stop[name] ?? '')).join('|');

export function CustomerPage({ stop, items, shop, locale }: { stop: Row; items: readonly Row[]; shop: string; locale: string }): ReactNode {
  const own = titles(locale);
  const say = (words: Record<string, string>): string => own[words['en-US']!] ?? words['en-US']!;
  const digits = locale.startsWith('ar') ? `${locale}-u-nu-latn` : locale;
  const day = (value: unknown): string => new Intl.DateTimeFormat(digits, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${String(value).slice(0, 10)}T00:00:00Z`));
  const time = (value: unknown): string => new Intl.DateTimeFormat(digits, { hour: 'numeric', minute: '2-digit' }).format(new Date(momentOf(value)!));
  const state = String(stop['state']);
  const { path, stopped } = page!.steps;
  const off = stopped.find((one) => one.in.includes(state));
  const at = path.findIndex((one) => one.in.includes(state));
  const words = ({ column, to }: Shown): string => {
    const value = stop[column];
    if (column === 'news') return own[NEWS[String(value)] ?? ''] ?? NEWS[String(value)] ?? '';
    if (to !== undefined) return `${time(value)} – ${time(stop[to])}`;
    if (column === 'run_day' || column === 'again_said') return day(value);
    if (column === 'ended_at') return `${day(new Date(momentOf(value)! - new Date(momentOf(value)!).getTimezoneOffset() * 60_000).toISOString())}, ${time(value)}`;
    return String(value);
  };
  return (
    <article className="dc" data-part="customer-page">
      <header>
        <b>{shop}</b>
        <h1>{say(page!.title)}</h1>
      </header>
      <ol className="dc-steps">
        {(off === undefined ? path : [off]).map((one, index) => {
          const [was, now] = off === undefined ? [index < at || (index === at && index === path.length - 1), index === at] : [false, true];
          return (
            <li key={one.in[0]} className={off !== undefined ? 'off' : was ? 'was' : now ? 'now' : ''} {...(now ? { 'aria-current': 'step' as const } : {})}>
              <span>{was ? <Icon name="check" size={16} /> : off !== undefined ? <Icon name="x" size={16} /> : null}</span>
              <b>{say(one.label)}</b>
              {one.at === undefined || stop[one.at] == null ? null : <small>{time(stop[one.at])}</small>}
            </li>
          );
        })}
      </ol>
      <dl aria-live="polite">
        {page!.show
          .filter((one) => stop[one.column] != null && stop[one.column] !== '')
          .map((one) => (
            <div key={one.column} className={one.column === 'news' ? 'first' : ''}>
              <dt>{say(one.label)}</dt>
              <dd dir={one.column === 'call_us' ? 'ltr' : 'auto'}>{words(one)}</dd>
            </div>
          ))}
      </dl>
      {items.length === 0 ? null : (
        <section>
          <h2>{say(page!.lines.show[0]!.label)}</h2>
          <ul>
            {items.map((one) => (
              <li key={String(one['id'])}>
                {String(one['name'])}
                {page!.lines.show
                  .filter(({ column }) => ['quantity', 'came'].includes(column) && one[column] != null)
                  .map(({ column, label }) => (
                    <small key={column}>
                      {say(label)} <bdi>{new Intl.NumberFormat(digits).format(Number(one[column]))}</bdi>
                    </small>
                  ))}
                {one['page_note'] === GONE ? <em>{own['Not coming'] ?? 'Not coming'}</em> : null}
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
