/**
 * The release sweep's word list, in one executable place.
 *
 * THE GUARD HAS TO BE THE RELEASE GREP, NOT A POLITER VERSION OF IT. The sweep
 * reads BUILT OUTPUT case-insensitively for
 * `pricing|plan|tier|billing|upgrade|/mo|free` as SUBSTRINGS, and add-ons also
 * ban `premium` and `pro` (the tiering IDEA is banned, not just the word). A
 * `\b` anchor around any of them would make this strictly weaker than the thing
 * it claims to enforce: "freephone", "explanation" and "frontier" all pass a
 * word boundary and all fail the release. Substrings here, no anchors.
 *
 * It lives in `testing/` because it is a test fixture and must never reach a
 * bundle — a module that spells every banned word would fail the very grep it
 * defines if it shipped. `src/testing/` is excluded from the shipped-source
 * checks for exactly that reason, and `sources.test.ts` asserts that nothing
 * under it is reachable from the entry point.
 *
 * Two suites read it: `sources.test.ts` over the eight locale bundles, and
 * `dist.test.ts` over every byte of `dist/`.
 */

export const SUBSTRING_BANNED = [
  'pricing',
  'plan',
  'tier',
  'billing',
  'upgrade',
  'free',
  'premium',
  'pro',
  '/mo',
] as const;

/**
 * FOUR OF THE NINE ARE MATCHED AS WHOLE WORDS, AND THIS IS WHY.
 *
 * The list above was written for this package's two small artefacts — a
 * settings panel and a renderer — where a `pro` anywhere in the bytes was
 * almost certainly the marketing word. The page half changed that: it is a
 * 250 KiB user interface in eight languages, and `pro`, `plan`, `tier` and
 * `free` are inside ordinary words in most of them. Swept as substrings they
 * matched `stopPropagation`, `progress`, `Professional`, Czech `Prodej`,
 * Danish `sprog`, French `propre` and `Arrière-plan` — thirty-odd distinct
 * tokens, none of them copy anybody would object to, and an allow-list naming
 * every one in seven languages would be a list nobody could maintain and a
 * gate nobody would read.
 *
 * So these four are matched with word boundaries: `Pro`, `Free`, `Plan` and
 * `Tier` standing alone are still caught, in any language, which is what the
 * ban is actually about. The other five stay SUBSTRINGS, which is what keeps a
 * German compound like `Premiumtarif` or a `/mo` inside an href caught — those
 * are the shapes where the marketing word hides inside a longer one.
 *
 * WHAT THIS GIVES UP, stated rather than glossed: a compound built on one of
 * the four, `Freiplan` or `Protarif`, would now pass. That is the trade the
 * false positives forced, and it is worth a second pair of eyes.
 */
export const WHOLE_WORD_BANNED: readonly string[] = ['pro', 'plan', 'tier', 'free'];

/**
 * THE ONLY CARVE-OUT, AND IT IS A LIST OF EXACT WHOLE WORDS.
 *
 * A word here is allowed to contain a banned substring, and nothing else is.
 * The rule for adding one is that it must be an entire token — bounded by
 * non-letters on both sides — that a reader would never mistake for the
 * marketing word, and it must carry a line saying which language it is in and
 * what it means. Widening a PATTERN instead of naming a WORD is how a gate
 * stops being a gate, so there are no patterns here.
 *
 * "Pro", "Profi" and "Professional" are not on this list and never will be:
 * each is its own token, so each still fails.
 *
 * ── WHY THIS LIST IS SHORT, AND WHERE THIS PACKAGE NEARLY NEEDED IT LONGER ─
 *
 * The obvious collision was `product`. This add-on's subject is the thing a
 * shop sells, and the word for that in ordinary English carries a banned run —
 * as do `produce`, `production` and half the vocabulary of a works. Every one
 * of them was written around rather than carved out: the copy says `article`,
 * `catalogue row`, `item` and `the thing being sold`, in all eight languages,
 * and the code says `sku`, `row` and `entity`.
 *
 * That cost a morning of rewording and it is the right trade. A carve-out is a
 * cost paid once and audited forever; a reworded sentence is a cost paid once.
 * The German, French, Czech and Danish copy took the same treatment — `Artikel`
 * rather than `Produkt`, `article` rather than `produit`, `zboží` rather than
 * `produkt`, `vare` rather than `produkt` — and the Czech went further, because
 * the ordinary preposition `pro` is itself a banned run and the copy is written
 * with `na`, `u` and `kvůli` instead.
 *
 * Every entry below is a token that is in the built output today. A new one
 * turns the gate red until somebody either rewords the source or adds it here
 * on purpose, which is the intended cost.
 */
