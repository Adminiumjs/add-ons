/**
 * THE PAY FILE: from the rows a page has read to the lines of a file, and
 * what differs from the files before it. Pure: the page asks, this writes.
 *
 * Only approved hours are in it. A line says what was sent the last time
 * where that was something else, so a second file for the same days tells
 * what is new, what changed and what is gone. Hours that changed after they
 * were approved and are not approved again stay as they were sent: a file
 * never takes back a day only because somebody still has to look at it.
 */
import { addDays, dayAt } from '../shared/time.ts';

export interface PaySheet {
  id: string;
  memberId: string;
  personId: string;
  placeId: string;
  from: string;
  to: string;
  minutes: number;
  state: 'open' | 'approved' | 'changed';
}
export interface PayStay {
  id: string;
  memberId: string;
  personId: string;
  sheetId: string;
  day: string;
  inAt: number;
  outAt: number;
  pause: number;
  minutes: number;
  version: number;
}
/** A line of a file that was made. */
export interface SentLine {
  fileId: string;
  memberId: string;
  stayId: string;
  version: number;
  day: string;
  inAt: number;
  outAt: number;
  pause: number;
  minutes: number;
}
export interface MadeFile {
  id: string;
  from: string;
  to: string;
  /** Null for all places. */
  placeId: string | null;
  people: number;
  minutes: number;
  madeAt: number;
  by: string | null;
  /** What the file column holds; empty for one whose making was cut short. */
  file: string;
}

export type ChangeKind = '' | 'new' | 'changed' | 'removed';
export interface FileLine {
  stayId: string;
  memberId: string;
  personId: string;
  placeId: string;
  version: number;
  day: string;
  inAt: number;
  outAt: number;
  pause: number;
  minutes: number;
  change: ChangeKind;
  /** The minutes that were sent before; null where nothing was. */
  before: number | null;
}
export interface Waiting {
  personId: string;
  memberId: string;
  placeId: string;
  from: string;
  to: string;
  /** What was sent of these days, and what they come to now. */
  sent: number | null;
  now: number;
}
export interface PayPlan {
  lines: readonly FileLine[];
  people: number;
  minutes: number;
  /** Days that are over, or today, with hours nobody has approved. */
  open: readonly { from: string; to: string }[];
  leftOut: number;
  /** How many people these open days belong to; none where the reader is not told of them. */
  openPeople: number;
  /** For whoever is not told of open weeks: the days without any approved hours, by place. */
  bare: readonly { placeId: string; days: readonly { from: string; to: string }[] }[];
  /** Approved once, changed since, and not approved again. */
  waiting: readonly Waiting[];
  /** An approved week whose stays do not add up to it: then no file is made. */
  broken: boolean;
  /** Changed, new or gone since the last file for these days; nothing on a first file. */
  changes: readonly FileLine[];
  /** The file this one takes the place of, and one that has some of these days and stays. */
  replaces: MadeFile | null;
  /** The one file the changes are measured against; null for none, or several. */
  against: MadeFile | null;
  overlaps: MadeFile | null;
}

export interface PayInput {
  from: string;
  to: string;
  placeId: string | null;
  today: string;
  /** Sheets that touch these days. */
  sheets: readonly PaySheet[];
  /** Every stay that counts on the approved and changed ones. */
  stays: readonly PayStay[];
  /** Lines of all files, with a day in these days. */
  sent: readonly SentLine[];
  files: readonly MadeFile[];
  /** Whether this reader is told of open weeks. Payroll is not: then a day without an approved week is all that can be said. */
  seesOpen: boolean;
  places: readonly string[];
}

/** Newest first. */
export const finished = (files: readonly MadeFile[]): readonly MadeFile[] => files.filter((file) => file.file !== '').sort((a, b) => Number(b.id) - Number(a.id));
const covers = (a: Pick<MadeFile, 'from' | 'to' | 'placeId'>, b: Pick<MadeFile, 'from' | 'to' | 'placeId'>): boolean => a.from <= b.from && a.to >= b.to && (a.placeId === null || a.placeId === b.placeId);
/** Whether a newer file has every day and place of this one. */
export const isReplaced = (file: MadeFile, files: readonly MadeFile[]): MadeFile | null => finished(files).find((one) => Number(one.id) > Number(file.id) && covers(one, file)) ?? null;

/** Days next to each other, as stretches. */
export function stretches(days: readonly string[]): readonly { from: string; to: string }[] {
  const out: { from: string; to: string }[] = [];
  for (const day of [...new Set(days)].sort()) {
    const last = out.at(-1);
    if (last !== undefined && addDays(last.to, 1) === day) last.to = day;
    else out.push({ from: day, to: day });
  }
  return out;
}
const daysBetween = (from: string, to: string): string[] => {
  const out: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) out.push(day);
  return out;
};

