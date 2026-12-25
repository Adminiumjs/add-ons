/** Small parts the week, a shift and publishing share. */
import { useEffect, useLayoutEffect, useRef, useState, type ComponentType, type KeyboardEvent, type ReactNode } from 'react';

import type { Warning } from '../../rules/index.ts';
import { lucideByName, Sheet, SheetHeader, type AddOnTranslate } from '../shared/host.ts';
import { comma } from '../shared/marks.ts';
import { gapsIn, isKnown } from './check.ts';
import type { PlaceWeek, SetUp, Shift, WeekState } from './data.ts';
import { span, warningText, warningTitle, type Say } from './say.ts';

const icons = new Map<string, ComponentType<{ size?: number; 'aria-hidden'?: boolean }>>();
export function Icon({ name, size = 16 }: { name: string; size?: number }): ReactNode {
  let Drawn = icons.get(name);
  if (Drawn === undefined) {
    Drawn = lucideByName(name) as ComponentType<{ size?: number; 'aria-hidden'?: boolean }>;
    icons.set(name, Drawn);
  }
  return <Drawn size={size} aria-hidden />;
}

/** The two letters of somebody, in one of four quiet colours. */
export function Face({ name, index }: { name: string; index: number }): ReactNode {
  const letters = name.split(/\s+/).map((one) => [...one.replace(/[^\p{L}\p{N}]/gu, '')][0] ?? '').join('').slice(0, 2).toUpperCase();
  return (
    <span className={`srw-face t${String(index % 4)}`} aria-hidden="true">
      {letters}
    </span>
  );
}

export function Banner({ tone = 'info', icon, title, children, action, alert }: { tone?: 'info' | 'warn' | 'pos' | 'danger'; icon: string; title?: ReactNode; children?: ReactNode; action?: ReactNode; alert?: boolean }): ReactNode {
  return (
    <div className={`srw-note ${tone}`} {...(alert === true ? { role: 'alert' } : {})}>
      <Icon name={icon} />
      <div className="grow">
        {title === undefined ? null : <b>{title}</b>} {children}
      </div>
      {action}
    </div>
  );
}

export function StateChip({ t, state }: { t: AddOnTranslate; state: WeekState }): ReactNode {
  if (state === 'published')
    return (
      <span className="srw-chip pos">
        <Icon name="send" size={13} /> {t('week.state.published', 'Published')}
      </span>
    );
  return (
    <span className="srw-chip">
      <Icon name={state === 'past' ? 'lock' : 'pencil'} size={13} /> {state === 'past' ? t('week.state.past', 'Past') : t('week.state.draft', 'Draft')}
    </span>
  );
}

/** Up and down go from one choice to the next. */
export function listKeys(event: KeyboardEvent<HTMLElement>): void {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  const all = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button.srw-pick:not(:disabled)')];
  if (all.length === 0) return;
  event.preventDefault();
  const at = all.indexOf(document.activeElement as HTMLButtonElement);
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? all.length - 1 : at + (event.key === 'ArrowDown' ? 1 : -1);
  all[(next + all.length) % all.length]?.focus();
}

type PanelProps = { open: boolean; onOpenChange: (open: boolean) => void; className?: string; children?: ReactNode };
const Panel = Sheet as unknown as ComponentType<PanelProps>;

/** A panel over the page: from the side, or on a phone from below. Focus and Esc are the dashboard's. */
export function Over({ low, icon, title, closeLabel, onClose, children }: { low?: boolean; icon?: string; title: string; closeLabel: string; onClose: () => void; children: ReactNode }): ReactNode {
  return (
    <Panel open onOpenChange={(open) => (open ? undefined : onClose())} className={low === true ? 'srw-panel low' : 'srw-panel'}>
      {/* Its name for somebody who listens; a panel that draws its own head hides this one. */}
      <div style={icon === undefined ? { display: 'none' } : undefined}>
        <SheetHeader icon={<Icon name={icon ?? 'calendar'} />} title={title} closeLabel={closeLabel} />
      </div>
      {children}
    </Panel>
  );
}

