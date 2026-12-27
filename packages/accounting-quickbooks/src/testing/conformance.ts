/** What Adminium's own suite for `accounting-provider@1` is run with, against the stand-in. */
import { createAccountingProvider } from '../provider.ts';
import { entityOf } from '../wire.ts';
import { BRITISH, createFakeQuickBooks } from './fake-quickbooks.ts';

const quickbooks = createFakeQuickBooks();
const company = BRITISH.realm;
const books = quickbooks.books(company);
const at = (id: string) => { const said = entityOf(id)!; return [said.entity, said.id] as const; };

export const options = {
  name: 'QuickBooks Online, against the stand-in',
  make: () => createAccountingProvider({ http: quickbooks.http, subject: company, signal: new AbortController().signal }),
  driver: {
    voidOutside: (id: string) => Promise.resolve(books.void(...at(id))),
    removeOutside: (id: string) => Promise.resolve(books.remove(...at(id))),
    doubleOutside: (input: { number: string; day: string; total: number }) => Promise.resolve(void books.typed(input)),
    typeOutside: (input: { number: string; day: string; total: number }) => Promise.resolve(void books.typed(input)),
    closeUntil: (day: string | null) => {
      if (day === null) delete books.of.closed;
      else books.of.closed = day;
      return Promise.resolve();
    },
  },
  company,
  match: { sales: '79', tax: { code: '3', rateBp: 2000 }, money: '91', otherMoney: '94' },
  currency: 'GBP',
  openDay: '2026-12-15',
  earlierDay: '2026-11-20',
  run: 'T1',
};