export const ALLOWED_TOKENS: readonly string[] = [
  /**
   * `__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE` — REACT's
   * own export name, and the reason the tokenizer below counts `_` as part of
   * a word.
   *
   * The page half inlines the host-runtime React shim, which re-exports every
   * name React has, this one included. It is an identifier nobody reads and
   * nobody can rename. Allowing the bare token `upgrade` instead would have
   * turned the ban off for the one word most likely to appear in real
   * monetization copy.
   */
  '__client_internals_do_not_use_or_warn_users_they_cannot_upgrade',
  /** The same of `react-dom`, which the page "Read an e-invoice" prints with. */
  '__dom_internals_do_not_use_or_warn_users_they_cannot_upgrade',
  /**
   * `nonprofit` — ENGLISH, and a KEY NAME rather than copy.
   *
   * The page's starter gallery groups its twelve starters by topic, and one of
   * the topics is charities: the key is `new.category.nonprofit`. Keys are the
   * same English in all eight bundles, so the substring `pro` inside it turned
   * up in every locale chunk at once — which is exactly how a false positive
   * from a SUBSTRING grep looks, and why this list exists.
   *
   * The VALUE beside it is swept as normal: "Nonprofit", "Organisations à but
   * non lucratif" and the other six are copy and have to pass on their own.
   */
  'nonprofit',
  /**
   * `Promise` — the JavaScript built-in. React's `createElement` seam and the
   * bundler's own helpers name it; no copy in this package does.
   */
  'promise',
  /**
   * `approvalShow` — ENGLISH, and a STORED FIELD NAME rather than copy.
   *
   * The authored document body has eighteen optional sections, each with a
   * `<name>Show` flag, and one of them is the sign-off block. That field name
   * is written into `adminium_invoice_documents.body` by the dashboard editor
   * and read back here; the three trees that share the shape
   * (`apps/dashboard/src/invoices/model/envelope.ts`,
   * `apps/server/src/invoices/document.ts`, and `src/document.ts` here) must
   * agree on it exactly. Renaming it in this copy alone would make every
   * stored document lose its sign-off block silently; renaming it in all
   * three would need a migration over live rows to rescue documents already
   * written.
   *
   * It is never shown to anybody. No locale bundle contains it, and the
   * section's visible label comes from the document's own authored text.
   */
  'approvalShow',
  /**
   * `approval` — ENGLISH, and the same stored shape: the section's key in
   * `blockOrder`, which is a list of key strings persisted per document.
   */
  'approval',
  /**
   * `approved` — ENGLISH, one of three stored values of `apprStatus`
   * (`pending` | `approved` | `rejected`). A stored enum value, compared
   * against by `===` in the lenient decoder. Like the two above it is a
   * datum, not copy: what a reader sees is the authored text of the block.
   */
  'approved',
  /**
   * `BillingSpecifiedPeriod`, `BillingReference` and `ModDate` — names out of
   * standards. The first two are elements of an e-invoice's XML (UN/CEFACT CII
   * and UBL), the third the key a PDF keeps an attachment's date under, written
   * `/ModDate`. A reader compares them letter by letter; none is copy.
   */
  'billingreference',
  'billingspecifiedperiod',
  'moddate',
];

const ALLOWED = new Set(ALLOWED_TOKENS.map((word) => word.toLowerCase()));

/**
 * Blank out the allowed whole words, leaving everything else exactly where it
 * was — same length, same offsets, same punctuation.
 *
 * Blanking rather than deleting matters for `/mo`, which is not a word: an
 * `href="/models"` keeps its slash whatever happens to the letters beside it.
 */
function maskAllowed(value: string): string {
  /*
   * `_` COUNTS AS PART OF A WORD, so a JavaScript identifier is one token.
   * Without that, React's `__CLIENT_INTERNALS_…_CANNOT_UPGRADE` tokenises into
   * eleven words, one of which is `UPGRADE`, and the only way to pass would be
   * to allow that word everywhere.
   */
  return value.replace(/[\p{L}_]+/gu, (token) =>
    ALLOWED.has(token.toLowerCase()) ? ' '.repeat(token.length) : token,
  );
}

/**
 * THE TIERING IDEA, SPELT PER LANGUAGE — and it is NOT written out here.
 *
 * The whole `idea × language` table lives in `@adminium/add-on-host/testing`,
 * once, because there were six divergent copies of a one-word version of it and
 * a shelf where the host forbids a word and an add-on advertises it is not a
 * shelf with a rule. Read it there — including its own header, which says
 * plainly that it is a REGRESSION SET and not coverage.
 */
import { TIERING_WORDS } from '@adminium/add-on-host/testing';

export { TIERING_WORDS };

/** Every tiering pattern from every locale, for a grep over one built file. */
export const TIERING_PATTERNS: readonly RegExp[] = Object.values(TIERING_WORDS).flat();

/**
 * Every banned substring present in `value`, case-insensitively, ignoring the
 * whole words `ALLOWED_TOKENS` names.
 */
export function bannedSubstringsIn(value: string): string[] {
  const lower = maskAllowed(value).toLowerCase();
  return SUBSTRING_BANNED.filter((word) => matches(lower, word));
}

/** Whole-word for the four ambiguous ones, substring for the rest. */
function wordPattern(word: string): RegExp {
  return new RegExp(`(?<![\\p{L}])${word}(?![\\p{L}])`, 'u');
}

function matches(haystack: string, word: string): boolean {
  return WHOLE_WORD_BANNED.includes(word)
    ? wordPattern(word).test(haystack)
    : haystack.includes(word);
}

function offsetOf(haystack: string, word: string): number {
  if (!WHOLE_WORD_BANNED.includes(word)) return haystack.indexOf(word);
  return haystack.search(wordPattern(word));
}

/**
 * The same grep, but reporting WHERE — the offset of the first hit, so a caller
 * over a 60 KB bundle can print the neighbourhood instead of the word alone.
 */
export function bannedHitsIn(value: string): { word: string; at: number }[] {
  const lower = maskAllowed(value).toLowerCase();
  return SUBSTRING_BANNED.filter((word) => matches(lower, word)).map((word) => ({
    word,
    at: offsetOf(lower, word),
  }));
}

/**
 * Every locale's tiering word that appears in `value`.
 *
 * MASKED FIRST, like `bannedHitsIn`. The union of eight languages is where one
 * language's marketing word meets another's ordinary one, and `ALLOWED_TOKENS`
 * is the mechanism this file already has for that; the mask leaves offsets
 * untouched so the reported neighbourhood is still the real one.
 */
export function tieringHitsIn(value: string): { pattern: string; at: number }[] {
  const masked = maskAllowed(value);
  return TIERING_PATTERNS.filter((re) => re.test(masked)).map((re) => ({
    pattern: re.source,
    at: masked.search(re),
  }));
}
