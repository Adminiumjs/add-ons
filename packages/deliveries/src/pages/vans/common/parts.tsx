/** Small parts the vans' pages and the set-up share. */
import { useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ComponentType, type KeyboardEvent, type ReactNode } from 'react';

import { lucideByName } from '../../shared/host.ts';

const icons = new Map<string, ComponentType<{ size?: number; className?: string; 'aria-hidden'?: boolean }>>();
const FLIPS = new Set(['chevron-left', 'chevron-right', 'undo-2', 'arrow-left', 'arrow-right', 'navigation', 'panel-left-open']);
export function Icon({ name, size = 16 }: { name: string; size?: number }): ReactNode {
  let Drawn = icons.get(name);
  if (Drawn === undefined) {
    Drawn = lucideByName(name) as ComponentType<{ size?: number; className?: string; 'aria-hidden'?: boolean }>;
    icons.set(name, Drawn);
  }
  return <Drawn size={size} aria-hidden {...(FLIPS.has(name) ? { className: 'dvv-flip' } : {})} />;
}

export type ChipTone = 'neutral' | 'accent' | 'pos' | 'warn' | 'danger' | 'info';
export function Chip({ tone = 'neutral', icon, children }: { tone?: ChipTone; icon?: string; children: ReactNode }): ReactNode {
  return (
    <span className={`dvv-chip ${tone}`}>
      {icon === undefined ? null : <Icon name={icon} size={13} />}
      <span>{children}</span>
    </span>
  );
}

/** A number, a time or a code, in the letters figures are read in. */
export const Num = ({ children, strong }: { children: ReactNode; strong?: boolean }): ReactNode => (
  <bdi className="dvv-n" {...(strong === true ? { style: { fontWeight: 700 } } : {})}>
    {children}
  </bdi>
);
export const Dot = (): ReactNode => <span aria-hidden="true" className="dvv-sub">{' · '}</span>;

interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  look?: string;
  icon?: string;
}
/** `aria-disabled` keeps a button reachable that says why it cannot be pressed. */
export function Btn({ look = '', icon, children, onClick, type = 'button', ...rest }: BtnProps): ReactNode {
  const off = rest['aria-disabled'] === true;
  return (
    <button type={type} className={`dvv-btn ${look}`} {...rest} {...(onClick === undefined || off ? {} : { onClick })}>
      {icon === undefined ? null : <Icon name={icon} />}
      {children === undefined ? null : <span>{children}</span>}
    </button>
  );
}
export const IconBtn = ({ icon, label, look = '', ...rest }: BtnProps & { icon: string; label: string }): ReactNode => (
  <button type="button" className={`dvv-btn i ${look}`} aria-label={label} title={label} {...rest}>
    <Icon name={icon} size={17} />
  </button>
);

export interface Choice {
  value: string;
  label: string;
  disabled?: boolean;
}
export function Pick({ icon, label, value, options, warn, disabled, onPick }: { icon?: string; label: string; value: string; options: readonly Choice[]; warn?: boolean; disabled?: boolean; onPick: (value: string) => void }): ReactNode {
  return (
    <span className={`dvv-sel${icon === undefined ? ' bare' : ''}${warn === true ? ' warn' : ''}`}>
      {icon === undefined ? null : <Icon name={icon} />}
      <select aria-label={label} value={value} disabled={disabled === true} onChange={(event) => onPick(event.target.value)}>
        {options.map((one) => (
          <option key={one.value} value={one.value} disabled={one.disabled === true}>
            {one.label}
          </option>
        ))}
      </select>
      <Icon name="chevron-down" size={15} />
    </span>
  );
}

export function Text({ label, value, onText, type = 'text', wide, area, hint, ...rest }: { label: string; hint?: ReactNode; onBlur?: () => void; list?: string; autoComplete?: string; disabled?: boolean; value: string; onText: (value: string) => void; type?: string; wide?: boolean; area?: boolean; placeholder?: string; maxLength?: number; autoFocus?: boolean; required?: boolean; inputMode?: 'decimal' | 'numeric' | 'tel' | 'email'; dir?: 'ltr' }): ReactNode {
  const help = useId();
  const more = hint === undefined ? {} : { 'aria-describedby': help };
  return (
    <div className={`dvv-field${wide === true ? ' all' : ''}`}>
      <label className="dvv-field">
        <span>{label}</span>
        {area === true ? <textarea className="dvv-in" value={value} onChange={(event) => onText(event.target.value)} {...more} {...rest} /> : <input className="dvv-in" type={type} value={value} onChange={(event) => onText(event.target.value)} {...more} {...rest} />}
      </label>
      {hint === undefined ? null : (
        <div id={help} className="dvv-mut dvv-small">
          {hint}
        </div>
      )}
    </div>
  );
}