export function payPlan({ from, to, placeId, today, sheets, stays, sent, files, seesOpen, places }: PayInput): PayPlan {
  const within = (day: string): boolean => day >= from && day <= to;
  const here = sheets.filter((sheet) => (placeId === null || sheet.placeId === placeId) && sheet.from <= to && sheet.to >= from);
  const done = finished(files);
  // What was last sent of a stay for days within these ones; a file whose making was cut short was never sent.
  const last = new Map<string, SentLine>();
  for (const line of sent) {
    if (!within(line.day) || !done.some((file) => file.id === line.fileId)) continue;
    const had = last.get(line.stayId);
    if (had === undefined || Number(line.fileId) > Number(had.fileId)) last.set(line.stayId, line);
  }
  const sheetOn = (memberId: string, day: string): PaySheet | undefined => here.find((sheet) => sheet.memberId === memberId && sheet.from <= day && sheet.to >= day);

  const lines: FileLine[] = [];
  for (const sheet of here) {
    if (sheet.state !== 'approved') continue;
    for (const stay of stays) {
      if (stay.sheetId !== sheet.id || !within(stay.day)) continue;
      const before = last.get(stay.id);
      const same = before !== undefined && before.minutes === stay.minutes && before.day === stay.day && before.inAt === stay.inAt && before.outAt === stay.outAt && before.pause === stay.pause;
      const line = { stayId: stay.id, memberId: stay.memberId, personId: sheet.personId, placeId: sheet.placeId, version: stay.version, day: stay.day, inAt: stay.inAt, outAt: stay.outAt, pause: stay.pause, minutes: stay.minutes };
      // A line of no hours says that the stay was taken out: one that is there again is new.
      lines.push(before === undefined || before.minutes === 0 ? { ...line, change: 'new', before: null } : { ...line, change: same ? '' : 'changed', before: same ? null : before.minutes });
    }
  }
  const counted = new Set(lines.map((line) => line.stayId));
  for (const line of last.values()) {
    if (counted.has(line.stayId) || line.minutes === 0) continue;
    const sheet = sheetOn(line.memberId, line.day);
    if (sheet === undefined) continue;
    const kept = { stayId: line.stayId, memberId: line.memberId, personId: sheet.personId, placeId: sheet.placeId, version: line.version, day: line.day, inAt: line.inAt, outAt: line.outAt, pause: line.pause };
    lines.push(sheet.state === 'approved' ? { ...kept, minutes: 0, change: 'removed', before: line.minutes } : { ...kept, minutes: line.minutes, change: '', before: null });
  }

  const waiting = here
    .filter((sheet) => sheet.state === 'changed')
    .map((sheet): Waiting => {
      const old = [...last.values()].filter((line) => line.memberId === sheet.memberId && line.day >= sheet.from && line.day <= sheet.to);
      const now = stays.filter((stay) => stay.sheetId === sheet.id && within(stay.day)).reduce((all, stay) => all + stay.minutes, 0);
      return { personId: sheet.personId, memberId: sheet.memberId, placeId: sheet.placeId, from: sheet.from < from ? from : sheet.from, to: sheet.to > to ? to : sheet.to, sent: old.length === 0 ? null : old.reduce((all, line) => all + line.minutes, 0), now };
    });
  const until = to < today ? to : today;
  const open = seesOpen
    ? here.filter((sheet) => sheet.state === 'open').flatMap((sheet) => daysBetween(sheet.from < from ? from : sheet.from, sheet.to > until ? until : sheet.to))
    : [];
  const bare = seesOpen
    ? []
    : places
        .filter((place) => placeId === null || place === placeId)
        .map((place) => ({ placeId: place, days: stretches(daysBetween(from, until).filter((day) => !here.some((sheet) => sheet.placeId === place && sheet.state !== 'open' && sheet.from <= day && sheet.to >= day))) }))
        .filter((one) => one.days.length > 0);
  const unsent = waiting.filter((one) => one.sent === null).flatMap((one) => daysBetween(one.from, one.to));

  const mine = { from, to, placeId };
  const replaces = done.find((file) => covers(mine, file) && isReplaced(file, files) === null) ?? null;
  const overlaps = done.find((file) => file.id !== replaces?.id && file.from <= to && file.to >= from && (placeId === null || file.placeId === null || file.placeId === placeId)) ?? null;
  const first = last.size === 0;
  const sentIn = new Set([...last.values()].map((line) => line.fileId));
  return {
    // On a first file everything is new, and saying so on every line says nothing.
    lines: (first ? lines.map((line): FileLine => ({ ...line, change: '' })) : lines).sort((a, b) => a.day.localeCompare(b.day) || a.inAt - b.inAt || Number(a.stayId) - Number(b.stayId)),
    people: new Set(lines.filter((line) => line.minutes > 0).map((line) => line.personId)).size,
    minutes: lines.reduce((all, line) => all + line.minutes, 0),
    open: stretches(open),
    leftOut: new Set([...open, ...unsent, ...bare.flatMap((one) => one.days.flatMap((days) => daysBetween(days.from, days.to)))]).size,
    openPeople: new Set(here.filter((sheet) => sheet.state === 'open').map((sheet) => sheet.personId)).size,
    bare,
    waiting,
    broken: here.some((sheet) => sheet.state === 'approved' && stays.filter((stay) => stay.sheetId === sheet.id).reduce((all, stay) => all + stay.minutes, 0) !== sheet.minutes),
    changes: first ? [] : lines.filter((line) => line.change !== ''),
    replaces,
    against: sentIn.size === 1 ? (done.find((file) => sentIn.has(file.id)) ?? null) : null,
    overlaps,
  };
}

