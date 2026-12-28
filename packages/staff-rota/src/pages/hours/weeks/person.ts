/** ONE PERSON'S DAYS, ROW BY ROW: what was planned, what was worked, and everything that became of it. Pure. */
import type { Warning } from '../../../rules/index.ts';
import { addDays, dayAt, weekOf } from '../../../shared/time.ts';
import { memberOf, placeOf, type Correction, type HoursData, type Member, type Place, type Planned, type SetUp, type Stay, type Tap, type Version } from '../data.ts';
import { rulesOver, clockMoved, shiftOf, tapsOf, versionsOf } from '../work.ts';

export interface HistoryLine {
  version: Version;
  /** What it was before; null for the first. */
  before: Version | null;
  /** Who said it; null for what was tapped. */
  correction: Correction | null;
  /** It counts now. */
  counts: boolean;
}
export interface DayRow {
  key: string;
  day: string;
  /** The first row of its day carries the day's name. */
  first: boolean;
  member: Member;
  place: Place;
  shift: Planned | null;
  stay: Stay | null;
  /** All that ever stood here; empty where nothing but the taps counts. */
  history: readonly HistoryLine[];
  /** Asked for and not answered, or answered with no. */
  waiting: readonly Correction[];
  refused: readonly Correction[];
  /** A press after somebody made a new start code for this person. */
  newCode: readonly Tap[];
  late: readonly Tap[];
  /** The hours the clocks went on or back in between. */
  moved: number;
  /** It ended on another day than the one it counts for. */
  overnight: boolean;
}

const sameTimes = (a: Version, b: Version): boolean => a.inAt === b.inAt && a.outAt === b.outAt && a.pause === b.pause && a.state === b.state;

export function historyOf(stay: Stay, data: Pick<HoursData, 'versions' | 'corrections'>): readonly HistoryLine[] {
  const all = versionsOf(stay.id, data.versions);
  const lines: HistoryLine[] = [];
  for (const version of all) {
    const before = lines.at(-1)?.version ?? null;
    const correction = data.corrections.find((one) => one.id === version.correctionId) ?? null;
    if (before !== null && sameTimes(before, version) && correction === null) continue;
    lines.push({ version, before, correction, counts: version.version === stay.version });
  }
  // Something always counts: where a version only repeats the one before, that one does.
  if (lines.length > 0 && !lines.some((line) => line.counts)) lines[lines.length - 1] = { ...lines.at(-1)!, counts: true };
  return lines.length > 1 || lines.some((line) => line.correction !== null) ? lines : [];
}

/** Whether it was somebody's word that this was no work: what the ledger took back by itself is no news to anybody. */
const saidNoWork = (stay: Stay, versions: readonly Version[]): boolean => stay.state === 'void' && versionsOf(stay.id, versions).at(-1)?.correctionId !== null && versionsOf(stay.id, versions).length > 0;

export function rowsOf(setUp: SetUp, personId: string, from: string, to: string, data: HoursData): readonly DayRow[] {
  const members = setUp.members.filter((one) => one.personId === personId);
  const mine = data.stays.filter((stay) => stay.personId === personId && (stay.state !== 'void' || saidNoWork(stay, data.versions)) && memberOf(setUp, stay.memberId) !== undefined);
  const shifts = data.shifts.filter((shift) => members.some((one) => one.id === shift.memberId));
  const taps = data.taps.filter((tap) => tap.personId === personId);
  const changedCode = taps.filter((tap, index) => index > 0 && tap.codeRound !== null && taps[index - 1]!.codeRound !== null && taps[index - 1]!.codeRound !== tap.codeRound);
  const rows: DayRow[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const stays = mine.filter((stay) => stay.day === day).sort((a, b) => (a.inAt ?? a.outAt ?? 0) - (b.inAt ?? b.outAt ?? 0));
    const taken = new Set<string>();
    const add = (member: Member, shift: Planned | null, stay: Stay | null): void => {
      const place = placeOf(setUp, member.id);
      const own = stay === null ? [] : tapsOf(stay, taps);
      const about = data.corrections.filter((one) => one.memberId === member.id && (stay === null ? one.stayId === null && one.day === day && !data.versions.some((version) => version.correctionId === one.id) : one.stayId === stay.id));
      rows.push({
        key: `${day} ${stay === null ? `shift ${shift?.id ?? 'none'} ${member.id}` : `stay ${stay.id}`}`,
        day,
        first: !rows.some((row) => row.day === day),
        member,
        place,
        shift,
        stay,
        history: stay === null ? [] : historyOf(stay, data),
        waiting: about.filter((one) => one.state === 'asked'),
        refused: about.filter((one) => one.state === 'refused'),
        newCode: own.filter((tap) => changedCode.includes(tap)),
        late: own.filter((tap) => tap.late),
        moved: stay === null || stay.inAt === null || stay.outAt === null ? 0 : clockMoved(place.zone, stay.inAt, stay.outAt),
        overnight: stay !== null && stay.outAt !== null && stay.state !== 'void' && dayAt(place.zone, stay.outAt) !== day,
      });
    };
    for (const stay of stays) {
      const shift = shiftOf(stay, shifts);
      const here = shift !== null && shift.day === day && !taken.has(shift.id) ? shift : null;
      if (here !== null) taken.add(here.id);
      add(memberOf(setUp, stay.memberId)!, here, stay);
    }
    for (const shift of shifts.filter((one) => one.day === day && !taken.has(one.id)).sort((a, b) => a.startsAt - b.startsAt)) add(memberOf(setUp, shift.memberId)!, shift, null);
    if (!rows.some((row) => row.day === day)) add(members[0]!, null, null);
  }
  return rows;
}

/** Every rule these days break, those nobody is asked about too. */
export function warningsFor(setUp: SetUp, personId: string, from: string, to: string, data: HoursData): readonly { warning: Warning; weekOf: string; placeId: string }[] {
  const seen = new Set<string>();
  const out: { warning: Warning; weekOf: string; placeId: string }[] = [];
  for (const member of setUp.members.filter((one) => one.personId === personId)) {
    const place = placeOf(setUp, member.id);
    for (let week = weekOf(from, place.starts); week <= to; week = addDays(week, 7))
      for (const warning of rulesOver(setUp, place, week, data)) {
        if (warning.personId !== personId || warning.until < from || warning.until > to || seen.has(warning.key)) continue;
        seen.add(warning.key);
        out.push({ warning, weekOf: week, placeId: place.id });
      }
  }
  return out;
}
