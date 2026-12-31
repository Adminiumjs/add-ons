/**
 * A document's page written with the letters its PDF has.
 *
 * The fonts inside an original draw Latin letters. A customer in Athens, a
 * tick in a line or a "ж" in a reason must not keep an invoice, which has its
 * number already, from being made: what the PDF has no letter for is written
 * another way, and the page says so. The data attached to the page keeps every
 * letter as it was entered, and of the two the data is the invoice.
 *
 * Cyrillic and Greek are written in Latin letters, a sign by what people type
 * for it, a letter with an accent of its own without it. For the rest (Chinese,
 * Arabic, a picture) there is a question mark each.
 */
import { undrawnCharacters } from '../pdf/helvetica.ts';
import type { Document } from '../render/layout.ts';

/** Signs somebody types, by what says the same: nothing is lost, so the page has nothing to explain. */
const SIGNS: Readonly<Record<string, string>> = {
  '→': '->', '⟶': '->', '➔': '->', '➜': '->', '➝': '->', '←': '<-', '↔': '<->', '⇒': '=>', '⇔': '<=>',
  '✓': 'OK', '✔': 'OK', '☑': 'OK', '✅': 'OK', '✗': 'x', '✘': 'x', '☒': 'x', '❌': 'x',
  '★': '*', '☆': '*', '●': '•', '○': 'o', '■': '•', '□': '-', '▪': '•', '▶': '>', '►': '>', '◆': '•', '◦': '•', '‣': '•', '―': '—', '─': '-',
  '≈': '~', '∙': '·', '⋅': '·', '∗': '*', '∅': 'Ø', '⌀': 'Ø', '′': "'", '″': '"', 'ʼ': '’', '\u2126': 'Ohm', '∆': 'Delta', '‟': '"', '‛': "'", '「': '"', '」': '"', '、': ',', '。': '.',
  '₹': 'INR', '₺': 'TRY', '₽': 'RUB', '₴': 'UAH', '₪': 'ILS', '₩': 'KRW', '₫': 'VND', '₱': 'PHP', '₦': 'NGN', '₸': 'KZT', '₾': 'GEL', '₿': 'BTC',
};

/** Latin letters no accent comes off. */
const LATIN: Readonly<Record<string, string>> = { ẞ: 'SS', ŋ: 'ng', Ŋ: 'NG', ħ: 'h', Ħ: 'H', ŧ: 't', Ŧ: 'T', ə: 'e', Ə: 'E', ĸ: 'k', ɓ: 'b', ɗ: 'd', ƙ: 'k', ơ: 'o', ư: 'u' };

const CYRILLIC: Readonly<Record<string, string>> = {
  а: 'a', б: 'b', в: 'v', г: 'g', ґ: 'g', д: 'd', ђ: 'đ', ѓ: 'g', е: 'e', ё: 'yo', є: 'ye', ж: 'zh', з: 'z', и: 'i', і: 'i', ї: 'yi', й: 'y', ј: 'j', к: 'k', ќ: 'k', л: 'l', љ: 'lj', м: 'm', н: 'n', њ: 'nj',
  о: 'o', п: 'p', р: 'r', с: 's', т: 't', ћ: 'ć', у: 'u', ў: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', џ: 'dž', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

const GREEK: Readonly<Record<string, string>> = {
  α: 'a', β: 'v', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'i', θ: 'th', ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n', ξ: 'x', ο: 'o', π: 'p', ρ: 'r', σ: 's', ς: 's', τ: 't', υ: 'y', φ: 'f', χ: 'ch', ψ: 'ps', ω: 'o',
};
/** One Greek letter alone is a sign of measure or of mathematics: read as a letter, 5 μm would be 5 mm. */
const GREEK_SIGNS: Readonly<Record<string, string>> = {
  μ: 'µ', Ω: 'Ohm', α: 'alpha', β: 'beta', γ: 'gamma', δ: 'delta', ε: 'epsilon', η: 'eta', θ: 'theta', λ: 'lambda', π: 'pi', ρ: 'rho', σ: 'sigma', τ: 'tau', φ: 'phi', ω: 'omega', Δ: 'Delta', Σ: 'Sigma', Φ: 'Phi',
};

const bare = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '');
const drawn = (text: string): boolean => undrawnCharacters(text).length === 0;

/** A word of another alphabet, letter by letter, in capitals where it was. */
function lettered(word: string, table: Readonly<Record<string, string>>): string {
  const letters = [...word];
  const capital = (letter: string | undefined): boolean => letter !== undefined && letter !== letter.toLowerCase();
  return letters
    .map((letter, at) => {
      const latin = table[letter.toLowerCase()] ?? table[bare(letter).toLowerCase()];
      if (latin === undefined) return letter;
      if (!capital(letter)) return latin;
      return capital(letters[at + 1]) || (letters[at + 1] === undefined && capital(letters[at - 1])) ? latin.toUpperCase() : latin.charAt(0).toUpperCase() + latin.slice(1);
    })
    .join('');
}

