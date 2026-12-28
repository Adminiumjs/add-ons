/**
 * BYTES INTO LETTERS. A list from a stranger's program says nowhere how its
 * letters were written down. UTF-8 proves itself; for the older ways the one
 * is taken whose letters look like words, and the page offers the others.
 */

export type Letters = 'utf-8' | 'utf-16le' | 'utf-16be' | 'windows-1252' | 'windows-1250' | 'windows-1254' | 'windows-1251' | 'windows-1253' | 'windows-1256' | 'gb18030' | 'big5' | 'macintosh' | 'cp850';

/** What the page offers when the letters look wrong, the likely ones first. */
export const LETTERS: readonly Letters[] = ['utf-8', 'windows-1252', 'windows-1250', 'macintosh', 'cp850', 'windows-1254', 'windows-1251', 'windows-1253', 'windows-1256', 'gb18030', 'big5', 'utf-16le', 'utf-16be'];

/** The upper half of the old command line's letters, which spreadsheets still offer as "CSV (MS-DOS)" and no browser reads. */
const CP850 =
  'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»' +
  '░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´' +
  '\u00ad±‗¾¶§÷¸°¨·¹³²■\u00a0';

const say = (bytes: Uint8Array, as: Letters): string => {
  if (as === 'cp850') {
    let out = '';
    for (const byte of bytes) out += byte < 128 ? String.fromCharCode(byte) : (CP850[byte - 128] ?? '');
    return out;
  }
  return new TextDecoder(as).decode(bytes);
};

/** Letters each way of writing is used for: one of them inside a word speaks for it. */
const OWN: Partial<Record<Letters, string>> = {
  'windows-1252': 'äöüßàâæçéèêëîïôœùûÿáíóúñåøãõìòÄÖÜÉÈÀÇØÅÆ',
  'windows-1250': 'ąćęłńóśźżáčďéěíňřšťúůýžőűăşţäöüßĄĆĘŁŃÓŚŹŻČŘŠŽÁÉÍÚÝ',
  'windows-1254': 'ğışçöüâîûİĞŞÇÖÜ',
  macintosh: 'äöüßàâçéèêëîïôœùûÿáíóúñåøæÄÖÜÉÇØÅ',
  cp850: 'äöüßàâçéèêëîïôùûáíóúñåøæÄÖÜÉÇØÅ',
};
/** Ties go to the first. */
const TRIED: readonly Letters[] = ['windows-1252', 'windows-1250', 'cp850', 'macintosh', 'windows-1254', 'windows-1251'];
const isLetter = (one: string | undefined): boolean => one !== undefined && /\p{L}/u.test(one);

/** How much a text looks like words: its own letters inside a word count for it, a sign or a capital there against it. */
function likeness(text: string, as: Letters): number {
  const own = OWN[as] ?? '';
  let score = 0;
  for (let at = 0; at < text.length; at += 1) {
    const one = text[at]!;
    if (one.charCodeAt(0) < 128) continue;
    const before = text[at - 1];
    const after = text[at + 1];
    const inside = isLetter(before) || isLetter(after);
    if (as === 'windows-1251') {
      const alike = [before, after].filter((next) => next !== undefined && /[А-Яа-яЁёІіЇїЄєҐґ]/.test(next)).length;
      score += /[А-Яа-яЁёІіЇїЄєҐґ]/.test(one) && alike > 0 && !/[a-z]/i.test(`${before ?? ''}${after ?? ''}`) ? 1.2 : -1;
    } else if (/[\u0080-\u009f\ufffd]/.test(one)) score -= 3;
    else if (own.includes(one)) score += inside && one !== one.toLowerCase() && before !== undefined && /\p{Ll}/u.test(before) ? -1 : 1;
    else if (isLetter(one)) score -= inside ? 0.5 : 0.2;
    else if (inside) score -= isLetter(before) && isLetter(after) ? 2 : 0.4;
  }
  return score;
}

export interface Spelled {
  text: string;
  as: Letters;
  /** Proved, not guessed. */
  sure: boolean;
}

export function lettersOf(bytes: Uint8Array, as?: Letters): Spelled {
  const mark = (from: number): Uint8Array => bytes.subarray(from);
  if (as !== undefined) return { text: say(bytes, as).replace(/^\ufeff/, ''), as, sure: true };
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return { text: say(mark(3), 'utf-8'), as: 'utf-8', sure: true };
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { text: say(mark(2), 'utf-16le'), as: 'utf-16le', sure: true };
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return { text: say(mark(2), 'utf-16be'), as: 'utf-16be', sure: true };
  // Two bytes a letter without saying so: every other byte of plain text is empty.
  const head = bytes.subarray(0, 400);
  const empty = (odd: number): number => head.reduce((sum, byte, at) => sum + (at % 2 === odd && byte === 0 ? 1 : 0), 0) / Math.max(1, head.length / 2);
  if (empty(1) > 0.6 && empty(0) < 0.1) return { text: say(bytes, 'utf-16le'), as: 'utf-16le', sure: true };
  if (empty(0) > 0.6 && empty(1) < 0.1) return { text: say(bytes, 'utf-16be'), as: 'utf-16be', sure: true };
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), as: 'utf-8', sure: true };
  } catch {
    // An older way, or a file that was cut or pasted together.
  }
  // Mostly UTF-8 with a broken letter somewhere is still UTF-8.
  const loose = say(bytes, 'utf-8');
  const lost = (loose.match(/\ufffd/g) ?? []).length;
  const kept = [...loose].filter((one) => one.charCodeAt(0) >= 128 && one !== '\ufffd').length;
  if (kept > lost * 4) return { text: loose, as: 'utf-8', sure: false };
  let best: Letters = 'windows-1252';
  let most = Number.NEGATIVE_INFINITY;
  // The first few hundred lines say enough.
  const some = bytes.subarray(0, 200_000);
  for (const one of TRIED) {
    const score = likeness(say(some, one), one);
    if (score > most) [best, most] = [one, score];
  }
  return { text: say(bytes, best), as: best, sure: false };
}

/** Where the letters of windows-1252 differ from their numbers. */
const LATIN = new Map([...'€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ'].map((one, at) => [one, [0x80, 0x82, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89, 0x8a, 0x8b, 0x8c, 0x8e, 0x91, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0x9b, 0x9c, 0x9e, 0x9f][at]!] as const));

/** "MÃ¼hldorf" is "Mühldorf" written down twice. Put right where the bytes prove it, left alone where they do not. */
export function onceWritten(text: string): string {
  if (!/[\u00c2-\u00f4][\u0080-\u00bf€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/.test(text)) return text;
  const bytes: number[] = [];
  for (const one of text) {
    const byte = LATIN.get(one) ?? one.codePointAt(0)!;
    if (byte > 0xff) return text;
    bytes.push(byte);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
  } catch {
    return text;
  }
}
