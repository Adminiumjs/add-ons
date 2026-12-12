/**
 * A ~70-line message lookup, and the reason it exists rather than a hook from
 * the host.
 *
 * A slot fill is handed a payload and nothing else. It cannot import the host's
 * `useT` — that would be a runtime dependency on the host's module graph, and
 * an add-on imports nothing of its host's but the contract types — so it has to
 * work out the reader's language for itself. The one thing the host guarantees is `<html lang>` and `<html dir>`,
 * stamped by its i18n provider; this module reads that attribute and
 * re-renders when it changes.
 *
 * `useSyncExternalStore` over a `MutationObserver` rather than reading the
 * attribute during render: the host sets `lang` in an effect, so a plain read
 * would be one render behind on every language switch, and the add-on's panel
 * would sit in the old language until something else moved.
 *
 * ── WHEN THE HOST HANDS ITS TRANSLATOR OVER ────────────────────────────────
 *
 * The words come from the host when it has a translator for them
 * (`hostWord` below), under the kit's own key: a host
 * that keeps words a person changed, or words for a language it added, lays
 * them over these. `useT` asks it first and fills the placeholders in here
 * (`{carrier}` among them), so the digits rule below still decides every
 * number. With no host to ask (a test, demo mode, a host that hands no
 * translator over) it reads this bundle in the language `<html lang>` names,
 * as it always has. `translate` reads this bundle alone: a caller that names
 * a language gets that language.
 */

import { useCallback, useSyncExternalStore } from "react";

import { kitBrand } from "../brand.ts";
import { strings, type LocaleTag, type StringKey } from "./strings.ts";

const DEFAULT_LOCALE: LocaleTag = "en-US";
/** The key the host keeps these words under (`addon.<key>`): the kit's own, since a carrier's words share some of its keys. */
const KIT_KEY = "shipping-kit";

function isLocaleTag(value: string | null): value is LocaleTag {
  return value !== null && value in strings;
}

/**
 * Resolve the document's `lang` to a locale we have.
 *
 * `zh` is split by script rather than by prefix, because Simplified and
 * Traditional are separately translated and falling one through to the other
 * would silently ship the wrong Chinese.
 */
export function localeFromLang(lang: string | null): LocaleTag {
  if (isLocaleTag(lang)) return lang;
  if (lang === null || lang.length === 0) return DEFAULT_LOCALE;
  const lower = lang.toLowerCase();
  if (lower.startsWith("zh")) return /hant|tw|hk|mo/.test(lower) ? "zh-TW" : "zh-CN";
  const prefix = lower.split("-")[0];
  const hit = (Object.keys(strings) as LocaleTag[]).find(
    (tag) => tag.toLowerCase().split("-")[0] === prefix,
  );
  return hit ?? DEFAULT_LOCALE;
}

function currentLocale(): LocaleTag {
  if (typeof document === "undefined") return DEFAULT_LOCALE;
  return localeFromLang(document.documentElement.getAttribute("lang"));
}

