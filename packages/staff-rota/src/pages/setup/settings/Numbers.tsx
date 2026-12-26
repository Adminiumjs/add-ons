/** The numbers as a table, the set they came from, and who looked at them. */
import { useEffect, useState, type ReactNode } from 'react';

import { useLocaleTag, type AddOnTranslate, type DataRow } from '../../shared/host.ts';
import { colon, joined } from '../../shared/marks.ts';
import { addDays } from '../../../shared/time.ts';
import { Btn, Change } from '../../hours/parts.tsx';
import { spanIn } from '../../hours/say.ts';
import { Banner } from '../../week/parts.tsx';
import { Chip, PickOne, Saved } from '../parts.tsx';
import type { CrewRead } from '../use-crew.ts';
import { changedValues, checkedIn, checkValues, linesIn, presetIn, presetValues, shown, typedNumber, type NumberOf } from './numbers.ts';

export interface NumbersProps {
  t: AddOnTranslate;
  read: CrewRead;
  settings: DataRow;
}
const PresetName = (t: AddOnTranslate, one: string): string => (one === 'de' ? t('setup.preset.de', 'Germany') : one === 'uk' ? t('setup.preset.uk', 'United Kingdom') : t('setup.preset.own', 'My own'));

export function Presets({ t, read, settings }: NumbersProps): ReactNode {
  return <PickOne label={t('setup.preset', 'Start from')} disabled={read.busy} options={['de', 'uk', 'own'].map((value) => ({ value, label: PresetName(t, value) }))} value={presetIn(settings)} onPick={(value) => void read.run(() => read.ports.update('settings', String(settings['id']), presetValues(value as 'de' | 'uk' | 'own')))} />;
}
export const Advice = ({ t }: { t: AddOnTranslate }): ReactNode => (
  <Banner tone="warn" icon="triangle-alert" title={t('setup.advice.title', 'Please check these numbers.')}>
    {t('setup.advice', 'They are a starting point, not legal advice.')}
  </Banner>
);

export function NumbersTable({ t, read, settings }: NumbersProps): ReactNode {
  const [grown, young] = [t('setup.grown', '18 and over'), t('setup.under18', 'Under 18')];
  const unit = (of: NumberOf, own: boolean): string | null => (of.kind === 'minutes' ? (own ? t('setup.minOver', 'min over') : t('setup.min', 'min')) : of.kind === 'days' ? t('setup.days', 'days') : of.kind === 'hours' ? t('setup.h', 'h') : null);
  const cell = (line: ReturnType<typeof linesIn>[number], numbers: readonly NumberOf[], who: string): ReactNode => (
    <td className={numbers.length === 0 ? 'none' : numbers.length > 1 ? 'pair' : undefined} data-of={who}>
      {numbers.length === 0 ? (
        <span aria-label={t('setup.notHere.number', 'no such number')}>–</span>
      ) : (
        <span className="srs-cell" style={{ alignItems: 'flex-start' }}>
          {numbers.map((of) => (
            <span key={of.column} className="srs-cell" data-column={of.column}>
              <Saved
                label={null}
                spoken={joined(t, line.label, who, unit(of, line.own === true))}
                value={shown(of, settings[of.column])}
                mono
                width={of.kind === 'hours' || of.kind === 'time' ? 74 : 58}
                check={(typed) => (typedNumber(of, typed) === null ? (of.kind === 'hours' ? t('setup.badNumberHours', 'Like 8:00, at most {most}.', { most: `${String(of.to)}:00` }) : of.kind === 'time' ? t('setup.badTime', 'Like 6:00.') : t('setup.badRange', 'From {from} to {to}.', { from: of.from, to: of.to })) : null)}
                onSave={(typed) => read.run(() => read.ports.update('settings', String(settings['id']), changedValues(settings, of.column, typedNumber(of, typed)!)))}
              />
              {unit(of, line.own === true) === null ? null : (
                <span className="srh-mut" aria-hidden="true">
                  {unit(of, line.own === true)}
                </span>
              )}
            </span>
          ))}
        </span>
      )}
    </td>
  );
  return (
    <div className="srh-scroll">
      <table className="srs-nums">
        <thead>
          <tr>
            <th scope="col">{t('setup.number', 'Number')}</th>
            <th scope="col">{grown}</th>
            <th scope="col">{young}</th>
          </tr>
        </thead>
        <tbody>
          {linesIn(t).map((line) => (
            <tr key={line.key}>
              <th scope="row" style={{ whiteSpace: 'normal' }}>
                {line.label}
                {line.own === true ? (
                  <div style={{ marginTop: 4 }}>
                    <Chip icon="info">{t('setup.ownSample', 'Our own suggestion, no rule')}</Chip>
                  </div>
                ) : null}
              </th>
              {cell(line, line.grown, grown)}
              {cell(line, line.young, young)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Whether somebody looked, who, and what is other than it was then. */
export function CheckedNote({ t, read, settings }: NumbersProps): ReactNode {
  const span = spanIn(useLocaleTag());
  const checked = checkedIn(settings);
  const [who, setWho] = useState<string | null>(null);
  const { ports } = read;
  const by = checked?.by ?? null;
  useEffect(() => {
    let there = true;
    if (by !== null) void ports.namesOf([by]).then((names) => there && setWho(names.get(by) ?? null), () => undefined);
    return () => {
      there = false;
    };
  }, [ports, by]);
  const sure = <Btn disabled={read.busy} onClick={() => void read.run(() => ports.update('settings', String(settings['id']), checkValues(settings, read.today)))}>{t('setup.check', 'I have checked them')}</Btn>;
  if (checked === null)
    return (
      <Banner tone="warn" icon="triangle-alert" title={t('setup.advice.title', 'Please check these numbers.')} action={sure}>
        {t('setup.advice', 'They are a starting point, not legal advice.')}
      </Banner>
    );
  const name = who ?? t('setup.account.somebody', 'Somebody');
  const lines = linesIn(t);
  if (checked.since.length > 0)
    return (
      <Banner tone="warn" icon="triangle-alert" title={t('setup.checked.changed', '{count, plural, one {One number has changed since {who} checked them.} other {# numbers have changed since {who} checked them.}}', { count: checked.since.length, who: name })}>
        <ul style={{ margin: '4px 0 0', padding: 0, listStyle: 'none' }}>
          {checked.since.map((one) => {
            const line = lines.find((each) => [...each.grown, ...each.young].some((of) => of.column === one.column))!;
            const of = [...line.grown, ...line.young].find((each) => each.column === one.column)!;
            return (
              <li key={one.column}>
                {line.young.includes(of) ? t('setup.checked.young', '{number}, under 18', { number: line.label }) : line.label}{colon(t)}<Change t={t} from={shown(of, one.then)} to={shown(of, one.now)} />
              </li>
            );
          })}
        </ul>
        <div style={{ marginTop: 8 }}>{sure}</div>
      </Banner>
    );
  if (checked.on < addDays(read.today, -365))
    return (
      <Banner icon="calendar-clock" title={t('setup.checked.year', 'Checked by {who} over a year ago.', { who: name })} action={sure}>
        {t('setup.checked.again', 'Rules change. Have another look when you can.')}
      </Banner>
    );
  return (
    <Banner tone="pos" icon="check" title={t('setup.checked', 'Checked by {who}, {day}.', { who: name, day: span(checked.on, checked.on, true) })}>
      {t('setup.advice', 'They are a starting point, not legal advice.')}
    </Banner>
  );
}
