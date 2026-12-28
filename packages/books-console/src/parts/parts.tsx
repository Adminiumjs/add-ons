/** The pieces every screen is put together from. */
import { createElement, useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

import { ApiError, Alert, Button, Dialog, DialogBody, DialogFooter, DialogHeader, lucideByName, type Tone } from '../kit.ts';
import { markOf, type Mark } from '../model.ts';
import type { Entry } from '../doors.ts';
import type { WordKey } from '../words/index.ts';
import { HeadWord } from './look.tsx';
import { useTalk, wordOf, type Talk } from './talk.tsx';

/** Icons that point somewhere, and point the other way where one reads from the right. */
const POINTS = new Set(['arrow-right', 'arrow-left', 'chevron-right', 'log-in', 'send']);
export function Icon({ name, size = 18, className = '', style }: { name: string; size?: number; className?: string; style?: CSSProperties }): ReactNode {
  const glyph = lucideByName(name) as Parameters<typeof createElement>[0] | null | undefined;
  return glyph == null ? null : createElement(glyph, { size, 'aria-hidden': true, className: `bc-icon ${POINTS.has(name) ? 'bc-flip ' : ''}${className}`, style } as never);
}

export function Chip({ tone, icon, children }: { tone: Tone; icon?: string; children: ReactNode }): ReactNode {
  return (
    <span className={`bc-chip bc-${tone}`}>
      {icon === undefined ? null : <Icon name={icon} size={13} />}
      {children}
    </span>
  );
}

const MARKS: Readonly<Record<Mark, { word: WordKey; tone: Tone; icon: string }>> = {
  sent: { word: 'markSent', tone: 'pos', icon: 'check' },
  look: { word: 'markLook', tone: 'info', icon: 'eye' },
  needs: { word: 'markNeeds', tone: 'warn', icon: 'circle-alert' },
  moving: { word: 'markMoving', tone: 'neutral', icon: 'send' },
  invoice: { word: 'markInvoice', tone: 'neutral', icon: 'clock' },
  unsure: { word: 'markUnsure', tone: 'neutral', icon: 'hourglass' },
  changed: { word: 'markChanged', tone: 'warn', icon: 'pencil' },
  out: { word: 'markOut', tone: 'neutral', icon: 'circle-minus' },
};
/** `byFile`: nothing travels there. What is ready stands by until the month's files are made. */
export function StateChip({ entry, byFile }: { entry: Pick<Entry, 'state' | 'drift' | 'waitsFor'>; byFile: boolean }): ReactNode {
  const { t } = useTalk();
  const mark = MARKS[markOf(entry)];
  return byFile && mark === MARKS.moving ? <Chip tone="neutral" icon="file-text">{t('markFile')}</Chip> : <Chip tone={mark.tone} icon={mark.icon}>{t(mark.word)}</Chip>;
}

/** An amount: it never breaks, and its minus never lands on the other side in a language read from the right. */
export function Money({ minor, currency, decimals, strong = false }: { minor: number; currency: string; decimals?: number; strong?: boolean }): ReactNode {
  const { money } = useTalk();
  const shown = <bdi className="bc-f">{money(minor, currency, decimals)}</bdi>;
  return strong ? <b>{shown}</b> : shown;
}
/** A number of a document, an address: written one way in every language. */
export const Mono = ({ children }: { children: ReactNode }): ReactNode => <bdi dir="ltr" className="bc-m">{children}</bdi>;
export const Name = ({ children }: { children: ReactNode }): ReactNode => <bdi>{children}</bdi>;

export const Card = ({ children, flat = false, className = '', label }: { children: ReactNode; flat?: boolean; className?: string; label?: string }): ReactNode => (
  <section className={`bc-card ${flat ? 'bc-flat' : 'bc-pad'} ${className}`} aria-label={label}>
    {children}
  </section>
);
export const Heading = ({ title, text, action }: { title: ReactNode; text?: ReactNode; action?: ReactNode }): ReactNode => (
  <div className="bc-row bc-top bc-wrap">
    <div className="bc-wide">
      <h2 className="bc-h2">{title}</h2>
      {text === undefined ? null : <p className="bc-mut">{text}</p>}
    </div>
    {action}
  </div>
);

/** The card on top: what is so, in one sentence. */
export function Big({ tone, icon, title, text, action }: { tone: Tone; icon: string; title: ReactNode; text?: ReactNode; action?: ReactNode }): ReactNode {
  return (
    <section className="bc-card bc-row bc-top bc-wrap" style={{ padding: 22, gap: 16 }}>
      <span className={`bc-tile bc-${tone}`}><Icon name={icon} size={23} /></span>
      <div className="bc-wide">
        <h2 className="bc-big">{title}</h2>
        {text === undefined ? null : <p className="bc-mut" style={{ fontSize: 14, marginTop: 3 }}>{text}</p>}
      </div>
      {action == null ? null : <div className="bc-row bc-wrap bc-acts" style={{ gap: 8 }}>{action}</div>}
    </section>
  );
}
/** A figure that says itself what it is where the table's head is gone. */
export const Told = ({ word, children }: { word: string; children: ReactNode }): ReactNode => <><span className="bc-only-small bc-mut">{word} </span>{children}</>;
export const Facts = ({ facts }: { facts: readonly (readonly [ReactNode, ReactNode])[] }): ReactNode => (
  <dl className="bc-kv">
    {facts.map(([what, is], index) => (
      <div key={index}><dt>{what}</dt><dd>{is}</dd></div>
    ))}
  </dl>
);

/** What the server said of a wish it did not do: its own sentence, which is in the reader's language already. */
export function saidOf(error: unknown, talk: Pick<Talk, 't'>): string {
  if (error instanceof ApiError && error.status > 0 && error.status < 500 && error.message !== '') return error.message;
  return talk.t('wrongNoAnswer');
}
export const reasonOf = (error: unknown): string | undefined => {
  const reason = error instanceof ApiError ? (error.details as { reason?: unknown } | undefined)?.reason : undefined;
  return typeof reason === 'string' ? reason : undefined;
};

/** One wish at a time: which one is on its way, and what was said when it was refused. */
export function useWish(): { busy: string | null; error: unknown; clear: () => void; wish: (name: string, act: () => Promise<unknown>) => Promise<boolean> } {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(undefined);
  const going = useRef(false);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => void (here.current = false);
  }, []);
  const clear = useCallback(() => setError(undefined), []);
  const wish = useCallback(async (name: string, act: () => Promise<unknown>) => {
    // A second press before the first is answered would ask twice.
    if (going.current) return false;
    going.current = true;
    setBusy(name);
    setError(undefined);
    try {
      await act();
      return true;
    } catch (caught) {
      if (here.current) setError(caught);
      return false;
    } finally {
      going.current = false;
      if (here.current) setBusy(null);
    }
  }, []);
  return { busy, error, clear, wish };
}
export function Refusal({ error }: { error: unknown }): ReactNode {
  const talk = useTalk();
  return error === undefined ? null : <Alert role="alert" tone="danger" title={talk.t('wrongTitle')} body={saidOf(error, talk)} />;
}

