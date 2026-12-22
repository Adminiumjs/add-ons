/**
 * WHAT A BUYER TYPED, MADE FIT TO KEEP.
 *
 * A name on a pack or a card, and the words sent with a card, are kept in
 * columns that take plain text alone: letters, spaces and sentence
 * punctuation, so many digits, and nothing that leads anywhere. A row with
 * anything else in them is refused whole, and a pack is made only when its
 * order is paid: a buyer called "Max Weber 2" would have paid and got
 * nothing. So a sale never hands such words over as they came. What does not
 * fit is taken out, and where nothing sound is left, nothing is kept: the
 * order still says what was typed.
 *
 * Adminium judges an address by a list of endings that grows. It is not
 * copied here: no dot is left standing before a word, whatever the word is,
 * so nothing this answers can be read as an address by any list.
 */

/** What is not written with: neither a letter, a digit, a space nor the punctuation of a sentence. */
const NOT_PLAIN = /[^\p{L}\p{M}\p{Nd} .,'’()&\-!?:;"¿¡«»„“”，。、！？：；「」『』・،؛؟]+/gu;
/** Marks nobody sees: a joiner, a variation of a picture. They part no word. */
const UNSEEN = /\p{Default_Ignorable_Code_Point}+/gu;
/** A dot with a word of two or more after it, as an address has. */
const DOT_BEFORE_WORD = /([.。])(?=[\p{L}\p{M}\p{Nd}-]*[\p{L}\p{M}-][\p{L}\p{M}\p{Nd}-]|[\p{L}\p{M}\p{Nd}-]+[\p{L}\p{M}-])/gu;

/** The words as a reader takes them in: dressed letters as their plain ones, without their marks. */
const shown = (value: string): string => value.normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase();
/** A word that is itself a way somewhere: a link, a mail address, a handle. It goes as a whole. */
const leads = (word: string): boolean => /:\/\/|www\s*[.。]|@/.test(shown(word));

/**
 * The text with everything taken out that a plain column refuses; null when
 * no letter is left. `digits`: the most it may hold; with more, all go (a
 * telephone number cut short is no use to anybody). It is not cut to a
 * length: a name is (`plainName`), and a message is the buyer's to shorten.
 */
export function plainWords(value: unknown, digits: number): string | null {
  if (typeof value !== 'string') return null;
  const words = value
    .replace(UNSEEN, '')
    .replace(/…/g, '...')
    .split(/\s+/u)
    .filter((word) => !leads(word))
    .join(' ')
    .replace(NOT_PLAIN, ' ');
  const counted = (words.match(/\p{Nd}/gu)?.length ?? 0) > digits ? words.replace(/\p{Nd}+/gu, ' ') : words;
  const text = counted.replace(DOT_BEFORE_WORD, '$1 ').replace(/ +/g, ' ').trim();
  return !/\p{L}/u.test(text) || leads(text) ? null : text;
}

/** A person's name: no digit, and no longer than its column. */
export function plainName(value: unknown, max: number): string | null {
  const name = plainWords(value, 0);
  if (name === null || name.length <= max) return name;
  let cut = '';
  for (const letter of name) {
    if (cut.length + letter.length > max) break;
    cut += letter;
  }
  return cut.trim();
}

/** The language a buyer's page was in; null for anything that names none. */
export const languageOf = (value: unknown): string | null => (typeof value === 'string' && value.length <= 12 && /^[A-Za-z]{2,3}([-_][A-Za-z0-9]+)*$/.test(value) ? value : null);
