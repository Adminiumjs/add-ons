import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { FileDocument, FileInput } from './contract.ts';
import { document, june, settings } from './testing/practice.ts';
import { accountingFile, plainNumber } from './writer.ts';

const sample = (name: string): Uint8Array => new Uint8Array(readFileSync(join(import.meta.dirname, 'testing', 'samples', name)));
const text = (bytes: Uint8Array): string => new TextDecoder('windows-1252').decode(bytes);
const build = (documents: readonly FileDocument[], more: Partial<FileInput> = {}) => accountingFile.build(june(documents, more));
/** The cells of a booking, the first one under 1 as DATEV counts them. */
const cells = (bytes: Uint8Array, line: number): string[] => ['', ...text(bytes).split('\r\n')[line - 1]!.split(';').map((cell) => cell.replace(/^"|"$/g, ''))];
const sale = (number: string, account: string, code: string | null, net: number, tax: number): FileDocument => document('takings', number, '2027-06-14', { lines: [[account, code, net, tax]], money: [['1000', net + tax]] });
const codeFor = (one: FileDocument, more: Partial<FileInput> = {}): string | undefined => build([one], more).problems[0]?.code;

describe('what the server asks beside the file', () => {
  const MATCHES = [{ line: 'till:sales.1900', account: '8400', taxCode: 'auto-19' }, { line: 'cash', account: '1000', taxCode: null }];
  const holds = (matches: typeof MATCHES, held = settings()): boolean => accountingFile.agreed({ settings: held, matches }).holds;
  it('says whether the adviser looked at every account as it is now', () => {
    expect(accountingFile.agreed({ settings: settings(), matches: MATCHES })).toEqual({ setting: 'agreed_accounts', holds: true });
    expect(holds([...MATCHES, { line: 'tips', account: '4711', taxCode: null }])).toBe(false);
    expect(holds(MATCHES, { ...settings(), agreed_accounts: '' })).toBe(false);
    expect(holds(MATCHES, {})).toBe(false);
  });
  it('leaves out of that a line that never stands in a file', () => {
    expect(holds([...MATCHES, { line: 'invoices:reverse-charge', account: '4711', taxCode: null }])).toBe(true);
  });
  it('refuses a line whose tax the customer pays by its name, whatever its account', () => {
    const bill = document('invoice', 'RE-1', '2027-06-14', { lines: [['8290', 'auto-0', 95000, 0]] });
    expect(codeFor(bill)).toBeUndefined();
    expect(codeFor({ ...bill, lines: bill.lines.map((one) => ({ ...one, line: 'invoices:reverse-charge' })) })).toBe('reverse-charge');
  });
  it('notes the cents DATEV’s tax is above or below what was charged, a credit the other way', () => {
    // 119.00 holds 19.00 of tax; the apps, order by order, came to 18.98.
    const day = sale('K-1', '8400', 'auto-19', 10002, 1898);
    expect(build([day]).notes).toEqual([{ code: 'cents-apart', ref: '2' }]);
    expect(build([sale('K-2', '8400', 'auto-19', 10000, 1900)])).not.toHaveProperty('notes');
    expect(build([document('credit', 'G-1', '2027-06-14', { on: 'RE-1', lines: [['8400', 'auto-19', 10002, 1898]] })]).notes).toEqual([{ code: 'cents-apart', ref: '-2' }]);
    // A day that gave back more than it sold.
    expect(build([sale('K-3', '8400', 'auto-19', -10002, -1898)]).notes).toEqual([{ code: 'cents-apart', ref: '-2' }]);
  });
});

