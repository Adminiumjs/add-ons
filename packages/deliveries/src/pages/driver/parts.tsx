/** The phone's own parts: buttons, notes, choices, fields and the frame with its foot. All large enough for a thumb in a glove. */
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type InputHTMLAttributes, type ReactNode } from 'react';

import { lucideByName, useNavigate, type AddOnTranslate } from '../shared/host.ts';
import { addressComma, bracketed } from '../shared/marks.ts';
import { PageFrame } from '../shared/PageFrame.tsx';
import { clockOf, windowOf } from './clock.ts';
import { Look } from './look.tsx';
import { dial } from './maps.ts';
import { MY, to } from './paths.ts';
import { type Goods, type Stop } from './round.ts';
import type { Driver } from './use-driver.ts';

/** Signs that point somewhere: the other way round where the page runs from right to left. */
const FLIPS = new Set(['arrow-left', 'arrow-right', 'chevron-left', 'chevron-right', 'undo-2', 'navigation']);
export function Icon({ name, size = 22, className }: { name: string; size?: number; className?: string }): ReactNode {
  const Shape = lucideByName(name) as (props: { size?: number; className?: string | undefined; 'aria-hidden'?: boolean }) => ReactNode;
  return <Shape size={size} className={[className, FLIPS.has(name) ? 'drv-flip' : ''].filter(Boolean).join(' ') || undefined} aria-hidden />;
}
/** Figures and times, which always read from left to right. */
export const N = ({ children }: { children: ReactNode }): ReactNode => (
  <span className="drv-n" dir="ltr">
    {children}
  </span>
);
/** What a customer or the shop typed: it keeps its own direction. */
export const Own = ({ children }: { children: ReactNode }): ReactNode => <bdi>{children}</bdi>;

interface PressProps {
  icon?: string;
  size?: number;
  /** `p` filled, `q` quiet, `w` wide, `h` and `hh` taller. */
  look?: string;
  /** Not possible now: it stays where it is, and can still be reached and read out. */
  off?: boolean;
  busy?: boolean;
  pressed?: boolean;
  label?: string;
  onClick: () => void;
  /** Left out where the sign says it all; `label` says it aloud. */
  children?: ReactNode;
}
export function Press({ icon, size, look = '', off, busy, pressed, label, onClick, children }: PressProps): ReactNode {
  return (
    <button type="button" className={`drv-btn ${look}`} {...(off === true || busy === true ? { 'aria-disabled': true } : {})} {...(busy === true ? { 'aria-busy': true } : {})} {...(pressed === undefined ? {} : { 'aria-pressed': pressed })} {...(label === undefined ? {} : { 'aria-label': label })} onClick={() => (off === true || busy === true ? undefined : onClick())}>
      {pressed === undefined ? null : (
        <span className="drv-box" style={{ width: 24, height: 24, borderRadius: 7 }}>
          {pressed ? <Icon name="check" size={17} /> : null}
        </span>
      )}
      {icon === undefined ? null : <Icon name={busy === true ? 'loader-circle' : icon} size={size ?? 22} {...(busy === true ? { className: 'drv-spin' } : {})} />}
      {children === undefined ? null : <span>{children}</span>}
    </button>
  );
}
/** A way out of the page, to the phone's map or dialler: a real link, so the phone asks nobody and the page learns nothing. */
export function Way({ href, icon, look = '', onClick, children }: { href: string; icon: string; look?: string; onClick?: () => void; children: ReactNode }): ReactNode {
  return (
    <a href={href} className={`drv-btn ${look}`} rel="noreferrer" onClick={() => onClick?.()}>
      <Icon name={icon} />
      <span>{children}</span>
    </a>
  );
}

export function Say({ tone = 'info', icon, title, children }: { tone?: 'info' | 'warn' | 'danger'; icon: string; title?: ReactNode; children?: ReactNode }): ReactNode {
  return (
    <div className={`drv-say ${tone}`} role={tone === 'danger' ? 'alert' : 'status'}>
      <Icon name={icon} size={23} />
      <div className="drv-grow">
        {title === undefined ? null : <b>{title}</b>} {children}
      </div>
    </div>
  );
}
export const Refuse = ({ title, children }: { title: ReactNode; children?: ReactNode }): ReactNode => (
  <Say tone="danger" icon="circle-x" title={title}>
    {children}
  </Say>
);
export const Chip = ({ tone = '', icon, children }: { tone?: 'info' | 'pos' | 'solid' | ''; icon?: string; children: ReactNode }): ReactNode => (
  <span className={`drv-chip ${tone}`}>
    {icon === undefined ? null : <Icon name={icon} size={18} />}
    <span>{children}</span>
  </span>
);
export function DoNotDeliver({ t, at }: { t: AddOnTranslate; at: string }): ReactNode {
  return (
    <div className="drv-band" role="alert">
      <Icon name="octagon-x" size={30} />
      <div>
        <div className="drv-big">{t('myRound.recalled.title', 'Do not deliver')}</div>
        <p style={{ fontWeight: 600, marginTop: 4 }}>{at === '' ? t('myRound.recalled.back', 'The shop called this back. Bring it along.') : t('myRound.recalled.backAt', 'The shop called this back at {time}. Bring it along.', { time: at })}</p>
      </div>
    </div>
  );
}