/** Greek as passports and road signs write it: two letters of one sound first, then letter by letter. */
const greek = (word: string): string =>
  GREEK_SIGNS[word] ??
  lettered(
    word
      .replace(/([αεηΑΕΗ])([υύΥΎ])(?=(.?))/gu, (_, vowel: string, own: string, next: string) => vowel + (next === '' || /[θκξπσςτφχψ]/i.test(next) ? (/[υύ]/.test(own) ? 'φ' : 'Φ') : /[υύ]/.test(own) ? 'β' : 'Β'))
      .replace(/γ(?=[γξχ])/g, 'ν')
      .replace(/Γ(?=[ΓΞΧ])/g, 'Ν')
      .replace(/ου|ού/g, 'oυ')
      .replace(/Ου|Ού/g, 'Oυ')
      .replace(/ΟΥ|ΟΎ/g, 'OΥ'),
    GREEK,
  )
    .replace(/(?<=[oO])y/g, 'u')
    .replace(/(?<=O)Y/g, 'U');

const parts = new Intl.Segmenter('en', { granularity: 'grapheme' });

export interface Spelt {
  readonly text: string;
  /** Whether a letter was changed or left out, so that the page has to say it. */
  readonly changed: boolean;
}

/** One text in the letters the PDF has. What it can draw stays exactly as it is. */
export function spelt(text: string): Spelt {
  if (drawn(text)) return { text, changed: false };
  let changed = false;
  const words = text
    .replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (digit) => ((changed = true), String(digit.charCodeAt(0) & 0xf)))
    .replace(/[\u0400-\u04ff][\u0400-\u04ff\p{M}]*/gu, (word) => ((changed = true), lettered(word, CYRILLIC)))
    .replace(/[\u0370-\u03ff\u1f00-\u1fff][\u0370-\u03ff\u1f00-\u1fff\p{M}]*/gu, (word) => ((changed ||= GREEK_SIGNS[word] === undefined), greek(word)));
  let out = '';
  for (const { segment } of parts.segment(words)) {
    if (drawn(segment)) {
      out += segment;
      continue;
    }
    // Struck through, a sign says the opposite: without its stroke "not less" would be "less".
    if (/[\u0337\u0338\u20d2\u20e0\u20e5]/.test(segment.normalize('NFD'))) {
      const whole = segment.normalize('NFC');
      changed ||= !drawn(whole);
      out += drawn(whole) ? whole : '?';
      continue;
    }
    // A mark that asks for the picture of a sign, not for its letter.
    const sign = SIGNS[segment.replace(/[\ufe0e\ufe0f]/g, '')];
    if (sign !== undefined) {
      out += sign;
      continue;
    }
    const raised = /^[\u2070\u2074-\u207e]$/.test(segment) ? '^' : /^[\u2150-\u215f\u2189]$/.test(segment) && /\d$/.test(out) ? ' ' : '';
    const plain = LATIN[segment] ?? [...segment.normalize('NFKC').normalize('NFD')].map((one) => LATIN[one] ?? one).join('').replace(/\p{M}/gu, '').normalize('NFKC');
    changed = true;
    // A mark alone, on nothing: there is no letter to miss.
    if (plain === '' && /^\p{M}+$/u.test(segment)) continue;
    // A mark written before a letter, which belongs to the same sign: the letter stays.
    out += plain !== '' && drawn(plain) ? `${raised}${plain}` : `?${[...plain].filter(drawn).join('')}`;
  }
  return { text: out, changed };
}

/** Whether some of it has no letter at all in the PDF, and is a question mark there. */
export const isLost = (text: string): boolean => spelt(text).text.split('?').length > text.normalize('NFKC').split('?').length;

/** The laid-out page with every text of it spelt so, and a last line that says so where a letter is not the one that was entered. */
export function speltPage(page: Document, told: string): Document {
  let changed = false;
  const deep = (value: unknown): unknown => {
    if (typeof value === 'string') {
      const one = spelt(value);
      changed ||= one.changed;
      return one.text;
    }
    if (Array.isArray(value)) return value.map(deep);
    if (value === null || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).map(([key, inside]) => [key, deep(inside)]));
  };
  const blocks = deep(page.blocks) as Document['blocks'];
  const made = { ...(deep({ ...page, blocks: [] }) as Document), blocks };
  if (!changed) return made;
  const end = blocks.findIndex((block) => block.kind === 'foot' || block.kind === 'signature');
  const at = end === -1 ? blocks.length : end;
  return { ...made, blocks: [...blocks.slice(0, at), { kind: 'passage', heading: '', lines: [told] }, ...blocks.slice(at)] };
}