export function Note({ tone = 'info', icon, title, children, action }: { tone?: 'info' | 'warn' | 'pos' | 'danger'; icon: string; title?: ReactNode; children?: ReactNode; action?: ReactNode }): ReactNode {
  return (
    <div className={`dvv-note ${tone}`} role="status">
      <Icon name={icon} size={17} />
      <div className="dvv-grow">
        {title === undefined ? null : <b>{title}</b>} {children}
      </div>
      {action}
    </div>
  );
}
/** A no, with its reason: said at once to somebody who listens. */
export function Refused({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }): ReactNode {
  return (
    <div className="dvv-note refused" role="alert">
      <Icon name="circle-x" size={18} />
      <div className="dvv-grow">
        <b>{title}</b> {children}
      </div>
      {action}
    </div>
  );
}
/** Shown after a save. The page's own quiet region says the same to whoever listens. */
export function Done({ children, action }: { children: ReactNode; action?: ReactNode }): ReactNode {
  return (
    <div className="dvv-card dvv-yes">
      <Icon name="circle-check" size={18} />
      <span className="dvv-grow">{children}</span>
      {action}
    </div>
  );
}
export function Empty({ icon, title, children, action }: { icon: string; title: string; children?: ReactNode; action?: ReactNode }): ReactNode {
  return (
    <div className="dvv-empty">
      <span>
        <Icon name={icon} size={21} />
      </span>
      <b>{title}</b>
      {children === undefined ? null : <p>{children}</p>}
      {action}
    </div>
  );
}
/** Grey lines while the first read is on its way. */
export function Waiting({ label, lines = 8 }: { label: string; lines?: number }): ReactNode {
  return (
    <section className="dvv-card dvv-col" style={{ padding: 16, gap: 15 }}>
      <span role="status" className="dvv-hide">
        {label}
      </span>
      {Array.from({ length: lines }, (_, at) => (
        <span key={at} className="dvv-sk" style={{ width: `${String(at === 0 ? 40 : 92 - ((at * 17) % 34))}%` }} />
      ))}
    </section>
  );
}

