import { describe, expect, it } from 'vitest';

import { readSettings, yearStart } from './settings.ts';
import { settings } from './testing/practice.ts';
import { accountingFile } from './writer.ts';

const wrong = (other: Record<string, string | number>): string[] => readSettings({ ...settings(), ...other }).problems.map((one) => `${one.setting}: ${one.code}`);

describe('what the adviser told', () => {
  it('is whole, and says whose books they are', () => {
    expect(accountingFile.about(settings())).toMatchObject({ company: { id: '29098/55003', name: '29098/55003', currency: 'EUR' }, problems: [] });
  });
  it('is asked for one by one where nothing is filled in', () => {
    const { company, problems } = accountingFile.about({});
    expect(company).toBeNull();
    expect(problems.map((one) => one.setting)).toEqual(['adviser_number', 'client_number', 'chart', 'account_digits', 'year_month', 'day_account', 'customers_account']);
  });
  it.each<[Record<string, string | number>, string[]]>([
    [{ adviser_number: '1000' }, ['adviser_number: out-of-range']],
    [{ adviser_number: '29 098' }, ['adviser_number: not-a-number']],
    [{ client_number: '100000' }, ['client_number: out-of-range']],
    [{ client_number: 0 }, ['client_number: out-of-range']],
    [{ chart: '07' }, ['chart: out-of-range']],
    [{ account_digits: 9 }, ['account_digits: out-of-range']],
    [{ year_month: 13 }, ['year_month: out-of-range']],
    [{ first_day: '2027-02-30' }, ['first_day: not-a-day']],
    [{ day_account: '17920' }, ['day_account: length']],
    [{ day_account: '8400' }, ['day_account: not-here']],
    [{ day_account: '1400' }, ['day_account: not-here']],
    [{ customers_account: '1000' }, ['customers_account: length']],
    [{ customers_account: '70000' }, ['customers_account: not-a-customer']],
    [{ customers_account: '1000x' }, ['customers_account: not-a-number']],
    [{ account_digits: 5 }, ['day_account: length', 'customers_account: length']],
  ])('%j is named', (other, names) => expect(wrong(other)).toEqual(names));
  it('takes a number however it was kept', () => expect(readSettings({ ...settings(), adviser_number: 29098, account_digits: '4' }).datev).toMatchObject({ adviser: '29098', digits: 4 }));
  it('knows the year of every day', () => {
    const april = { yearMonth: 4, firstDay: null };
    expect([yearStart(april, '2027-03-31'), yearStart(april, '2027-04-01'), yearStart({ yearMonth: 1, firstDay: '2027-05-05' }, '2027-05-05'), yearStart({ yearMonth: 1, firstDay: '2027-05-05' }, '2028-01-01')]).toEqual(['2026-04-01', '2027-04-01', '2027-05-05', '2028-01-01']);
  });
});
