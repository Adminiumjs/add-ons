/**
 * What somebody typed or pasted, as an original prints it and as the data
 * inside says it: every letter in one piece, and nothing nobody can see.
 *
 * A name copied from a file's name can hold "ö" as an o and two dots; text
 * from a web page or a word processor brings marks of no width. On a screen
 * nobody can tell, but a font has no letter for them, and a customer's
 * software would compare a name with one that looks the same and is not. So
 * both are put right once, before the page and the data are made of it.
 *
 * Only for an original, the check before it and the copies beside it: every
 * other document is drawn from what it was given, as it always was.
 */
import type { RenderInput } from '@adminium/add-on-host/contracts';

/** Printable ASCII is already as it should be: most text, and every picture. */
const PLAIN = /^[\n\r\t\x20-\x7e]*$/;
/** Scripts and pictures whose invisible marks join letters or turn a line around: there they are part of what is read. */
const NEEDS_MARKS = /[\u0590-\u08ff\u0900-\u0dff\ufb1d-\ufdff\ufe70-\ufefc]|\p{Emoji_Presentation}/u;

export function tidied(text: string): string {
  if (PLAIN.test(text)) return text;
  const composed = text
    .normalize('NFC')
    // Two or three letters cast as one, as text out of a PDF has them.
    .replace(/[\ufb00-\ufb06]/g, (one) => one.normalize('NFKC'))
    .replace(/[\u2028\u2029]/g, '\n')
    // A space of another width; the two a page keeps lines together by stay.
    .replace(/[\v\f\u0085\u1680\u2000-\u200a\u205f\u3000]/g, ' ')
    // Control characters, a byte-order mark, a place to break, half a pair.
    .replace(/[\0-\x08\x0e-\x1f\x7f-\x9f\u200b\u2060-\u2064\ufeff]|\p{Cs}/gu, '');
  return NEEDS_MARKS.test(composed) ? composed : composed.replace(/[\u00ad\u034f\u061c\u180e\ufe00-\ufe0f]|\p{Cf}/gu, '');
}

function deep(value: unknown): unknown {
  if (typeof value === 'string') return tidied(value);
  if (Array.isArray(value)) return value.map(deep);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, inside]) => [key, deep(inside)]));
}

/** The same request, with every text that can reach the page or the data put right. */
export function tidy(input: RenderInput): RenderInput {
  const { subject } = input;
  const { fields, collections, business, number } = subject;
  return {
    ...input,
    subject: { ...subject, ...(deep({ fields, collections, business, number }) as Pick<typeof subject, 'fields' | 'collections' | 'business' | 'number'>) },
    settings: deep(input.settings) as RenderInput['settings'],
    ...(input.body === undefined ? {} : { body: deep(input.body) as RenderInput['body'] }),
  };
}