/** Arrows move among the choices, as in any group of radios. */
const walk = (event: React.KeyboardEvent<HTMLElement>): void => {
  const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
  if (by === undefined) return;
  const all = [...event.currentTarget.querySelectorAll<HTMLElement>('[role=radio]')];
  event.preventDefault();
  all[(all.indexOf(document.activeElement as HTMLElement) + by + all.length) % all.length]?.focus();
};
export function Choices<T extends string>({ label, value, options, onPick, gap = 10 }: { label: string; value: T | null; options: readonly { value: T; label: string }[]; onPick: (value: T) => void; gap?: number }): ReactNode {
  return (
    <div role="radiogroup" aria-label={label} className="drv-col" style={{ gap }} onKeyDown={walk}>
      {options.map((option) => (
        <button key={option.value} type="button" role="radio" aria-checked={value === option.value} className="drv-pick" onClick={() => onPick(option.value)}>
          <i aria-hidden="true" />
          <span className="drv-grow">{option.label}</span>
        </button>
      ))}
    </div>
  );
}
export function Tick({ on, onChange, icon, children }: { on: boolean; onChange: (on: boolean) => void; icon?: string; children: ReactNode }): ReactNode {
  return (
    <button type="button" role="checkbox" aria-checked={on} className="drv-tick" onClick={() => onChange(!on)}>
      {icon === undefined ? null : <Icon name={icon} size={28} className="drv-mut" />}
      <span className="drv-grow">{children}</span>
      <span className="drv-box">{on ? <Icon name="check" size={22} /> : null}</span>
    </button>
  );
}
export function Typed({ label, big, hint, bad, value, onChange, ...rest }: { label: string; big?: boolean; hint?: string; bad?: string | null; value: string; onChange: (value: string) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>): ReactNode {
  const id = useId();
  return (
    <div className="drv-field">
      <label htmlFor={id} {...(big === true ? { className: 'drv-big' } : {})}>
        {label}
      </label>
      {hint === undefined ? null : (
        <span id={`${id}-hint`} className="drv-small">
          {hint}
        </span>
      )}
      <input id={id} dir="auto" autoComplete="off" enterKeyHint="done" value={value} onChange={(event) => onChange(event.target.value)} aria-describedby={[hint === undefined ? '' : `${id}-hint`, bad ? `${id}-bad` : ''].filter(Boolean).join(' ') || undefined} {...(bad ? { 'aria-invalid': true } : {})} {...rest} />
      {bad ? <Bad id={`${id}-bad`}>{bad}</Bad> : null}
    </div>
  );
}
export const Bad = ({ id, children }: { id?: string; children: ReactNode }): ReactNode => (
  <p {...(id === undefined ? {} : { id })} role="alert" className="drv-row drv-danger drv-b" style={{ gap: 8 }}>
    <Icon name="circle-x" size={21} />
    <span>{children}</span>
  </p>
);

/** How many of something, without needless places. */
export const amountOf = (value: number, locale: string): string => new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(value);
export function Items({ t, goods, locale }: { t: AddOnTranslate; goods: readonly Goods[]; locale: string }): ReactNode {
  return (
    <ul className="drv-items">
      {goods.map((one) => (
        <li key={one.id}>
          <b>
            <N>{amountOf(one.quantity, locale)}</N>
          </b>
          <span>
            <Own>{one.name}</Own>
            {one.unit === '' ? null : <> <Own>{bracketed(t, one.unit)}</Own></>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** An address as it is read aloud: the street, then where that is. One piece, so that its commas and its numbers stay where they belong. */
export function Address({ stop, whole }: { stop: Stop; whole?: boolean }): ReactNode {
  const town = [whole === true ? stop.postcode : '', stop.town].filter(Boolean).join(' ');
  const lines = [stop.line1, whole === true ? stop.line2 : '', town].filter(Boolean);
  return (
    <Own>
      {lines.map((line, at) => (
        <Fragment key={at}>
          {line}
          {at === lines.length - 1 ? null : addressComma(lines)}
          {at === lines.length - 1 || whole !== true ? null : <br />}
        </Fragment>
      ))}
    </Own>
  );
}
export const Window = ({ stop, locale }: { stop: Stop; locale: string }): ReactNode => (stop.from === null && stop.to === null ? null : <span className="drv-n">{windowOf(stop.from, stop.to, locale)}</span>);

/* ── the frame ─────────────────────────────────────────────────────────── */

const INSET = 16;
const PHONE = 700;
/**
 * The page's place on the screen: its foot stands at the bottom of a short
 * page too and reaches both edges, and on a phone nothing is wider than need
 * be. The dashboard says the page's own padding as `down side`, or as one.
 */
function useRoom(): [(element: HTMLElement | null) => void, CSSProperties] {
  const [said, setSaid] = useState('0 0 0 0 0');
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
    {
      minHeight: `calc(100dvh - ${top!}px)`,
      marginTop: `-${up ?? '0'}px`,
      ...(wider === undefined || wider === '0' ? {} : { marginInline: `-${wider}px`, width: `calc(100% + ${String(2 * Number(wider))}px)` }),
      '--drv-down': `${down ?? '0'}px`,
      '--drv-side': `${side ?? '0'}px`,
      '--drv-up': `${String(Number(down ?? 0) - Number(up ?? 0))}px`,
    } as CSSProperties,
  ];
}

export interface ScreenProps {
  t: AddOnTranslate;
  driver: Driver;
  title: string;
  sub?: string;
  /** Where the arrow goes: the round if nothing is said, nowhere if false. */
  back?: string | false;
  /** Reaches both edges, straight under the title: how far the round is, the band of a stop called back. */
  top?: ReactNode;
  foot?: ReactNode;
  over?: ReactNode;
  /** The list of what waits needs no line that leads to itself. */
  quiet?: boolean;
  tight?: boolean;
  said?: string;
  children?: ReactNode;
}

/** Every screen: the dashboard's bar with its title, one line when nothing gets through, the page, and the acts at the foot. */
export function Screen({ t, driver, title, sub, back = MY, top, foot, over, quiet, tight, said, children }: ScreenProps): ReactNode {
  const [measure, room] = useRoom();
  const go = useNavigate();
  const { phone, asOf, locale } = driver;
  const waiting = phone.waiting;
  // Each step begins at its top, wherever the one before was scrolled to.
  useEffect(() => {
    window.scrollTo?.(0, 0);
  }, [title]);
  return (
    <PageFrame t={t} title={title} {...(sub === undefined || sub === '' ? {} : { subtitle: sub })} width="content" testId="deliveries-my-round" loading={driver.loading && driver.error === null} error={driver.error} onRetry={driver.refetch} status={said ?? ''} {...(back === false ? {} : { backTo: back })}>
      <Look />
      <div className="drv" ref={measure} style={room}>
        <div className="drv-edge drv-top">
          {asOf === null ? null : (
            <div role="status">
            <button type="button" className="drv-bare drv-strip" onClick={() => void go({ to: to.waiting })}>
              <Icon name="wifi-off" size={21} />
              <span className="drv-grow">
                <b>{t('myRound.off.none', 'No connection.')}</b> {waiting === 0 || quiet === true ? null : t('myRound.off.many', '{n, plural, one {# thing waits on this phone.} other {# things wait on this phone.}}', { n: waiting })} {quiet === true ? null : t('myRound.off.asOf', 'List as of {time}.', { time: clockOf(asOf, locale) })}
              </span>
              {quiet === true ? null : <Icon name="chevron-right" size={21} />}
            </button>
            </div>
          )}
          {top}
        </div>
        <div className={`drv-body ${tight === true ? 'tight' : ''}`} style={{ paddingTop: 16 }}>
          {children}
        </div>
        {foot === undefined || foot === null || foot === false ? null : <div className="drv-foot">{foot}</div>}
      </div>
      {over}
    </PageFrame>
  );
}

/** Nothing here, or something is done: a sign, a line and a sentence. */
export function End({ icon, title, children, act }: { icon: string; title: ReactNode; children?: ReactNode; act?: ReactNode }): ReactNode {
  return (
    <div className="drv-end" role="status">
      <span>
        <Icon name={icon} size={28} />
      </span>
      <b>{title}</b>
      {children === undefined ? null : <p className="drv-mut">{children}</p>}
      {act}
    </div>
  );
}
export const CallOffice = ({ t, driver, look = 'w' }: { t: AddOnTranslate; driver: Driver; look?: string }): ReactNode => {
  const href = dial(driver.shop.phone);
  return href !== null ? (
    <Way href={href} icon="phone" look={look}>
      {t('myRound.callOffice', 'Call the office')}
    </Way>
  ) : null;
};
