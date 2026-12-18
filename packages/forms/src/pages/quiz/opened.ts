/**
 * "OPEN FROM THE APP" (CR-FORMS-3): a quiz opened from a lesson, and the way
 * back to it.
 *
 * An app opens a quiz at its own address with two words in the search:
 *
 *   /add-ons/forms/forms/quizzes/<key>?from=<path>&context=<words>
 *
 * `from` is where "Back to the lesson" goes: a path of this dashboard, never
 * another site, so a link somebody sends cannot take a person off it (one `/`,
 * no `//`, no `\`, no scheme, no control character, at most 500 characters;
 * anything else is dropped). `context` is what the banner names ("B1 Evenings
 * › Unit 4 › Unit 4 check"), shown as text, at most 200 characters.
 *
 * A new quiz an app asks for:
 *
 *   /add-ons/forms/forms/quizzes/new?from=<path>&context=<words>&title=<words>
 *
 * makes a draft quiz and goes back to `from` with `form=<key>` added, for the
 * app to link it to its lesson (`NewQuiz.tsx`). Forms writes nothing of the
 * app's: the app links the quiz under its own grants.
 *
 * Pure: no I/O.
 */
export const FROM_MAX = 500;
export const CONTEXT_MAX = 200;
export const TITLE_MAX = 200;

/** A character no address or label holds: one below a space, or DEL. */
const isControl = (char: string): boolean => {
  const code = char.codePointAt(0) ?? 0;
  return code < 32 || code === 127;
};
const hasControl = (text: string): boolean => [...text].some(isControl);

export interface Opened {
  from: string;
  context: string | null;
}

/** A path this dashboard serves, or null for anything that could leave it. */
export function safeFrom(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (value.length === 0 || value.length > FROM_MAX) return null;
  if (!value.startsWith('/') || value.startsWith('//')) return null;
  if (value.includes('\\') || hasControl(value)) return null;
  // A scheme hidden after the first slash (`/javascript:…` is a path, but `/%2F%2Fsite` decodes to `//site`).
  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return null;
  }
  if (decoded.startsWith('//') || decoded.includes('\\') || hasControl(decoded)) return null;
  return value;
}

/** Words shown as they are, trimmed, at most `max` characters; null for none. */
export function shownWords(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  // A control character never reaches the screen.
  const words = [...value].map((char) => (isControl(char) ? ' ' : char)).join('').trim();
  return words === '' ? null : words.slice(0, max);
}

/** Where a quiz was opened from, read from the address's search; null when it was not opened from an app. */
export function openedOf(search: Readonly<Record<string, unknown>>): Opened | null {
  const from = safeFrom(search['from']);
  return from === null ? null : { from, context: shownWords(search['context'], CONTEXT_MAX) };
}

/** The search a quiz's own links keep, so a tab or a copy still knows the way back. */
export const openedSearch = (opened: Opened | null): Record<string, string | undefined> => (opened === null ? {} : { from: opened.from, ...(opened.context === null ? {} : { context: opened.context }) });

/** `from` with `form=<key>` added: where a new quiz goes back to. */
export function backWith(from: string, key: string): string {
  const hash = from.indexOf('#');
  const path = hash === -1 ? from : from.slice(0, hash);
  const tail = hash === -1 ? '' : from.slice(hash);
  return `${path}${path.includes('?') ? '&' : '?'}form=${encodeURIComponent(key)}${tail}`;
}

/** A path with its search apart, as the router takes it. */
export function routeTo(path: string): { to: string; search: Record<string, string> } {
  const hash = path.indexOf('#');
  const bare = hash === -1 ? path : path.slice(0, hash);
  const at = bare.indexOf('?');
  if (at === -1) return { to: bare, search: {} };
  return { to: bare.slice(0, at), search: Object.fromEntries(new URLSearchParams(bare.slice(at + 1))) };
}
