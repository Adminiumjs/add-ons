/** ONE PERSON'S HOURS ON PAPER: every day, what counts and what stood there before, and two lines to sign on. */
import { requireAddOnRuntime } from '@adminium/add-on-contracts/runtime';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { dayAt } from '../../../shared/time.ts';
import type { AddOnTranslate } from '../../shared/host.ts';
import { colon, joined, kept } from '../../shared/marks.ts';
import { houseName } from '../../week/use-week.ts';
import type { Say } from '../../week/say.ts';
import { clockAt, hm } from '../../week/when.ts';
import type { SetUp } from '../data.ts';
import { whoIs } from '../say.ts';
import type { DayRow } from './person.ts';

const { createPortal } = requireAddOnRuntime().reactDom as unknown as { createPortal: (children: ReactNode, into: Element) => ReactNode };

const CSS = `@media print{
@page{size:A4 portrait;margin:14mm}
.srw-paper.srh-paper{font-size:12.5px!important}
.srh-paper header{align-items:flex-start!important}
.srh-paper p{margin:3px 0}
.srh-paper h1{font-size:24px!important;margin-top:4px!important}
.srh-paper th,.srh-paper td{border:0!important;border-bottom:1px solid #bbb!important;padding:6px 5px!important}
.srh-paper.month th,.srh-paper.month td{padding:2.5px 5px!important}
.srh-paper.month .srh-sign{margin-top:46px}
.srh-paper thead th{border-bottom:2px solid #191920!important}
.srh-paper .srw-n{display:inline!important}
.srh-paper .end{text-align:end}
.srh-sum{display:flex;gap:18px;font-size:14px;border-top:2px solid #191920;margin-top:14px;padding-top:10px}
.srh-sum b:first-child{flex:1}
.srh-sign{display:grid;grid-template-columns:1fr 1fr;gap:48px;margin-top:80px;break-inside:avoid}
.srh-sign div{border-top:1.5px solid #191920;padding-top:7px}
.srh-paper .small{font-size:11px;color:#444}
}`;

export interface PersonPaperProps {
  t: AddOnTranslate;
  say: Say;
  setUp: SetUp;
  rows: readonly DayRow[];
  /** Everything a page is headed with. */
  name: string;
  staffNumber: string;
  places: string;
  span: string;
  agreed: number | null;
  planned: number;
  worked: number;
  by: string;
  now: number;
  onDone: () => void;
}

