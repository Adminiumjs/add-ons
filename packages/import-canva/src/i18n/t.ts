/**
 * The add-on's own translator — the half with NO React in it.
 *
 * It exists because a slot fill renders inside the host's React tree but is not
 * inside the host's i18n provider's module graph — a standalone repo cannot
 * import the host's `useT`. What both halves DO share is the `lang` attribute
 * the host stamps on `<html>`, which is the one switch that also turns RTL on.
 * Reading that is how this add-on and the app it fills can never disagree about
 * which language they are speaking.
 *
 * WHY THE HOOKS ARE NOT HERE. `provides[].server` in the manifest points at a
 * build output that must be loadable outside a browser and outside a React
 * tree, and `source.ts` — the `artwork-source@1` implementation — reaches this
 * module for `label()`. If the hooks lived here, the server output would carry
 * an `import … from "react"` it has no business carrying, and the client/server
 * split the manifest claims would be a claim about file names only. They live
 * in `useT.ts`, which only the `.tsx` files import; `built-output.test.ts`
 * asserts the separation survives bundling.
 *
 * Keys are written short here (`t("import.use")`) and stored long
 * (`addon.import-canva.import.use`), because the long form is what the host
 * looks up but the short form is what this repo's own components read.
 *
 * ── WHEN THE HOST HANDS ITS TRANSLATOR OVER ────────────────────────────────
 *
 * The words come from the host when it has a translator for them
 * (`hostWord` below): Adminium lays the words a person changed in
 * Studio › Translations over these, and has this add-on's words for a
 * language it added that this bundle never shipped. `hostT` and
 * `t` ask it first and fill the placeholders in here, so the digits rule
 * below still decides every number. With no host to ask (a test, the server
 * half, demo mode, a host that hands no translator over) they read this
 * bundle in the language `<html lang>` names, as before. `makeT` reads this
 * bundle alone: a caller that names a language gets that language.
 */

import { importCanvaStrings } from "./strings.ts";

/** Copied from the host's `i18n/locales.ts` — see `@adminium/add-on-host` for why. */
export const LOCALE_TAGS = [
  "en-US",
  "de-DE",
  "fr-FR",
  "cs-CZ",
  "da-DK",
  "zh-CN",
  "zh-TW",
  "ar-EG",
] as const;

export type LocaleTag = (typeof LOCALE_TAGS)[number];
export const DEFAULT_LOCALE: LocaleTag = "en-US";

type Bundle = (typeof importCanvaStrings)["en-US"];

/**
 * Parity, enforced by the compiler on this side too.
 *
 * The host runs the same check when it merges this area into its bundle, but a
 * translation that only breaks in the host's build breaks in someone else's
 * repo — and by then the person who can fix it has moved on.
 */
type Area<EN extends Record<string, string>> = { "en-US": EN } & Record<
  Exclude<LocaleTag, "en-US">,
  Record<keyof EN, string>
>;

export const STRINGS = importCanvaStrings satisfies Area<Bundle>;

/** The key the host keeps this add-on's words under (`addon.<key>`). */
const ADD_ON_KEY = "import-canva";
const PREFIX = "addon.import-canva." as const;

/** `"import.use"` — every key with this add-on's namespace taken off the front. */
export type MessageKey = keyof Bundle extends `${typeof PREFIX}${infer Short}`
  ? Short
  : never;

export type TFunction = (
  key: MessageKey,
  params?: Record<string, string | number>,
) => string;

function isLocaleTag(v: unknown): v is LocaleTag {
  return typeof v === "string" && (LOCALE_TAGS as readonly string[]).includes(v);
}

/**
 * Best-effort match of an html `lang` to a locale this add-on speaks — exact
 * tag, then language-only (`de-AT` → `de-DE`), else English. `zh` is
 * disambiguated by script or region because Simplified and Traditional are
 * separately translated and must never fall through to each other.
 */
export function resolveLocale(tag: string | null): LocaleTag {
  if (isLocaleTag(tag)) return tag;
  if (tag === null || tag === "") return DEFAULT_LOCALE;
  const lower = tag.toLowerCase();
  if (lower.startsWith("zh")) return /hant|tw|hk|mo/.test(lower) ? "zh-TW" : "zh-CN";
  const lang = lower.split("-")[0];
  return LOCALE_TAGS.find((t) => t.split("-")[0] === lang) ?? DEFAULT_LOCALE;
}

export function makeT(locale: LocaleTag): TFunction {
  const bundle: Record<string, string> = STRINGS[locale];
  const fallback: Record<string, string> = STRINGS[DEFAULT_LOCALE];

  const nf = new Intl.NumberFormat(locale);

  return (key, params) => {
    const full = `${PREFIX}${key}`;
    return fill(nf, bundle[full] ?? fallback[full] ?? full, params);
  };
}