describe('against files written by hand from the published format', () => {
  it('a day: two rates, a gift card sold, tips, a deposit used, two ways of paying', () => {
    const day = document('takings', 'K-2027-06-14', '2027-06-14', {
      lines: [['8400', 'auto-19', 100_000, 19_000], ['8300', 'auto-7', 10_000, 700], ['1796', null, 5000, 0], ['1755', null, 1250, 0], ['1718', 'auto-19', -2000, -380]],
      money: [['1000', 40_020], ['1360', 93_550]],
    });
    const file = build([day]);
    expect(file.problems).toEqual([]);
    expect(text(file.bytes)).toBe(text(sample('EXTF_Tageseinnahmen_2027-06.csv')));
    expect(file.bytes).toEqual(sample('EXTF_Tageseinnahmen_2027-06.csv'));
    expect([file.name, file.lines, file.placed]).toEqual(['EXTF_Tageseinnahmen_2027-06.csv', 7, [{ document: day.key, line: 3 }]]);
  });
  it('an invoice with a tax key and one without, and a credit note', () => {
    const invoice = document('invoice', 'INV 7/ä', '2027-06-03', { due: '2027-06-17', lines: [['8400', 'auto-19', 45_000, 8550], ['8200', 'key-101', 84_034, 15_966]] });
    const credit = document('credit', 'CN-1', '2027-06-30', { on: 'INV 7/ä', lines: [['8400', 'auto-19', 10_000, 1900]] });
    const file = build([invoice, credit]);
    expect(file.problems).toEqual([]);
    expect(text(file.bytes)).toBe(text(sample('EXTF_Rechnungen_2027-06.csv')));
    expect(file.bytes).toEqual(sample('EXTF_Rechnungen_2027-06.csv'));
    expect(file.placed.map((one) => one.line)).toEqual([3, 5]);
  });
  it('a payment and a refund that came after the first file', () => {
    const file = build([document('payment', 'P-9', '2027-06-20', { on: 'INV 7/ä', money: [['1360', 41_650]] }), document('refund', 'R-1', '2027-06-21', { on: 'INV 7/ä', money: [['1000', 5]] })], { part: 2 });
    expect(file.name).toBe('EXTF_Zahlungen_2027-06_2.csv');
    expect(text(file.bytes)).toBe(text(sample(file.name)));
  });
});

describe('the amounts', () => {
  it('leave the account of the day empty, whatever the day was', () => {
    const days = [
      document('takings', 'A', '2027-06-01', { lines: [['8400', 'auto-19', 10_000, 1900]], money: [['1000', 11_900]] }),
      // Taken back: the day is less than nothing.
      document('takings', 'B', '2027-06-02', { lines: [['8400', 'auto-19', -10_000, -1900], ['8300', 'auto-7', 100, 7]], money: [['1000', -11_793]] }),
      document('takings', 'C', '2027-06-03', { lines: [['8290', 'auto-0', 333, 0], ['1796', null, -333, 0]], money: [] }),
    ];
    const file = build(days);
    expect(file.problems).toEqual([]);
    const sums = new Map<string, number>();
    for (let line = 3; line < 3 + file.lines; line += 1) {
      const row = cells(file.bytes, line);
      const cents = Number(row[1]!.replace(',', '')) * (row[2] === 'S' ? 1 : -1);
      sums.set(row[7]!, (sums.get(row[7]!) ?? 0) + cents);
      sums.set(row[8]!, (sums.get(row[8]!) ?? 0) - cents);
    }
    expect(Object.fromEntries(sums)).toEqual({ 1792: 0, 8400: 0, 1000: 107, 8300: -107, 8290: -333, 1796: 333 });
  });
  it('are the ones that were counted, to the cent, though DATEV may make another tax of them', () => {
    // Three hundred times 0.99, each with 0.16 tax: 48.00, where 19 % of the whole is 47.42.
    const file = build([sale('X', '8400', 'auto-19', 24_900, 4800)]);
    expect(file.problems).toEqual([]);
    expect(cells(file.bytes, 3)[1]).toBe('297,00');
  });
  it('are named and not written where the tax is not the one of the account', () => {
    // A tenth of the day at 7 %, booked as if all of it were 19 %.
    expect(codeFor(sale('X', '8400', 'auto-19', 85_110, 14_890))).toBe('tax-does-not-fit');
    expect(codeFor(sale('X', '8400', 'auto-19', 10_000, 700))).toBe('tax-does-not-fit');
    expect(codeFor(sale('X', '8290', 'auto-0', 10_000, 1900))).toBe('tax-does-not-fit');
    expect(codeFor(sale('X', '1796', null, 5000, 950))).toBe('tax-does-not-fit');
  });
  it('are written without a point for the thousands, and are never nothing', () => {
    expect(cells(build([sale('X', '1796', null, 123_456_789, 0)]).bytes, 3)[1]).toBe('1234567,89');
    expect(codeFor(document('takings', 'X', '2027-06-14', {}))).toBe('nothing-in-it');
    expect(codeFor(sale('X', '1796', null, 1_000_000_000_000, 0))).toBe('too-large');
  });
  it('are euros', () => expect(build([document('invoice', 'X', '2027-06-14', { currency: 'CHF', lines: [['8290', 'auto-0', 100, 0]] })]).problems).toMatchObject([{ code: 'only-euro', ref: 'CHF' }]));
});