function subscribe(onChange: () => void): () => void {
  if (typeof MutationObserver === "undefined") return () => {};
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["lang"] });
  return () => observer.disconnect();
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
  const prefix = `addon.${KIT_KEY}.`;
  const runtime = (globalThis as Record<string, unknown>)["__ADMINIUM_ADD_ON_RUNTIME__"] as { host?: { app?: { registerMessages?: unknown } } } | undefined;
  const app = runtime?.host?.app;
  if (app === undefined || typeof app.registerMessages !== "function") return null;
  let t = hosts.get(app);
  if (t === undefined) {
    const bare = Object.fromEntries(
      Object.entries(strings).map(([tag, words]) => [
        tag,
        Object.fromEntries(Object.entries(words as Record<string, string>).map(([full, text]) => [full.startsWith(prefix) ? full.slice(prefix.length) : full, text])),
      ]),
    );
    let bound: unknown;
    try {
      bound = (app.registerMessages as (addOnKey: string, bundles: unknown) => unknown)(KIT_KEY, bare);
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

export type TFunction = (key: StringKey, params?: Record<string, string | number>) => string;

/**
 * Pure lookup with `{placeholder}` substitution — no plurals, by design.
 *
 * A NUMBER SUBSTITUTED INTO COPY IS FORMATTED, NEVER `String()`d, and this one
 * line is what decides whether Arabic reads ٠٫٦ or 0.6. Every `t("…", { kg })`
 * and `{ quantity }` in this add-on used to drop a Latin numeral into the
 * middle of a right-to-left sentence, beside host strings on the same screen
 * rendering ٦ and ٤٠ — the settings panel said "0.6 kg" between two Arabic
 * lines, and the parcel hints did the same. The host fixed the identical defect
 * at its own `t` seam; an add-on has its own seam and therefore its own copy of
 * the bug.
 *
 * Fixing it HERE rather than at each call site fixes the call sites nobody has
 * written yet. A caller that has already formatted its value passes a STRING
 * and is left alone, which is what keeps money and dates — both of which have
 * their own formatters below — coming out right.
 */
export function translate(
  locale: LocaleTag,
  key: StringKey,
  params?: Record<string, string | number>,
): string {
  return fill(locale, strings[locale][key] ?? strings[DEFAULT_LOCALE][key] ?? key, params);
}

/** A word with its `{placeholders}` filled in, `{carrier}` among them, each number in the reader's numerals. */
function fill(locale: LocaleTag, raw: string, params?: Record<string, string | number>): string {
  // The company is a parameter of every string, so no call site has to remember to pass it.
  const filled: Record<string, string | number> = { carrier: kitBrand().name, ...params };
  const nf = new Intl.NumberFormat(locale);
  return raw.replace(/\{(\w+)\}/g, (whole, name: string) => {
    if (!(name in filled)) return whole;
    const value = filled[name]!;
    return typeof value === "number" ? nf.format(value) : String(value);
  });
}

export function useLocale(): LocaleTag {
  return useSyncExternalStore(subscribe, currentLocale, () => DEFAULT_LOCALE);
}

export function useT(): TFunction {
  const locale = useLocale();
  return useCallback(
    (key, params) => {
      const word = hostWord(key, strings[locale][key] ?? strings[DEFAULT_LOCALE][key] ?? key, strings[DEFAULT_LOCALE][key] ?? key);
      return word === null ? translate(locale, key, params) : fill(locale, word, params);
    },
    [locale],
  );
}

/**
 * A CLOCK FACE IN THE READER'S NUMERALS — pure, so the label table can use it.
 *
 * `String(hour).padStart(2, "0")` is what the dispatch dialog did, and it is
 * the same defect the `t` seam above had, one layer down: the padding produced
 * a LATIN zero, so an Arabic shop read "الجمعة، ٧ أغسطس 10:20" — an Arabic date
 * and a Latin time, in one chip. `minimumIntegerDigits` pads with whatever zero
 * the locale writes.
 */
export function timeOfDay(locale: LocaleTag, hour: number, minute: number): string {
  const two = (value: number) =>
    new Intl.NumberFormat(locale, {
      minimumIntegerDigits: 2,
      useGrouping: false,
    }).format(value);
  return `${two(hour)}:${two(minute)}`;
}

/**
 * A CLOCK FACE THAT ARRIVED AS A WIRE STRING, formatted like any other.
 *
 * `timeOfDay` above has always been right and has always been available; the
 * three places that drew a time did not use it. A tracking event carries an ISO
 * datetime and the panels rendered `event.at.slice(11, 16)` — the substring — so
 * the collection window read `14:00–17:00` and every scan on the tracking list
 * read `08:05`, in Latin digits, beside dates the very same component had just
 * formatted into Arabic. `timeOfDay` was destructured on the same line in two of
 * the three files.
 *
 * That is the shape of every digit defect in this wave: a formatter that exists,
 * beside a value that goes round it. So the wire string is what this takes —
 * `"2026-08-05T14:32:00"` or `"14:00"`, whatever a caller is holding — and there
 * is no shorter path to a rendered time than calling it.
 */
export function clockFromWire(locale: LocaleTag, wire: string): string {
  const at = /(\d{1,2}):(\d{2})/.exec(wire);
  if (at === null) return wire;
  return timeOfDay(locale, Number(at[1]), Number(at[2]));
}

/**
 * A NUMBER A PERSON TYPED, IN WHATEVER DIGITS THEIR KEYBOARD MAKES.
 *
 * The parcel's weight and dimensions are editable fields, and the moment their
 * DISPLAY is localised — which it must be, or an Arabic shop reads a Latin
 * weight beside Arabic prices — `Number.parseFloat` stops understanding what
 * comes back out of them. So reading is localised too: the Arabic-Indic and
 * extended-Arabic digit blocks are folded onto 0–9, the Arabic decimal
 * separator onto a point, and anything else is left for `parseFloat` to reject
 * exactly as it did before.
 */
export function parseNumber(text: string): number {
  const folded = text.replace(/[٠-٩۰-۹]/g, (d) => {
    const code = d.codePointAt(0)!;
    return String(code - (code >= 0x06f0 ? 0x06f0 : 0x0660));
  });
  return Number.parseFloat(folded.replace(/٫/g, ".").replace(/[٬،\s]/g, ""));
}

/**
 * Money, numbers, times and dates in the reader's own numerals and calendar.
 *
 * Currency is a property of the money, never of the reader's language: a rate
 * quoted in USD stays USD however the number is written out.
 */
export function useFormat(): {
  money: (major: number, currency: string) => string;
  number: (value: number, opts?: Intl.NumberFormatOptions) => string;
  timeOfDay: (hour: number, minute: number) => string;
  clock: (wire: string) => string;
  day: (iso: string, opts?: Intl.DateTimeFormatOptions) => string;
  /** A short list in the reader's own separators: "2 × Mug, 1 × Coasters". */
  list: (parts: readonly string[]) => string;
} {
  const locale = useLocale();
  return {
    list: (parts) => new Intl.ListFormat(locale, { type: "unit", style: "short" }).format(parts),
    number: (value, opts) => new Intl.NumberFormat(locale, opts).format(value),
    timeOfDay: (hour, minute) => timeOfDay(locale, hour, minute),
    clock: (wire) => clockFromWire(locale, wire),
    money: (major, currency) =>
      new Intl.NumberFormat(locale, {
        style: "currency",
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(major),
    day: (iso, opts) => {
      const [y, m, d] = iso.split("-").map((n) => Number.parseInt(n, 10));
      // UTC midnight, then formatted in UTC: a delivery date must not slide a
      // day because the shop's laptop is west of Greenwich.
      const at = new Date(Date.UTC(y!, m! - 1, d!));
      return new Intl.DateTimeFormat(locale, {
        timeZone: "UTC",
        ...(opts ?? { weekday: "short", day: "numeric", month: "short" }),
      }).format(at);
    },
  };
}
