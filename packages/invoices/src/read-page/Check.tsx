/** What the short check found, beside the invoice on the page and below it on paper. */
import type { ReactNode } from 'react';

import type { Finding } from '../read/check.ts';
import type { Opened } from '../read/open.ts';
import type { Figures } from './figures.ts';
import { t } from './messages.ts';
import { apart, findingText } from './names.ts';
import { More, MOST } from './Some.tsx';

export const icon = (path: ReactNode): ReactNode => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {path}
  </svg>
);
const FitsIcon = icon(<><circle cx="12" cy="12" r="9" /><path d="m8.5 12 2.5 2.5 4.5-5" /></>);
const WrongIcon = icon(<><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5M12 16v.01" /></>);
const LookIcon = icon(<><path d="M12 3.5 2.5 20h19z" /><path d="M12 10v4.5M12 17v.01" /></>);

interface Point {
  readonly wrong: boolean;
  /** Said of every invoice with an account in it: it is advice, and nothing about this one. */
  readonly always?: boolean;
  /** Put into words only where it is drawn: a file may bring a hundred thousand. */
  readonly text: () => string;
}

function points(opened: Opened, at: number, findings: readonly Finding[], figures: Figures): readonly Point[] {
  const all: Point[] = findings.map((one) => ({ wrong: one.tone === 'wrong', always: one.code === 'account' || one.code === 'own-account', text: () => findingText(one, figures) }));
  if (opened.found.length > 1) all.unshift({ wrong: false, text: () => t('read.several', 'This PDF brings {count} invoices. Another program may show another one. Ask the sender which one counts.', { count: opened.found.length }) });
  const { unread } = opened;
  if (unread !== null)
    all.unshift({
      wrong: true,
      text: () => t('read.unread', 'The PDF brings {name}, by its name the invoice, and it cannot be read. Shown is another file in it, {shown}. Ask the sender for the invoice once more.', { name: apart(unread), shown: apart(opened.found[at]!.name) }),
    });
  return [...all.filter((one) => one.wrong), ...all.filter((one) => !one.wrong)];
}

export function Check({ opened, at, findings, figures }: { opened: Opened; at: number; findings: readonly Finding[]; figures: Figures }): ReactNode {
  const said = points(opened, at, findings, figures);
  const wrong = said.filter((one) => one.wrong).length;
  const look = said.filter((one) => !one.wrong && one.always !== true).length;
  return (
    <section className="rei-card" data-testid="read-check">
      <p className={wrong > 0 ? 'rei-verdict wrong' : look > 0 ? 'rei-verdict look' : 'rei-verdict fits'}>
        {wrong > 0 ? WrongIcon : look > 0 ? LookIcon : FitsIcon}
        <span>
          {wrong > 0
            ? t('read.verdict.wrong', '{count, plural, one {# point does not fit} other {# points do not fit}}', { count: wrong })
            : look > 0
              ? t('read.verdict.look', '{count, plural, one {Nothing is plainly wrong, and # point needs a look} other {Nothing is plainly wrong, and # points need a look}}', { count: look })
              : t('read.verdict.fits', 'The sums add up, and the details we look for are there')}
        </span>
      </p>
      {said.length === 0 ? null : (
        <ul className="rei-points">
          {said.slice(0, MOST).map((one, nth) => (
            <li key={nth} className={one.wrong ? 'wrong' : 'look'}>
              {one.wrong ? WrongIcon : LookIcon}
              <span>{one.text()}</span>
            </li>
          ))}
        </ul>
      )}
      <More all={said.length} shown={MOST} />
      <p className="rei-muted rei-small">{t('read.check.about', 'A short check by Adminium, not the official one. The business that wrote the invoice answers for it.')}</p>
    </section>
  );
}
