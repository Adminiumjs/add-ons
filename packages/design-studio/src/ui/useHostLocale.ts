import { useEffect, useMemo, useState } from "react";

import {
  DEFAULT_LOCALE,
  LOCALE_TAGS,
  designStudioStrings,
  fillWord,
  isLocaleTag,
  translator,
  type LocaleTag,
  type T,
} from "../i18n/strings.ts";

/** The key the host keeps this add-on's words under (`addon.<key>`). */
const ADD_ON_KEY = "design-studio";

/**
 * The reader's language, taken from the host's own `<html lang>`.
 *
 * A slot fill is handed a payload and nothing else — no context, no `t`, no
 * locale — so an add-on that wants to speak the customer's language has to read
 * it from somewhere. `<html lang>` is the right somewhere: the host's i18n
 * provider stamps it on every locale change as its single source of truth, it
 * is what screen readers and CSS already believe, and reading it needs no API
 * the host would have to agree to keep.
 *
 * The observer is what makes the language picker work while the editor is open.
 * Without it the add-on would be correct exactly once, at mount, and then
 * quietly wrong for the rest of the session.
 */
export function useHostLocale(): LocaleTag {
  const [locale, setLocale] = useState<LocaleTag>(read);

  useEffect(() => {
    const observer = new MutationObserver(() => setLocale(read()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    return () => observer.disconnect();
  }, []);

  return locale;
}

/**
 * The translate function for this add-on's own words, in the host's language.
 *
 * The words come from the host when it hands its translator over (`hostWord`
 * below): Adminium lays the words a person changed in Studio › Translations
 * over these, and has this add-on's words for a language
 * it added that this bundle never shipped. The placeholders are filled in here
 * either way (`fillWord`), so a number is written in the reader's numerals by
 * this add-on's own seam. With no host to ask (a test, demo mode, a host that
 * hands no translator over) it is this bundle's `translator`, as before.
 */
export function useHostT(): T {
  const locale = useHostLocale();
  return useMemo(() => {
    const own = translator(locale);
    const english = designStudioStrings["en-US"];
    const nf = new Intl.NumberFormat(locale);
    return (key, params) => {
      const word = hostWord(key, designStudioStrings[locale][key] ?? english[key] ?? key, english[key] ?? key);
      return word === null ? own(key, params) : fillWord(nf, word, params);
    };
  }, [locale]);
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
      Object.entries(designStudioStrings).map(([tag, words]) => [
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
 * Resolve the document's `lang` to a locale this bundle has.
 *
 * An exact tag first; then `zh` by script rather than by prefix, because
 * Simplified and Traditional are separately translated and falling one through
 * to the other would silently ship the wrong Chinese; then the language alone
 * (`de` and `de-AT` read German). Anything else reads English.
 */
export function localeFromLang(lang: string | null): LocaleTag {
  if (isLocaleTag(lang)) return lang;
  if (lang === null || lang.length === 0) return DEFAULT_LOCALE;
  const lower = lang.toLowerCase();
  if (lower.startsWith("zh")) return /hant|tw|hk|mo/.test(lower) ? "zh-TW" : "zh-CN";
  const prefix = lower.split("-")[0];
  return LOCALE_TAGS.find((tag) => tag.toLowerCase().split("-")[0] === prefix) ?? DEFAULT_LOCALE;
}

function read(): LocaleTag {
  if (typeof document === "undefined") return DEFAULT_LOCALE;
  return localeFromLang(document.documentElement.getAttribute("lang"));
}
