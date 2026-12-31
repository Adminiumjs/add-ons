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

/**
 * Greece writes EL before its VAT IDs and GR in its addresses; Northern Ireland writes XI.
 *
 * What follows the two letters, as the EU describes it for each country (its VIES service, "VAT identification number structure").
 */
const VAT_FORMS: Readonly<Record<string, RegExp>> = {
  AT: /^U\d{8}$/,
  BE: /^[01]\d{9}$/,
  BG: /^\d{9,10}$/,
  CY: /^\d{8}[A-Z]$/,
  CZ: /^\d{8,10}$/,
  DE: /^\d{9}$/,
  DK: /^\d{8}$/,
  EE: /^\d{9}$/,
  EL: /^\d{9}$/,
  ES: /^(?:[A-Z]\d{7}[0-9A-Z]|\d{8}[A-Z])$/,
  FI: /^\d{8}$/,
  FR: /^[0-9A-Z]{2}\d{9}$/,
  HR: /^\d{11}$/,
  HU: /^\d{8}$/,
  IE: /^(?:\d[0-9A-Z+*]\d{5}[A-Z]|\d{7}[A-Z]{1,2})$/,
  IT: /^\d{11}$/,
  LT: /^(?:\d{9}|\d{12})$/,
  LU: /^\d{8}$/,
  LV: /^\d{11}$/,
  MT: /^\d{8}$/,
  NL: /^[0-9A-Z+*]{12}$/,
  PL: /^\d{10}$/,
  PT: /^\d{9}$/,
  RO: /^\d{2,10}$/,
  SE: /^\d{12}$/,
  SI: /^\d{8}$/,
  SK: /^\d{10}$/,
  XI: /^(?:\d{9}|\d{12}|(?:GD|HA)\d{3})$/,
};

/** Whether a compact value reads as a VAT ID: a country of the EU, then what that country puts after its two letters. */
export const isVatId = (value: string): boolean => VAT_FORMS[value.slice(0, 2)]?.test(value.slice(2)) ?? false;

/** How such a number begins where a digit or two of it may be missing or mistyped. */
const VAT_BEGINS: Readonly<Record<string, RegExp>> = {
  AT: /^U?\d{6}/,
  BE: /^\d{8}/,
  BG: /^\d{7}/,
  CY: /^\d{6}/,
  CZ: /^\d{6}/,
  DE: /^\d{7}/,
  DK: /^\d{6}/,
  EE: /^\d{7}/,
  EL: /^\d{7}/,
  ES: /^[A-Z]?\d{6}/,
  FI: /^\d{6}/,
  FR: /^[0-9A-Z]{2}\d{7}/,
  HR: /^\d{9}/,
  HU: /^\d{6}/,
  IE: /^\d[0-9A-Z+*]?\d{4}/,
  IT: /^\d{9}/,
  LT: /^\d{7}/,
  LU: /^\d{6}/,
  LV: /^\d{9}/,
  MT: /^\d{6}/,
  NL: /^\d{7}/,
  PL: /^\d{8}/,
  PT: /^\d{7}/,
  RO: /^\d{2}/,
  SE: /^\d{10}/,
  SI: /^\d{6}/,
  SK: /^\d{8}/,
  XI: /^(?:\d{7}|(?:GD|HA)\d)/,
};

/**
 * Whether a compact value was meant as one, right or mistyped. Two letters and a digit are not enough: "HRB 12345" is an
 * entry in a German register and not a number of Croatia's, "SIRET 732 829 320" is France's own and not Slovenia's.
 */
export const meansVatId = (value: string): boolean => isVatId(value) || (VAT_BEGINS[value.slice(0, 2)]?.test(value.slice(2)) ?? false);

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
