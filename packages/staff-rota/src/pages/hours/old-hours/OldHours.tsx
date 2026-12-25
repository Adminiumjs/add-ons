/**
 * OLD HOURS: what is kept, and from when it may go. Nothing is removed by
 * itself. Adminium has no door yet through which hours that are kept safe
 * from everybody may be taken out, so this page says what there is and shows
 * no button that would be refused.
 */
import { useEffect, useState, type ReactNode } from 'react';

import { numberIn } from '../../../shared/numbers.ts';
import { addDays, dayAt, monthEnd, monthStart } from '../../../shared/time.ts';
import { useAccess, useLocaleTag, useNavigate, type AddOnTranslate, type DataError } from '../../shared/host.ts';
import { PageFrame } from '../../shared/PageFrame.tsx';
import { SETTINGS } from '../../shared/paths.ts';
import { Look } from '../../week/look.tsx';
import { Icon, useWidth } from '../../week/parts.tsx';
import { hm } from '../../week/when.ts';
import { HoursLook } from '../look.tsx';
import { sheetIn, type Sheet } from '../data.ts';
import { Num } from '../parts.tsx';
import { refusalOf, type Ports } from '../ports.ts';
import { spanIn } from '../say.ts';
import { usePorts } from '../use-ports.ts';
import { sum } from '../work.ts';

export interface Kept {
  year: string;
  people: number;
  minutes: number;
  /** Minutes old enough to go, and the last day there is. */
  old: number;
  last: string;
}
export interface OldRead {
  keep: number;
  /** Hours from before this day may go: the first of a month, so that no month is taken apart. */
  before: string;
  people: number;
  minutes: number;
  years: readonly Kept[];
}

const yearsBack = (day: string, years: number): string => `${String(Number(day.slice(0, 4)) - years).padStart(4, '0')}${day.slice(4)}`;

/** Out of the weeks, which are cut where a month ends: no week is in two years. */
export async function loadOld(ports: Pick<Ports, 'list'>, now: number): Promise<OldRead> {
  const [settings, places, rows] = await Promise.all([ports.list('settings'), ports.list('places'), ports.list('sheets', [{ column: 'minutes', op: 'gt', value: 0 }])]);
  const keep = Math.max(2, numberIn(settings[0] ?? {}, 'keep_years', 2));
  const today = dayAt(String(places[0]?.['time_zone'] ?? 'UTC'), now) ?? dayAt('UTC', now)!;
  const before = yearsBack(monthStart(today), keep);
  const all = rows.map(sheetIn);
  const old = all.filter((one) => one.to < before);
  const people = (sheets: readonly Sheet[]): number => new Set(sheets.map((one) => one.personId)).size;
  const minutes = (sheets: readonly Sheet[]): number => sum(sheets, (one) => one.minutes);
  const years = [...new Set(all.map((one) => one.from.slice(0, 4)))].sort().map((year): Kept => {
    const own = all.filter((one) => one.from.startsWith(year));
    return { year, people: people(own), minutes: minutes(own), old: minutes(own.filter((one) => one.to < before)), last: own.map((one) => one.to).sort().at(-1)! };
  });
  return { keep, before, people: people(old), minutes: minutes(old), years };
}
/** The first day on which the hours of a month may go. */
export const goesFrom = (last: string, keep: number): string => yearsBack(addDays(monthEnd(last), 1), -keep);

export function OldHours({ t }: { t: AddOnTranslate }): ReactNode {
  const ports = usePorts();
  const access = useAccess();
  const navigate = useNavigate();
  const locale = useLocaleTag();
  const span = spanIn(locale);
  const [measure, width] = useWidth();
  const [read, setRead] = useState<OldRead | null>(null);
  const [error, setError] = useState<DataError | null>(null);
  const [turn, setTurn] = useState(0);
  const allowed = access.canCreate('places');
  useEffect(() => {
    if (!access.ready || !allowed) return;
    let here = true;
    loadOld(ports, Date.now()).then(
      (found) => here && setRead(found),
      (caught: unknown) => here && setError(refusalOf(caught)),
    );
    return () => {
      here = false;
    };
  }, [ports, access.ready, allowed, turn]);
  const month = (day: string): string => new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
  return (
    <PageFrame t={t} title={t('hours.old.title', 'Old hours')} backTo={SETTINGS} width="content" loading={!access.ready || (allowed && read === null)} refused={access.ready && !allowed} error={read === null ? error : null} onRetry={() => (setError(null), setTurn((one) => one + 1))} testId="staff-rota-old-hours">
      {read === null ? null : (
        <div className={`srh${width < 620 ? ' small' : ''}`} ref={measure} style={{ maxWidth: 860 }}>
          <Look />
          <HoursLook />
          <div>
            <button type="button" className="srw-do" onClick={() => void navigate({ to: SETTINGS })}>
              <Icon name="arrow-left" /> {t('hours.old.settings', 'Settings')}
            </button>
          </div>
          <section className="srh-card pad">
            <p style={{ fontSize: 15 }}>
              <b>{t('hours.old.before', 'Hours from before {month} need not be kept any more.', { month: month(read.before) })}</b>{' '}
              {read.minutes === 0 ? t('hours.old.none', '0 today.') : t('hours.old.some', '{people, plural, one {# person} other {# people}}, {hours}.', { people: read.people, hours: hm(read.minutes) })}
            </p>
            <p className="srh-mut" style={{ marginTop: 4 }}>
              {t('hours.old.keep', '{years, plural, one {Nothing is removed by itself. Set is: keep for # year.} other {Nothing is removed by itself. Set is: keep for # years.}}', { years: read.keep })}
            </p>
            {read.minutes === 0 ? null : <p style={{ marginTop: 10 }}>{t('hours.old.wait', 'They cannot be removed here yet: hours are kept safe from everybody until then.')}</p>}
          </section>
          <section className="srh-card">
            <h2 className="srh-h2" style={{ padding: '14px 18px' }}>
              {t('hours.old.kept', 'What is kept')}
            </h2>
            {read.years.length === 0 ? (
              <p className="srh-mut" style={{ padding: '0 18px 16px' }}>
                {t('hours.old.empty', 'Nobody has worked here yet.')}
              </p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th scope="col">{t('hours.old.year', 'Year')}</th>
                    <th scope="col" className="srh-end">{t('hours.old.people', 'People')}</th>
                    <th scope="col" className="srh-end">{t('hours.head.hours', 'Hours')}</th>
                    <th scope="col">{t('hours.old.from', 'Can go from')}</th>
                  </tr>
                </thead>
                <tbody>
                  {read.years.map((one) => (
                    <tr key={one.year}>
                      <th scope="row">
                        <b>{one.year}</b>
                      </th>
                      <td className="srh-end">{one.people}</td>
                      <td className="srh-end"><Num>{hm(one.minutes)}</Num></td>
                      <td>
                        {one.old === one.minutes
                          ? t('hours.old.now', 'now')
                          : one.old > 0
                            ? t('hours.old.part', '{hours} now, the others from {date}', { hours: hm(one.old), date: span(goesFrom(one.last, read.keep), goesFrom(one.last, read.keep), true) })
                            : span(goesFrom(one.last, read.keep), goesFrom(one.last, read.keep), true)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          <p className="srh-mut">{t('hours.old.files', 'Pay files already made stay.')}</p>
        </div>
      )}
    </PageFrame>
  );
}
