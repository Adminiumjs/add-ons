/** Many people at once: pasted, or out of a file. What was understood is shown before anything is saved, and each line is a save of its own. */
import { useMemo, useState, type ReactNode } from 'react';

import { useLocaleTag, type AddOnTranslate } from '../../shared/host.ts';
import { listed } from '../../shared/marks.ts';
import { spanIn } from '../../hours/say.ts';
import { Btn, Num } from '../../hours/parts.tsx';
import { Banner } from '../../week/parts.tsx';
import { hm } from '../../week/when.ts';
import { MOST_LINES, readList, rowsOf, type Row } from '../bring.ts';
import { addPerson, addToPlace, jobsNamed, type Crew } from '../crew.ts';
import { PickOne } from '../parts.tsx';
import type { CrewRead } from '../use-crew.ts';
import { Same } from './Same.tsx';

export interface BringListProps {
  t: AddOnTranslate;
  read: CrewRead;
  crew: Crew;
  onDone: (saved: number) => void;
}

export function BringList({ t, read, crew, onDone }: BringListProps): ReactNode {
  const span = spanIn(useLocaleTag());
  const [typed, setTyped] = useState('');
  const [placeId, setPlaceId] = useState<string | null>(crew.places[0]?.id ?? null);
  /** By the line's name: the same person, or somebody else. */
  const [answers, setAnswers] = useState<Readonly<Record<string, 'same' | 'other'>>>({});
  const [progress, setProgress] = useState<{ done: number; of: number } | null>(null);
  const [bad, setBad] = useState<string | null>(null);
  const [kept, setKept] = useState<readonly Row[] | null>(null);
  const { lines, left } = useMemo(() => readList(typed, crew), [typed, crew]);
  // While they are saved the list stays as it was read: whoever is in already would look like somebody twice.
  const rows = useMemo(() => kept ?? rowsOf(lines, crew, placeId), [kept, lines, crew, placeId]);
  const open = rows.find((row) => row.same !== null && answers[row.line.full] === undefined);
  const elsewhere = [...new Set(rows.map((row) => row.line.place).filter((name) => name !== '' && !crew.places.some((place) => place.name.toLowerCase() === name.toLowerCase())))];
  const newJobs = [...new Map(rows.flatMap((row) => row.line.jobs).filter((name) => !crew.jobs.some((job) => job.name.toLowerCase() === name.toLowerCase())).map((name) => [name.toLowerCase(), name])).values()];

  const joined = (row: Row): boolean => row.same !== null && answers[row.line.full] === 'same';
  /** What else was read beside a name: all of it is saved, so all of it is shown. Somebody who is here already keeps what stands on their page. */
  const beside = (row: Row): string => {
    const { email, phone, staffNo, payrollNo, under18Until } = row.line;
    if (joined(row)) return t('setup.list.here', 'here already, stays as it is');
    return [phone, email, staffNo === null ? '' : t('setup.list.staffNo', 'number {number}', { number: String(staffNo) }), payrollNo === '' ? '' : t('setup.list.payrollNo', 'payroll number {number}', { number: payrollNo }), under18Until === null ? '' : t('setup.list.under18', 'under 18 until {day}', { day: span(under18Until, under18Until, true) })].filter((one) => one !== '').join(' · ');
  };
  const agreed = (row: Row): number | null => (joined(row) ? (row.same!.at.find((one) => one.placeId === row.placeId)?.agreed ?? row.line.agreed) : row.line.agreed);

  const save = async (): Promise<void> => {
    setKept(rows);
    setBad(null);
    let done = 0;
    setProgress({ done, of: rows.length });
    const refused = await read.run(async () => {
      const jobs = await jobsNamed(read.ports, crew.jobs, newJobs);
      for (const row of rows.slice(0)) {
        const jobIds = row.line.jobs.map((name) => jobs.get(name.toLowerCase())).filter((id): id is string => id !== undefined);
        const at = { placeId: row.placeId!, agreed: row.line.agreed };
        if (joined(row)) await addToPlace(read.ports, row.same!, at);
        else await addPerson(read.ports, { full: row.line.full, short: row.short, email: row.line.email, phone: row.line.phone, staffNo: row.line.staffNo, payrollNo: row.line.payrollNo, under18Until: row.line.under18Until, jobIds: [...new Set(jobIds)], at: [at] });
        done += 1;
        setProgress({ done, of: rows.length });
      }
    });
    setProgress(null);
    if (refused === null) return onDone(done);
    // Those before the one that was refused are saved: only the rest stands here again.
    setKept(done === 0 ? null : rows.slice(done));
    setBad(done === 0 ? refused : t('setup.list.partly', '{done} are saved, {name} is not: {why}', { done, name: rows[done]?.line.full ?? '', why: refused }));
  };

  if (open !== undefined && progress === null) {
    const answer = (say: 'same' | 'other'): void => setAnswers((now) => ({ ...now, [open.line.full]: say }));
    return <Same t={t} crew={crew} person={open.same!} full={open.line.full} from={t('setup.same.list', 'From the list')} more={[open.line.place, listed(t, open.line.jobs)].filter((one) => one !== '').join(' · ')} busy={read.busy} onYes={() => answer('same')} onNo={() => answer('other')} />;
  }
  return (
    <div className="srs-stack" data-part="list">
      <p>{t('setup.list.how', 'Copy the names out of a spreadsheet and paste them here: one name in each line. Hours, jobs, e-mail, phone and place may stand beside them.')}</p>
      <textarea className="srw-in" rows={7} value={typed} disabled={progress !== null} aria-label={t('setup.list.field', 'The list')} placeholder={t('setup.list.example', 'Paul Weber; Counter; 20:00')} onChange={(event) => (setTyped(event.target.value), setKept(null), setBad(null))} />
      <label className="srs-field">
        {t('setup.list.file', 'Or a file (CSV)')}
        <input
          type="file"
          accept=".csv,.txt,.tsv,text/csv,text/plain"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file === undefined) return;
            setKept(null);
            void file.arrayBuffer().then((bytes) => setTyped(decoded(bytes)));
          }}
        />
      </label>
      {crew.places.length < 2 ? null : (
        <div className="srs-stack" style={{ gap: 8 }}>
          <b>{t('setup.list.place', 'Where they work, unless the list says so')}</b>
          <PickOne label={t('setup.new.place', 'Place')} options={crew.places.map((one) => ({ value: one.id, label: one.name }))} value={placeId} onPick={setPlaceId} />
        </div>
      )}
      {rows.length === 0 ? (
        typed.trim() === '' ? null : (
          <Banner tone="warn" icon="triangle-alert">
            {t('setup.list.none', 'There is no name in this list.')}
          </Banner>
        )
      ) : (
        <>
          <div className="srh-card srh-scroll" style={{ maxHeight: 320, overflow: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th scope="col">{t('setup.new.name', 'Name')}</th>
                  <th scope="col">{t('setup.new.everybodySees', 'Everybody sees')}</th>
                  <th scope="col">{t('setup.new.job', 'Job')}</th>
                  <th scope="col" className="srh-end">{t('setup.hours', 'Agreed hours')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={`${row.line.full} ${String(index)}`} data-part="line">
                    <td>
                      <bdi>{row.line.full}</bdi>
                      {beside(row) === '' ? null : <div className="srh-mut">{beside(row)}</div>}
                    </td>
                    <td>{joined(row) ? <bdi>{row.same!.short}</bdi> : <bdi>{row.short}</bdi>}</td>
                    <td>{listed(t, row.line.jobs)}</td>
                    <td className="srh-end">{agreed(row) === null ? null : <Num>{hm(agreed(row)!)}</Num>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {left > 0 ? <p className="srh-mut">{t('setup.list.left', '{count, plural, one {# line has no name, or is over the {most} a list may have, and is left out.} other {# lines have no name, or are over the {most} a list may have, and are left out.}}', { count: left, most: MOST_LINES })}</p> : null}
          {newJobs.length > 0 ? <p>{t('setup.list.newJobs', 'New jobs, made with it: {names}', { names: listed(t, newJobs) })}</p> : null}
          {elsewhere.length > 0 ? <p>{t('setup.list.elsewhere', 'Not a place here: {names}. These people come to {place}.', { names: listed(t, elsewhere), place: crew.places.find((one) => one.id === placeId)?.name ?? '' })}</p> : null}
        </>
      )}
      {bad === null ? null : (
        <Banner tone="danger" icon="triangle-alert" alert>
          {bad}
        </Banner>
      )}
      {rows.length === 0 ? null : (
        <div className="srh-row">
          <Btn main disabled={progress !== null || read.busy || placeId === null} onClick={() => void save()}>
            {progress === null ? t('setup.list.save', '{count, plural, one {Save # person} other {Save # people}}', { count: rows.length }) : t('setup.list.progress', '{done} of {of}', { done: progress.done, of: progress.of })}
          </Btn>
        </div>
      )}
    </div>
  );
}

/** A spreadsheet on Windows saves in its own letters: what is no UTF-8 is read as those. */
export function decoded(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}
