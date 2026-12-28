/**
 * A SENTENCE WITH SOMETHING DRAWN INSIDE IT: an amount in bold, a name in
 * colour. The sentence stays one message, so its order is the translator's;
 * each named place that is drawn is handed over as `HERE[n]` and swapped for
 * the part when the words are in.
 */
import { Fragment, type ReactNode } from 'react';

/** Marks no language writes: the places of up to four drawn parts. */
export const HERE = ['\uE001', '\uE002', '\uE003', '\uE004'] as const;

export function Rich({ text, parts }: { text: string; parts: readonly ReactNode[] }): ReactNode {
  return text.split(/([\uE001-\uE004])/).map((piece, at) => {
    const drawn = HERE.findIndex((mark) => mark === piece);
    return <Fragment key={at}>{drawn === -1 ? piece : parts[drawn]}</Fragment>;
  });
}

export const Strong = ({ children }: { children: ReactNode }): ReactNode => <strong className="font-semibold text-body-sm"><bdi>{children}</bdi></strong>;
export const Muted = ({ children }: { children: ReactNode }): ReactNode => <span className="text-body-sm text-fg-muted">{children}</span>;
/** A small picture in front of words, which never gives way to them. */
export const Before = ({ children }: { children: ReactNode }): ReactNode => <span style={{ flex: 'none', marginTop: 2 }}>{children}</span>;
/** The part of a row that gives way on a narrow screen, so what stands behind it keeps its place. */
export const Yielding = ({ children }: { children: ReactNode }): ReactNode => <div style={{ flex: '1 1 0', minWidth: 0 }}>{children}</div>;
/** Words gone from sight on a phone where they would push out the page's own title; still read out. */
export const Roomy = ({ children }: { children: ReactNode }): ReactNode => <span style={{ display: 'inline-block', verticalAlign: 'bottom', overflow: 'hidden', whiteSpace: 'pre', maxWidth: 'clamp(0px, (100vw - 520px) * 999, 320px)' }}>{children}</span>;
