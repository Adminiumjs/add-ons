/** What the tests hand to the writer. Made up; the two numbers are the ones DATEV's own example has. */
import { agreement, type Datev } from '../settings.ts';
import type { FileDocument, FileInput, FileSettings } from '../contract.ts';

const BASE = { adviser_number: '29098', client_number: '55003', chart: '03', account_digits: 4, year_month: 1, first_day: '', day_account: '1792', customers_account: '10000' };
export const ACCOUNTS = ['8400/auto-19', '8300/auto-7', '8200/key-101', '8290/auto-0', '1718/auto-19', '1796', '1755', '1000', '1360'];
/** Filled in, and every account in `accounts` looked at. */
export const settings = (accounts: readonly string[] = ACCOUNTS, other: Record<string, string | number> = {}): FileSettings => {
  const all: Record<string, string | number> = { ...BASE, ...other };
  const datev = { chart: String(all['chart']) as Datev['chart'], digits: Number(all['account_digits']), dayAccount: String(all['day_account']), customersAccount: String(all['customers_account']) };
  return { ...all, agreed_accounts: agreement(datev, accounts) };
};
let count = 0;
type Line = [account: string, taxCode: string | null, net: number, tax: number];
export function document(kind: FileDocument['kind'], number: string, day: string, { lines = [], money = [], ...rest }: { lines?: Line[]; money?: [string, number][] } & Partial<Pick<FileDocument, 'due' | 'on' | 'currency' | 'total'>>): FileDocument {
  count += 1;
  const paid = kind === 'payment' || kind === 'refund';
  const net = paid ? money.reduce((sum, [, amount]) => sum + amount, 0) : lines.reduce((sum, [, , one]) => sum + one, 0);
  const tax = lines.reduce((sum, [, , , one]) => sum + one, 0);
  return { key: `k${String(count)}`, kind, number, day, due: null, currency: 'EUR', decimals: 2, on: null, customer: null, net, tax, total: net + tax, lines: lines.map(([account, taxCode, n, x]) => ({ text: 'Words of an app', account, taxCode, net: n, tax: x })), money: money.map(([account, amount]) => ({ account, amount })), ...rest };
}
export const june = (documents: readonly FileDocument[], more: Partial<FileInput> = {}): FileInput => ({ settings: settings(), from: '2027-06-01', to: '2027-06-30', madeAt: '2027-07-02T08:15:00.000Z', part: 1, documents, ...more });
