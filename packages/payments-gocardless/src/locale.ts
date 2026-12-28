/**
 * The languages the GoCardless page speaks, as its API names them. It refuses
 * a page asked for in any other, so another is left out and the page follows
 * the payer's browser.
 */
const SPOKEN: readonly string[] = ['da', 'de', 'en', 'es', 'fr', 'it', 'nl', 'nb', 'pt', 'sl', 'sv', 'cy'];

export function pageLanguage(locale: string | null): string | null {
  const language = (locale ?? '').split(/[-_]/)[0]!.toLowerCase();
  if (language === 'no') return 'nb';
  return SPOKEN.includes(language) ? language : null;
}
