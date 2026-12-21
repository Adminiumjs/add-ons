/**
 * Adminium's languages the GoCardless page is asked for. It has no list of
 * its own in the API reference; these four are ones its page is known to
 * speak. Any other is left out, and the page follows the payer's browser.
 */
const SPOKEN: readonly string[] = ['en', 'de', 'fr', 'da'];

export function pageLanguage(locale: string | null): string | null {
  const language = (locale ?? '').split('-')[0]!.toLowerCase();
  return SPOKEN.includes(language) ? language : null;
}
