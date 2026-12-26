/**
 * WHO ISSUES A CARD OR A VOUCHER, for the foot of its print: the address and
 * the tax number typed in Settings, and the name the mails are signed with.
 * Whoever prints hands them over with the ask; each only when there is one,
 * so with nothing typed the print is as it always was.
 */
import { useRecords } from './host.ts';

const typed = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

export function useFoot(): { values: Readonly<Record<string, string>>; loading: boolean } {
  const settings = useRecords('settings', { pageSize: 1, columns: ['from_name', 'address_lines', 'tax_name', 'tax_number'] });
  const row = settings.rows[0];
  const [issuer, address, taxNumber] = [typed(row?.['from_name']), typed(row?.['address_lines']), typed(row?.['tax_number'])];
  // The word goes with the number, and with nothing else.
  const taxName = taxNumber === '' ? '' : typed(row?.['tax_name']);
  const values = address === '' && taxNumber === '' ? {} : Object.fromEntries(Object.entries({ issuer, address, taxName, taxNumber }).filter(([, value]) => value !== ''));
  return { values, loading: settings.loading };
}
