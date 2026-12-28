/**
 * WHOLE MINOR UNITS TO QUICKBOOKS' DECIMALS AND BACK. It keeps two decimals of
 * every amount it adds up, whatever the currency, so a currency with three
 * goes only where the third is nought.
 */
const NONE: ReadonlySet<string> = new Set(['BIF', 'CLP', 'DJF', 'GNF', 'ISK', 'JPY', 'KMF', 'KRW', 'PYG', 'RWF', 'UGX', 'UYI', 'VND', 'VUV', 'XAF', 'XOF', 'XPF']);
const THREE: ReadonlySet<string> = new Set(['BHD', 'IQD', 'JOD', 'KWD', 'LYD', 'OMR', 'TND']);
/** The same table as the server's, which counts the minor units: ISO 4217, and not what a browser prints. */
export const decimalsOf = (currency: string): number => (NONE.has(currency) ? 0 : THREE.has(currency) ? 3 : 2);

/** Null: QuickBooks could not hold this amount. */
export function written(minor: number, decimals: number): number | null {
  if (decimals > 2 && minor % 10 ** (decimals - 2) !== 0) return null;
  const sign = minor < 0 ? '-' : '';
  const digits = String(Math.abs(minor)).padStart(decimals + 1, '0');
  return Number(decimals === 0 ? `${sign}${digits}` : `${sign}${digits.slice(0, -decimals)}.${digits.slice(-decimals)}`);
}
/** Null: not an amount, or finer than its currency. */
export function minorOf(value: unknown, decimals: number): number | null {
  const amount = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN;
  const minor = Math.round(amount * 10 ** decimals);
  return Number.isSafeInteger(minor) && Math.abs(amount * 10 ** decimals - minor) < 1e-4 ? (minor === 0 ? 0 : minor) : null;
}
