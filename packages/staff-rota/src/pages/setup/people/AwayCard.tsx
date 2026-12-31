/**
 * The days somebody is away, as planners write them down: from when to when,
 * and never why. Days another app wrote can be taken back as well, asked once
 * more: that app may be gone, and it hears nothing of it.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { useLocaleTag, type AddOnTranslate } from '../../shared/host.ts';
import { absencesOf, awayWord, keepAway, takeAwayBack, type AwayRow } from '../../shared/away.ts';
import { AwayForm } from '../../shared/AwayForm.tsx';
import { comma, joined } from '../../shared/marks.ts';
import { Btn } from '../../hours/parts.tsx';
import { spanIn } from '../../hours/say.ts';
import { here, key, type Person } from '../crew.ts';
import type { CrewRead } from '../use-crew.ts';

/** What is over is shown for so many days: somebody may have been written down by mistake. */
const SHOWN = 8;

export function AwayCard({ t, read, person }: { t: AddOnTranslate; read: CrewRead; person: Person }): ReactNode {
  const { ports, today } = read;
  const span = spanIn(useLocaleTag());
  const [rows, setRows] = useState<readonly AwayRow[] | null>(null);
  const [open, setOpen] = useState(false);
  const [bad, setBad] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [asked, setAsked] = useState<string | null>(null);
  const ids = person.at.map((one) => one.id).join(' ');
  const load = useCallback(async (): Promise<void> => {
    if (ids === '') return setRows([]);
    setRows(absencesOf(await ports.list('away', [{ column: 'member_id', op: 'in', value: ids.split(' ').map(key) }, { column: 'state', op: 'eq', value: 'active' }])));
  }, [ports, ids]);
  useEffect(() => {
    void load().catch(() => setRows([]));
  }, [load]);
  const act = (what: () => Promise<unknown>): void =>
    void read.run(what).then(async (refused) => {
      setBad(refused);
      if (refused === null) {
        setOpen(false);
        setAsked(null);
      }
      await load().catch(() => undefined);
    });
  const at = here(person).map((one) => one.id);
  const days = (one: AwayRow): string => {
    const [first, last] = [awayWord(t, one, one.first), awayWord(t, one, one.last)];
    const whole = t('away.whole', 'Away');
    return joined(t, span(one.first, one.last, true), first === whole ? '' : first, last === whole || one.first === one.last ? '' : last);
  };
  const shown = all ? (rows ?? []) : (rows ?? []).slice(0, SHOWN);
  return (
    <section className="srh-card pad srs-stack" data-part="away">
      <h3 className="srh-h2">{t('setup.away.title', 'Away')}</h3>
      {rows === null ? null : rows.length === 0 ? <p className="srh-mut">{t('setup.away.none', 'No days are written down.')}</p> : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {shown.map((one) => {
            const at = one.ids.join(' ');
            const back = (): void => act(() => takeAwayBack(ports, one.ids));
            return (
              <li key={at}>
                <div className="srh-row" style={{ minHeight: 40, flexWrap: 'nowrap' }}>
                  <span className={`srh-grow${one.last < today ? ' srh-mut' : ''}`}>
                    {days(one)}
                    {one.byHand ? null : <span className="srh-mut">{comma(t)}{t('setup.away.other', 'from another app')}</span>}
                  </span>
                  <button type="button" className="srw-link" style={{ flexShrink: 0, whiteSpace: 'nowrap' }} disabled={read.busy} aria-expanded={one.byHand ? undefined : asked === at} aria-label={t('setup.away.backOf', 'Take back: {days}', { days: days(one) })} onClick={one.byHand ? back : () => setAsked(asked === at ? null : at)}>
                    {t('setup.away.back', 'Take back')}
                  </button>
                </div>
                {asked === at ? (
                  <div data-part="away-sure" style={{ display: 'grid', justifyItems: 'start', gap: 8, paddingBlockEnd: 8 }}>
                    <small className="srh-mut">{t('setup.away.sure', 'The other app keeps these days and is not told. If they change there, they show here again.')}</small>
                    <Btn disabled={read.busy} onClick={back}>
                      {t('setup.away.yes', 'Take back here only')}
                    </Btn>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {rows !== null && rows.length > shown.length ? (
        <button type="button" className="srw-link" style={{ justifySelf: 'start' }} onClick={() => setAll(true)}>
          {t('setup.away.more', 'Show all ({count})', { count: rows.length })}
        </button>
      ) : null}
      {at.length === 0 ? null : open ? (
        <AwayForm t={t} day={today} busy={read.busy} onKeep={(one) => act(() => keepAway(ports, at, one))} />
      ) : (
        <div>
          <Btn icon="plus" onClick={() => setOpen(true)}>
            {t('setup.away.add', 'Away from … to …')}
          </Btn>
        </div>
      )}
      {bad === null ? null : (
        <small role="alert" className="srw-bad">
          {bad}
        </small>
      )}
    </section>
  );
}
