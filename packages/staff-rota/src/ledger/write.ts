/** WHAT THE LEDGER WRITES, gathered: the sheets a day belongs to, each stay with its version, and the marks on a sheet somebody had approved. */
import type { PlannedRow, PostingOutput } from '@adminium/add-on-contracts';

import { addDays, HOUR, isoOf, monthEnd, monthStart, toMinute, weekOf } from '../shared/time.ts';
import { same, type Clocked, type Id, type Member, type Sheet, type Stint } from './read.ts';

type Value = string | number | boolean | null;
type Link = { '@row': string };

/** The times of a stay, in the ledger's columns. */
export interface Times {
  shiftId: Id | null;
  beganOn: string;
  day: string;
  inAt: number | null;
  outAt: number | null;
  breakMinutes: number;
  breakSince: number | null;
  minutes: number;
  noBreakSeen: boolean;
  state: string;
  question: string | null;
  askAt: number | null;
  corrected: boolean;
  unsure: boolean;
}

const at = (value: number | null): string | null => (value === null ? null : isoOf(toMinute(value)));

const minute = (value: number | null): number | null => (value === null ? null : toMinute(value));
/** Whether a stay already stands as it was worked out: then nothing is written, and it gets no version that says the same. */
export function stands(stint: Stint, tap: Id, times: Times): boolean {
  const is = [stint.tapId, stint.shiftId, stint.beganOn, stint.day, minute(stint.inAt), minute(stint.outAt), stint.breakMinutes, minute(stint.breakSince), stint.minutes, stint.noBreakSeen, stint.state, stint.question, minute(stint.askAt), stint.unsure];
  const should = [tap, times.shiftId, times.beganOn, times.day, minute(times.inAt), minute(times.outAt), times.breakMinutes, minute(times.breakSince), times.minutes, times.noBreakSeen, times.state, times.question, minute(times.askAt), times.unsure];
  return is.every((value, at) => String(value) === String(should[at]));
}

export class Writing {
  readonly rows: PlannedRow[] = [];
  /** How many minutes each membership gained or lost, by day. */
  readonly moved: { memberId: Id; day: string; minutes: number }[] = [];
  private readonly made: { member: Id; from: string; to: string; label: string }[] = [];
  private readonly marked = new Set<string>();
  private readonly line: string;
  private readonly sheets: readonly Sheet[];
  private count = 0;

  constructor(line: string, sheets: readonly Sheet[]) {
    this.line = line;
    this.sheets = sheets;
  }

  private insert(table: string, values: Record<string, Value | Link>): string {
    this.count += 1;
    const label = `${table}-${String(this.count)}`;
    this.rows.push({ op: 'insert', table, label, line: this.line, values });
    return label;
  }
  update(table: string, id: Id, set: Record<string, Value>): void {
    this.rows.push({ op: 'update', table, line: this.line, key: { id }, set });
  }

  private stored(member: Member, day: string): Sheet | null {
    return this.sheets.find((sheet) => same(sheet.memberId, member.id) && sheet.from <= day && day <= sheet.to) ?? null;
  }
  /** The sheet of a day: the piece of its week inside its month. One that is there already keeps its days, whatever day a week starts on since. */
  private sheetOf(member: Member, day: string): Id | Link {
    const known = this.stored(member, day);
    if (known !== null) return known.id;
    const made = this.made.find((one) => same(one.member, member.id) && one.from <= day && day <= one.to);
    if (made !== undefined) return { '@row': made.label };
    const week = weekOf(day, member.weekStarts);
    let from = week > monthStart(day) ? week : monthStart(day);
    let to = addDays(week, 6) < monthEnd(day) ? addDays(week, 6) : monthEnd(day);
    for (const sheet of this.sheets.filter((one) => same(one.memberId, member.id))) {
      if (sheet.to < day && sheet.to >= from) from = addDays(sheet.to, 1);
      if (sheet.from > day && sheet.from <= to) to = addDays(sheet.from, -1);
    }
    const label = this.insert('sheets', { member_id: member.id, person_id: member.personId, from_day: from, to_day: to });
    this.made.push({ member: member.id, from, to, label });
    return { '@row': label };
  }
  /** Somebody had said yes to these hours, and they are others now: they are asked again. */
  touched(sheetId: Id | null): void {
    const sheet = this.sheets.find((one) => same(one.id, sheetId));
    if (sheet === undefined || sheet.state !== 'approved' || this.marked.has(String(sheet.id))) return;
    this.marked.add(String(sheet.id));
    this.update('sheets', sheet.id, { state: 'changed' });
  }

