/**
 * WHAT WOULD BE WRITTEN, SHOWN BEFORE ANYTHING IS. Every line of the list ends
 * as one of three things: ready, ready but worth a look, or left out with its
 * reason. Nothing is dropped without a word.
 */
import { amountOf, countryOf, dayOf, decimalOf, doorOf, codeTown, hasNumber, isBroken, isEither, isPostBox, mailOf, oneLine, orderOf, phoneOf, pointIn, pointOf, postcodeOf, spanOf, thingsOf, tidy, windowOf, type DayOrder, type Door, type Span, type Thing } from './clean.ts';
import { MANY, OF_ADDRESSES, type Field, type Mapping } from './columns.ts';
import type { Line } from './table.ts';

export type Kind = 'orders' | 'addresses';

/** Worth a look, though it can be brought in. */
export type LookCode =
  | 'letters'
  | 'cut'
  | 'mailOdd'
  | 'phoneLost'
  | 'phoneOdd'
  | 'phoneZero'
  | 'postcodeZero'
  | 'postcodeOdd'
  | 'countryOdd'
  | 'noNumber'
  | 'postBox'
  | 'dayOdd'
  | 'dayPast'
  | 'dayFar'
  | 'timeOdd'
  | 'timeNoDay'
  | 'amountOdd'
  | 'amountUnsure'
  | 'quantityOdd'
  | 'pointOdd'
  | 'noName'
  | 'before';
/** Why a line stays out. */
export type OutCode = 'noStreet' | 'noTown' | 'sum' | 'twice' | 'here' | 'other' | 'otherHere' | 'refused';
export interface Mark {
  code: LookCode;
  /** What stood there, as it was written. */
  text?: string;
  field?: Field;
}
export interface Out {
  code: OutCode;
  /** The line it is the same as, or stands against. */
  line?: number;
  text?: string;
}

export interface Row extends Door {
  /** Lines of the file that became this one, the first one first. */
  lines: number[];
  /** What names it in Adminium: an address in short. */
  key: string;
  name: string;
  phone: string;
  email: string;
  language: string;
  reference: string;
  /** The list gave no reference of its own: `reference` only tells its lines apart here, and never becomes the stop's number, which is read by whoever may not read the name. */
  unnamed: boolean;
  note: string;
  day: string | null;
  from: string | null;
  to: string | null;
  parcels: number | null;
  amount: string | null;
  currency: string | null;
  point: { lat: number; lng: number } | null;
  things: Thing[];
  marks: Mark[];
  out: Out | null;
}

export interface Asked {
  kind: Kind;
  mapping: Mapping;
  /** Today where the shop is. */
  today: string;
  windowMinutes: number;
  /** The depot's country, for addresses that name none. */
  country: string;
  dayOrder?: DayOrder;
}

/** How long a column of a stop may be. */
const ROOM = { name: 120, phone: 40, email: 254, line1: 200, line2: 200, postcode: 20, town: 120, reference: 80, note: 500, item: 200, unit: 40 } as const;
const NOTE_OF_ADDRESS = 300;
const FAR = 400;

/** An address in short, as Adminium writes it: capitals, without spaces and dashes. */
export const shortOf = (door: Pick<Door, 'postcode' | 'line1' | 'town'>): string =>
  (door.line1 === '' || (door.postcode === '' && door.town === '') ? [] : [door.postcode === '' ? door.town : door.postcode, door.line1])
    .filter((one) => one !== '')
    .join(' ')
    .toUpperCase()
    .replace(/[\s-]+/g, '')
    .slice(0, 160);

/** The same door written another way: "Hauptstr. 5" and "Hauptstraße 5" are one within a list. */
const alike = (door: Door): string =>
  `${door.postcode}|${door.line1}|${door.postcode === '' ? door.town : ''}`
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/str(?:asse|\.)?(?=\P{L}|$)/gu, 'str')
    .replace(/[\s.,-]+/g, '');

const SUMS = /^(?:total|totals|sum|subtotal|summe|gesamt|gesamtsumme|zwischensumme|somme|sous-total|i alt|celkem|suma|totaal|合计|合計|总计|總計|المجموع|الإجمالي)(?=\P{L}|$)/iu;