describe('the accounts', () => {
  const refused = (account: string, code: string | null, chart: '03' | '04' = '03') => {
    const tax = code?.includes('19') === true || code === 'key-101' ? 1900 : code?.includes('7') === true || code === 'key-102' ? 700 : 0;
    return codeFor(sale('X', account, code, 10_000, tax), { settings: settings([code === null ? account : `${account}/${code}`, chart === '03' ? '1000' : '1600'], chart === '03' ? {} : { chart: '04', day_account: '3630' }) });
  };
  it.each([
    ['8400', 'key-101', 'account-key-twice'],
    ['8400', 'auto-7', 'account-other-rate'],
    ['8300', 'auto-19', 'account-other-rate'],
    ['8400', null, 'account-adds-tax'],
    ['8200', 'auto-19', 'account-without-tax'],
    ['8337', 'auto-0', 'account-needs-more'],
    ['8336', 'auto-0', 'account-needs-more'],
    ['8125', 'auto-0', 'account-needs-more'],
    ['8340', 'auto-19', 'account-other'],
    ['3400', 'auto-19', 'account-other'],
    ['1400', null, 'account-collective'],
    ['84000', 'auto-19', 'account-of-a-customer'],
    ['840', 'auto-19', 'account-length'],
    ['8a00', 'auto-19', 'account-not-a-number'],
    ['0000', null, 'account-not-a-number'],
    ['8400', 'auto-16', 'no-such-tax-code'],
  ])('%s with %s is refused: %s', (account, code, why) => expect(refused(account, code)).toBe(why));
  it.each([['8300', 'auto-7'], ['8410', 'auto-19'], ['8200', 'key-102'], ['8290', 'auto-0'], ['8110', 'auto-0'], ['1796', null], ['8411', 'auto-19'], ['8765', 'auto-19']])('%s with %s is taken, or is one nobody knows', (account, code) => {
    // 8765 is a discount in the chart and refused; the others stand.
    expect(refused(account, code)).toBe(account === '8765' ? 'account-other' : undefined);
  });
  it('the other chart has the same ones under other numbers', () => {
    const made = (account: string, code: string | null) => codeFor(document('takings', 'X', '2027-06-14', { lines: [[account, code, 10_000, code === 'auto-19' ? 1900 : 0]], money: [['1600', code === 'auto-19' ? 11_900 : 10_000]] }), { settings: settings([code === null ? account : `${account}/${code}`, '1600'], { chart: '04', day_account: '3630' }) });
    expect([made('4400', 'auto-19'), made('4337', 'auto-0'), made('3272', 'auto-19'), made('4200', 'auto-19'), made('1200', null)]).toEqual([undefined, 'account-needs-more', undefined, 'account-without-tax', 'account-collective']);
  });
  it('are longer where the adviser keeps longer ones, and a customer’s is one longer still', () => {
    const set = settings(['840000/auto-19', '100000'], { account_digits: 6, day_account: '179200', customers_account: '1000000' });
    const file = build([document('takings', 'X', '2027-06-14', { lines: [['840000', 'auto-19', 100, 19]], money: [['100000', 119]] })], { settings: set });
    expect(file.problems).toEqual([]);
    expect([cells(file.bytes, 1)[14], cells(file.bytes, 3)[8]]).toEqual(['6', '840000']);
    expect(build([document('takings', 'X', '2027-06-14', { lines: [['840000', 'auto-7', 100, 7]], money: [['100000', 107]] })], { settings: settings(['840000/auto-7', '100000'], { account_digits: 6, day_account: '179200', customers_account: '1000000' }) }).problems).toMatchObject([{ code: 'account-other-rate' }]);
  });
  it('make no file at all until somebody says the adviser looked at them', () => {
    const day = sale('X', '8400', 'auto-19', 100, 19);
    expect(() => build([day], { settings: settings(['8400/auto-19']) })).toThrow(/looked at/);
    expect(() => build([day], { settings: { ...settings(), customers_account: '10001' } })).toThrow(/looked at/);
    expect(() => build([day], { settings: { ...settings(), agreed_accounts: '' } })).toThrow(/looked at/);
    expect(() => build([day], { settings: {} })).toThrow(/whose books/);
  });
});