/**
 * THE HOST'S TRANSLATOR, WHEN IT HANDS ONE OVER.
 *
 * Adminium puts `registerMessages(addOnKey, bundles)` on the runtime global
 * this add-on already reads React from (`host.app`). It keeps the words under
 * `addon.<key>`, lays the words a person changed over them, and answers with a
 * `t` bound to that namespace. It is asked once per host, with the keys
 * written without the `addon.<key>.` prefix, which the host adds itself.
 *
 * Only the word is asked for. Each `{placeholder}` is handed back as itself,
 * so the host writes the word out unfilled and this file fills it in: the
 * digits rule stays this add-on's. The fallback handed over is this bundle's
 * own word in the reader's language, so a host that has no word for the key
 * says what this add-on always said. That is also what keeps an Adminium
 * before 0.3.99 right: it drops an add-on's words when it rebuilds its own,
 * and answers with the fallback from then on.
 *
 * A host that speaks a language it added and has no word of its own for the
 * key answers with the English, where this bundle has a nearer one: German
 * for `de-CH`. So an answer that is the English, for a reader whose language
 * resolves to one this bundle translates (`own` differs from the English only
 * then), gives way to `own`. A word a person changed for that language
 * differs from the English, and still wins. `null` when no host hands a
 * translator over, and the bundle answers as before.
 *
 * Written here rather than imported from `@adminium/add-on-host`: the apps
 * that vendor this add-on copy this file and a fixed list of the shared
 * package's files, and a new shared module would be one more file in each
 * of their lists.
 */
type HostT = (key: string, fallback: string, args?: Record<string, unknown>) => unknown;
const hosts = new WeakMap<object, HostT | null>();

function hostWord(key: string, own: string, english: string): string | null {
  const prefix = `addon.${ADD_ON_KEY}.`;
  const runtime = (globalThis as Record<string, unknown>)["__ADMINIUM_ADD_ON_RUNTIME__"] as { host?: { app?: { registerMessages?: unknown } } } | undefined;
  const app = runtime?.host?.app;
  if (app === undefined || typeof app.registerMessages !== "function") return null;
  let t = hosts.get(app);
  if (t === undefined) {
    const bare = Object.fromEntries(
      Object.entries(STRINGS).map(([tag, words]) => [
        tag,
        Object.fromEntries(Object.entries(words as Record<string, string>).map(([full, text]) => [full.startsWith(prefix) ? full.slice(prefix.length) : full, text])),
      ]),
    );
    let bound: unknown;
    try {
      bound = (app.registerMessages as (addOnKey: string, bundles: unknown) => unknown)(ADD_ON_KEY, bare);
    } catch {
      bound = null;
    }
    t = typeof bound === "function" ? (bound as HostT) : null;
    hosts.set(app, t);
  }
  if (t === null) return null;
  const names = [...new Set([...own.matchAll(/\{(\w+)\}/g)].map((found) => found[1]!))];
  const echo = names.length === 0 ? undefined : Object.fromEntries(names.map((name) => [name, `{${name}}`]));
  try {
    const said = t(key.startsWith(prefix) ? key.slice(prefix.length) : key, own, echo);
    if (typeof said !== "string" || said === "") return own;
    return said === english && own !== english ? own : said;
  } catch {
    return own;
  }
}

/**
 * The words through the host when it hands its translator over, this
 * bundle's own when it does not; either way filled in here, in `locale`'s
 * numerals.
 */
export function hostT(locale: LocaleTag): TFunction {
  const own = makeT(locale);
  const bundle: Record<string, string> = STRINGS[locale];
  const fallback: Record<string, string> = STRINGS[DEFAULT_LOCALE];
  const nf = new Intl.NumberFormat(locale);
  return (key, params) => {
    const full = `${PREFIX}${key}`;
    const word = hostWord(full, bundle[full] ?? fallback[full] ?? full, fallback[full] ?? full);
    return word === null ? own(key, params) : fill(nf, word, params);
  };
}

/** A word with its `{placeholders}` filled in. */
function fill(nf: Intl.NumberFormat, raw: string, params?: Record<string, string | number>): string {
  if (params === undefined) return raw;
  /*
   * A NUMBER SUBSTITUTED INTO COPY IS FORMATTED, NEVER `String()`d — the one
   * line that decides whether Arabic reads ٣ or 3. Every host fixed this at
   * its own `t` seam and every add-on has a seam of its own, so every add-on
   * had a copy of the bug waiting for the first `t("…", { count })` somebody
   * wrote. A caller that has already formatted its value passes a STRING and
   * is left alone.
   */
  return raw.replace(/\{(\w+)\}/g, (whole: string, name: string) => {
    if (!(name in params)) return whole;
    const value = params[name];
    return typeof value === "number" ? nf.format(value) : String(value);
  });
}

/**
 * The `lang` the host has stamped, or English before it has stamped one.
 *
 * Guarded on `document` rather than assuming a browser: this module is reached
 * by the `artwork-source@1` implementation, which the conformance suite runs
 * under Node and a connected host may one day run on a server.
 */
export function currentTag(): string {
  return typeof document === "undefined"
    ? DEFAULT_LOCALE
    : (document.documentElement.getAttribute("lang") ?? DEFAULT_LOCALE);
}

/** For the non-React half — `ArtworkSource.label()`, which the host calls directly. */
export const t: TFunction = (key, params) =>
  hostT(resolveLocale(currentTag()))(key, params);

/**
 * Subscribe to the host's `lang` attribute. Exported for `useT.ts` only — it is
 * the React-free half of the store the hook there reads.
 */
export function subscribeToLang(onChange: () => void): () => void {
  if (typeof document === "undefined") return () => {};
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["lang"],
  });
  return () => observer.disconnect();
}