export interface Order {
  /** The columns' own order of day and month, or null where the list does not say and it matters. */
  order: DayOrder | null;
  guess: DayOrder;
}
/** Which way round the list writes its days. */
export function daysOf(lines: readonly Line[], mapping: Mapping, country: string): Order {
  const column = mapping.indexOf('day');
  const guess: DayOrder = country === 'US' ? 'mdy' : 'dmy';
  if (column < 0) return { order: guess, guess };
  const cells = lines.map((line) => tidy(line.cells[column] ?? ''));
  return { order: orderOf(cells) ?? (isEither(cells) ? null : guess), guess };
}

export function rowsOf(lines: readonly Line[], asked: Asked): Row[] {
  const { mapping, kind, today, windowMinutes } = asked;
  const at = (field: Field): number => mapping.indexOf(field);
  const amountColumn = at('amount');
  const decimal = amountColumn < 0 ? null : decimalOf(lines.map((line) => tidy(line.cells[amountColumn] ?? '')));
  const days = daysOf(lines, mapping, asked.country);
  const order = asked.dayOrder ?? days.order ?? days.guess;
  const latest = new Date(Date.parse(today) + FAR * 86_400_000).toISOString().slice(0, 10);

  const read = (line: Line): Row => {
    const marks: Mark[] = [];
    const mark = (code: LookCode, text?: string, field?: Field): void => void marks.push({ code, ...(text === undefined ? {} : { text }), ...(field === undefined ? {} : { field }) });
    const cell = (field: Field): string => {
      if (kind === 'addresses' && !OF_ADDRESSES.has(field)) return '';
      const said = mapping.flatMap((one, column) => (one === field ? [tidy(line.cells[column] ?? '')] : [])).filter((one) => one !== '');
      return MANY.has(field) ? [...new Set(said)].join(field === 'line2' ? ', ' : '\n') : (said[0] ?? '');
    };
    const fit = (text: string, most: number, field: Field): string => {
      if ([...text].length <= most) return text;
      mark('cut', text, field);
      return [...text].slice(0, most - 1).join('').trimEnd() + '…';
    };

    // Where.
    let door: Door = { line1: oneLine(cell('line1')), line2: oneLine(cell('line2')), postcode: cell('postcode'), town: oneLine(cell('town')), country: '' };
    let nameInAddress = '';
    const house = cell('houseNo').replace(/\.0+$/, '');
    if (house !== '' && door.line1 !== '' && !door.line1.endsWith(` ${house}`)) door.line1 = `${door.line1} ${house}`;
    const both = cell('postcodeTown');
    if (both !== '') {
      const found = codeTown(oneLine(both));
      door = { ...door, ...(found === null ? { town: door.town || oneLine(both) } : { postcode: door.postcode || found.postcode, town: door.town || found.town, country: found.country }) };
    }
    const whole = cell('whole');
    if (whole !== '' && (door.line1 === '' || (door.postcode === '' && door.town === ''))) {
      const found = doorOf(whole);
      if (found === null) door.line1 = door.line1 || oneLine(whole);
      else {
        nameInAddress = found.name;
        door = { line1: door.line1 || found.line1, line2: door.line2 || found.line2, postcode: door.postcode || found.postcode, town: door.town || found.town, country: found.country };
      }
    } else if (door.postcode === '' && door.town === '' && /[,\n]/.test(cell('line1'))) {
      const found = doorOf(cell('line1'));
      if (found !== null) door = { ...found, line2: door.line2 || found.line2 };
    }
    const said = cell('country');
    if (said !== '') {
      const code = countryOf(said);
      if (code === null) mark('countryOdd', said);
      else door.country = code;
    }
    if (door.postcode !== '') {
      const code = postcodeOf(door.postcode, door.country || asked.country);
      door.postcode = code.value;
      if (door.country === '' && code.country !== null) door.country = code.country;
      if (code.mark !== null) mark(code.mark, code.value);
    }
    if (door.country === '') door.country = asked.country;
    // A postcode in front of the town as well as in its own column.
    if (door.postcode !== '' && door.town.startsWith(door.postcode)) door.town = door.town.slice(door.postcode.length).trim();
    door = { ...door, line1: fit(door.line1, ROOM.line1, 'line1'), line2: fit(door.line2, ROOM.line2, 'line2'), postcode: fit(door.postcode, ROOM.postcode, 'postcode'), town: fit(door.town, ROOM.town, 'town') };
    if (door.line1 !== '') {
      if (isPostBox(door.line1)) mark('postBox', door.line1);
      else if (!hasNumber(door.line1) && !hasNumber(door.line2)) mark('noNumber', door.line1);
    }

    // Who.
    const person = oneLine([cell('firstName'), cell('lastName')].filter((one) => one !== '').join(' ')) || oneLine(cell('name')) || nameInAddress;
    const company = oneLine(cell('company'));
    const name = fit(person === '' || person === company ? company : company === '' ? person : `${company}, ${person}`, ROOM.name, 'name');
    let phone = '';
    if (cell('phone') !== '') {
      const found = phoneOf(oneLine(cell('phone')), door.country);
      phone = fit(found.value, ROOM.phone, 'phone');
      if (found.mark !== null) mark(found.mark, cell('phone'));
    }
    let email = '';
    if (cell('email') !== '') {
      email = mailOf(cell('email')) ?? '';
      if (email === '') mark('mailOdd', cell('email'));
    }
    const language = /^[a-z]{2}(?:[-_][a-z]{2})?$/i.test(cell('language')) ? cell('language').replace('_', '-') : '';

    // When. What cannot be read as a time is still said to the driver.
    const more: string[] = [];
    let day: string | null = null;
    let span: Span | null = null;
    if (cell('day') !== '') {
      const text = oneLine(cell('day'));
      const found = dayOf(text, order, today);
      if (found.day === null) mark('dayOdd', text);
      else if (found.day < today) mark('dayPast', text);
      else if (found.day > latest) mark('dayFar', text);
      else day = found.day;
      if (found.time !== '' && found.time !== '00:00' && !/^0?0:00/.test(found.time)) span = spanOf(found.time.replace(/^(\d+[:.]\d+)[:.]\d+$/, '$1'));
    }
    const times = oneLine(cell('time'));
    const [from, to] = [oneLine(cell('from')), oneLine(cell('to'))];
    if (times !== '') {
      span = spanOf(times) ?? span;
      if (spanOf(times) === null) {
        mark('timeOdd', times);
        more.push(times);
      }
    } else if (from !== '' || to !== '') {
      const one = (text: string): Span | null => (text === '' ? null : spanOf(text.replace(/^.*[ T](?=\d{1,2}:\d{2})/, '')));
      const end = one(to);
      const sides: Span = { from: one(from)?.from ?? null, to: end?.to ?? end?.from ?? null };
      if (sides.from === null && sides.to === null) {
        mark('timeOdd', [from, to].filter((text) => text !== '').join(' – '));
        more.push([from, to].filter((text) => text !== '').join(' – '));
      } else span = sides;
    }
    const wide = span === null ? null : windowOf(span, windowMinutes);
    if (span !== null && wide === null) {
      const text = [span.from, span.to].filter((one) => one !== null).join('–');
      mark('timeOdd', text);
      more.push(text);
    } else if (wide !== null && day === null) {
      // A time without its day is no window: the driver reads it.
      mark('timeNoDay', `${wide.from}–${wide.to}`);
      more.push(`${span!.from ?? ''}–${span!.to ?? ''}`);
    }

    // What.
    let amount: string | null = null;
    let currency: string | null = null;
    if (cell('amount') !== '') {
      const text = oneLine(cell('amount'));
      const found = amountOf(text, decimal);
      if (found === null || found.value.startsWith('-') || found.value.length > 14) {
        // "Paid" is an answer too.
        if (found !== null || !/^(?:paid|bezahlt|payé|betalt|zaplaceno|nein|no|non|nej|ne)$/i.test(text)) mark('amountOdd', text);
      } else if (Number(found.value) > 0) {
        amount = found.value;
        currency = /^[A-Za-z]{3}$/.test(cell('currency')) ? cell('currency').toUpperCase() : (amountOf(`1 ${cell('currency')}`, null)?.currency ?? found.currency);
        if (found.unsure) mark('amountUnsure', text);
      }
    }
    let parcels: number | null = null;
    if (cell('parcels') !== '') {
      const count = Number(/^\d{1,4}(?=\D|$)/.exec(cell('parcels'))?.[0] ?? Number.NaN);
      if (Number.isInteger(count)) parcels = count;
      else mark('quantityOdd', cell('parcels'));
    }
    let things = cell('item') === '' ? [] : thingsOf(cell('item'));
    const count = cell('quantity');
    if (count !== '') {
      const found = amountOf(count, null);
      const unit = cell('unit') || (/^[\d.,]+ ?(\p{L}{1,12})\.?$/u.exec(count)?.[1] ?? '');
      if (found === null || Number(found.value) <= 0 || Number(found.value) > 999_999) {
        if (found === null || Number(found.value) !== 0) mark('quantityOdd', count);
      } else if (things.length === 1) things = [{ ...things[0]!, quantity: found.value, unit: /^x$/i.test(unit) ? '' : unit }];
      else if (things.length === 0 && parcels === null && Number.isInteger(Number(found.value))) parcels = Number(found.value);
    }
    things = things.map((one) => ({ name: fit(one.name, ROOM.item, 'item'), quantity: one.quantity, unit: one.unit.slice(0, ROOM.unit) }));

    const lat = cell('lat');
    const point = lat !== '' || cell('lng') !== '' ? pointOf(lat, cell('lng')) : cell('point') !== '' ? pointIn(cell('point')) : null;
    if (point === null && (lat !== '' || cell('lng') !== '' || cell('point') !== '')) mark('pointOdd', [lat, cell('lng'), cell('point')].filter((one) => one !== '').join(', '));

    const own = fit(oneLine(cell('reference')), ROOM.reference, 'reference');
    const note = fit([cell('note'), ...more].filter((one) => one !== '').join('\n'), kind === 'addresses' ? NOTE_OF_ADDRESS : ROOM.note, 'note');
    if (kind === 'orders' && name === '' && door.line1 !== '') mark('noName');
    if ([name, note, own, door.line1, door.line2, door.town, ...things.map((one) => one.name)].some(isBroken)) mark('letters', [name, door.line1, door.town, note].find(isBroken) ?? '');

    let out: Out | null = null;
    if (door.line1 === '') {
      const first = tidy(line.cells.find((one) => one.trim() !== '') ?? '');
      out = SUMS.test(first) ? { code: 'sum', text: first } : { code: 'noStreet' };
    } else if (door.postcode === '' && door.town === '') out = { code: 'noTown', text: door.line1 };
    return {
      ...door,
      lines: [line.no],
      key: shortOf(door),
      name,
      phone,
      email,
      language,
      reference: own || name.slice(0, ROOM.reference) || door.line1.slice(0, ROOM.reference),
      unnamed: own === '',
      note,
      day,
      from: day === null || wide === null ? null : wide.from,
      to: day === null || wide === null ? null : wide.to,
      parcels,
      amount,
      currency,
      point,
      things,
      marks,
      out,
    };
  };

  return kind === 'orders' ? ordersOf(lines, read, at('reference') >= 0) : addressesOf(lines, read);
}

