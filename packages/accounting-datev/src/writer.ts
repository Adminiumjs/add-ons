/**
 * THE MONTH AS BOOKINGS. A day of takings goes over one account of its own:
 * what was sold stands against it once for each account, how it was paid
 * stands against it once for each way of paying, and it ends the day empty. An
 * invoice stands with the customers; a payment takes it away there, under the
 * invoice's number.
 *
 * Every amount is the one the books counted, tax and all, to the cent. DATEV
 * works the tax out of it again, so what was charged is only compared here:
 * where the two are further apart than rounding, the document is named and
 * not written.
 */
import { accountProblem, codeOf, START_ACCOUNTS, startAccount, TAX_CODES } from './charts.ts';
import type { DocumentKind, FileAnswer, FileDocument, FileWriter } from './contract.ts';
import { isAgreed, pairOf, readSettings, yearStart, type Datev } from './settings.ts';
import { bookingLine, cellText, COLUMNS, fileBytes, headLine, type Booking } from './table.ts';

/** Three files a month, so that each comes into DATEV as one kind of booking. An invoice stands before the payment that is for it. */
const FILES: DocumentKind[][] = [['takings'], ['invoice', 'credit'], ['payment', 'refund']];
const TITLES: Readonly<Record<DocumentKind, string>> = { takings: 'Tageseinnahmen', invoice: 'Rechnungen', credit: 'Rechnungen', payment: 'Zahlungen', refund: 'Zahlungen' };
/** The two lines above the bookings. */
const ABOVE = 2;
const LARGEST = 999_999_999_999;

const LETTERS: Readonly<Record<string, string>> = { ä: 'ae', ö: 'oe', ü: 'ue', Ä: 'AE', Ö: 'OE', Ü: 'UE', ß: 'ss' };
/**
 * A number as DATEV takes one: letters without dots, digits and `$ & % * + - /`.
 * It is written the same way on an invoice and on its payment, so the two find
 * each other. Nothing that a table program would work out may stand in front.
 */
export const plainNumber = (number: string): string =>
  number
    .normalize('NFC')
    .replace(/[äöüÄÖÜß]/g, (letter) => LETTERS[letter]!)
    .normalize('NFD')
    .replace(/[\p{M}\s]+/gu, '')
    .replace(/[^A-Za-z0-9$&%*+/-]/g, '-')
    .replace(/^[^A-Za-z0-9]+/, '');
export const LONGEST_NUMBER = 36;

/** Rounding ticket by ticket, and no more: 2 cents and 3 of a thousand. A share of another rate in the day is further away. */
const near = (gross: number, tax: number, rateBp: number): boolean => Math.abs(tax - (gross * rateBp) / (10_000 + rateBp)) <= 2 + Math.abs(gross) * 0.003;

/** The tax DATEV takes out of a sum, to the cent, the same for money given back. */
const taxIn = (gross: number, rateBp: number): number => Math.sign(gross) * Math.round((Math.abs(gross) * rateBp) / (10_000 + rateBp));
/** The customer pays this tax, and DATEV wants each one's tax number beside it. The file carries none, so such a line never goes in, whatever its account. */
const isReverseCharge = (line: string | undefined): boolean => line !== undefined && /(?:^|:)reverse-charge(?:\.|$)/.test(line);

/** `apart`: for each line, the cents DATEV's own tax is above what was charged. */
type Written = { ok: true; bookings: Booking[]; apart: number[] } | { ok: false; code: string; ref?: string };
const no = (code: string, ref?: string): Written => ({ ok: false, code, ...(ref === undefined || ref === '' ? {} : { ref: ref.slice(0, 191) }) });

function textOf(one: FileDocument): string {
  const on = one.on === null ? '' : ` zu ${one.on}`;
  switch (one.kind) {
    case 'takings':
      return `Tageseinnahmen ${one.day.slice(8, 10)}.${one.day.slice(5, 7)}.${one.day.slice(0, 4)} ${one.number}`;
    case 'invoice':
      return `Rechnung ${one.number}`;
    case 'credit':
      return `Gutschrift ${one.number}${on}`;
    case 'payment':
      return `Zahlung ${one.number}${on}`;
    case 'refund':
      return `Erstattung ${one.number}${on}`;
  }
}

