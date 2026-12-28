/** The pay file as a page reads and makes it. Whoever does the payroll reads no membership and no correction, so all of it comes from sheets, stays and the files before. */
import { finished, planStamp, payPlan, type FileLine, type MadeFile, type PayPlan, type PaySheet, type PayStay, type SentLine } from '../../export/index.ts';
import { yes } from '../../ledger/read.ts';
import { addDays, dayAt, dayIn, isoOf, momentOf, weekOf } from '../../shared/time.ts';
import type { DataRow } from '../shared/host.ts';
import { placeIn, type Place } from '../week/data.ts';
import { loadAway, loadPassed, plannedIn, sheetIn, stayIn } from './data.ts';
import { absentKey, awayFor, knownFor } from './doubt.ts';
import { key, listIn, type FilePorts, type Values } from './ports.ts';

export interface PayPeople {
  places: readonly Place[];
  /** By person: the name payroll knows them by, and their one staff number. */
  names: ReadonlyMap<string, { name: string; staffNumber: string; numbers: readonly string[] }>;
  /** Accounts by name, where this reader may know them. */
  accounts: ReadonlyMap<string, string>;
}
export interface PayRead {
  people: PayPeople;
  files: readonly MadeFile[];
  pay: PayPlan;
  today: string;
  /** People with shifts in these days that are over, no hours in the week of them, and nobody who said why. Told to planners: payroll reads no rota. */
  without: readonly { personId: string; days: readonly string[] }[];
  /** Nothing at all from before the first day of the first place. */
  began: string | null;
}
export interface Range {
  from: string;
  to: string;
  placeId: string | null;
}

const words = (value: unknown): string => (value === null || value === undefined ? '' : String(value));
export const fileIn = (row: DataRow): MadeFile => ({
  id: String(row['id']),
  from: dayIn(row['from_day']) ?? '',
  to: dayIn(row['to_day']) ?? '',
  placeId: words(row['place_id']) === '' ? null : String(row['place_id']),
  people: Number(row['people'] ?? 0),
  minutes: Number(row['minutes'] ?? 0),
  madeAt: momentOf(row['created_at']) ?? 0,
  by: words(row['by_id']) === '' ? null : String(row['by_id']),
  file: words(row['file']),
});
const sentIn = (row: DataRow): SentLine => ({ fileId: String(row['export_id']), memberId: String(row['member_id']), stayId: String(row['stint_id']), version: Number(row['version']), day: dayIn(row['day']) ?? '', inAt: momentOf(row['in_at']) ?? 0, outAt: momentOf(row['out_at']) ?? 0, pause: Number(row['break_minutes'] ?? 0), minutes: Number(row['minutes'] ?? 0) });

/** Whom the file says nothing of, although they were planned. Whoever has any hours or a question in that week is in the file, or in what is left out. */
async function withoutHours(ports: Pick<FilePorts, 'list'>, range: Range, today: string, places: readonly Place[], members: readonly DataRow[], sheets: readonly PaySheet[], stays: readonly PayStay[]): Promise<PayRead['without']> {
  const last = range.to < today ? range.to : addDays(today, -1);
  if (last < range.from) return [];
  const placeOf = (placeId: string): Place | undefined => places.find((one) => one.id === placeId);
  const shifts = (await ports.list('shifts', [{ column: 'state', op: 'eq', value: 'assigned' }, { column: 'day', op: 'gte', value: range.from }, { column: 'day', op: 'lte', value: last }]))
    .map(plannedIn)
    .filter((shift) => shift.personId !== null && placeOf(shift.placeId) !== undefined && (range.placeId === null || shift.placeId === range.placeId))
    .filter((shift) => !sheets.some((sheet) => sheet.memberId === shift.memberId && sheet.from <= shift.day && sheet.to >= shift.day) && !stays.some((stay) => stay.personId === shift.personId && stay.day === shift.day));
  if (shifts.length === 0) return [];
  const person = (memberId: string | null): string | undefined => members.filter((row) => String(row['id']) === memberId).map((row) => String(row['person_id']))[0];
  const [away, passed] = await Promise.all([loadAway(ports, members.length, members.filter((row) => shifts.some((shift) => shift.personId === String(row['person_id']))).map((row) => String(row['id'])), range.from, last), loadPassed(ports, places.filter((place) => shifts.some((shift) => shift.placeId === place.id)), range.from, last)]);
  const days = new Map<string, string[]>();
  for (const shift of shifts) {
    const place = placeOf(shift.placeId)!;
    if (knownFor({ passed }, place.id, weekOf(shift.day, place.starts), absentKey(shift.id)) !== null) continue;
    if (away.some((one) => person(one.memberId) === shift.personId && awayFor(shift, place.zone, one))) continue;
    days.set(shift.personId!, [...new Set([...(days.get(shift.personId!) ?? []), shift.day])].sort());
  }
  return [...days].map(([personId, all]) => ({ personId, days: all }));
}