export interface PopProps {
  title: string;
  label?: string;
  closeLabel: string;
  /** What it belongs to: it stands under it. */
  anchor: HTMLElement | null;
  narrow: boolean;
  onClose: () => void;
  children: ReactNode;
}

/** A small list beside a cell; on a phone it comes up from below. */
export function Pop({ title, closeLabel, anchor, narrow, onClose, children }: PopProps): ReactNode {
  const own = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useLayoutEffect(() => {
    const box = own.current;
    const bed = box?.offsetParent;
    if (narrow || box === null) return;
    if (anchor === null || !(bed instanceof HTMLElement)) return setAt({ top: 0, left: 0 });
    const [cell, around] = [anchor.getBoundingClientRect(), bed.getBoundingClientRect()];
    const below = cell.bottom + box.offsetHeight + 12 < window.innerHeight || cell.top < box.offsetHeight + 12;
    const right = getComputedStyle(box).direction === 'rtl';
    const left = right ? cell.right - around.left - box.offsetWidth : cell.left - around.left;
    setAt({ top: below ? cell.bottom - around.top + 5 : cell.top - around.top - box.offsetHeight - 5, left: Math.max(4, Math.min(left, around.width - box.offsetWidth - 4)) });
  }, [anchor, narrow]);
  // Only once it stands in its place: a list that is still hidden takes no focus.
  const placed = at !== null;
  useEffect(() => {
    if (placed) own.current?.querySelector<HTMLElement>('button.srw-pick:not(:disabled),button')?.focus({ preventScroll: true });
  }, [placed]);
  useEffect(() => {
    if (narrow) return;
    const away = (event: Event): void => {
      if (own.current !== null && event.target instanceof Node && !own.current.contains(event.target)) close.current();
    };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [narrow]);
  if (narrow)
    return (
      <Over low icon="calendar-days" title={title} closeLabel={closeLabel} onClose={onClose}>
        <div className="srw-pop" onKeyDown={listKeys}>
          {children}
        </div>
      </Over>
    );
  return (
    <div
      ref={own}
      role="dialog"
      aria-label={title}
      className="srw-pop"
      style={at === null ? { top: 0, left: 0, visibility: 'hidden' } : at}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          onClose();
        } else if (event.key === 'Tab') {
          // The list is left as a whole: Tab goes round in it, Esc and a click beside it leave it.
          const all = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled)')];
          const last = event.shiftKey ? all[0] : all.at(-1);
          if (document.activeElement === last) {
            event.preventDefault();
            (event.shiftKey ? all.at(-1) : all[0])?.focus();
          }
        } else listKeys(event);
      }}
    >
      <div className="srw-top">
        <b>{title}</b>
      </div>
      {children}
    </div>
  );
}

export interface Judgement {
  at: PlaceWeek;
  warnings: readonly Warning[];
}

export const openWarnings = (judged: readonly Judgement[]): number => judged.reduce((sum, { at, warnings }) => sum + warnings.filter((one) => !isKnown(at, one)).length, 0);
export const countGaps = (judged: readonly Judgement[]): number => judged.reduce((sum, { at }) => sum + gapsIn(at).length, 0);
export const warningsWord = (t: AddOnTranslate, count: number): string => t('week.warnings', '{count, plural, one {# warning} other {# warnings}}', { count });
export const gapsWord = (t: AddOnTranslate, count: number): string => t('week.gaps', '{count, plural, one {# gap} other {# gaps}}', { count });

export interface WarningsProps {
  t: AddOnTranslate;
  say: Say;
  setUp: SetUp;
  judged: readonly Judgement[];
  onKnow: (at: PlaceWeek, warning: Warning) => void;
  onGo?: (warning: Warning) => void;
}

export function whoKnows(t: AddOnTranslate, setUp: SetUp, at: PlaceWeek, warning: Warning): string | null {
  const known = at.week?.known.find((one) => one.key === warning.key);
  if (known === undefined) return null;
  const name = setUp.members.find((one) => one.userId === known.by)?.name;
  if (name !== undefined) return t('week.knows', '{name} knows', { name });
  return known.by === setUp.reader.userId ? t('week.knowsYou', 'You know') : t('week.knowsSomebody', 'Somebody who makes the rota knows');
}

