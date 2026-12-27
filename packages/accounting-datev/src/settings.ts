/**
 * WHAT THE TAX ADVISER TOLD, read from the add-on's settings and never
 * believed as it stands: a number that is missing or cannot be one is named by
 * its setting, and until none is named there is no file.
 */
import type { FileSettings } from './contract.ts';
import { accountProblem, type Chart } from './charts.ts';

export interface Datev {
  adviser: string;
  client: string;
  digits: number;
  chart: Chart;
  /** The month the business year begins in, 1 to 12. */
  yearMonth: number;
  /** The first day of a business that began in the middle of a year. */
  firstDay: string | null;
  /** What was sold and how it was paid meet here, and it is empty again after every day. */
  dayAccount: string;
  /** The one account all customers share: a customer's account, so one digit longer. */
  customersAccount: string;
  /** What the adviser looked at, as `agreement` writes it. */
  agreed: string;
}
export type SettingProblem = 'missing' | 'not-a-number' | 'out-of-range' | 'length' | 'not-a-customer' | 'not-a-day' | 'not-here';

const said = (settings: FileSettings, key: string): string => {
  const value = settings[key];
  return typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '';
};
export const isDay = (text: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const at = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(text);
};

export function readSettings(settings: FileSettings): { company: { adviser: string; client: string } | null; datev: Datev | null; problems: { setting: string; code: SettingProblem }[] } {
  const problems: { setting: string; code: SettingProblem }[] = [];
  const wrong = (setting: string, code: SettingProblem): null => {
    problems.push({ setting, code });
    return null;
  };
  /** A whole number, written without leading zeros. */
  const number = (setting: string, from: number, to: number): number | null => {
    const text = said(settings, setting);
    if (text === '') return wrong(setting, 'missing');
    if (!/^\d{1,9}$/.test(text)) return wrong(setting, 'not-a-number');
    return Number(text) >= from && Number(text) <= to ? Number(text) : wrong(setting, 'out-of-range');
  };
  const adviser = number('adviser_number', 1001, 9_999_999);
  const client = number('client_number', 1, 99_999);
  const chartSaid = said(settings, 'chart');
  const chart: Chart | null = chartSaid === '03' || chartSaid === '04' ? chartSaid : wrong('chart', chartSaid === '' ? 'missing' : 'out-of-range');
  const digits = number('account_digits', 4, 8);
  const yearMonth = number('year_month', 1, 12);
  const firstSaid = said(settings, 'first_day');
  const firstDay = firstSaid === '' || isDay(firstSaid) ? firstSaid : wrong('first_day', 'not-a-day');

  const account = (setting: string, of: 'day' | 'customers'): string | null => {
    const text = said(settings, setting);
    if (text === '') return wrong(setting, 'missing');
    if (!/^\d+$/.test(text) || /^0+$/.test(text)) return wrong(setting, 'not-a-number');
    if (digits === null || chart === null) return text;
    if (text.length !== (of === 'day' ? digits : digits + 1)) return wrong(setting, 'length');
    // Customers have 1 to 6 in front, suppliers 7 to 9.
    if (of === 'customers') return /^[1-6]/.test(text) ? text : wrong(setting, 'not-a-customer');
    return accountProblem({ chart, digits }, text, null) === null ? text : wrong(setting, 'not-here');
  };
  const dayAccount = account('day_account', 'day');
  const customersAccount = account('customers_account', 'customers');

  const company = adviser === null || client === null ? null : { adviser: String(adviser), client: String(client) };
  const datev = company === null || digits === null || chart === null || yearMonth === null || firstDay === null || dayAccount === null || customersAccount === null || problems.length > 0
    ? null
    : { ...company, digits, chart, yearMonth, firstDay: firstDay === '' ? null : firstDay, dayAccount, customersAccount, agreed: said(settings, 'agreed_accounts') };
  return { company, datev, problems };
}

/** The first day of the business year a day is in. */
export function yearStart({ yearMonth, firstDay }: Pick<Datev, 'yearMonth' | 'firstDay'>, day: string): string {
  const [year, month] = [Number(day.slice(0, 4)), Number(day.slice(5, 7))];
  const start = `${String(month >= yearMonth ? year : year - 1)}-${String(yearMonth).padStart(2, '0')}-01`;
  return firstDay !== null && start < firstDay && firstDay <= day ? firstDay : start;
}

/** An account a line goes to, and its tax code: `8400/auto-19`, `1000`. */
export const pairOf = (account: string, taxCode: string | null): string => (taxCode === null ? account : `${account}/${taxCode}`);
/**
 * The accounts a person says their adviser has looked at, in one line. It
 * holds the chart and the two shared accounts as well, so a change of any of
 * them is one nobody has looked at yet.
 */
export function agreement(datev: Pick<Datev, 'chart' | 'digits' | 'dayAccount' | 'customersAccount'>, pairs: Iterable<string>): string {
  return [`SKR${datev.chart}:${String(datev.digits)}`, `T${datev.dayAccount}`, `K${datev.customersAccount}`, ...[...new Set(pairs)].sort()].join(' ');
}
/** Whether every one of these was looked at. */
export function isAgreed(datev: Pick<Datev, 'chart' | 'digits' | 'dayAccount' | 'customersAccount' | 'agreed'>, pairs: Iterable<string>): boolean {
  const seen = new Set(datev.agreed.split(' '));
  return agreement(datev, pairs).split(' ').every((one) => seen.has(one));
}
