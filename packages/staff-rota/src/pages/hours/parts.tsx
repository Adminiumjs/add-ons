/** Parts the pages about hours share: a stay as a bar with its taps, one time becoming another, and a row that asks something. */
import type { ReactNode } from 'react';

import { minutesBetween, MINUTE } from '../../shared/time.ts';
import type { AddOnTranslate } from '../shared/host.ts';
import { listed } from '../shared/marks.ts';
import { Face, Icon } from '../week/parts.tsx';
import { clockAt } from '../week/when.ts';
import type { Member, SetUp } from './data.ts';

/** A sentence with parts drawn into it: `{name}` stands where the language puts it. */
export function rich(sentence: string, parts: Readonly<Record<string, ReactNode>>): ReactNode {
  return sentence.split(/⟦(\w+)⟧/).map((piece, index) => (index % 2 === 0 ? piece : <span key={piece}>{parts[piece]}</span>));
}
/** The marker `rich` draws a part at. */
export const slot = (name: string): string => `⟦${name}⟧`;

export const Num = ({ children }: { children: ReactNode }): ReactNode => (
  <span className="srw-n" dir="ltr" style={{ fontSize: '.95em' }}>
    {children}
  </span>
);

/** A sentence with its times set as times. */
export const Nums = ({ children }: { children: string }): ReactNode => children.split(/(\d+:\d{2})/).map((part, i) => (i % 2 === 1 ? <Num key={i}>{part}</Num> : part));

export function Change({ t, from, to }: { t: AddOnTranslate; from: ReactNode; to: ReactNode }): ReactNode {
  return (
    <span className="srh-change">
      <span className="srh-mut">
        <Num>{from}</Num>
      </span>{' '}
      <Icon name="arrow-right" size={15} />
      <span className="sr-only"> {t('hours.becomes', 'becomes')} </span>{' '}
      <b>
        <Num>{to}</Num>
      </b>
    </span>
  );
}

export const faceIndex = (setUp: SetUp, member: Pick<Member, 'personId'>): number => {
  const people = [...new Set(setUp.members.map((one) => one.personId))];
  return Math.max(0, people.indexOf(member.personId));
};
export const FaceOf = ({ setUp, member }: { setUp: SetUp; member: Member }): ReactNode => <Face name={member.name} index={faceIndex(setUp, member)} />;

export interface TimelineProps {
  t: AddOnTranslate;
  zone: string;
  inAt: number | null;
  outAt: number | null;
  breaks: readonly (readonly [number, number])[];
  shift: { startsAt: number; endsAt: number } | null;
  /** A press that did not count. */
  noted?: { at: number; word: string } | null;
  /** Until when somebody is drawn who has not tapped out. */
  until?: number;
  /** Without the words under the planned end. */
  quiet?: boolean;
}