function bookingsOf(datev: Datev, one: FileDocument): Written {
  if (one.currency !== 'EUR' || one.decimals !== 2) return no('only-euro', one.currency);
  if (datev.firstDay !== null && one.day < datev.firstDay) return no('before-the-business', one.day);
  const paid = one.kind === 'payment' || one.kind === 'refund';
  // An invoice is found again by its number, so a payment carries the invoice's and not its own.
  const wanted = paid && one.on !== null ? one.on : one.number;
  const number = plainNumber(wanted);
  if (number === '') return no('number-empty', wanted);
  if (number.length > LONGEST_NUMBER) return no('number-too-long', wanted);
  const text = cellText(textOf(one), 60);
  const bookings: Booking[] = [];
  const apart: number[] = [];
  /** `cents` on the debit side of `account`; a negative one is the same on the other side. */
  const book = (account: string, against: string, cents: number, key: string, due: string | null = null): void => {
    if (cents !== 0) bookings.push({ cents: Math.abs(cents), side: cents > 0 ? 'S' : 'H', account, against, key, day: one.day, number, due, text });
  };
  for (const line of one.lines) {
    if (isReverseCharge(line.line)) return no('reverse-charge');
    const wrong = accountProblem(datev, line.account, line.taxCode);
    if (wrong !== null) return no(wrong, line.account);
    const gross = line.net + line.tax;
    if (!near(gross, line.tax, codeOf(line.taxCode)?.rateBp ?? 0) || (line.taxCode === null && line.tax !== 0)) return no('tax-does-not-fit', line.account);
    const key = codeOf(line.taxCode)?.key ?? '';
    const more = taxIn(gross, codeOf(line.taxCode)?.rateBp ?? 0) - line.tax;
    apart.push(one.kind === 'credit' ? -more : more);
    if (one.kind === 'takings') book(datev.dayAccount, line.account, gross, key);
    else book(datev.customersAccount, line.account, one.kind === 'credit' ? -gross : gross, key, one.kind === 'invoice' ? one.due : null);
  }
  for (const way of one.money) {
    const wrong = accountProblem(datev, way.account, null);
    if (wrong !== null) return no(wrong, way.account);
    book(way.account, one.kind === 'takings' ? datev.dayAccount : datev.customersAccount, one.kind === 'refund' ? -way.amount : way.amount, '');
  }
  if (bookings.length === 0) return no('nothing-in-it');
  if (bookings.some((booking) => booking.cents > LARGEST)) return no('too-large');
  return { ok: true, bookings, apart };
}

/** Numbers of these documents that are two on paper and would be one in DATEV. */
function sameNumbers(documents: readonly FileDocument[]): ReadonlySet<string> {
  const from = new Map<string, Set<string>>();
  for (const one of documents) {
    for (const number of [one.number, one.on]) if (number !== null) from.set(plainNumber(number), (from.get(plainNumber(number)) ?? new Set()).add(number));
  }
  return new Set([...from.values()].filter((all) => all.size > 1).flatMap((all) => [...all]));
}

export const accountingFile: FileWriter = {
  key: 'accounting-datev',

  about(settings) {
    const { company, datev, problems } = readSettings(settings);
    const id = company === null ? '' : `${company.adviser}/${company.client}`;
    return {
      company: company === null ? null : { id, name: id, currency: 'EUR' },
      problems,
      files: FILES,
      // The format has columns for a customer's name, address and tax number. None of them is needed, so none is asked for.
      customer: [],
      accounts: datev === null ? [] : START_ACCOUNTS.map(({ start, name, use }) => ({ id: startAccount(datev.chart, datev.digits, start), code: startAccount(datev.chart, datev.digits, start), name, use, active: true })),
      taxCodes: TAX_CODES.map(({ id: code, name, rateBp }) => ({ id: code, name, rateBp, active: true })),
    };
  },

  agreed({ settings, matches }) {
    const { datev } = readSettings(settings);
    const pairs = matches.filter((one) => !isReverseCharge(one.line)).map((one) => pairOf(one.account, one.taxCode));
    return { setting: 'agreed_accounts', holds: datev !== null && isAgreed(datev, pairs) };
  },

  build({ settings, from, to, madeAt, part, documents }): FileAnswer {
    const { datev } = readSettings(settings);
    if (datev === null) throw new Error('the settings do not say whose books these are');
    const pairs = documents.flatMap((one) => [...one.lines.map((line) => pairOf(line.account, line.taxCode)), ...one.money.map((way) => way.account)]);
    // One answer for the whole month, so that no document is put aside for something none of them can help.
    if (!isAgreed(datev, pairs)) throw new Error('nobody has said that the adviser looked at these accounts');

    const twice = sameNumbers(documents);
    const lines: string[] = [];
    const placed: FileAnswer['placed'] = [];
    const problems: FileAnswer['problems'] = [];
    const apart: number[] = [];
    for (const one of documents) {
      const same = [one.number, one.on].find((number) => number !== null && twice.has(number));
      const written = same === undefined || same === null ? bookingsOf(datev, one) : no('number-twice', same);
      if (!written.ok) {
        problems.push({ document: one.key, code: written.code, ...(written.ref === undefined ? {} : { ref: written.ref }) });
        continue;
      }
      placed.push({ document: one.key, line: ABOVE + lines.length + 1 });
      lines.push(...written.bookings.map(bookingLine));
      apart.push(...written.apart);
    }
    const kind = TITLES[documents[0]?.kind ?? 'takings'];
    const [year, month] = [from.slice(0, 4), from.slice(5, 7)];
    const start = yearStart(datev, to);
    const head = headLine({ madeAt, adviser: datev.adviser, client: datev.client, yearStart: start, digits: datev.digits, from: from < start ? start : from, to, title: `${kind} ${month}/${year}${part > 1 ? ` Teil ${String(part)}` : ''}`, chart: datev.chart });
    return {
      name: `EXTF_${kind}_${year}-${month}${part > 1 ? `_${String(part)}` : ''}.csv`,
      bytes: fileBytes([head, COLUMNS.join(';'), ...lines]),
      lines: lines.length,
      placed,
      problems,
      // Rounding goes both ways: what it comes to for the whole file, in cents.
      ...(apart.some((one) => one !== 0) ? { notes: [{ code: 'cents-apart', ref: String(apart.reduce((sum, one) => sum + one, 0)) }] } : {}),
    };
  },
};
