/**
 * CODEMOD: ROW TUPLES, ONE ENGLISH AND ITS TRANSLATIONS IN A CALL.
 *
 * Some add-ons write a label where it is used, every language in one call:
 *
 *   w('Sizes shown in', 'Maße anzeigen in', 'Tailles affichées en', …)
 *
 * and build their manifest from those calls. Once the manifest's labels are
 * the folder's `manifest` part (keyed by English), the call needs only its
 * English: `w('Sizes shown in')` reads the rest from the folder. Where this
 * row says something else in a language than the folder does (one English
 * that needs two translations), the row keeps that language as its own:
 * `w('Offered', { 'zh-CN': '提供状态' })`.
 *
 * `rewriteRows` changes only calls whose every argument is a plain string
 * literal, and leaves the literals' own spelling (quotes, escapes) as written.
 */

/** Reads a string literal at `at`; returns its text, its value and where it ends, or null. */
function literalAt(source, at) {
  const quote = source[at];
  if (quote !== "'" && quote !== '"') return null;
  let end = at + 1;
  while (end < source.length && source[end] !== quote) {
    if (source[end] === '\n') return null;
    end += source[end] === '\\' ? 2 : 1;
  }
  if (end >= source.length) return null;
  const text = source.slice(at, end + 1);
  return { text, value: new Function(`return ${text}`)(), end: end + 1 };
}

const skipSpace = (source, at) => {
  while (/\s/.test(source[at] ?? '')) at += 1;
  return at;
};

/**
 * Every `<fn>(…)` call with exactly `tags.length` string literals, rewritten
 * against `folder` (tag → english → text). Returns the text, how many calls
 * were rewritten, and the English of each call left as it was because a
 * language of it is not in the folder.
 */
export function rewriteRows(source, { fn, tags, folder }) {
  const call = new RegExp(`\\b${fn}\\(`, 'g');
  let out = '';
  let from = 0;
  let rewritten = 0;
  const missing = [];
  for (const match of source.matchAll(call)) {
    if (match.index < from) continue;
    const args = [];
    let at = match.index + match[0].length;
    let ok = true;
    for (let index = 0; index < tags.length; index += 1) {
      at = skipSpace(source, at);
      const literal = literalAt(source, at);
      if (literal === null) {
        ok = false;
        break;
      }
      args.push(literal);
      at = skipSpace(source, literal.end);
      if (source[at] === ',') at = skipSpace(source, at + 1);
      else if (index < tags.length - 1) {
        ok = false;
        break;
      }
    }
    if (!ok || source[at] !== ')') continue;
    const english = args[0].value;
    const own = [];
    let known = true;
    for (let index = 1; index < tags.length; index += 1) {
      const word = folder[tags[index]]?.[english];
      if (word === undefined) known = false;
      else if (word !== args[index].value) own.push(`'${tags[index]}': ${args[index].text}`);
    }
    if (!known) {
      missing.push(english);
      continue;
    }
    out += source.slice(from, match.index) + `${fn}(${args[0].text}${own.length > 0 ? `, { ${own.join(', ')} }` : ''})`;
    from = at + 1;
    rewritten += 1;
  }
  return { text: out + source.slice(from), rewritten, missing };
}
