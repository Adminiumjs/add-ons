/** The phone's own parts: the frame with its foot, buttons, notes, choices and fields. All large enough for a thumb. */
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type InputHTMLAttributes, type ReactNode } from 'react';

import { useNavigate, type AddOnTranslate, type DataError } from '../shared/host.ts';
import { comma } from '../shared/marks.ts';
import { LongTitle, PageFrame } from '../shared/PageFrame.tsx';
import { ME, under } from '../shared/paths.ts';
import { Icon } from '../week/parts.tsx';
import { clockAt } from '../week/when.ts';
import { Look } from './look.tsx';
import type { MeRead } from './use-me.ts';
import { phoneZone, zoneIn } from './mine.ts';

export { Icon };

export const initials = (name: string): string => name.split(/\s+/).map((one) => [...one.replace(/[^\p{L}\p{N}]/gu, '')][0] ?? '').join('').slice(0, 2).toUpperCase();
export const firstName = (name: string): string => name.split(/\s+/)[0] ?? name;
export const Face = ({ name }: { name: string }): ReactNode => (
  <span className="srm-face" aria-hidden="true">
    {initials(name)}
  </span>
);

export interface ButtonProps {
  icon?: string;
  look?: 'main' | 'quiet';
  huge?: boolean;
  /** Not possible now: it stays where it is and can still be reached and read out. */
  off?: boolean;
  onClick: () => void;
  label?: string;
  children: ReactNode;
}
export function Press({ icon, look, huge, off, onClick, label, children }: ButtonProps): ReactNode {
  return (
    <button type="button" className={['srm-btn wide', look, huge === true ? 'huge' : ''].filter(Boolean).join(' ')} {...(off === true ? { 'aria-disabled': true } : {})} {...(label === undefined ? {} : { 'aria-label': label })} onClick={() => (off === true ? undefined : onClick())}>
      {icon === undefined ? null : <Icon name={icon} size={huge === true ? 26 : 21} />}
      <span>{children}</span>
    </button>
  );
}

export function Notice({ tone = 'info', icon, title, children }: { tone?: 'info' | 'warn' | 'pos' | 'danger'; icon: string; title?: ReactNode; children?: ReactNode }): ReactNode {
  return (
    <div className={`srm-note ${tone}`} role={tone === 'danger' ? 'alert' : undefined}>
      <Icon name={icon} size={21} />
      <div className="srm-grow">
        {title === undefined ? null : <b>{title}</b>} {children}
      </div>
    </div>
  );
}

/** One of several: a radio as tall as a thumb. */
export function Pick({ on, off, onClick, children }: { on: boolean; off?: boolean; onClick: () => void; children: ReactNode }): ReactNode {
  return (
    <button type="button" role="radio" aria-checked={on} {...(off === true ? { 'aria-disabled': true } : {})} className="srm-pick" onClick={() => (off === true ? undefined : onClick())}>
      {children}
      {on ? <Icon name="check" size={22} /> : null}
    </button>
  );
}
export function Choice({ label, className = 'srm-stack', children }: { label: string; className?: string; children: ReactNode }): ReactNode {
  return (
    <div role="radiogroup" aria-label={label} className={className} style={{ gap: 12 }} onKeyDown={(event) => {
      const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
      if (by === undefined) return;
      const all = [...event.currentTarget.querySelectorAll<HTMLElement>('[role=radio]')];
      const next = all[(all.indexOf(document.activeElement as HTMLElement) + by + all.length) % all.length];
      event.preventDefault();
      next?.focus();
    }}>
      {children}
    </div>
  );
}

