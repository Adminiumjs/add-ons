/** What Adminium's own suite for `accounting-provider@1` is run with, against the stand-in. */
import { accountIdOf } from './fake-books.ts';
import { createAccountingProvider } from '../provider.ts';
import { createFakeXero, dateOf, DEMO } from './fake-xero.ts';

const xero = createFakeXero();
const company = DEMO.tenantId;
const books = xero.books(company);

const accountId = (code: string): string => accountIdOf(DEMO, DEMO.accounts.find((one) => one.Code === code)!);

export const options = {
  name: 'Xero, against the stand-in',
  make: () => createAccountingProvider({ http: xero.http, subject: 'somebody', signal: new AbortController().signal }),
  driver: {
    voidOutside: (id: string) => Promise.resolve(books.void(id)),
    // Xero lets nobody delete an approved invoice: it is voided. And it refuses a number a second time, so no `doubleOutside`.
    typeOutside: (input: { number: string; day: string; total: number }) => Promise.resolve(void books.typed(input)),
    closeUntil: (day: string | null) => {
      const mine = xero.organisations.find((one) => one.tenantId === company)!;
      if (day === null) delete mine.PeriodLockDate;
      else mine.PeriodLockDate = dateOf(day);
      return Promise.resolve();
    },
  },
  company,
  match: { sales: accountId('200'), tax: { code: 'OUTPUT2', rateBp: 2000 }, money: accountId('611'), otherMoney: accountId('810') },
  currency: 'GBP',
  openDay: '2026-12-15',
  earlierDay: '2026-11-20',
  run: 'T1',
};