const REACH = 'button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled)';
/** Tab goes round inside, Esc leaves. */
function keep(event: KeyboardEvent<HTMLElement>, leave: () => void): void {
  if (event.key === 'Escape') {
    event.stopPropagation();
    leave();
    return;
  }
  if (event.key !== 'Tab') return;
  const all = [...event.currentTarget.querySelectorAll<HTMLElement>(REACH)];
  if (document.activeElement !== (event.shiftKey ? all[0] : all.at(-1))) return;
  event.preventDefault();
  (event.shiftKey ? all.at(-1) : all[0])?.focus();
}
/** Up and down go from one choice to the next. */
function along(event: KeyboardEvent<HTMLElement>): void {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  const all = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button.dvv-pick:not(:disabled)')];
  if (all.length === 0) return;
  event.preventDefault();
  const at = all.indexOf(document.activeElement as HTMLButtonElement);
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? all.length - 1 : at + (event.key === 'ArrowDown' ? 1 : -1);
  all[(next + all.length) % all.length]?.focus();
}
/** Whoever had the keyboard has it again once this is gone. */
function useReturn(): void {
  useEffect(() => {
    const before = document.activeElement;
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, []);
}

/** A small box at the button that opened it. */
export function Pop({ title, onClose, width = 270, talk, up, children }: { title: string; onClose: () => void; width?: number; talk?: boolean; up?: boolean; children: ReactNode }): ReactNode {
  const own = useRef<HTMLDivElement>(null);
  const [shift, setShift] = useState(0);
  const close = useRef(onClose);
  close.current = onClose;
  useReturn();
  useLayoutEffect(() => {
    const box = own.current?.getBoundingClientRect();
    if (box === undefined || box.width === 0) return;
    if (box.left < 8) setShift(8 - box.left);
    else if (box.right > window.innerWidth - 8) setShift(window.innerWidth - 8 - box.right);
  }, []);
  useEffect(() => {
    own.current?.querySelector<HTMLElement>(REACH)?.focus({ preventScroll: true });
    const away = (event: Event): void => {
      const around = own.current?.parentElement;
      if (around !== null && around !== undefined && event.target instanceof Node && !around.contains(event.target)) close.current();
    };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, []);
  return (
    <div
      ref={own}
      role="dialog"
      aria-label={title}
      className={`dvv-pop${talk === true ? ' talk' : ''}`}
      style={{ width, insetInlineEnd: 0, ...(up === true ? { bottom: 'calc(100% + 6px)' } : { top: 'calc(100% + 6px)' }), ...(shift === 0 ? {} : { transform: `translateX(${String(shift)}px)` }) }}
      onKeyDown={(event) => {
        keep(event, onClose);
        if (talk !== true) along(event);
      }}
    >
      {children}
    </div>
  );
}
export function PickRow({ icon, children, hint, disabled, onClick }: { icon: string; children: ReactNode; hint?: ReactNode; disabled?: boolean; onClick: () => void }): ReactNode {
  return (
    <button type="button" className="dvv-pick" disabled={disabled === true} onClick={onClick}>
      <Icon name={icon} />
      <span className="dvv-grow dvv-cut" style={{ fontWeight: 600 }}>
        {children}
      </span>
      {hint === undefined ? null : <span className="dvv-mut">{hint}</span>}
    </button>
  );
}

/** A window over the page, or a list that comes in from the side. */
export function Over({ title, closeLabel, onClose, side, children }: { title: string; closeLabel: string; onClose: () => void; side?: boolean; children: ReactNode }): ReactNode {
  const own = useRef<HTMLElement>(null);
  useReturn();
  useEffect(() => {
    const first = own.current?.querySelector<HTMLElement>('[autofocus],.dvv-in') ?? own.current?.querySelector<HTMLElement>(REACH);
    first?.focus({ preventScroll: true });
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);
  return (
    <>
      <div className="dvv-veil" onClick={onClose} />
      <section ref={own} role="dialog" aria-modal="true" aria-label={title} className={side === true ? 'dvv-side' : 'dvv-talk'} onKeyDown={(event) => keep(event, onClose)}>
        {side === true ? null : (
          <header>
            <h2>{title}</h2>
            <IconBtn icon="x" label={closeLabel} look="g" onClick={onClose} />
          </header>
        )}
        {children}
      </section>
    </>
  );
}

export type Size = 'wide' | 'mid' | 'narrow';
/** How wide the page has it, measured: beside an open menu a tablet is a phone. */
export function useSize(): [(element: HTMLElement | null) => void, Size] {
  const [width, setWidth] = useState(1200);
  const watch = useRef<ResizeObserver | null>(null);
  const [set] = useState(() => (element: HTMLElement | null) => {
    watch.current?.disconnect();
    if (element === null) return;
    // Adminium's own bar stays at the top while a long list goes by under it.
    element.style.setProperty('--dvv-bar', `${String(document.querySelector<HTMLElement>('header')?.offsetHeight ?? 0)}px`);
    if (element.offsetWidth > 0) setWidth(element.offsetWidth);
    if (typeof ResizeObserver === 'undefined') return;
    watch.current = new ResizeObserver(([entry]) => {
      const now = entry?.contentRect.width ?? 0;
      if (now > 0) setWidth(now);
    });
    watch.current.observe(element);
  });
  return [set, width >= 900 ? 'wide' : width >= 620 ? 'mid' : 'narrow'];
}
/** A finger needs more room than a mouse. */
export const isTouch = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** A few answers beside each other, one of them chosen. */
export function Cards({ label, name, value, options, disabled, onPick }: { label: string; name: string; value: string; options: readonly { value: string; title: ReactNode; more?: ReactNode }[]; disabled?: boolean; onPick: (value: string) => void }): ReactNode {
  return (
    <fieldset className="dvv-cards" aria-label={label}>
      {options.map((one) => (
        <label key={one.value} className={`dvv-pickcard${one.value === value ? ' on' : ''}`}>
          <input type="radio" name={name} value={one.value} checked={one.value === value} disabled={disabled === true} onChange={() => onPick(one.value)} />
          <span>
            <b>{one.title}</b>
            {one.more === undefined ? null : <small>{one.more}</small>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
/** One thing that is on or off, with what it does. */
export function Toggle({ label, more, checked, disabled, onSwitch }: { label: ReactNode; more?: ReactNode; checked: boolean; disabled?: boolean; onSwitch: (on: boolean) => void }): ReactNode {
  return (
    <label className="dvv-line" style={{ cursor: disabled === true ? 'default' : 'pointer' }}>
      <span>
        <b>{label}</b>
        {more === undefined ? null : <span className="dvv-mut">{more}</span>}
      </span>
      <input type="checkbox" role="switch" className="dvv-switch" checked={checked} disabled={disabled === true} onChange={(event) => onSwitch(event.target.checked)} />
    </label>
  );
}
export const Check = ({ label, checked, onCheck }: { label: ReactNode; checked: boolean; onCheck: (on: boolean) => void }): ReactNode => (
  <label className="dvv-row" style={{ cursor: 'pointer', minHeight: 32 }}>
    <input type="checkbox" className="dvv-box" checked={checked} onChange={(event) => onCheck(event.target.checked)} />
    <span>{label}</span>
  </label>
);
/** An address inside the dashboard: a real link, opened without a reload. */
export function To({ to, go, children, className }: { to: string; go: (to: string) => void; children: ReactNode; className?: string }): ReactNode {
  return (
    <a
      href={to}
      className={className}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        go(to);
      }}
    >
      {children}
    </a>
  );
}