export function Tabs<T extends string>({ label, tabs, value, onPick }: { label: string; tabs: readonly { value: T; label: string }[]; value: T; onPick: (value: T) => void }): ReactNode {
  return (
    <div role="tablist" aria-label={label} className="srm-tabs">
      {tabs.map((tab) => (
        <button key={tab.value} type="button" role="tab" aria-selected={tab.value === value} onClick={() => onPick(tab.value)}>
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export function Typed({ label, bad, value, onChange, ...rest }: { label: string; bad?: string | null; value: string; onChange: (value: string) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'>): ReactNode {
  const id = useId();
  return (
    <div className="srm-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} dir="auto" value={value} onChange={(event) => onChange(event.target.value)} {...rest} {...(bad ? { 'aria-invalid': true, 'aria-describedby': `${id}-bad` } : {})} />
      {bad ? (
        <span id={`${id}-bad`} className="bad" role="alert">
          {bad}
        </span>
      ) : null}
    </div>
  );
}

/** Asked over the page: from below on a phone, in the middle on a larger screen. */
export function Asked({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }): ReactNode {
  const sheet = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    sheet.current?.focus();
    const keys = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close.current();
      if (event.key !== 'Tab' || sheet.current === null) return;
      const all = [...sheet.current.querySelectorAll<HTMLElement>('button,input')];
      const [first, last] = [all[0], all.at(-1)];
      if (event.shiftKey ? document.activeElement === first || document.activeElement === sheet.current : document.activeElement === last) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    };
    document.addEventListener('keydown', keys);
    return () => {
      document.removeEventListener('keydown', keys);
      before?.focus();
    };
  }, []);
  return (
    <div className="srm-over" onClick={(event) => (event.target === event.currentTarget ? onClose() : undefined)}>
      <section ref={sheet} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className="srm-sheet">
        <h2 style={{ fontSize: '1.3125rem' }}>{title}</h2>
        {children}
      </section>
    </div>
  );
}

/** Nothing here, or something is done: a sign, a line and a sentence. */
export function End({ icon, tone, title, children }: { icon: string; tone?: 'pos' | 'warn'; title: ReactNode; children?: ReactNode }): ReactNode {
  return (
    <div className="srm-end" {...(tone === undefined ? {} : { role: 'status' })}>
      <span className={tone === undefined ? 'srm-mut' : `srm-${tone}`}>
        <Icon name={icon} size={44} />
      </span>
      <div className="srm-next">{title}</div>
      {children === undefined ? null : <p>{children}</p>}
    </div>
  );
}

/** The inset a phone's screen has, whatever the dashboard's page leaves. */
const INSET = 16;
const PHONE = 700;

/**
 * The page's place on the screen: its foot stands at the bottom of a short
 * page too and reaches both edges, and on a phone nothing is wider than need
 * be. The dashboard says the page's own padding as `down side`, or as one.
 */
function useRoom(): [(element: HTMLElement | null) => void, CSSProperties] {
  const [said, setSaid] = useState('0 0 0 0');
  const element = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const look = (): void => {
      if (element.current === null) return;
      const [down = INSET, side = down] = getComputedStyle(element.current).getPropertyValue('--main-pad').trim().split(/\s+/).map(Number.parseFloat).filter(Number.isFinite);
      const phone = window.innerWidth < PHONE;
      const [up, wider] = phone ? [Math.max(0, down - INSET), Math.max(0, side - INSET)] : [0, 0];
      const top = element.current.getBoundingClientRect().top + window.scrollY + down;
      setSaid([Math.round(top), up, wider, down, side - wider].join(' '));
    };
    look();
    window.addEventListener('resize', look);
    return () => window.removeEventListener('resize', look);
  });
  const [top, up, wider, down, side] = said.split(' ');
  return [
    (found) => void (element.current = found),
    { minHeight: `calc(100dvh - ${top!}px)`, marginTop: `-${up ?? '0'}px`, ...(wider === undefined || wider === '0' ? {} : { marginInline: `-${wider}px`, width: `calc(100% + ${String(2 * Number(wider))}px)` }), '--srm-down': `${down ?? '0'}px`, '--srm-side': `${side ?? '0'}px` } as CSSProperties,
  ];
}

export interface ScreenProps {
  t: AddOnTranslate;
  title: string;
  read: MeRead;
  /** Where the arrow goes, the first screen if nothing is said. False on that one. */
  back?: boolean | string;
  foot?: ReactNode;
  over?: ReactNode;
  loading?: boolean;
  error?: DataError | null;
  onRetry?: () => void;
  said?: string;
  children?: ReactNode;
}

/** Every screen of the phone: the dashboard's bar with its title, a line when nothing gets through, the page, and its one act at the foot. */
export function Screen({ t, title, read, back = true, foot, over, loading, error, onRetry, said, children }: ScreenProps): ReactNode {
  const go = useNavigate();
  const [measure, room] = useRoom();
  const { me, asOf } = read;
  const waits = loading === true || read.loading;
  const failed = error ?? read.error;
  return (
    <PageFrame
      t={t}
      title={title}
      width="content"
      ownTitle={!waits && failed === null}
      testId="staff-rota-me"
      loading={waits && failed === null}
      error={failed}
      onRetry={() => (read.retry(), onRetry?.())}
      status={said ?? ''}
      {...(back === false ? {} : { backTo: typeof back === 'string' ? back : ME })}
      actions={
        // On the first screen only: elsewhere a small phone needs the room for the title.
        me === null || me.all.length === 0 || back !== false ? null : (
          <button type="button" aria-label={t('me.about.open', 'Me: {name}', { name: me.name })} title={me.name} onClick={() => void go({ to: under(ME, 'about') })} style={{ width: 44, height: 44, border: 0, background: 'none', padding: 5, cursor: 'pointer' }}>
            <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 34, height: 34, borderRadius: '50%', background: 'var(--accent-soft)', color: 'var(--accent)', fontSize: 13, fontWeight: 800 }}>{initials(me.name)}</span>
          </button>
        )
      }
    >
      <Look />
      <div className="srm" ref={measure} style={room}>
        {asOf === null ? null : (
          <div className="srm-strip" role="status">
            <Icon name="wifi-off" size={19} />
            <span>
              <b>{t('me.offline', 'No connection')}</b>{comma(t)}{t('me.asOf', 'as of {time}', { time: clockAt(me === null ? phoneZone() : zoneIn(me), asOf) })}
            </span>
          </div>
        )}
        <div className="srm-body">
          <LongTitle title={title} />
          {children}
        </div>
        {foot === undefined || foot === null ? null : <div className="srm-foot">{foot}</div>}
      </div>
      {over}
    </PageFrame>
  );
}
