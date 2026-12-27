/**
 * DATEV'S FILE FOR BOOKINGS ("Buchungsstapel"), format version 700, category
 * 21, version 13, as developer.datev.de publishes it: a first line about the
 * whole, a second one with the names of the 125 columns, and a line for each
 * booking. `;` between two fields, text in quotation marks, a comma before the
 * cents, both CR and LF at the end of a line, and the letters of Windows-1252.
 */
export const FORMAT = { version: 700, category: 21, name: 'Buchungsstapel', formatVersion: 13 } as const;

const pairs = (count: number, kind: (n: number) => string, content: (n: number) => string): string[] => Array.from({ length: count }, (_, at) => [kind(at + 1), content(at + 1)]).flat();
/** The names as DATEV writes them, with its own spacing. */
export const COLUMNS: readonly string[] = [
  'Umsatz (ohne Soll/Haben-Kz)', 'Soll/Haben-Kennzeichen', 'WKZ Umsatz', 'Kurs', 'Basis-Umsatz', 'WKZ Basis-Umsatz', 'Konto', 'Gegenkonto (ohne BU-Schlüssel)', 'BU-Schlüssel', 'Belegdatum',
  'Belegfeld 1', 'Belegfeld 2', 'Skonto', 'Buchungstext', 'Postensperre', 'Diverse Adressnummer', 'Geschäftspartnerbank', 'Sachverhalt', 'Zinssperre', 'Beleglink',
  ...pairs(8, (n) => `Beleginfo - Art ${String(n)}`, (n) => `Beleginfo - Inhalt ${String(n)}`),
  'KOST1 - Kostenstelle', 'KOST2 - Kostenstelle', 'Kost-Menge', 'EU-Land u. UStID (Bestimmung)', 'EU-Steuersatz (Bestimmung)', 'Abw. Versteuerungsart', 'Sachverhalt L+L', 'Funktionsergänzung L+L', 'BU 49 Hauptfunktionstyp', 'BU 49 Hauptfunktionsnummer', 'BU 49 Funktionsergänzung',
  ...pairs(20, (n) => `Zusatzinformation - Art ${String(n)}`, (n) => `Zusatzinformation- Inhalt ${String(n)}`),
  'Stück', 'Gewicht', 'Zahlweise', 'Forderungsart', 'Veranlagungsjahr', 'Zugeordnete Fälligkeit', 'Skontotyp', 'Auftragsnummer', 'Buchungstyp', 'USt-Schlüssel (Anzahlungen)', 'EU-Land (Anzahlungen)', 'Sachverhalt L+L (Anzahlungen)', 'EU-Steuersatz (Anzahlungen)', 'Erlöskonto (Anzahlungen)', 'Herkunft-Kz', 'Buchungs GUID', 'KOST-Datum', 'SEPA-Mandatsreferenz', 'Skontosperre', 'Gesellschaftername', 'Beteiligtennummer', 'Identifikationsnummer', 'Zeichnernummer', 'Postensperre bis', 'Bezeichnung SoBil-Sachverhalt', 'Kennzeichen SoBil-Buchung',
  'Festschreibung', 'Leistungsdatum', 'Datum Zuord. Steuerperiode', 'Fälligkeit', 'Generalumkehr (GU)', 'Steuersatz', 'Land', 'Abrechnungsreferenz', 'BVV-Position', 'EU-Land u. UStID (Ursprung)', 'EU-Steuersatz (Ursprung)', 'Abw. Skontokonto',
];
/** The columns that hold text: an empty one is two quotation marks. */
const TEXT = new Set([2, 3, 6, 9, 11, 12, 14, 16, 20, ...Array.from({ length: 18 }, (_, at) => 21 + at), 40, 42, ...Array.from({ length: 40 }, (_, at) => 48 + at), 91, 95, 96, 98, 102, 103, 105, 107, 109, 110, 112, 118, 120, 121, 123]);

