/**
 * CODEMOD: WORDS AN ADD-ON'S OWN SERVER CODE DRAWS.
 *
 * Some add-ons print words Adminium never shows on a screen: a document's
 * chrome ("Issued", "Total"), a gift card's heading. The engine hands their
 * server code only a language; the words are in a module beside it, in one
 * of two shapes:
 *
 *   by language   `wordsFor(tag)` (or a record by tag) → `{ word: text }`,
 *                 possibly nested: invoices' `render/words.ts`
 *   by word       `{ word: { tag: text } }`: offers' `documents/words.ts`
 *
 * Both become one part under a prefix of their own (`render.issued`,
 * `documents.giftCard`), so they never meet a screen's key. They are printed
 * on what a customer receives, so the part is `customer`. A module whose
 * words are handed in from elsewhere (a proof sheet's, a posting's) has
 * nothing here: its words are wherever they are handed in from.
 */
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** `{ a: { b: 'x' } }` → `{ 'a.b': 'x' }`; an array's items are numbered. */
export function flatten(value, prefix, out = {}) {
  if (typeof value === 'string') {
    out[prefix] = value;
    return out;
  }
  if (value === null || typeof value !== 'object') throw new Error(`"${prefix}" is ${typeof value}, not words.`);
  for (const [key, inner] of Object.entries(value)) flatten(inner, `${prefix}.${key}`, out);
  return out;
}

/**
 * The words of one module. `shape` is `byLanguage` (with `languages`, the
 * export listing the tags, and `wordsFor`, the export that gives one
 * language's words) or `byWord` (with `words`, the export of the record).
 */
export async function read(packageDir, { file, shape, prefix, part = 'customer', languages = 'LOCALES', wordsFor = 'wordsFor', words = 'WORDS', holes = {} }) {
  const module = await import(pathToFileURL(join(packageDir, file)).href);
  const byTag = {};
  if (shape === 'byLanguage') {
    for (const tag of module[languages]) byTag[tag] = flatten(module[wordsFor](tag), prefix);
  } else if (shape === 'byWord') {
    for (const [word, inTags] of Object.entries(module[words])) {
      for (const [tag, text] of Object.entries(inTags)) (byTag[tag] ??= {})[`${prefix}.${word}`] = text;
    }
  } else if (shape === 'table') {
    // `{ tag: { field: word } }`; a field that is a template, `(rating) => \`${rating} of 5\``, becomes a message with that hole, `{rating} of 5`.
    for (const [tag, fields] of Object.entries(module[words])) {
      const asWords = Object.fromEntries(
        Object.entries(fields).map(([field, word]) => {
          if (typeof word !== 'function') return [field, word];
          if (holes[field] === undefined) throw new Error(`${file}: "${field}" (${tag}) is a function; name its hole in \`holes\`.`);
          return [field, word(`{${holes[field]}}`)];
        }),
      );
      byTag[tag] = flatten(asWords, prefix);
    }
  } else throw new Error(`"${String(shape)}" is not a shape this reads (byLanguage, byWord, table).`);
  return { [part]: byTag };
}
