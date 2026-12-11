/**
 * A HOST BUNDLE'S `src/i18n/strings.ts`, ITS WORDS WRITTEN FROM THE FOLDER.
 *
 * An add-on the host app runs in its own bundle keeps every word in one
 * object, `{ 'en-US': { 'addon.<name>.<key>': '…' }, … }`, and the apps that
 * run it copy that file into their own trees as it is. So the file stays
 * whole, and the folder is where a word is changed: `syncedStrings` writes
 * the folder's word over each value in the object and leaves everything else
 * as written (the keys, their order, the comments, the quotes, the layout).
 * A value already saying the folder's word is left byte for byte.
 *
 * The object's keys and the folder's must be the same: a key in one and not
 * the other is an error naming it, since adding a word is adding it to both.
 */
import { withoutAddOnPrefix } from './folder.mjs';

export const FILE = 'src/i18n/strings.ts';

const OBJECT = /^export const (\w+) = \{$/m;

/** The tokens of an object literal from `at` (its `{`) to its closing `}`. */
function tokens(text, at) {
  const out = [];
  let depth = 0;
  let index = at;
  while (index < text.length) {
    const char = text[index];
    if (/\s/.test(char)) {
      index += 1;
    } else if (text.startsWith('//', index)) {
      index = text.indexOf('\n', index);
      if (index < 0) index = text.length;
    } else if (text.startsWith('/*', index)) {
      index = text.indexOf('*/', index) + 2;
    } else if (char === "'" || char === '"') {
      let end = index + 1;
      while (text[end] !== char) {
        if (text[end] === '\n' || end >= text.length) throw new Error(`An unclosed string at ${String(index)}.`);
        end += text[end] === '\\' ? 2 : 1;
      }
      const raw = text.slice(index, end + 1);
      out.push({ kind: 'string', start: index, end: end + 1, raw, value: new Function(`return ${raw}`)() });
      index = end + 1;
    } else if (char === '`') {
      throw new Error(`A template literal at ${String(index)}: write the word as a plain string.`);
    } else {
      out.push({ kind: char, start: index, end: index + 1 });
      if (char === '{') depth += 1;
      if (char === '}') {
        depth -= 1;
        if (depth === 0) return out;
      }
      index += 1;
    }
  }
  throw new Error('The object never closes.');
}

/** A string literal saying `value`, in the quote the file used there. */
function literal(value, quote) {
  if (quote === '"') return JSON.stringify(value);
  return `'${JSON.stringify(value).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, "\\'")}'`;
}

/**
 * The words by language the object holds, read from its tokens: each
 * language's keys with each value's token, so a value can be rewritten in place.
 */
function entries(text) {
  const match = OBJECT.exec(text);
  if (match === null) throw new Error(`${FILE} has no \`export const <name> = {\` line.`);
  const all = tokens(text, match.index + match[0].length - 1);
  const byTag = {};
  let tag;
  let depth = 0;
  for (let index = 0; index < all.length; index += 1) {
    const token = all[index];
    if (token.kind === '{') depth += 1;
    else if (token.kind === '}') depth -= 1;
    else if (token.kind === 'string' && all[index + 1]?.kind === ':') {
      if (depth === 1) {
        tag = token.value;
        byTag[tag] = [];
      } else if (depth === 2) {
        const value = all[index + 2];
        if (value?.kind !== 'string') throw new Error(`${FILE}: the value of "${token.value}" (${tag}) is not a plain string.`);
        byTag[tag].push({ key: token.value, value });
      }
      index += 1;
    }
  }
  return { name: match[1], byTag };
}

/** The words a strings file holds, by language, keys as written (with the add-on's prefix). */
export function stringsWords(text) {
  const { byTag } = entries(text);
  return Object.fromEntries(Object.entries(byTag).map(([tag, list]) => [tag, Object.fromEntries(list.map(({ key, value }) => [key, value.value]))]));
}

/**
 * The file with every value saying what `folder` (tag → key without the
 * prefix → word) says. Throws naming a key one side has and the other not.
 */
export function syncedStrings(text, { addOn, folder }) {
  const { byTag } = entries(text);
  const edits = [];
  for (const [tag, list] of Object.entries(byTag)) {
    const words = folder[tag];
    if (words === undefined) throw new Error(`${FILE} has ${tag} and translations/ has no ${tag}.json for it.`);
    const seen = new Set();
    for (const { key, value } of list) {
      const short = withoutAddOnPrefix(key, addOn);
      seen.add(short);
      const word = words[short];
      if (word === undefined) throw new Error(`translations/ has no ${tag} word for "${short}", which ${FILE} has: add it there.`);
      if (word !== value.value) edits.push({ start: value.start, end: value.end, text: literal(word, value.raw[0]) });
    }
    const extra = Object.keys(words).filter((key) => !seen.has(key));
    if (extra.length > 0) throw new Error(`translations/ has the ${tag} word(s) ${extra.map((key) => `"${key}"`).join(', ')}, which ${FILE} has not: add the key there too.`);
  }
  const missing = Object.keys(folder).filter((tag) => byTag[tag] === undefined);
  if (missing.length > 0) throw new Error(`translations/ has ${missing.join(', ')}, which ${FILE} has not.`);
  let out = text;
  for (const edit of edits.sort((a, b) => b.start - a.start)) out = out.slice(0, edit.start) + edit.text + out.slice(edit.end);
  return out;
}