export function PersonPaper({ t, say, setUp, rows, name, staffNumber, places, span, agreed, planned, worked, by, now, onDone }: PersonPaperProps): ReactNode {
  const [house, setHouse] = useState<string | null>(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    let here = true;
    void houseName().then((found) => here && setHouse(found));
    return () => {
      here = false;
    };
  }, []);
  useEffect(() => {
    if (house === null) return;
    const after = (): void => done.current();
    document.body.classList.add('srw-printing');
    window.addEventListener('afterprint', after);
    const timer = setTimeout(() => window.print(), 50);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('afterprint', after);
      document.body.classList.remove('srw-printing');
    };
  }, [house]);
  if (house === null) return null;
  const several = new Set(rows.map((row) => row.place.id)).size > 1;
  const at = (row: DayRow, moment: number | null): string => (moment === null ? '–' : clockAt(row.place.zone, moment));
  const lines = rows.flatMap((row) => {
    const head = { day: row.first ? say.day(row.day) : '', planned: row.shift === null ? '–' : `${at(row, row.shift.startsAt)}–${at(row, row.shift.endsAt)}`, place: several ? row.place.name : '' };
    if (row.stay === null) return [{ key: row.key, ...head, in: '', pause: '', out: '', hours: '', from: '', old: false }];
    if (row.history.length === 0) {
      const { stay } = row;
      return [{ key: row.key, ...head, in: at(row, stay.inAt), pause: stay.pause === 0 ? '–' : hm(stay.pause), out: at(row, stay.outAt), hours: stay.state === 'done' ? hm(stay.minutes) : '–', from: stay.state === 'done' ? t('hours.paper.tapped', 'tapped') : t('hours.paper.asks', 'not cleared up'), old: false }];
    }
    return row.history.map((line, index) => ({
      key: `${row.key} ${line.version.id}`,
      ...(index === 0 ? head : { day: '', planned: '', place: '' }),
      in: at(row, line.version.inAt),
      pause: line.version.pause === 0 ? '–' : hm(line.version.pause),
      out: at(row, line.version.outAt),
      hours: line.version.state === 'done' ? hm(line.version.minutes) : line.version.state === 'void' ? hm(0) : '–',
      from: line.correction === null ? t('hours.paper.tapped', 'tapped') : `${joined(t, line.correction.decidedBy === setUp.reader.userId ? by : whoIs(t, setUp, line.correction.decidedBy), say.moment(row.place.zone, line.version.madeAt, dayAt(row.place.zone, line.version.madeAt) ?? row.day))}${colon(t)}${kept(line.correction.reason)}`,
      old: !line.counts,
    }));
  });
  const cell = (text: string, old: boolean): ReactNode => (old && text !== '' && text !== '–' ? <s>{text}</s> : text);
  const zone = rows[0]?.place.zone ?? 'UTC';
  return createPortal(
    <div className={`srw-paper srh-paper${lines.length > 14 ? ' month' : ''}`} data-part="paper">
      <style>{CSS}</style>
      <section>
        <header>
          <div>
            <p>{joined(t, house, places)}</p>
            <h1><bdi>{name}</bdi></h1>
            {staffNumber === '' ? null : <p>{t('hours.paper.number', 'Payroll number {number}', { number: staffNumber })}</p>}
          </div>
          <div className="end">
            <b>{span}</b>
            {agreed === null ? null : <p>{t('hours.paper.agreed', 'Agreed {hours} a week', { hours: hm(agreed) })}</p>}
          </div>
        </header>
        <table>
          <thead>
            <tr>
              <th scope="col">{t('hours.head.day', 'Day')}</th>
              <th scope="col">{t('hours.sum.planned', 'Planned')}</th>
              <th scope="col" style={{ width: 48 }}>{t('hours.in', 'In')}</th>
              <th scope="col" style={{ width: 48 }}>{t('hours.break', 'Break')}</th>
              <th scope="col" style={{ width: 48 }}>{t('hours.out', 'Out')}</th>
              <th scope="col" className="end" style={{ width: 54 }}>{t('hours.head.hours', 'Hours')}</th>
              <th scope="col" style={{ width: '32%' }}>{t('hours.paper.from', 'Where from')}</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.key}>
                <th scope="row">
                  {line.day}
                  {line.place === '' ? null : <div style={{ fontWeight: 400 }}>{line.place}</div>}
                </th>
                <td>{line.planned}</td>
                <td>{cell(line.in, line.old)}</td>
                <td>{cell(line.pause, line.old)}</td>
                <td>{cell(line.out, line.old)}</td>
                <td className="end">{line.old ? cell(line.hours, true) : <b>{line.hours}</b>}</td>
                <td>{line.from}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="srh-sum">
          <b>{t('hours.together', 'Together')}</b>
          <span>{t('hours.paper.planned', 'planned {hours}', { hours: hm(planned) })}</span>
          <b>{t('hours.paper.worked', 'worked {hours}', { hours: hm(worked) })}</b>
        </div>
        {lines.some((line) => line.old) ? <p>{t('hours.paper.struck', 'Struck through: how it stood before. Nothing is left out.')}</p> : null}
        {rows.flatMap((row) => row.newCode.map((tap) => <p key={tap.id}>{t('hours.paper.code', '{day}, {time}: first tap after a new start code', { day: say.day(row.day), time: at(row, tap.at) })}</p>))}
        <div className="srh-sign">
          {[name, by].map((one, index) => (
            <div key={index}>
              {one}
              <p className="small">{t('hours.paper.sign', 'Date and name')}</p>
            </div>
          ))}
        </div>
        <p className="small">{t('hours.paper.printed', 'Printed {when} by {who}', { when: say.moment(zone, now, dayAt(zone, now) ?? ''), who: by })}</p>
      </section>
    </div>,
    document.body,
  );
}