/** A question before something is done. */
export function Ask({ title, icon, tone, yes, busy = false, off = false, error, onYes, onClose, no, children }: { title: string; icon: string; tone?: Tone; yes: string; busy?: boolean; off?: boolean; error?: unknown; onYes: () => void; onClose: () => void; no?: string; children?: ReactNode }): ReactNode {
  const { t, tag } = useTalk();
  // It is taken away whole when it closes, so the way back to what opened it is kept here.
  const [opener] = useState(() => document.activeElement);
  useEffect(() => () => void setTimeout(() => (opener instanceof HTMLElement && opener.isConnected ? opener.focus() : undefined)), [opener]);
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogHeader icon={<Icon name={icon} size={18} />} {...(tone === undefined ? {} : { tone })} title={title} closeLabel={t('close')} />
      <DialogBody>
        <div className="bc" lang={tag}>
          {children}
          <Refusal error={error} />
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>{no ?? t('cancel')}</Button>
        <Button variant="primary" loading={busy} disabled={off} onClick={onYes}>{yes}</Button>
      </DialogFooter>
    </Dialog>
  );
}

/** Text to paste elsewhere. What is copied is said aloud, too. */
export function CopyButton({ text, label, shown, head = false }: { text: string; label: string; /** What stands on it, where its name says more. */ shown?: string; /** It stands in the page's head. */ head?: boolean }): ReactNode {
  const { t } = useTalk();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setDone(false), 2500);
    return () => clearTimeout(timer);
  }, [done]);
  const word = done ? t('copied') : (shown ?? label);
  return (
    <>
      <Button iconLeft={<Icon name={done ? 'check' : 'copy'} size={15} />} onClick={() => void navigator.clipboard?.writeText(text).then(() => setDone(true), () => undefined)} aria-label={label}>
        {head ? <HeadWord>{word}</HeadWord> : word}
      </Button>
      <span role="status" className="bc-hidden">{done ? t('copied') : ''}</span>
    </>
  );
}

/** A word of a group for a code of the server's, or nothing where there is none. */
export function wordFor(talk: Talk, group: string, code: string | null): string | null {
  const key = code === null ? '' : wordOf(group, code);
  return talk.has(key) ? talk.t(key) : null;
}