const quoted = (text: string): string => `"${text.replaceAll('"', '""')}"`;
/** Cents as DATEV reads them: `1234,56`, always without a sign. */
export function euros(cents: number): string {
  const all = String(Math.abs(cents)).padStart(3, '0');
  return `${all.slice(0, -2)},${all.slice(-2)}`;
}
/** `2027-06-14` as `20270614`. */
export const plainDay = (day: string): string => day.replaceAll('-', '');

/** The moment in Germany, down to the thousandth: `20270702101500000`. */
export function stamp(madeAt: string): string {
  const at = new Date(madeAt);
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(at).map(({ type, value }) => [type, value]));
  return `${parts['year']!}${parts['month']!}${parts['day']!}${parts['hour']!}${parts['minute']!}${parts['second']!}${String(at.getUTCMilliseconds()).padStart(3, '0')}`;
}

export interface Head {
  madeAt: string;
  adviser: string;
  client: string;
  yearStart: string;
  digits: number;
  from: string;
  to: string;
  title: string;
  chart: string;
}
/** The first line. Not locked: the adviser looks at the bookings first and locks them. */
export function headLine(head: Head): string {
  return [
    quoted('EXTF'), FORMAT.version, FORMAT.category, quoted(FORMAT.name), FORMAT.formatVersion, stamp(head.madeAt), '', quoted('AD'), quoted('Adminium'), quoted(''),
    head.adviser, head.client, plainDay(head.yearStart), head.digits, plainDay(head.from), plainDay(head.to), quoted(head.title), quoted(''), 1, 0, 0, quoted('EUR'),
    '', quoted(''), '', '', quoted(head.chart), '', '', quoted(''), quoted(''),
  ].join(';');
}

export interface Booking {
  cents: number;
  /** Which side of `account` the amount stands on. */
  side: 'S' | 'H';
  account: string;
  against: string;
  /** The tax key, or nothing where the account does it. */
  key: string;
  day: string;
  /** The number that is on the paper. */
  number: string;
  /** The day it is due, for an invoice. */
  due: string | null;
  text: string;
}
export function bookingLine(one: Booking): string {
  const filled: Readonly<Record<number, string>> = {
    1: euros(one.cents),
    2: one.side,
    3: 'EUR',
    7: one.account,
    8: one.against,
    9: one.key,
    10: `${one.day.slice(8, 10)}${one.day.slice(5, 7)}`,
    11: one.number,
    12: one.due === null ? '' : `${one.due.slice(8, 10)}${one.due.slice(5, 7)}${one.due.slice(2, 4)}`,
    14: one.text,
    114: '0',
  };
  return COLUMNS.map((_, at) => (TEXT.has(at + 1) ? quoted(filled[at + 1] ?? '') : (filled[at + 1] ?? ''))).join(';');
}

/** What Windows-1252 has where Latin-1 has nothing to show. */
const HIGH = '\u20ac\u0000\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u0000\u017d\u0000\u0000\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u0000\u017e\u0178';
const byteOf = (letter: string): number | null => {
  const at = letter.codePointAt(0)!;
  if ((at >= 0x20 && at < 0x7f) || (at >= 0xa0 && at <= 0xff)) return at;
  const high = at === 0 ? -1 : HIGH.indexOf(letter);
  return high === -1 ? null : 0x80 + high;
};
/** Text a cell can hold: no line break and no other control character, and only letters the file has. */
export const cellText = (text: string, longest: number): string => [...text.normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, ' ')].map((letter) => (byteOf(letter) === null ? '?' : letter)).join('').replace(/ {2,}/g, ' ').trim().slice(0, longest).trimEnd();

/** The whole file. Every line ends with both characters, the last one too. */
export function fileBytes(lines: readonly string[]): Uint8Array {
  const out: number[] = [];
  for (const line of lines) {
    for (const letter of line) {
      const byte = byteOf(letter);
      if (byte === null) throw new Error('a letter the file cannot hold');
      out.push(byte);
    }
    out.push(13, 10);
  }
  return Uint8Array.from(out);
}