const sameLine = (a: Line, b: Line): boolean => a.cells.map(tidy).join('\t').replace(/\t+$/, '') === b.cells.map(tidy).join('\t').replace(/\t+$/, '');

/** Lines of one order are one stop with several things. A line that says the same again is left out. */
function ordersOf(lines: readonly Line[], read: (line: Line) => Row, named: boolean): Row[] {
  const out: Row[] = [];
  const byName = new Map<string, Row[]>();
  const lineAt = new Map(lines.map((line) => [line.no, line] as const));
  let last: Row | null = null;
  for (const line of lines) {
    const row = read(line);
    const group = row.unnamed ? `${row.name.toLowerCase()}|${alike(row)}|${row.day ?? ''}` : row.reference.toLowerCase();
    // Lists out of a shop write the address only on an order's first line.
    const follows = row.out?.code === 'noStreet' && row.things.length > 0 && last !== null && (named ? !row.unnamed && last.reference.toLowerCase() === group : false);
    const others = follows ? [last!] : row.out === null ? (byName.get(group) ?? []) : [];
    const same = follows ? last! : others.find((one) => alike(one) === alike(row) && (one.day === row.day || row.day === null));
    if (same !== undefined) {
      const again = same.lines.find((no) => sameLine(lineAt.get(no)!, line));
      const news = row.things.length > 0 || row.parcels !== same.parcels;
      if (again !== undefined || !news) out.push({ ...row, out: { code: 'twice', line: again ?? same.lines[0]! } });
      else {
        same.lines.push(line.no);
        same.things.push(...row.things);
        same.marks.push(...row.marks.filter((one) => !same.marks.some((had) => had.code === one.code && had.text === one.text)));
        if (row.things.length === 0 && row.parcels !== null) same.parcels = (same.parcels ?? 0) + row.parcels;
        if (row.note !== '' && !same.note.includes(row.note)) same.note = [same.note, row.note].filter((one) => one !== '').join('\n').slice(0, ROOM.note);
        if (row.amount !== null && same.amount === null) [same.amount, same.currency] = [row.amount, row.currency];
      }
      continue;
    }
    if (row.out === null && !row.unnamed && others.length > 0 && !others.some((one) => alike(one) === alike(row))) row.out = { code: 'other', line: others[0]!.lines[0]!, text: row.reference };
    if (row.out === null) {
      byName.set(group, [...others, row]);
      last = row;
    }
    out.push(row);
  }
  return out;
}