describe('the numbers', () => {
  it.each([['INV 7/ä', 'INV7/ae'], ['2027.15', '2027-15'], ['RE_1', 'RE-1'], ['Éclair 3', 'Eclair3'], ['=1+1', '1+1'], ['-5', '5'], ['@SUM(A1)', 'SUM-A1-'], ['A;"B"', 'A--B-'], ['...', '']])('%s is written as %s', (number, written) => expect(plainNumber(number)).toBe(written));
  it('stand as they are on the paper in the text', () => expect(cells(build([sale('Größe_1', '8400', 'auto-19', 100, 19)]).bytes, 3).slice(11, 15)).toEqual(['Groesse-1', '', '', 'Tageseinnahmen 14.06.2027 Größe_1']));
  it('are named where nothing is left of them, where they are too long, and where two would be one', () => {
    expect(codeFor(sale('…', '8400', 'auto-19', 100, 19))).toBe('number-empty');
    expect(codeFor(sale('9'.repeat(37), '8400', 'auto-19', 100, 19))).toBe('number-too-long');
    expect(codeFor(sale('9'.repeat(36), '8400', 'auto-19', 100, 19))).toBeUndefined();
    const [a, b, c] = [sale('A.1', '8400', 'auto-19', 100, 19), sale('A_1', '8400', 'auto-19', 100, 19), sale('A-2', '8400', 'auto-19', 100, 19)];
    const file = build([a, b, c]);
    expect(file.problems.map(({ document: of, code, ref }) => [of, code, ref])).toEqual([[a.key, 'number-twice', 'A.1'], [b.key, 'number-twice', 'A_1']]);
    expect(file.placed).toEqual([{ document: c.key, line: 3 }]);
  });
  it('can neither end a line nor begin a formula', () => {
    const file = build([sale('A\r\n=cmd|1;"x"\t\u2028', '8400', 'auto-19', 100, 19)]);
    const lines = text(file.bytes).split('\r\n');
    expect(lines).toHaveLength(5);
    expect(lines[2]).not.toMatch(/[\n\t]|(^|;)"?[=+@-]/);
    expect(lines[2]).toContain('"Tageseinnahmen 14.06.2027 A =cmd|1;""x"""');
  });
  it('have only letters the file has', () => expect(cells(build([sale('日本 €5', '8400', 'auto-19', 100, 19)]).bytes, 3)[14]).toBe('Tageseinnahmen 14.06.2027 ?? €5'));
});

describe('the first line', () => {
  const head = (more: Record<string, string | number>, input: Partial<FileInput> = {}) => {
    const day = { ...sale('X', '8400', 'auto-19', 100, 19), day: input.from === undefined ? '2027-06-14' : `${input.from.slice(0, 8)}28` };
    return cells(accountingFile.build(june([day], { settings: settings(undefined, more), ...input })).bytes, 1);
  };
  it('says the business year the month is in', () => {
    expect(head({ year_month: 4 })[13]).toBe('20270401');
    expect(head({ year_month: 7 })[13]).toBe('20260701');
    expect(head({ year_month: 6 })[13]).toBe('20270601');
  });
  it('begins with the first day of a business that is new this year, and names what is older', () => {
    const cellsOf = head({ first_day: '2027-06-10' });
    expect([cellsOf[13], cellsOf[15], cellsOf[16]]).toEqual(['20270610', '20270610', '20270630']);
    expect(head({ first_day: '2026-03-10' })[13]).toBe('20270101');
    expect(codeFor(sale('X', '8400', 'auto-19', 100, 19), { settings: settings(undefined, { first_day: '2027-06-20' }) })).toBe('before-the-business');
  });
  it('says the time it was made as a clock in Germany shows it', () => {
    expect(head({}, { madeAt: '2027-07-01T22:30:01.007Z' })[6]).toBe('20270702003001007');
    expect(head({}, { from: '2027-12-01', to: '2027-12-31', madeAt: '2027-12-31T23:30:00.000Z' })[6]).toBe('20280101003000000');
  });
});

describe('what is not in the file', () => {
  it('the words of an app, and anything of a customer', () => {
    const invoice = { ...document('invoice', 'A-1', '2027-06-03', { lines: [['8400', 'auto-19', 100, 19]] }), customer: { name: 'Zoe Zander', email: 'zoe@example.com' } };
    const file = build([invoice]);
    expect(text(file.bytes)).not.toMatch(/Words of an app|Zander|example\.com/);
    expect(accountingFile.about(settings()).customer).toEqual([]);
  });
});
