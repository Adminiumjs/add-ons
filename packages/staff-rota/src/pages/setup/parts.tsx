/** Parts of setting up: a field that saves itself, a choice, and one card out of two. */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

import type { AddOnTranslate } from '../shared/host.ts';
import { Icon } from '../week/parts.tsx';
import type { Saving } from './use-crew.ts';

export interface FieldProps {
  label: ReactNode;
  /** The label for somebody who listens, where the visible one stands above a whole row. */
  spoken?: string;
  value: string;
  onChange: (value: string) => void;
  width?: number | string;
  hint?: ReactNode;
  bad?: string | null;
  placeholder?: string;
  mono?: boolean;
  type?: 'text' | 'date' | 'email' | 'tel';
  max?: number;
  focus?: boolean;
  list?: string;
  disabled?: boolean;
  onBlur?: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
}
export function Field({ label, spoken, value, onChange, width = '100%', hint, bad, placeholder, mono, type = 'text', max, focus, list, disabled, onBlur, onKeyDown }: FieldProps): ReactNode {
  const [said, field] = [useId(), useId()];
  const own = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focus !== true) return;
    own.current?.focus();
    // What stands there is a suggestion: typing takes its place.
    own.current?.select();
  }, [focus]);
  const wrong = bad !== undefined && bad !== null;
  return (
    // What is wrong stands beside the label, not in it: a screen reader says it once.
    <div className="srs-field" style={{ width }}>
      {label === null ? null : <label htmlFor={field}>{label}</label>}
      <input id={field} ref={own} className={`srw-in${mono === true ? ' srw-n' : ''}`} type={type} value={value} placeholder={placeholder} maxLength={max} list={list} disabled={disabled} aria-label={spoken} aria-invalid={wrong || undefined} {...(wrong || hint !== undefined ? { 'aria-describedby': said } : {})} onChange={(event) => onChange(event.target.value)} onBlur={onBlur} onKeyDown={onKeyDown} autoComplete="off" />
      {wrong ? (
        <small className="bad" role="alert" id={said}>
          {bad}
        </small>
      ) : hint === undefined ? null : (
        <small id={said}>{hint}</small>
      )}
    </div>
  );
}

export interface SavedProps extends Omit<FieldProps, 'onChange' | 'bad' | 'onBlur' | 'onKeyDown'> {
  /** What is wrong with it, before it is sent; null where nothing is. */
  check?: (typed: string) => string | null;
  /** Saves it; what Adminium has against it comes back. */
  onSave: (typed: string) => Promise<string | null>;
}
/** Saved when it is left, or with Enter. What was refused stays in the field with the reason; Esc brings back what is kept. */
export function Saved({ value, check, onSave, ...rest }: SavedProps): ReactNode {
  const [typed, setTyped] = useState(value);
  const [bad, setBad] = useState<string | null>(null);
  const sent = useRef(value);
  useEffect(() => {
    sent.current = value;
    setTyped(value);
    setBad(null);
  }, [value]);
  const save = async (now = typed): Promise<void> => {
    if (now.trim() === sent.current) return setBad(null);
    const wrong = check?.(now) ?? null;
    if (wrong !== null) return setBad(wrong);
    const had = sent.current;
    sent.current = now.trim();
    const refused = await onSave(now.trim());
    if (refused !== null) sent.current = had;
    setBad(refused);
  };
  return (
    <Field
      {...rest}
      value={typed}
      bad={bad}
      onChange={(next) => {
        setTyped(next);
        setBad(null);
        // A whole date is no word somebody is still typing: it is kept at once, and not only when the field is left.
        if (rest.type === 'date' && /^(19|20)\d{2}-\d{2}-\d{2}$/.test(next)) void save(next);
      }}
      onBlur={() => void save()}
      onKeyDown={(event) => {
        if (event.key === 'Enter') void save();
        if (event.key === 'Escape') {
          setTyped(value);
          setBad(null);
        }
      }}
    />
  );
}

export interface PickProps {
  options: readonly { value: string; label: ReactNode; disabled?: boolean }[];
  label: string;
  disabled?: boolean;
}
/** One of a few, as buttons. */
export function PickOne({ options, label, value, onPick, disabled }: PickProps & { value: string | null; onPick: (value: string) => void }): ReactNode {
  return (
    <div className="srs-pick" role="radiogroup" aria-label={label} onKeyDown={arrows}>
      {options.map((one, index) => (
        <button key={one.value} type="button" role="radio" className="srw-btn" aria-checked={one.value === value} tabIndex={one.value === value || (value === null && index === 0) ? 0 : -1} disabled={disabled === true || one.disabled === true} onClick={() => onPick(one.value)}>
          {one.label}
        </button>
      ))}
    </div>
  );
}
/** Several of a few. */
export function PickSome({ options, label, value, onPick, disabled }: PickProps & { value: readonly string[]; onPick: (value: string, on: boolean) => void }): ReactNode {
  return (
    <div className="srs-pick" role="group" aria-label={label}>
      {options.map((one) => (
        <button key={one.value} type="button" className="srw-btn" aria-pressed={value.includes(one.value)} disabled={disabled === true || one.disabled === true} onClick={() => onPick(one.value, !value.includes(one.value))}>
          {one.label}
        </button>
      ))}
    </div>
  );
}
/** The arrow keys go from one choice to the next and take it, as with any radio button. */
function arrows(event: KeyboardEvent<HTMLElement>): void {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
  if (step === undefined) return;
  const all = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=radio]:not(:disabled)')];
  const next = all[(all.indexOf(document.activeElement as HTMLButtonElement) + step + all.length) % all.length];
  event.preventDefault();
  next?.focus();
  next?.click();
}

export interface CardChoice {
  value: string;
  icon: string;
  title: ReactNode;
  text?: ReactNode;
  disabled?: boolean;
}
export function PickCard({ options, label, value, onPick }: { options: readonly CardChoice[]; label: string; value: string | null; onPick: (value: string) => void }): ReactNode {
  return (
    <div role="radiogroup" aria-label={label} style={{ display: 'grid', gap: 10 }} onKeyDown={arrows}>
      {options.map((one, index) => (
        <button key={one.value} type="button" role="radio" className="srs-card" aria-checked={one.value === value} tabIndex={one.value === value || (value === null && index === 0) ? 0 : -1} disabled={one.disabled === true} onClick={() => onPick(one.value)}>
          <Icon name={one.icon} size={21} />
          <span>
            <b>{one.title}</b>
            {one.text === undefined ? null : <span className="srh-mut">{one.text}</span>}
          </span>
          {one.value === value ? <Icon name="check" size={18} /> : null}
        </button>
      ))}
    </div>
  );
}

export const Chip = ({ icon, tone, children }: { icon: string; tone?: 'pos' | 'warn'; children: ReactNode }): ReactNode => (
  <span className={`srs-chip${tone === undefined ? '' : ` ${tone}`}`}>
    <Icon name={icon} size={13} /> {children}
  </span>
);

export const SavingWord = ({ t, saving }: { t: AddOnTranslate; saving: Saving }): ReactNode => (
  <span className="srh-mut" data-part="saving">
    {saving === 'saving' ? t('setup.saving', 'Saving …') : saving === 'saved' ? t('setup.saved', 'Saved') : saving === 'error' ? t('setup.notSaved', 'Not saved') : t('setup.asYouGo', 'Saved as you go')}
  </span>
);