function addressesOf(lines: readonly Line[], read: (line: Line) => Row): Row[] {
  const seen = new Map<string, Row>();
  return lines.map((line) => {
    const row = read(line);
    if (row.out !== null) return row;
    const same = seen.get(alike(row));
    if (same === undefined) seen.set(alike(row), row);
    else {
      // What only the later line knows is kept.
      if (same.note === '' && row.note !== '') same.note = row.note;
      if (same.point === null) same.point = row.point;
      row.out = { code: 'twice', line: same.lines[0]! };
    }
    return row;
  });
}

/* ── against what is there already ───────────────────────────────────── */

export interface Known {
  id: string;
  reference: string;
  name: string;
  key: string;
  day: string | null;
  ended: boolean;
  /** How many things stand under it. */
  things: number;
}
export type Doing = 'new' | 'things' | 'here';
/** What becomes of a line that may be here already: the same number at the same door is the same order, whatever day somebody moved it to. */
export function against(row: Row, known: readonly Known[]): { doing: Doing; as?: Known; out?: Out; before?: true } {
  const same = (text: string): boolean => text.trim().toLowerCase() === row.reference.trim().toLowerCase();
  // Without a number the name at the door says that it is the same one.
  const named = known.filter((one) => same(row.unnamed && one.name !== '' ? one.name.slice(0, ROOM.reference) : one.reference));
  const here = named.filter((one) => one.key === row.key);
  const found = here.find((one) => one.day === row.day) ?? here.find((one) => !one.ended) ?? here.find((one) => row.day === null || one.day === null || one.day > row.day);
  if (found !== undefined) return found.things === 0 && row.things.length > 0 && !found.ended ? { doing: 'things', as: found } : { doing: 'here', as: found, out: { code: 'here' } };
  if (here.length > 0) return { doing: 'new', before: true };
  // A number the list gave itself, standing at another door: two orders with one name are mixed up on the phone.
  const other = row.unnamed ? undefined : named.find((one) => !one.ended);
  return other === undefined ? { doing: 'new' } : { doing: 'here', as: other, out: { code: 'otherHere', text: row.reference } };
}

