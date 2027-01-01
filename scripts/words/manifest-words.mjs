/**
 * CODEMOD AND SYNC: THE MANIFEST'S OWN LABELS.
 *
 * A manifest names its tables, columns, values, roles and pages in every
 * language inline: `"label": { "en-US": "Status", "de-DE": "Status", … }`.
 * In the folder those labels are the `manifest` part, keyed by their English
 * (a path into the manifest moves when a version inserts a page; the English
 * does not): `manifest/de-DE.json` is `{ "Status": "Status" }`.
 *
 * `read` takes every inline map out of the manifest. `sync` writes the folder
 * back into it, so the manifest an installed Adminium reads today says what
 * the folder says, and a word changed in the folder (by hand or pulled from a
 * server) reaches every place that label is shown.
 *
 * ── ONE ENGLISH, TWO TRANSLATIONS ─────────────────────────────────────────
 *
 * Keyed by English, a label has one translation per language. Manifests have
 * labels that need two: "Name" is a person's (Jméno) in one column and a
 * thing's (Název) in another. The folder cannot say that, so the codemod
 * keeps the word used most (the first met on a tie) in the folder and writes
 * the others to `manifest.split.json` beside the manifest:
 *
 *   { "Name": { "cs-CZ": ["Jméno"] } }
 *
 * A map holding one of those words keeps it when the folder is synced; every
 * other map takes the folder's. The file is the package's own build input:
 * it is not shipped and no server reads it.
 *
 * The points to check (`points`) are whole texts, each said once: they stay in
 * the manifest alone, and the apps do the same.
 *
 * `{ "key": "addon.<key>.…", "fallback": "…" }` labels are message keys, not
 * inline maps: their words are wherever the add-on keeps its messages, and
 * this leaves them alone.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { ENGLISH, jsonText } from './folder.mjs';

export const MANIFEST = 'manifest.json';
export const SPLIT = 'manifest.split.json';

const TAG = /^[a-z]{2,3}(?:-[A-Z][a-z]{3})?(?:-(?:[A-Z]{2}|\d{3}))?$/;

/** Whether a value is an inline label map: language tags to strings, English among them. */
export function isLabelMap(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const entries = Object.entries(value);
  return entries.length > 0 && typeof value[ENGLISH] === 'string' && entries.every(([tag, text]) => TAG.test(tag) && typeof text === 'string');
}

/** The block whose texts are the manifest's own. */
const OWN = 'points';

/** Every inline label map in a manifest, in document order; the points to check are none. */
export function labelMaps(manifest) {
  const out = [];
  const walk = (value) => {
    if (isLabelMap(value)) out.push(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value !== null && typeof value === 'object') Object.values(value).forEach(walk);
  };
  const { [OWN]: _own, ...labelled } = manifest;
  walk(labelled);
  return out;
}

/**
 * The manifest's labels as the folder's `manifest` part, and the words that
 * part cannot hold (`split`). Per English and language the word used most
 * wins; a tie goes to the one met first.
 */
export function readManifest(manifest) {
  const counts = new Map(); // tag → english → Map(text → count), in the order met
  for (const map of labelMaps(manifest)) {
    const english = map[ENGLISH];
    for (const [tag, text] of Object.entries(map)) {
      const byEnglish = counts.get(tag) ?? counts.set(tag, new Map()).get(tag);
      const byText = byEnglish.get(english) ?? byEnglish.set(english, new Map()).get(english);
      byText.set(text, (byText.get(text) ?? 0) + 1);
    }
  }
  const words = {};
  const split = {};
  const tags = [ENGLISH, ...[...counts.keys()].filter((tag) => tag !== ENGLISH)];
  for (const tag of tags) {
    const own = (words[tag] = {});
    for (const [english, byText] of counts.get(tag)) {
      let best = null;
      for (const [text, count] of byText) if (best === null || count > best[1]) best = [text, count];
      own[english] = best[0];
      const others = [...byText.keys()].filter((text) => text !== best[0]);
      if (others.length > 0) ((split[english] ??= {})[tag] = others);
    }
  }
  return { words: { manifest: words }, split };
}

/** The codemod: the package's manifest labels, as `{ manifest: { tag: { english: text } } }`, and the split words. */
export function read(packageDir) {
  return readManifest(JSON.parse(readFileSync(join(packageDir, MANIFEST), 'utf8')));
}

/**
 * Every string token of a JSON text with where it is and the path to it, so
 * a value can be replaced without touching how the rest is laid out.
 */
function stringTokens(text) {
  const out = [];
  let at = 0;
  const space = () => {
    while (/\s/.test(text[at] ?? '')) at += 1;
  };
  const string = () => {
    const start = at;
    at += 1;
    while (text[at] !== '"') at += text[at] === '\\' ? 2 : 1;
    at += 1;
    return { start, end: at, value: JSON.parse(text.slice(start, at)) };
  };
  const value = (path) => {
    space();
    const char = text[at];
    if (char === '{') {
      at += 1;
      space();
      if (text[at] === '}') return void (at += 1);
      for (;;) {
        space();
        const key = string().value;
        space();
        at += 1; // :
        value([...path, key]);
        space();
        if (text[at++] === '}') return;
      }
    }
    if (char === '[') {
      at += 1;
      space();
      if (text[at] === ']') return void (at += 1);
      for (let index = 0; ; index += 1) {
        value([...path, index]);
        space();
        if (text[at++] === ']') return;
      }
    }
    if (char === '"') return void out.push({ ...string(), path });
    while (at < text.length && !/[\s,\]}]/.test(text[at])) at += 1;
  };
  value([]);
  return out;
}

/** What a map's word for one language should be, given the folder's words and the split ones. */
function wanted(map, tag, folder, split) {
  const english = map[ENGLISH];
  const kept = split[english]?.[tag] ?? [];
  if (kept.includes(map[tag])) return map[tag];
  const word = folder[tag]?.[english];
  if (word === undefined) throw new Error(`The folder has no ${tag} word for "${english}", which the manifest has. Add it to translations/manifest/${tag}.json.`);
  return word;
}

/**
 * The manifest text with every inline label map saying what the folder says
 * (`folder` is the `manifest` part: tag → english → text). Only words change:
 * no key is added or taken away and the layout of the file is kept. A
 * language the folder has and a map lacks is not added here: a manifest's
 * languages are its own to declare.
 */
export function syncedManifest(text, folder, split = {}) {
  const manifest = JSON.parse(text);
  const changes = [];
  const mapAt = (path) => path.reduce((value, step) => value[step], manifest);
  for (const token of stringTokens(text)) {
    if (token.path.length === 0 || token.path[0] === OWN) continue;
    const tag = token.path[token.path.length - 1];
    const parent = mapAt(token.path.slice(0, -1));
    if (!isLabelMap(parent) || tag === ENGLISH) continue;
    const next = wanted(parent, tag, folder, split);
    if (next !== token.value) changes.push({ ...token, next });
  }
  let out = text;
  for (const change of changes.reverse()) out = `${out.slice(0, change.start)}${JSON.stringify(change.next)}${out.slice(change.end)}`;
  return out;
}

/** The split words of a package, or none. */
export function readSplit(packageDir) {
  const file = join(packageDir, SPLIT);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
}

/** Writes the split words, or nothing when there are none. */
export function writeSplit(packageDir, split) {
  if (Object.keys(split).length > 0) writeFileSync(join(packageDir, SPLIT), jsonText(split));
}
