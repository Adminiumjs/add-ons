/**
 * The release sweep's word list for this add-on: see `payments-paypal`'s copy
 * for what the sweep reads and why these are substrings. It lives in
 * `testing/` because it spells every banned word and must never reach the
 * bundle.
 */
import { TIERING_WORDS } from '@adminium/add-on-host/testing';

export const SUBSTRING_BANNED = ['pricing', 'plan', 'tier', 'billing', 'upgrade', 'free', 'premium', 'pro', '/mo'] as const;

/** Exact whole words, each with its reason. No other word that holds a banned run may ship. */
export const ALLOWED_TOKENS: readonly string[] = [
  /** The contracts' own names, the factories they ask for and the refusal they share. */
  'provider',
  'provides',
  'providererror',
  'providermessage',
  'createpaymentprovider',
  'createsubscriptionprovider',
  'creategocardlessprovider',
  /** A debit whose money is on its way: the status both contracts name. */
  'processing',
  /** GoCardless' own names: a billing request and its flow, and a payer's approval. */
  'billing',
  'approval',
  /** The memberships contract's fields. */
  'productkey',
  'productref',
  'plankey',
  'approveurl',
  /** `https:`, the only protocol a page may have. */
  'protocol',
];

const ALLOWED = new Set(ALLOWED_TOKENS);
const maskAllowed = (value: string): string => value.replace(/\p{L}+/gu, (token) => (ALLOWED.has(token.toLowerCase()) ? ' '.repeat(token.length) : token));

/** Every banned substring in `value`, with where it first is, ignoring the allowed words. */
export function bannedHitsIn(value: string): { word: string; at: number }[] {
  const lower = maskAllowed(value).toLowerCase();
  return SUBSTRING_BANNED.filter((word) => lower.includes(word)).map((word) => ({ word, at: lower.indexOf(word) }));
}

/** Every locale's pattern for a paid grade that `value` matches. */
export function tieringHitsIn(value: string): { pattern: string; at: number }[] {
  const masked = maskAllowed(value);
  return Object.values(TIERING_WORDS)
    .flat()
    .filter((re) => re.test(masked))
    .map((re) => ({ pattern: re.source, at: masked.search(re) }));
}