  private columns(times: Times, version: number): Record<string, Value> {
    return {
      shift_id: times.shiftId,
      began_on: times.beganOn,
      day: times.day,
      in_at: at(times.inAt),
      out_at: at(times.outAt),
      break_minutes: times.breakMinutes,
      break_since: at(times.breakSince),
      minutes: times.minutes,
      no_break_seen: times.noBreakSeen,
      state: times.state,
      question: times.question,
      ask_at: times.askAt === null ? null : isoOf(times.askAt),
      version,
      corrected: times.corrected,
      tap_since: false,
      unsure: times.unsure,
    };
  }
  private version(member: Member, stint: Id | Link, version: number, times: Times, correction: Id | null): void {
    this.insert('stint_versions', {
      member_id: member.id,
      stint_id: stint,
      version,
      state: times.state,
      day: times.day,
      in_at: at(times.inAt),
      out_at: at(times.outAt),
      break_minutes: times.breakMinutes,
      minutes: times.minutes,
      source: correction === null ? 'taps' : 'correction',
      correction_id: correction,
    });
  }

  /** A stay that is new. It has a version once it has an end, or somebody said its times. */
  begin(member: Member, tap: Id | null, times: Times, correction: Id | null): void {
    const sheet = this.sheetOf(member, times.day);
    const version = times.outAt !== null || correction !== null ? 1 : 0;
    const label = this.insert('stints', { member_id: member.id, person_id: member.personId, tap_id: tap, sheet_id: sheet, ...this.columns(times, version) });
    if (version > 0) this.version(member, { '@row': label }, version, times, correction);
    if (typeof sheet !== 'object') this.touched(sheet);
    this.moved.push({ memberId: member.id, day: times.day, minutes: times.minutes });
  }

  /** A stay with other times. What it was stays as its last version. */
  change(member: Member, stint: Stint, tap: Id | null, times: Times, correction: Id | null): void {
    const sheet = this.sheetOf(member, times.day);
    if (typeof sheet === 'object') {
      // Its day is on a sheet that is only being made, which no change can name: it ends here and goes on there.
      this.end(member, stint);
      this.begin(member, tap, times, correction);
      return;
    }
    const version = stint.version > 0 || times.outAt !== null || correction !== null ? stint.version + 1 : 0;
    this.update('stints', stint.id, { sheet_id: sheet, tap_id: tap, ...this.columns(times, version) });
    if (version > 0) this.version(member, stint.id, version, times, correction);
    this.touched(stint.sheetId);
    this.touched(sheet);
    this.moved.push({ memberId: member.id, day: stint.day, minutes: -stint.minutes }, { memberId: member.id, day: times.day, minutes: times.minutes });
  }

  /** Not a stay any more: it counts nothing, and what it was can still be read. */
  end(member: Member, stint: Stint, correction: Id | null = null): void {
    const version = stint.version > 0 || correction !== null ? stint.version + 1 : 0;
    this.update('stints', stint.id, { minutes: 0, state: 'void', question: null, ask_at: null, break_since: null, no_break_seen: false, version, ...(correction === null ? {} : { corrected: true, tap_since: false, unsure: false }) });
    if (version > 0) this.version(member, stint.id, version, { shiftId: stint.shiftId, beganOn: stint.day, day: stint.day, inAt: stint.inAt, outAt: stint.outAt, breakMinutes: stint.breakMinutes, breakSince: null, minutes: 0, noBreakSeen: false, state: 'void', question: null, askAt: null, corrected: false, unsure: false }, correction);
    this.touched(stint.sheetId);
    this.moved.push({ memberId: member.id, day: stint.day, minutes: -stint.minutes });
  }

  /** Taps say something else than the answer somebody gave: the answer stands, and both are shown. */
  tapSince(stint: Stint): void {
    if (!stint.tapSince) this.update('stints', stint.id, { tap_since: true });
    this.touched(stint.sheetId);
  }

  /** The minutes of a membership in the week that begins on a day, with what this writing changes. */
  week(member: Member, week: string): number {
    const last = addDays(week, 6);
    const before = this.sheets.filter((sheet) => same(sheet.memberId, member.id) && sheet.from >= week && sheet.to <= last).reduce((sum, sheet) => sum + sheet.minutes, 0);
    return before + this.moved.filter((one) => same(one.memberId, member.id) && one.day >= week && one.day <= last).reduce((sum, one) => sum + one.minutes, 0);
  }

  /** People clock at this place: since when, and once a week that they still do. */
  clocked(places: readonly Clocked[], placeId: Id, now: number | null): void {
    const place = places.find((one) => same(one.id, placeId));
    const day = this.moved.map((one) => one.day).sort()[0];
    if (place === undefined || day === undefined || now === null) return;
    const set: Record<string, Value> = {};
    if (place.since === null) set['clocks_since'] = day;
    if (place.last === null || now - place.last > 6 * 24 * HOUR) set['clocked_on'] = isoOf(toMinute(now));
    if (Object.keys(set).length > 0) this.update('places', place.id, set);
  }

  answer(): PostingOutput {
    return { rows: this.rows };
  }
}
