/** All vans, with what is due first on top. */
import { useRef, useState, type ReactNode } from 'react';

import { PageFrame, useSaid } from '../../shared/PageFrame.tsx';
import type { AddOnTranslate } from '../../shared/host.ts';
import { colon, joined, kept, sentences, stop } from '../../shared/marks.ts';
import { dueSoon, loadVans, saveVan, setDue, type Due } from '../common/acts.ts';
import { DateBox } from '../common/DateBox.tsx';
import { Look } from '../common/look.tsx';
import { Btn, Chip, Done, Empty, Icon, IconBtn, isTouch, Note, Num, Over, Refused, To, useSize } from '../common/parts.tsx';
import type { Fault, Van } from '../common/rows.ts';
import { daysUntil, today, untilWords, useSay, type Say } from '../common/say.ts';
import { useBusy, useLoad } from '../common/use-load.ts';
import { usePorts } from '../common/use-ports.ts';
import { VanBox } from '../common/VanBox.tsx';
import { useGo, vanPath } from '../common/where.ts';

export const dueName = (t: AddOnTranslate, which: Due): string => (which === 'inspection' ? t('vans.inspection', 'Inspection') : t('vans.service', 'Service'));

export function StateChip({ t, van, now }: { t: AddOnTranslate; van: Van; now: string }): ReactNode {
  if (!van.active) return <Chip icon="archive">{t('vans.state.unused', 'Not in use')}</Chip>;
  if (van.barred) return <Chip tone="danger" icon="circle-x">{t('vans.state.mustNot', 'Must not drive')}</Chip>;
  if (van.inspection !== null && van.inspection < now) return <Chip tone="danger" icon="calendar-x">{t('vans.state.overdue', 'Inspection overdue')}</Chip>;
  return <Chip tone="pos" icon="check">{t('vans.state.may', 'May drive')}</Chip>;
}

/** A date that is changed where it stands. */
function DateCell({ t, say, van, which, now, busy, open, onOpen, onSave }: { t: AddOnTranslate; say: Say; van: Van; which: Due; now: string; busy: boolean; open: boolean; onOpen: (on: boolean) => void; onSave: (day: string | null) => void }): ReactNode {
  const day = van[which];
  const days = day === null ? 0 : daysUntil(day, now);
  const tone = days < 0 ? 'dvv-in-danger' : days <= 30 ? 'dvv-in-warn' : 'dvv-mut';
  const title = which === 'inspection' ? t('vans.next.inspection', 'Next inspection') : t('vans.next.service', 'Next service');
  const button = useRef<HTMLButtonElement>(null);
  return (
    <div className="cell" style={{ position: 'relative' }}>
      <button ref={button} type="button" className="dvv-date" aria-haspopup="dialog" aria-expanded={open} aria-label={`${joined(t, title, van.name)}${colon(t)}${day === null ? t('vans.noDate', 'No date yet') : joined(t, say.day(day), untilWords(t, days))}`} onClick={() => onOpen(!open)}>
        {day === null ? (
          <span className="dvv-mut">{t('vans.noDate', 'No date yet')}</span>
        ) : (
          <>
            <b>{say.day(day)}</b>
            <span className={tone} style={days <= 30 ? { fontWeight: 700 } : undefined}>
              {untilWords(t, days)}
            </span>
          </>
        )}
      </button>
      {open ? <DateBox t={t} say={say} title={title} value={day} today={now} busy={busy} onSave={onSave} onClose={() => onOpen(false)} /> : null}
    </div>
  );
}

function Faults({ t, say, faults }: { t: AddOnTranslate; say: Say; faults: readonly Fault[] }): ReactNode {
  const [first] = faults;
  if (first === undefined) return <span className="dvv-mut">{t('vans.faults.none', 'None')}</span>;
  return (
    <>
      <b>{t('vans.faults.some', '{n, plural, one {# open} other {# open}}', { n: faults.length })}</b>
      <span className="dvv-mut dvv-any">{t('vans.faults.since', '{text}, since {day}', { text: first.text, day: say.dayOf(first.since) })}</span>
    </>
  );
}