/** One stay as a bar: when it began, its breaks, when it ended, and the end that was planned. */
export function Timeline({ t, zone, inAt, outAt, breaks, shift, noted, until, quiet }: TimelineProps): ReactNode {
  const start = inAt ?? outAt ?? noted?.at;
  if (start === undefined) return null;
  const from = Math.min(start, shift !== null && shift.startsAt < start ? shift.startsAt : start) - 20 * MINUTE;
  const last = Math.max(...[outAt, shift?.endsAt, noted?.at, outAt === null ? until : undefined, start + 30 * MINUTE].filter((one): one is number => typeof one === 'number'));
  const length = last - from + 25 * MINUTE;
  const at = (moment: number): string => `${(((moment - from) / length) * 100).toFixed(2)}%`;
  const wide = (a: number, b: number): string => `${Math.max(0, ((b - a) / length) * 100).toFixed(2)}%`;
  const time = (moment: number): string => clockAt(zone, moment);
  const points: { at: number; word: string; noted?: boolean; side?: 'before' | 'after' }[] = [];
  if (inAt !== null) points.push({ at: inAt, word: t('hours.in', 'In') });
  for (const [a, b] of breaks) {
    const [word, back] = [t('hours.break', 'Break'), t('hours.back', 'Back')];
    // The two words of a short break stand on either side of it: between the breaks' ends they would run into each other.
    const close = (b - a) / length < (word.length + back.length) * 0.012 + 0.03;
    points.push({ at: a, word, ...(close ? { side: 'before' as const } : {}) }, { at: b, word: back, ...(close ? { side: 'after' as const } : {}) });
  }
  if (outAt !== null) points.push({ at: outAt, word: t('hours.out', 'Out') });
  if (noted !== undefined && noted !== null) points.push({ at: noted.at, word: noted.word, noted: true });
  points.sort((a, b) => a.at - b.at);
  const words = listed(t, [...points.map((point) => `${point.word} ${time(point.at)}`), ...(shift === null ? [] : [t('hours.plannedEnd', 'Planned end {time}', { time: time(shift.endsAt) })])]);
  const openUntil = outAt === null && inAt !== null ? Math.max(inAt, until ?? shift?.endsAt ?? noted?.at ?? inAt) : null;
  return (
    <div role="img" aria-label={t('hours.taps', 'The taps of the day: {taps}', { taps: words })} className="srh-time" style={{ height: shift === null || quiet === true ? 62 : 86 }}>
      <span className="bed" />
      {inAt !== null && outAt !== null ? <span className="bar" style={{ insetInlineStart: at(inAt), width: wide(inAt, outAt) }} /> : null}
      {inAt !== null && openUntil !== null ? <span className="bar open" style={{ insetInlineStart: at(inAt), width: wide(inAt, openUntil) }} /> : null}
      {breaks.map(([a, b]) => (
        <span key={a} className="bar gap" style={{ insetInlineStart: at(a), width: wide(a, b) }} />
      ))}
      {shift === null ? null : <span className="end" style={{ insetInlineStart: at(shift.endsAt) }} />}
      {points.map((point) => (
        <span key={`${String(point.at)} ${point.word}`} className={['dot', point.noted === true ? 'noted' : '', point.side ?? ''].filter(Boolean).join(' ')} style={{ insetInlineStart: at(point.at) }}>
          <span>{point.word}</span>
          <i />
          <span>
            <Num>{time(point.at)}</Num>
          </span>
        </span>
      ))}
      {shift === null || quiet === true ? null : (
        <span className={(shift.endsAt - from) / length > 0.7 ? 'endword late' : 'endword'} style={{ insetInlineStart: at(shift.endsAt) }}>
          {t('hours.plannedEnd', 'Planned end {time}', { time: time(shift.endsAt) })}
        </span>
      )}
    </div>
  );
}

export interface QuestionRowProps {
  face: ReactNode;
  head: ReactNode;
  text: ReactNode;
  /** Its answers. */
  acts?: ReactNode;
  /** What stands under it while it is open. */
  children?: ReactNode;
  quiet?: boolean;
  /** In a list under one name: no face of its own. */
  inner?: boolean;
  id?: string;
  kind?: string;
}
export function QuestionRow({ face, head, text, acts, children, quiet, inner, id, kind }: QuestionRowProps): ReactNode {
  return (
    <li className={`srh-q${quiet === true ? ' quiet' : ''}`} data-part="question" data-kind={kind} data-id={id}>
      <div className="srh-line">
        {inner === true ? null : face}
        <div>
          <p>{head}</p>
          <p>{text}</p>
        </div>
        {acts}
      </div>
      {children === undefined || children === null || children === false ? null : <div className="srh-body">{children}</div>}
    </li>
  );
}

export const Btn = ({ children, onClick, main, on, tall, danger, icon, disabled, label, expanded }: { children?: ReactNode; onClick: () => void; main?: boolean; on?: boolean; tall?: boolean; danger?: boolean; icon?: string; disabled?: boolean; label?: string; expanded?: boolean }): ReactNode => (
  <button type="button" className={`srw-btn${main === true ? ' main' : ''}${on === true ? ' on' : ''}${tall === true ? ' tall' : ''}${danger === true ? ' danger' : ''}`} onClick={onClick} disabled={disabled === true} aria-label={label} {...(on === undefined ? {} : { 'aria-pressed': on })} {...(expanded === undefined ? {} : { 'aria-expanded': expanded })}>
    {icon === undefined ? null : <Icon name={icon} size={16} />}
    {children}
  </button>
);

/** A break in the middle of what is drawn, or none. */
export const lengthsOf = (breaks: readonly (readonly [number, number])[]): number => breaks.reduce((all, [a, b]) => all + minutesBetween(a, b), 0);
