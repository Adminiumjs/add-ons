/**
 * AMOUNTS, AS GOCARDLESS WRITES THEM: whole numbers of the smallest unit.
 * Both currencies taken here have two decimals. Nothing is rounded: an amount
 * that does not fit is refused.
 */

import { decimalToMinor, minorToDecimal, providerError, type MinorAmount, type ProviderError } from '@adminium/add-on-host/contracts';

import { SCHEMES } from './wire.ts';

const DECIMALS = 2;

export function toMinor(amount: string, currency: string): MinorAmount | ProviderError {
  const code = currency.toUpperCase();
  if (SCHEMES[code] === undefined) return providerError('CURRENCY_UNSUPPORTED', `Bank debits are taken in ${Object.keys(SCHEMES).join(' and ')} here, not in ${currency}.`);
  const minor = decimalToMinor(amount, DECIMALS);
  if (minor === null) return providerError('AMOUNT_UNREPRESENTABLE', `${amount} ${currency} cannot be taken exactly: ${code} has ${String(DECIMALS)} decimal places.`);
  return { minor, currency: code };
}

export function fromMinor(minor: string, currency: string): string | ProviderError {
  if (SCHEMES[currency.toUpperCase()] === undefined) return providerError('CURRENCY_UNSUPPORTED', `Bank debits are not taken in ${currency} here.`);
  return minorToDecimal(minor, DECIMALS) ?? providerError('INVALID_REQUEST', `${minor} is not an amount in the smallest unit.`);
}

/** An amount GoCardless sent (a number, or whole-number text) as minor units, or null. */
export function readMinor(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : Number.NaN;
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

/** …and as a decimal. */
export const decimalOf = (minor: number): string => minorToDecimal(String(minor), DECIMALS) ?? '0';
