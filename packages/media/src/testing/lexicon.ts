/**
 * The release sweep's word list, in one executable place, for this add-on.
 *
 * The sweep reads what ships (every byte of `dist/`, and `manifest.json`)
 * case-insensitively for
 * `pricing|plan|tier|billing|upgrade|free|premium|pro|/mo`: no add-on may
 * imply a paid grade of itself.
 *
 * FOUR OF THE NINE ARE MATCHED AS WHOLE WORDS, as in the other add-ons whose
 * page inlines the host's React shim (`lead-finder`, `live-chat`): the shim
 * re-exports every name React has, and the page's own code says `Promise`.
 * Each of the four standing alone is still caught, in any language (the Czech
 * `pro` above all); the other five stay substrings.
 *
 * It lives in `testing/` because it spells every banned word and must never
 * reach the bundle.
 */
import { TIERING_WORDS } from '@adminium/add-on-host/testing';

export const SUBSTRING_BANNED = ['pricing', 'plan', 'tier', 'billing', 'upgrade', 'free', 'premium', 'pro', '/mo'] as const;

/** The four matched as whole words (see the header). */
export const WHOLE_WORD_BANNED: readonly string[] = ['pro', 'plan', 'tier', 'free'];

/**
 * THE ONLY CARVE-OUT: exact whole words, each with its reason. "Pro",
 * "Premium" and the like are not here and never will be.
 */
export const ALLOWED_TOKENS: readonly string[] = [
  /**
   * React's own export name. The page inlines the host's React shim, which
   * re-exports every name React has, this one included: an identifier nobody
   * reads and nobody can rename.
   */
  '__client_internals_do_not_use_or_warn_users_they_cannot_upgrade',
  /**
   * React's `Profiler` component, re-exported by the same shim. The German
   * tiering pattern `\bprofi` reads it as "Profi"; it is no grade of anything.
   */
  'Profiler',
];

const ALLOWED = new Set(ALLOWED_TOKENS.map((word) => word.toLowerCase()));

/** The allowed whole words blanked out, every other character where it was. */
function maskAllowed(value: string): string {
  return value.replace(/[\p{L}_]+/gu, (token) => (ALLOWED.has(token.toLowerCase()) ? ' '.repeat(token.length) : token));
}

function wordPattern(word: string): RegExp {
  return new RegExp(`(?<![\\p{L}])${word}(?![\\p{L}])`, 'u');
}

function offsetOf(haystack: string, word: string): number {
  return WHOLE_WORD_BANNED.includes(word) ? haystack.search(wordPattern(word)) : haystack.indexOf(word);
}

/** Every banned word in `value`, with where it first is. */
export function bannedHitsIn(value: string): { word: string; at: number }[] {
  const lower = maskAllowed(value).toLowerCase();
  return SUBSTRING_BANNED.filter((word) => offsetOf(lower, word) >= 0).map((word) => ({ word, at: offsetOf(lower, word) }));
}

/** Every locale's tiering pattern (the table in `@adminium/add-on-host/testing`) that `value` matches. */
export function tieringHitsIn(value: string): { pattern: string; at: number }[] {
  const masked = maskAllowed(value);
  return Object.values(TIERING_WORDS)
    .flat()
    .filter((re) => re.test(masked))
    .map((re) => ({ pattern: re.source, at: masked.search(re) }));
}
