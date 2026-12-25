/** THE HOURS OF A WEEK, ROW BY ROW: one person at one place in one piece of the week, and what may be done with it. Pure. */
import type { Warning } from '../../../rules/index.ts';
import { addDays, weekOf } from '../../../shared/time.ts';
import { isOwn, piecesOf, todayAt, type HoursData, type Member, type Place, type SetUp, type Sheet, type Stay, type Version } from '../data.ts';
import { absentKey, knownFor } from '../doubt.ts';
import type { Question } from '../questions.ts';
import { questionsIn, questionsOn } from '../questions.ts';
import { changesSince, minutesThen, plannedFor, sum } from '../work.ts';

export type Standing =
  /** Asked about: answered before it is approved. */
  | 'question'
  | 'running'
  | 'open'
  /** The days are not over. */
  | 'early'
  | 'own'
  | 'changed'
  | 'approved'
  | 'nothing';

export interface Line {
  key: string;
  member: Member;
  sheet: Sheet | null;
  planned: number;
  worked: number;
  pause: number;
  /** What it came to when it was approved; null where it did not change. */
  before: number | null;
  changes: readonly { before: Version | null; after: Version }[];
  standing: Standing;
  /** Answered on "To clear up". */
  questions: readonly Question[];
  /** Rules the hours break: said here with their numbers, and nobody is kept from approving. */
  warnings: readonly { warning: Warning; weekOf: string }[];
  /** Shifts were planned, and somebody said that the person was not here. */
  absent: boolean;
  /** Somebody may press "Approve". */
  can: boolean;
}

export interface Piece {
  /** What of it went out in a pay file: all, some (and how many people are not in it as they stand now), or nothing. */
  file: { missing: number } | null;
  place: Place;
  from: string;
  to: string;
  lines: readonly Line[];
  /** Everybody who worked is approved. */
  done: boolean;
}

export const staysOf = (sheet: Sheet, stays: readonly Stay[]): readonly Stay[] => stays.filter((stay) => stay.sheetId === sheet.id);

/** The hours of a piece beside the lines that went out: a stay is in a file as it stood then, and not as it stands now. */
function fileOf(setUp: SetUp, place: Place, from: string, to: string, data: HoursData): Piece['file'] {
  const here = data.stays.filter((stay) => stay.day >= from && stay.day <= to && setUp.members.some((one) => one.id === stay.memberId && one.placeId === place.id));
  const sent = data.paid.filter((line) => here.some((stay) => stay.id === line.stayId));
  if (sent.length === 0) return null;
  const missing = here.filter((stay) => (stay.state === 'done' ? !sent.some((line) => line.stayId === stay.id && line.version === stay.version) && (stay.minutes > 0 || sent.some((line) => line.stayId === stay.id)) : sent.some((line) => line.stayId === stay.id && line.version !== stay.version)));
  return { missing: new Set(missing.map((stay) => stay.personId)).size };
}

export function piecesIn(setUp: SetUp, places: readonly Place[], day: string, data: HoursData, now: number): readonly Piece[] {
  const { questions } = questionsIn(setUp, places, data, now);
  return places.flatMap((place) => {
    const today = todayAt(place, now);
    const here = setUp.members.filter((member) => member.placeId === place.id);
    const kept = data.sheets.filter((sheet) => here.some((member) => member.id === sheet.memberId));
    return piecesOf(weekOf(day, place.starts), kept).map((piece): Piece => {
      const lines = here
        .flatMap((member) => {
          // In a week kept whole, somebody may still have the two sheets of one that is cut.
          const own = kept.filter((one) => one.memberId === member.id && one.from >= piece.from && one.from <= piece.to).sort((a, b) => a.from.localeCompare(b.from));
          return own.length > 1 ? own.map((sheet) => ({ member, sheet, from: sheet.from, to: sheet.to })) : [{ member, sheet: own[0] ?? null, from: piece.from, to: piece.to }];
        })
        .flatMap(({ member, sheet, from, to }): Line[] => {
          const planned = plannedFor(data.shifts, member.id, from, to);
          if (sheet === null && planned === 0 && !member.active) return [];
          const asked = questionsOn(questions, { memberId: member.id, from, to });
          const warnings = asked.flatMap((one) => (one.kind === 'rule' ? [{ warning: one.warning, weekOf: one.weekOf }] : []));
          const open = asked.filter((one) => one.kind !== 'rule');
          const stays = sheet === null ? [] : staysOf(sheet, data.stays);
          const worked = sheet?.minutes ?? 0;
          const own = isOwn(setUp, member.id);
          const nothing = sheet === null || !stays.some((stay) => stay.state !== 'void');
          const standing: Standing =
            open.length > 0 || (sheet?.questions ?? 0) > 0
              ? 'question'
              : sheet !== null && sheet.running > 0
                ? 'running'
                : // A change that took everything away is a change all the same.
                  sheet !== null && sheet.state === 'changed'
                  ? 'changed'
                  : nothing
                    ? 'nothing'
                    : sheet!.state === 'approved'
                      ? 'approved'
                      : own
                        ? 'own'
                        : to > today
                          ? 'early'
                          : 'open';
          const changed = sheet !== null && sheet.state === 'changed';
          return [
            {
              key: `${member.id} ${from}`,
              member,
              sheet,
              planned,
              worked,
              pause: sum(stays.filter((stay) => stay.state === 'done'), (stay) => stay.pause),
              before: changed ? minutesThen(sheet, data.versions) : null,
              changes: changed ? changesSince(sheet, data.versions) : [],
              standing,
              questions: open,
              warnings,
              absent: planned > 0 && data.shifts.filter((shift) => shift.memberId === member.id && shift.day >= from && shift.day <= to).every((shift) => knownFor(data, place.id, weekOf(shift.day, place.starts), absentKey(shift.id)) !== null),
              can: !own && (standing === 'open' || standing === 'changed'),
            },
          ];
        });
      const worked = lines.filter((line) => line.standing !== 'nothing');
      return { file: fileOf(setUp, place, piece.from, piece.to, data), place, from: piece.from, to: piece.to, lines, done: worked.length > 0 && worked.every((line) => line.standing === 'approved') };
    });
  });
}

/** Neither a shift nor hours: nothing to look at, and nothing to approve. */
export const isIdle = (line: Line): boolean => line.standing === 'nothing' && line.planned === 0;
/** In a long list, what somebody has to look at stands before what is fine. */
export const wantsLook = (line: Line): boolean => line.standing === 'question' || line.standing === 'changed' || (line.standing === 'open' && line.warnings.length > 0);

/** What "all without questions" means: hours that were looked over by no rule and changed by nobody since. */
export const withoutQuestions = (pieces: readonly Piece[]): readonly Line[] => pieces.flatMap((piece) => piece.lines.filter((line) => line.standing === 'open' && line.can && line.warnings.length === 0));
export const weekAfter = (day: string, by: 1 | -1): string => addDays(day, by * 7);