/** What it says, for telling whether it is still the one on the screen. */
export const planStamp = (pay: PayPlan): string => JSON.stringify([pay.minutes, pay.people, pay.open, pay.bare, pay.waiting, pay.broken, pay.replaces?.id ?? null, pay.lines.map((line) => [line.stayId, line.version, line.minutes, line.inAt, line.outAt, line.pause, line.day, line.change, line.before])]);

/* ── the text of the file ─────────────────────────────────────────────── */

/**
 * One cell. What a spreadsheet would run as a formula is text instead: the
 * signs a formula begins with, their full-width twins, and any of them behind
 * blanks a program may trim or behind a separator that another one splits at.
 * A name never has a line break in it.
 */
export function cell(value: string | number, separator: ',' | ';' = ','): string {
  if (typeof value === 'number') return String(value);
  const flat = value.replace(/[\r\n\t\v\f\u0000-\u001f\u007f\u0085\u2028\u2029]+/g, ' ');
  const text = /^[\s\u00a0\ufeff\u200b-\u200f\u2060'"]*[=+\-@|%＝＋－＠]/u.test(flat) || /[;,]\s*[=+\-@＝＋－＠]/u.test(flat) ? `'${flat}` : flat;
  return /[";,]/.test(text) || text.includes(separator) || text !== text.trim() ? `"${text.replaceAll('"', '""')}"` : text;
}

const two = (value: number): string => String(value).padStart(2, '0');
export const lengthText = (minutes: number): string => `${String(Math.floor(minutes / 60))}:${two(minutes % 60)}`;

export interface Headings {
  number: string;
  name: string;
  place: string;
  day: string;
  start: string;
  end: string;
  pause: string;
  hours: string;
  minutes: string;
  change: string;
  before: string;
  kinds: Readonly<Record<Exclude<ChangeKind, ''>, string>>;
}
export interface Names {
  staffNumber: (personId: string) => string;
  name: (personId: string) => string;
  place: (placeId: string) => string;
  zone: (placeId: string) => string;
  clock: (zone: string, at: number) => string;
}

/** Everybody once: all lines of a person stand together, whatever place they were at. */
export function inOrder(lines: readonly FileLine[], names: Pick<Names, 'name' | 'staffNumber'>): readonly FileLine[] {
  const by = (line: FileLine): string => `${names.name(line.personId)}\u0001${line.personId}`;
  const numbers = (a: string, b: string): number => a.localeCompare(b, 'en', { numeric: true });
  return [...lines].sort((a, b) => (a.personId === b.personId ? 0 : numbers(names.staffNumber(a.personId) || '\uffff', names.staffNumber(b.personId) || '\uffff') || by(a).localeCompare(by(b))) || a.day.localeCompare(b.day) || a.inAt - b.inAt || Number(a.stayId) - Number(b.stayId));
}

/** The file, with the mark that tells a spreadsheet how its letters are written. */
export function csvOf(lines: readonly FileLine[], headings: Headings, names: Names, separator: ',' | ';'): string {
  const row = (cells: readonly (string | number)[]): string => cells.map((one) => cell(one, separator)).join(separator);
  const moment = (line: FileLine, at: number): string => {
    const zone = names.zone(line.placeId);
    return `${dayAt(zone, at) ?? ''} ${names.clock(zone, at)}`;
  };
  return `\ufeff${[
    row([headings.number, headings.name, headings.place, headings.day, headings.start, headings.end, headings.pause, headings.hours, headings.minutes, headings.change, headings.before]),
    ...inOrder(lines, names).map((line) => row([names.staffNumber(line.personId), names.name(line.personId), names.place(line.placeId), line.day, moment(line, line.inAt), moment(line, line.outAt), lengthText(line.pause), lengthText(line.minutes), line.minutes, line.change === '' ? '' : headings.kinds[line.change], line.before === null ? '' : lengthText(line.before)])),
  ].join('\r\n')}\r\n`;
}