/** One line of a list, whoever brings it and however often: its number, its door and its day. Kept unique by the database. */
export const importKey = (row: Pick<Row, 'reference' | 'key' | 'day'>): string => [row.reference.trim().toLowerCase(), row.key, row.day ?? ''].join('|');

export interface Counted {
  ready: Row[];
  look: Row[];
  out: Row[];
}
export const counted = (rows: readonly Row[]): Counted => ({
  ready: rows.filter((row) => row.out === null && row.marks.length === 0),
  look: rows.filter((row) => row.out === null && row.marks.length > 0),
  out: rows.filter((row) => row.out !== null),
});

/** Marks that say something could not be worked out: the stop keeps its sign in the office. */
const STILL_OPEN: ReadonlySet<LookCode> = new Set(['letters', 'postcodeOdd', 'countryOdd', 'postBox', 'dayOdd', 'dayPast', 'dayFar', 'amountOdd', 'amountUnsure', 'quantityOdd']);
export const needsLook = (row: Row): boolean => row.marks.some((one) => STILL_OPEN.has(one.code));

/** The lines left out as a list of its own, to be put right and brought again. A cell that would be read as a formula is written as text. */
export function leftOut(heading: Line | null, lines: readonly Line[], rows: readonly Row[], why: (row: Row) => string, title: string): string {
  const by = new Map(rows.filter((row) => row.out !== null).flatMap((row) => row.lines.map((no) => [no, row] as const)));
  const width = Math.max(heading?.cells.length ?? 0, ...lines.map((line) => line.cells.length));
  const cell = (text: string): string => {
    const safe = /^[=@]|^[+-](?![\d ()/.-]*$)|^[\t\r]/.test(text) ? `'${text}` : text;
    return /[";\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const write = (cells: readonly string[], last: string): string => [...Array.from({ length: width }, (_, at) => cells[at] ?? ''), last].map(cell).join(';');
  return `\ufeff${[...(heading === null ? [] : [write(heading.cells, title)]), ...lines.filter((line) => by.has(line.no)).map((line) => write(line.cells, why(by.get(line.no)!)))].join('\r\n')}\r\n`;
}
