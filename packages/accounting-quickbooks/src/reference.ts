/**
 * WHAT STANDS IN THE NOTE OF A DOCUMENT (`PrivateNote`; on the screens the
 * memo), which the customer never sees: the mark first, then what sort of
 * document it is where its own type does not say it.
 *
 *   an invoice    `MARK`
 *   a day         `MARK day`
 *   a credit note `MARK credit CC-1041`   the invoice it belongs to
 *   money back    `MARK refund CC-1041`   as an invoice (`put.ts`)
 *   a payment     `MARK`                  its number is the reference number
 *
 * QuickBooks puts `Voided` in front of it when somebody voids the document.
 */
const NOTE_MAX = 255;
const MARKED = /^([A-Z0-9]{8,32})(?: (day|credit|refund)(?: (.*))?)?$/;
const VOIDED = /^voided\b[\s:.,-]*/i;

export type Sort = 'plain' | 'day' | 'credit' | 'refund';
export const noteOf = (mark: string, sort: Sort, about = ''): string => (sort === 'plain' ? mark : `${mark} ${sort}${about === '' ? '' : ` ${about}`}`).slice(0, NOTE_MAX);

export interface Said {
  mark: string | null;
  sort: Sort;
  about: string;
  voided: boolean;
}
/** A person's own note has no mark. */
export function saidBy(note: string | null): Said {
  const text = note ?? '';
  const read = MARKED.exec(text.replace(VOIDED, '').trim());
  const voided = VOIDED.test(text);
  return read === null ? { mark: null, sort: 'plain', about: '', voided } : { mark: read[1]!, sort: (read[2] ?? 'plain') as Sort, about: read[3] ?? '', voided };
}

/** How a line of a day begins that says how it was paid, so that it is told from what was sold when it is read back. */
export const RECEIVED = 'Received: ';
const WAYS: Readonly<Record<string, string>> = { cards: 'gift cards', open: 'paid ahead', over: 'difference' };
/** The server's word for a way of paying (`cash`, `online.stripe`), as a person reads it. */
export const wayOf = (line: string | undefined): string => {
  const word = line?.split(':').at(-1)?.split('.')[0] ?? '';
  return WAYS[word] ?? (word.replace(/[-_]+/g, ' ').trim() || 'money');
};