/** Whether this reader sees weeks nobody has approved: a planner does, payroll does not. */
export async function loadPay(ports: Pick<FilePorts, 'list'>, range: Range, now: number, planner: boolean): Promise<PayRead> {
  const [places, people, full, pays, fileRows, lineRows, sheetRows] = await Promise.all([
    ports.list('places'),
    ports.list('people'),
    ports.list('person_private'),
    ports.list('member_pay'),
    ports.list('exports'),
    ports.list('export_lines', [{ column: 'day', op: 'gte', value: range.from }, { column: 'day', op: 'lte', value: range.to }]),
    ports.list('sheets', [{ column: 'from_day', op: 'lte', value: range.to }, { column: 'to_day', op: 'gte', value: range.from }, { column: 'state', op: 'in', value: planner ? ['open', 'approved', 'changed'] : ['approved', 'changed'] }]),
  ]);
  const members = planner ? await ports.list('members') : [];
  const sheets = sheetRows.map((row): PaySheet => ({ ...sheetIn(row), placeId: String(row['place_id']) }));
  // An open week nobody worked in is no week that is left out.
  const seen = sheets.filter((sheet, index) => sheet.state !== 'open' || sheet.minutes > 0 || Number(sheetRows[index]!['questions']) > 0 || Number(sheetRows[index]!['running']) > 0);
  const stays = (await listIn(ports, 'stints', 'sheet_id', seen.filter((sheet) => sheet.state !== 'open').map((sheet) => sheet.id)))
    .map(stayIn)
    .flatMap((stay): PayStay[] => (stay.state === 'done' && stay.inAt !== null && stay.outAt !== null ? [{ id: stay.id, memberId: stay.memberId, personId: stay.personId, sheetId: stay.sheetId, day: stay.day, inAt: stay.inAt, outAt: stay.outAt, pause: stay.pause, minutes: stay.minutes, version: stay.version }] : []));
  const placeList = [...places].sort((a, b) => Number(yes(b['active'])) - Number(yes(a['active'])) || words(a['name']).localeCompare(words(b['name']))).map(placeIn);
  // Memberships by their person: from the sheets, and for whoever reads them from the memberships.
  const personOf = new Map<string, string>([...sheets.map((sheet) => [sheet.memberId, sheet.personId] as const), ...members.map((row) => [String(row['id']), String(row['person_id'])] as const)]);
  const names = new Map(
    people.map((row) => {
      const id = String(row['id']);
      const numbers = [...new Set(pays.filter((one) => personOf.get(String(one['member_id'])) === id).sort((a, b) => Number(a['member_id']) - Number(b['member_id'])).map((one) => words(one['personnel_no']).trim()).filter((one) => one !== ''))];
      return [id, { name: words(full.find((one) => String(one['person_id']) === id)?.['full_name']) || words(row['short_name']), staffNumber: numbers[0] ?? '', numbers }] as const;
    }),
  );
  const zone = placeList[0]?.zone ?? 'UTC';
  const today = dayAt(zone, now) ?? isoOf(now).slice(0, 10);
  const files = fileRows.map(fileIn);
  const pay = payPlan({ ...range, today, sheets: seen, stays, sent: lineRows.map(sentIn), files, seesOpen: planner, places: places.filter((row) => yes(row['active']) || sheets.some((sheet) => sheet.placeId === String(row['id']))).map((row) => String(row['id'])) });
  return { people: { places: placeList, names, accounts: new Map(members.filter((row) => words(row['user_id']) !== '').map((row) => [String(row['user_id']), words(row['short_name'])])) }, files, pay, today, without: planner ? await withoutHours(ports, range, today, placeList, members, seen, stays) : [], began: places.map((row) => dayAt(zone, momentOf(row['created_at']) ?? now) ?? today).sort()[0] ?? null };
}

/** What was on the page is not what is there now: nothing was made. */
export class Moved extends Error {}
/** An approved week whose stays do not come to its sum: no file is made of figures that contradict each other. */
export class Unsound extends Error {}

/** The first save is all or nothing and has to end while somebody waits for it; the lines after it go in parts. */
const FIRST = 200;
const PART = 500;
const lineValues = (line: FileLine): Values => ({ stint_id: key(line.stayId), version: line.version, day: line.day, in_at: isoOf(line.inAt), out_at: isoOf(line.outAt), break_minutes: line.pause, minutes: line.minutes });

/** Every line, however slow the machine: those a call had no time for go once more. A call that keeps none ends it. */
export async function addAll(ports: Pick<FilePorts, 'addLines'>, lines: readonly Values[]): Promise<void> {
  let left = lines;
  while (left.length > 0) {
    const part = left.slice(0, PART);
    const over = await ports.addLines(part);
    if (over.length >= part.length) throw new Error('no line of the pay file was kept');
    left = [...over, ...left.slice(PART)];
  }
}

/**
 * Makes the file of what was looked at. The lines are kept first and the
 * bytes last: until they are there the file counts as never made, for the
 * list and for what "changed since" is measured against.
 */
export async function makeFile(ports: FilePorts, range: Range, seen: PayRead, now: number, planner: boolean, write: (lines: readonly FileLine[]) => { name: string; text: string }): Promise<string> {
  const fresh = await loadPay(ports, range, now, planner);
  if (fresh.pay.broken) throw new Unsound();
  if (planStamp(fresh.pay) !== planStamp(seen.pay) || finished(fresh.files)[0]?.id !== finished(seen.files)[0]?.id) throw new Moved();
  const { pay } = fresh;
  const { name, text } = write(pay.lines);
  const [first, rest] = [pay.lines.slice(0, FIRST), pay.lines.slice(FIRST)];
  const row = await ports.createFile({ from_day: range.from, to_day: range.to, place_id: key(range.placeId), people: pay.people, minutes: pay.minutes, left_out: pay.leftOut, replaces_id: key(pay.replaces?.id ?? null) }, first.map(lineValues));
  const id = String(row['id']);
  await addAll(ports, rest.map((line) => ({ export_id: key(id), ...lineValues(line) })));
  await ports.keepFile(id, name, text);
  return id;
}

export const monthAround = (day: string, by: number): { from: string; to: string } => {
  let from = `${day.slice(0, 7)}-01`;
  for (let step = 0; step < Math.abs(by); step += 1) from = `${addDays(from, by < 0 ? -1 : 32).slice(0, 7)}-01`;
  return { from, to: addDays(`${addDays(from, 32).slice(0, 7)}-01`, -1) };
};
