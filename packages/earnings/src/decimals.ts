/**
 * Exact decimal arithmetic for the lines: decimal text in, decimal text out.
 *
 * Every value is a fraction of big integers, never a float, and the only
 * rounding is the one per written amount — half away from zero, to the
 * currency's own decimals (none for yen, three for the Kuwaiti dinar).
 */

interface Ratio {
  readonly n: bigint;
  readonly d: bigint;
}

const DECIMAL = /^([+-]?)(\d*)(?:\.(\d*))?$/;
const ZERO: Ratio = { n: 0n, d: 1n };

/** Decimal text (or a number) as a fraction; zero when it is not one. */
export function ratio(value: unknown): Ratio {
  const text = typeof value === 'number' ? (Number.isFinite(value) ? String(value) : '') : typeof value === 'string' ? value.trim() : '';
  const match = DECIMAL.exec(text);
  if (match === null) return ZERO;
  const [, sign = '', whole = '', fraction = ''] = match;
  if (whole === '' && fraction === '') return ZERO;
  const n = BigInt(`${whole}${fraction}` === '' ? '0' : `${whole}${fraction}`);
  return { n: sign === '-' ? -n : n, d: 10n ** BigInt(fraction.length) };
}

export const add = (a: Ratio, b: Ratio): Ratio => ({ n: a.n * b.d + b.n * a.d, d: a.d * b.d });
export const sub = (a: Ratio, b: Ratio): Ratio => ({ n: a.n * b.d - b.n * a.d, d: a.d * b.d });
export const mul = (a: Ratio, b: Ratio): Ratio => ({ n: a.n * b.n, d: a.d * b.d });
export const div = (a: Ratio, b: Ratio): Ratio => (b.n === 0n ? ZERO : b.n < 0n ? { n: -a.n * b.d, d: a.d * -b.n } : { n: a.n * b.d, d: a.d * b.n });
export const neg = (a: Ratio): Ratio => ({ n: -a.n, d: a.d });
export const isPositive = (a: Ratio): boolean => a.n > 0n;
export const isZero = (a: Ratio): boolean => a.n === 0n;
/** a < b */
export const less = (a: Ratio, b: Ratio): boolean => a.n * b.d < b.n * a.d;
export const percentOf = (base: Ratio, percent: Ratio): Ratio => div(mul(base, percent), { n: 100n, d: 1n });

/** Half away from zero to `scale` places, as text with exactly `scale` places. */
export function text(value: Ratio, scale: number): string {
  const n = value.d < 0n ? -value.n : value.n;
  const d = value.d < 0n ? -value.d : value.d;
  const negative = n < 0n;
  const num = (negative ? -n : n) * 10n ** BigInt(scale);
  let q = num / d;
  if ((num % d) * 2n >= d) q += 1n;
  const digits = q.toString().padStart(scale + 1, '0');
  const body = scale === 0 ? digits : `${digits.slice(0, -scale)}.${digits.slice(-scale)}`;
  return negative && q !== 0n ? `-${body}` : body;
}

/** The decimals a currency is written in (ISO 4217); two for one this file does not know. */
export function decimalsOf(currency: string | null): number {
  const code = (currency ?? '').toUpperCase();
  if (['BIF', 'CLP', 'DJF', 'GNF', 'ISK', 'JPY', 'KMF', 'KRW', 'PYG', 'RWF', 'UGX', 'UYI', 'VND', 'VUV', 'XAF', 'XOF', 'XPF'].includes(code)) return 0;
  if (['BHD', 'IQD', 'JOD', 'KWD', 'LYD', 'OMR', 'TND'].includes(code)) return 3;
  return 2;
}
