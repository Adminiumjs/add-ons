/**
 * OLD HOURS: why they are kept, what goes next and on which day, and the one
 * yes without which nothing ever goes. The yes is to a number of years: with
 * another number set, somebody is asked again. Adminium takes the hours out in
 * the night; until it can (`REMOVES`) the page says so, shows the days all the
 * same, and asks for nothing.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { REMOVES } from '../../../shared/keeping.ts';
import { useAccess, useLocaleTag, type AddOnTranslate, type DataError } from '../../shared/host.ts';
import { PageFrame } from '../../shared/PageFrame.tsx';
import { SETTINGS } from '../../shared/paths.ts';
import { refusal } from '../../shared/refusal.ts';
import { Look } from '../../week/look.tsx';
import { Banner, useWidth } from '../../week/parts.tsx';
import { hm } from '../../week/when.ts';
import { HoursLook } from '../look.tsx';
import { Btn, Num } from '../parts.tsx';
import { refusalOf } from '../ports.ts';
import { spanIn } from '../say.ts';
import { usePorts } from '../use-ports.ts';
import { agree, loadOld, type OldRead } from './old.ts';

const ROWS = 50;

export function OldHours({ t, removes = REMOVES }: { t: AddOnTranslate; removes?: boolean }): ReactNode {
  const ports = usePorts();
  const access = useAccess();
  const locale = useLocaleTag();
  const span = spanIn(locale);
  const [measure, width] = useWidth();
  const [read, setRead] = useState<OldRead | null>(null);
  const [error, setError] = useState<DataError | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState(ROWS);
  const [status, setStatus] = useState('');
  const allowed = access.canCreate('places');
  const load = useCallback(async (): Promise<void> => {
    try {
      setRead(await loadOld(ports, Date.now()));
      setError(null);
    } catch (caught) {
      setError(refusalOf(caught));
    }
  }, [ports]);
  useEffect(() => {
    if (access.ready && allowed) void load();
  }, [access.ready, allowed, load]);

  const day = (at: string): string => span(at, at, true);
  const say = async (years: number | null, done: string): Promise<void> => {
    setBusy(true);
    try {
      await agree(ports, read!.settingsId!, years);
      setAsking(false);
      await load();
      setStatus(done);
    } catch (caught) {
      setError(refusalOf(caught));
    } finally {
      setBusy(false);
    }
  };

  const consent = (found: OldRead): ReactNode => {
    if (!removes) return <Banner icon="archive">{t('old.wait', 'Nothing goes yet: Adminium cannot take hours out here. Until it can, everything stays, and the days below only show when hours would go.')}</Banner>;
    if (found.inForce) {
      return (
        <Banner icon="check" tone="pos" action={<Btn disabled={busy} onClick={() => void say(null, t('old.stopped', 'Nothing goes from now on.'))}>{t('old.stop', 'Let nothing go')}</Btn>}>
          {found.agreed!.at === null
            ? t('old.agreed', '{years, plural, one {Hours go after # year.} other {Hours go after # years.}}', { years: found.keep })
            : t('old.agreedOn', '{years, plural, one {Hours go after # year. {who} said yes to that on {date}.} other {Hours go after # years. {who} said yes to that on {date}.}}', { years: found.keep, who: found.agreed!.who ?? t('old.somebody', 'Somebody'), date: day(new Date(found.agreed!.at).toISOString().slice(0, 10)) })}
        </Banner>
      );
    }
    return (
      <Banner icon="archive" tone={found.agreed === null ? 'info' : 'warn'}>
        <p>
          {found.agreed === null
            ? t('old.ask', 'Nothing goes until somebody has said yes once.')
            : t('old.other', 'Somebody said yes to {before, plural, one {# year} other {# years}}, and {now, plural, one {# year is} other {# years are}} set now. Nothing goes until somebody says yes to that.', { before: found.agreed.years, now: found.keep })}
        </p>
        {asking ? (
          <div className="srh-row" style={{ marginTop: 10 }}>
            <p style={{ flexBasis: '100%' }}>
              {found.next[0] === undefined
                ? t('old.sureLater', 'Each night, what has become old enough goes. It cannot be brought back.')
                : t('old.sure', 'From {date} on, what is listed below goes, and each night what has become old enough. It cannot be brought back.', { date: day(found.next[0].on) })}
            </p>
            <Btn main tall danger disabled={busy} onClick={() => void say(found.keep, t('old.said', 'From now on old hours go by themselves.'))}>
              {t('old.yes', '{years, plural, one {Yes, let hours go after # year} other {Yes, let hours go after # years}}', { years: found.keep })}
            </Btn>
            <Btn tall disabled={busy} onClick={() => setAsking(false)}>
              {t('old.no', 'Not now')}
            </Btn>
          </div>
        ) : (
          <div style={{ marginTop: 10 }}>
            <Btn disabled={found.settingsId === null} onClick={() => setAsking(true)}>
              {t('old.let', 'Let old hours go')}
            </Btn>
          </div>
        )}
      </Banner>
    );
  };

  return (
    <PageFrame t={t} title={t('old.title', 'Old hours')} backTo={SETTINGS} width="content" status={status} loading={!access.ready || (allowed && read === null)} refused={access.ready && !allowed} error={read === null ? error : null} onRetry={() => void load()} testId="staff-rota-old-hours">
      {read === null ? null : (
        <div className={`srh${width < 620 ? ' small' : ''}`} ref={measure} style={{ maxWidth: 860 }}>
          <Look />
          <HoursLook />
          {error === null ? null : (
            <Banner tone="danger" icon="triangle-alert" alert>
              {refusal(t, error).message}
            </Banner>
          )}
          <section className="srh-card pad" data-part="why">
            <h2 className="srh-h2">{t('old.why', 'Why hours are kept')}</h2>
            <p style={{ marginTop: 4 }}>
              {t('old.reason', '{years, plural, one {The law on working time asks for a record of the hours people worked. Here hours are kept for # year from the end of their week.} other {The law on working time asks for a record of the hours people worked. Here hours are kept for # years from the end of their week.}}', { years: read.keep })}
            </p>
            <p className="srh-mut" style={{ marginTop: 4 }}>
              {t('old.what', 'With a week go its taps, its corrections and what stood there before. Pay files already made stay.')}
            </p>
          </section>
          {consent(read)}
          <section className="srh-card" data-part="next">
            <h2 className="srh-h2" style={{ padding: '14px 18px' }}>
              {removes && read.inForce ? t('old.next', 'What goes next') : t('old.would', 'What would go next')}
            </h2>
            {read.next.length === 0 ? (
              <p className="srh-mut" style={{ padding: '0 18px 16px' }}>
                {t('old.nothing', 'Nothing in the next weeks.')}
              </p>
            ) : (
              <div className="srh-scroll">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">{t('old.name', 'Name')}</th>
                      <th scope="col">{t('old.worked', 'Worked')}</th>
                      <th scope="col" className="srh-end">{t('old.hours', 'Hours')}</th>
                      <th scope="col">{t('old.on', 'Goes on')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {read.next.slice(0, rows).map((one) => (
                      <tr key={`${one.on} ${one.personId}`} data-part="going">
                        <th scope="row"><b><bdi>{one.name}</bdi></b></th>
                        <td>{span(one.from, one.to, true)}</td>
                        <td className="srh-end"><Num>{hm(one.minutes)}</Num></td>
                        <td>{day(one.on)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {read.next.length <= rows ? null : (
              <div style={{ padding: '10px 18px' }}>
                <Btn icon="chevron-down" onClick={() => setRows((now) => now + ROWS)}>
                  {t('old.more', '{left, plural, one {# more} other {# more}}', { left: read.next.length - rows })}
                </Btn>
              </div>
            )}
          </section>
          <section className="srh-card" data-part="kept">
            <h2 className="srh-h2" style={{ padding: '14px 18px' }}>
              {t('old.kept', 'What is kept')}
            </h2>
            {read.years.length === 0 ? (
              <p className="srh-mut" style={{ padding: '0 18px 16px' }}>
                {t('old.empty', 'Nobody has worked here yet.')}
              </p>
            ) : (
              <div className="srh-scroll">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">{t('old.year', 'Year')}</th>
                      <th scope="col" className="srh-end">{t('old.people', 'People')}</th>
                      <th scope="col" className="srh-end">{t('old.hours', 'Hours')}</th>
                      <th scope="col">{removes && read.inForce ? t('old.goes', 'Goes') : t('old.wouldGo', 'Would go')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {read.years.map((one) => (
                      <tr key={one.year}>
                        <th scope="row"><b>{one.year}</b></th>
                        <td className="srh-end">{one.people}</td>
                        <td className="srh-end"><Num>{hm(one.minutes)}</Num></td>
                        <td>{span(...one.goes, true)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </PageFrame>
  );
}