export function VansPage({ t }: { t: AddOnTranslate }): ReactNode {
  const ports = usePorts();
  const say = useSay();
  const go = useGo();
  const now = today();
  const [size, width] = useSize();
  const { data, error, reload, retry } = useLoad(ports, 'vans', loadVans, 'vehicle_faults');
  const { busy, trouble, clear, run } = useBusy(t, reload);
  const [open, setOpen] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [said, sayIt] = useSaid();
  const title = t('vans.title', 'Vans');
  const newVan = (
    <Btn look="p" icon="plus" onClick={() => (clear(), setOpen('new'))}>
      {t('vans.new', 'New van')}
    </Btn>
  );
  if (data === null) return <PageFrame t={t} title={title} testId="deliveries-vans" loading={error === null} error={error} onRetry={retry} />;

  const vans = [...data.vans].sort((a, b) => Number(b.active) - Number(a.active) || Number(a.id) - Number(b.id));
  const soon = dueSoon(vans, now);
  const [first] = soon;
  const heavy = vans.filter((one) => one.active && one.heavy);
  const faultsOf = (van: Van): Fault[] => data.faults.filter((one) => one.vanId === van.id).sort((a, b) => Number(b.stops) - Number(a.stops) || (a.since ?? 0) - (b.since ?? 0));
  const done = (words: string): void => {
    setSaved(words);
    sayIt(words);
    setOpen(null);
  };
  const cell = (van: Van, which: Due): ReactNode => (
    <DateCell
      t={t}
      say={say}
      van={van}
      which={which}
      now={now}
      busy={busy}
      open={open === `${van.id} ${which}`}
      onOpen={(on) => setOpen(on ? `${van.id} ${which}` : null)}
      onSave={(day) =>
        void run(() => setDue(ports, van.id, which, day)).then((ok) => {
          if (ok) done(day === null ? t('vans.saved.noDate', '{van}: no date any more', { van: van.name }) : which === 'inspection' ? t('vans.saved.inspection', '{van}, inspection: {day}', { van: van.name, day: say.day(day) }) : t('vans.saved.service', '{van}, service: {day}', { van: van.name, day: say.day(day) }));
        })
      }
    />
  );
  const name = (van: Van): ReactNode => (
    <>
      <To to={vanPath(van.id)} go={go}>
        <bdi>{van.name}</bdi>
      </To>
      {van.plate === '' ? null : (
        <div>
          <Num>{van.plate}</Num>
        </div>
      )}
    </>
  );
  const wide = width === 'wide';
  return (
    <PageFrame t={t} title={title} testId="deliveries-vans" status={said} {...(vans.length === 0 ? {} : { actions: newVan })}>
      <Look />
      <div ref={size} className={`dvv dvv-${width}${isTouch() ? ' dvv-touch' : ''}`}>
        {saved === null ? null : (
          <Done action={<IconBtn icon="x" look="g" label={t('shared.setup.close', 'Close')} onClick={() => setSaved(null)} />}>
            <b>{t('vans.saved', 'Saved.')}</b> {saved}
          </Done>
        )}
        {trouble === null || open === 'new' ? null : <Refused title={trouble} action={<IconBtn icon="x" look="g" label={t('shared.setup.close', 'Close')} onClick={clear} />} />}
        {first === undefined ? null : (
          <section className={`dvv-card dvv-due ${first.days < 0 ? 'danger' : 'warn'}`} aria-label={t('vans.due.label', 'What is due')}>
            <Icon name={first.days < 0 ? 'calendar-x' : 'calendar-clock'} size={24} />
            <div>
              <b>{t('vans.due.first', '{van}: {what} {day}', { van: first.van.name, what: dueName(t, first.which), day: say.day(first.day) })}</b>
              {soon.length === 1 && first.days < 0 ? untilWords(t, first.days) : sentences(t, untilWords(t, first.days) + stop(t), t('vans.due.count', 'Due in the next 30 days: {n}', { n: say.number(soon.length) }))}
            </div>
          </section>
        )}
        {heavy.length === 0 ? null : (
          <Note icon="scale" title={heavy.length === 1 ? t('vans.heavy.one', '{van} is over 2.8 t.', { van: heavy[0]!.name }) : t('vans.heavy.some', '{vans} are over 2.8 t.', { vans: say.list(heavy.map((one) => kept(one.name))) })}>
            {t('vans.heavy.ask', 'Ask which rules apply to you.')}{' '}
            <button type="button" className="dvv-link" onClick={() => setOpen('heavy')}>
              {t('vans.more', 'Read more')}
            </button>
          </Note>
        )}
        {vans.length === 0 ? (
          <section className="dvv-card">
            <Empty icon="truck" title={t('vans.none', 'No van yet.')} action={newVan}>
              {t('vans.none.body', 'A round needs a van. Its name is enough.')}
            </Empty>
          </section>
        ) : width === 'narrow' ? (
          <ul className="dvv-card dvv-vans">
            {vans.map((van) => (
              <li key={van.id} className="dvv-col" style={{ gap: 8 }}>
                <div className="dvv-row" style={{ alignItems: 'flex-start' }}>
                  <div className="dvv-grow">{name(van)}</div>
                  <StateChip t={t} van={van} now={now} />
                </div>
                <div className="dvv-two" style={{ gridTemplateColumns: '1fr 1fr' }}>
                  <div>
                    <span className="dvv-sub dvv-small">{t('vans.inspection', 'Inspection')}</span>
                    {cell(van, 'inspection')}
                  </div>
                  <div>
                    <span className="dvv-sub dvv-small">{t('vans.service', 'Service')}</span>
                    {cell(van, 'service')}
                  </div>
                </div>
                {faultsOf(van).length === 0 ? null : (
                  <div className="faults">
                    <Faults t={t} say={say} faults={faultsOf(van)} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <section className="dvv-card dvv-table" role="table" aria-label={title}>
            <div role="row">
              <span role="columnheader">{t('vans.van', 'Van')}</span>
              <span role="columnheader">{t('vans.inspection', 'Inspection')}</span>
              <span role="columnheader">{t('vans.service', 'Service')}</span>
              <span role="columnheader">{t('vans.faults', 'Faults')}</span>
              {wide ? <span role="columnheader">{t('vans.state', 'State')}</span> : null}
            </div>
            {vans.map((van) => (
              <div role="row" key={van.id}>
                <div className="cell" role="cell">
                  {name(van)}
                  {wide ? null : (
                    <div style={{ marginTop: 6 }}>
                      <StateChip t={t} van={van} now={now} />
                    </div>
                  )}
                </div>
                <div role="cell">{cell(van, 'inspection')}</div>
                <div role="cell">{cell(van, 'service')}</div>
                <div className="cell" role="cell">
                  <Faults t={t} say={say} faults={faultsOf(van)} />
                </div>
                {wide ? (
                  <div role="cell">
                    <StateChip t={t} van={van} now={now} />
                  </div>
                ) : null}
              </div>
            ))}
          </section>
        )}
        {open === 'new' ? (
          <VanBox
            t={t}
            van={null}
            depots={data.depots}
            busy={busy}
            trouble={trouble}
            onClose={() => setOpen(null)}
            onSave={(typed) => void run(() => saveVan(ports, null, typed)).then((ok) => ok && done(t('vans.saved.new', '{van} can go on a round now.', { van: typed.name.trim() })))}
          />
        ) : null}
        {open === 'heavy' ? <HeavyBox t={t} onClose={() => setOpen(null)} /> : null}
      </div>
    </PageFrame>
  );
}

function HeavyBox({ t, onClose }: { t: AddOnTranslate; onClose: () => void }): ReactNode {
  return (
    <Over title={t('vans.heavy.title', 'Vans over 2.8 t')} closeLabel={t('shared.setup.close', 'Close')} onClose={onClose}>
      <div className="body">
        <p>{t('vans.heavy.what', 'In some countries, whoever drives a van heavier than this for work writes down when they drove and when they rested. What counts is the weight it may have when full, as its papers say.')}</p>
        <p>{t('vans.heavy.but', 'There are exceptions, often for short ways with your own goods. They differ from country to country.')}</p>
        <p>{t('vans.heavy.who', 'Your chamber, your trade association or whoever insures the van can tell you. Adminium keeps no driving times and does not say whether you need to.')}</p>
      </div>
      <footer>
        <Btn look="p" onClick={onClose}>
          {t('vans.heavy.done', 'Understood')}
        </Btn>
      </footer>
    </Over>
  );
}
