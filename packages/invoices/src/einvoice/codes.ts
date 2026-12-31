/**
 * What a country code, a VAT ID and an IBAN look like. Form only: nothing is
 * asked of anybody, so a number that reads right may still be nobody's.
 */

/** The countries of the EU, by the two letters an address uses. */
const EU: ReadonlySet<string> = new Set([
  'AT', 'BE', 'BG', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'HU', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK',
]);

export const isEu = (country: string): boolean => EU.has(country);

export const isCountry = (value: string): boolean => /^[A-Z]{2}$/.test(value);

/** A VAT ID without the spaces, points and dashes people write in one. */
export const compactVatId = (value: string): string => value.replace(/[\s.\-/]+/g, '').toUpperCase();

/** Greece writes EL before its VAT IDs and GR in its addresses; Northern Ireland writes XI. */
const VAT_PREFIXES: ReadonlySet<string> = new Set([...[...EU].map((code) => (code === 'GR' ? 'EL' : code)), 'XI']);

/** Whether a compact value reads as a VAT ID: a country of the EU, then two to twelve letters and digits, one digit at least. */
export function isVatId(value: string): boolean {
  if (value.startsWith('DE')) return /^DE\d{9}$/.test(value);
  return VAT_PREFIXES.has(value.slice(0, 2)) && /^[A-Z]{2}[0-9A-Z+*]{2,12}$/.test(value) && /\d/.test(value);
}

/** Whether the two digits after the country fit the rest (ISO 13616, modulo 97). */
function fits(value: string): boolean {
  let rest = 0;
  for (const character of value.slice(4) + value.slice(0, 4)) {
    const digits = /\d/.test(character) ? character : String(character.charCodeAt(0) - 55);
    for (const digit of digits) rest = (rest * 10 + Number(digit)) % 97;
  }
  return rest === 1;
}

/** Whether a compact value is an IBAN: its form, and its two check digits. */
export function isIban(value: string): boolean {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(value)) return false;
  if (value.startsWith('DE') && value.length !== 22) return false;
  return fits(value);
}

/** Whether a compact value is the number a business takes direct debits with. Its three letters after the check digits are its own and count for nothing. */
export const isCreditorId = (value: string): boolean => /^[A-Z]{2}\d{2}[A-Z0-9]{4,31}$/.test(value) && fits(value.slice(0, 4) + value.slice(7));

/** Whether a text names an account of its own: something written the way an IBAN is. */
export const namesAnIban = (text: string): boolean => /(?:^|[^A-Za-z0-9])[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,}/.test(text);