/** Each warning with its rule and its numbers, and the one thing somebody can say to it. */
export function Warnings({ t, say, setUp, judged, onKnow, onGo }: WarningsProps): ReactNode {
  const jobName = (id: string): string => setUp.jobs.find((job) => job.id === id)?.name ?? '';
  return judged.flatMap(({ at, warnings }) =>
    warnings.map((warning) => {
      const whose = warningTitle(t, say, setUp, warning);
      // Of two places at once, one that is about nobody in particular says which.
      const title = warning.personId === null && judged.length > 1 ? t('warn.warning.place', '{place}: {title}', { place: at.place.name, title: whose }) : whose;
      const known = whoKnows(t, setUp, at, warning);
      return (
        <div key={`${at.place.id} ${warning.key}`} className={`srw-warn ${warning.level === 'red' ? 'red' : ''}`} data-part="warning" data-rule={warning.rule}>
          <Icon name="triangle-alert" />
          <div className="grow">
            {onGo === undefined ? (
              <b>{title}</b>
            ) : (
              <button type="button" className="srw-link" onClick={() => onGo(warning)}>
                {title}
              </button>
            )}
            <div>{warningText(t, warning, jobName)}</div>
            {known === null ? null : <div className="srw-sub">{known}</div>}
          </div>
          {known !== null ? null : (
            <button type="button" className="srw-btn" onClick={() => onKnow(at, warning)} aria-label={t('week.knowLabel', 'I know: {title}', { title })}>
              {t('week.know', 'I know')}
            </button>
          )}
        </div>
      );
    }),
  );
}

export function Gaps({ t, say, setUp, judged, onGo }: { t: AddOnTranslate; say: Say; setUp: SetUp; judged: readonly Judgement[]; onGo?: (shift: Shift) => void }): ReactNode {
  return judged.flatMap(({ at }) =>
    gapsIn(at).map((shift) => {
      const job = setUp.jobs.find((one) => one.id === shift.jobId)?.name;
      const title = job === undefined ? say.day(shift.day) : t('week.gap.title', '{day}, {job}', { day: say.day(shift.day), job });
      return (
        <div key={shift.id} className="srw-warn gap" data-part="gap">
          <Icon name="circle-dashed" />
          <div className="grow">
            {onGo === undefined ? (
              <>
                <b>{say.day(shift.day)}</b>{comma(t)}<span className="srw-n">{span(shift)}</span>
                {job === undefined ? null : <>{comma(t)}<bdi>{job}</bdi></>}
              </>
            ) : (
              <>
                <button type="button" className="srw-link" onClick={() => onGo(shift)}>
                  {title}
                </button>
                <div>
                  <span className="srw-n">{span(shift)}</span>{comma(t)}{t('week.missing', '1 missing')}
                </div>
              </>
            )}
          </div>
        </div>
      );
    }),
  );
}

/** How wide the page has it, measured: beside an open menu a tablet is a phone. */
export function useWidth(): [(element: HTMLElement | null) => void, number] {
  const [width, setWidth] = useState(1200);
  const watch = useRef<ResizeObserver | null>(null);
  const [set] = useState(() => (element: HTMLElement | null) => {
    watch.current?.disconnect();
    if (element === null) return;
    // Adminium's own bar stays at the top while a long week goes by under it: the days stay below that.
    element.style.setProperty('--srw-bar', `${String(document.querySelector<HTMLElement>('header')?.offsetHeight ?? 0)}px`);
    if (element.offsetWidth > 0) setWidth(element.offsetWidth);
    if (typeof ResizeObserver === 'undefined') return;
    watch.current = new ResizeObserver(([entry]) => {
      const now = entry?.contentRect.width ?? 0;
      if (now > 0) setWidth(now);
    });
    watch.current.observe(element);
  });
  return [set, width];
}
