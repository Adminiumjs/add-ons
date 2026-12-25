/** WHAT STANDS AGAINST A WEEK, AGAINST ONE SHIFT FOR ONE PERSON, AND WHAT CHANGED SINCE A WEEK WENT OUT. Worked out from what the screen has read; nothing here asks or saves. */
import { warningsOf, workedMinutes, type PlannedShift, type Warning } from '../../rules/index.ts';
import { addDays, dayAt } from '../../shared/time.ts';
import { numbersFor, todayAt, type Member, type Note, type PlaceWeek, type Sent, type SetUp, type Shift, type WeekData } from './data.ts';

export const memberOf = (setUp: SetUp, memberId: string | null): Member | undefined => (memberId === null ? undefined : setUp.members.find((one) => one.id === memberId));

/** The newest note of a kind somebody has on a shift. */
const newest = (notes: readonly Note[], what: 'changed' | 'seen', shiftId: string, memberId: string | null): Note | undefined => notes.filter((note) => note.shiftId === shiftId && note.memberId === memberId && note.what === what).sort((a, b) => b.at - a.at)[0];
/** Whether somebody has read the last change of a shift that was theirs: null where nobody can know, for somebody without an account. */
function hasSeen(setUp: SetUp, notes: readonly Note[], shiftId: string, memberId: string): boolean | null {
  const told = newest(notes, 'changed', shiftId, memberId);
  if ((memberOf(setUp, memberId)?.userId ?? null) === null) return null;
  return told !== undefined && (newest(notes, 'seen', shiftId, memberId)?.at ?? -1) >= told.at;
}

const standing = (shift: Shift): boolean => shift.state !== 'cancelled';

interface Judged {
  setUp: SetUp;
  data: WeekData;
  at: PlaceWeek;
  now: number;
}

function judge({ setUp, data, at, now }: Judged, shifts: readonly Shift[], around: readonly Shift[], busy: (shift: PlannedShift) => boolean = (shift) => data.elsewhere.has(shift.id)): readonly Warning[] {
  const own = new Set(shifts.map((shift) => shift.id));
  const today = todayAt(at.place, now);
  const out = at.week !== null && at.week.state !== 'draft';
  const sent = new Set((at.week?.sent ?? []).map((one) => one.id));
  return warningsOf({
    shifts: [...shifts, ...around],
    from: at.weekOf,
    to: addDays(at.weekOf, 6),
    about: (shift) => own.has(shift.id),
    numbersOf: numbersFor(setUp),
    away: data.away,
    cannot: data.cannot,
    busy,
    trained: (shift) => {
      const jobs = memberOf(setUp, shift.memberId)?.jobs ?? [];
      return jobs.length === 0 || jobs.includes(shift.jobId ?? '');
    },
    leftOn: (shift) => {
      const member = memberOf(setUp, shift.memberId);
      return member === undefined ? null : member.active ? member.leftOn : (member.leftOn ?? '');
    },
    sundays: setUp.settings['preset'] === 'de',
    notice: {
      days: Number(setUp.settings['notice_days'] ?? 4),
      each: out,
      // A week that is not out is told today at the earliest; one that is, shift by shift, when each was changed.
      toldOn: (shift) => {
        if (shift.day < today) return null;
        if (!out) return today;
        const change = newest(data.notes, 'changed', shift.id, shift.memberId);
        return change === undefined || (!sent.has(shift.id) && change.at === 0) ? null : dayAt(at.place.zone, change.at);
      },
    },
  });
}

const others = (data: WeekData, at: PlaceWeek): Shift[] => [...data.around, ...data.weeks.filter((one) => one.place.id !== at.place.id).flatMap((one) => one.shifts)].filter(standing);

export function warningsIn(judged: Judged): readonly Warning[] {
  return judged.at.week?.state === 'past' ? [] : judge(judged, judged.at.shifts.filter(standing), others(judged.data, judged.at));
}

export const isKnown = (at: PlaceWeek, warning: Warning): boolean => (at.week?.known ?? []).some((one) => one.key === warning.key);
export const gapsIn = (at: PlaceWeek): readonly Shift[] => at.shifts.filter((shift) => standing(shift) && shift.memberId === null);

/** One person who could have a shift, and what it would mean. */
export interface Candidate {
  member: Member;
  group: 'open' | 'warned' | 'cannot';
  /** What this shift would bring that is not there already. */
  warnings: readonly Warning[];
  /** The shift in the way, where there is one. */
  clash: Shift | null;
  /** The minutes of the week with this shift, at every place that can be read, and what is agreed for them. */
  minutes: number;
  agreed: number | null;
}

/** `busyThen`: the members with a shift then at a place this person may not read. */
export function candidatesFor(judged: Judged, shift: Shift, busyThen: ReadonlySet<string> = new Set()): readonly Candidate[] {
  const { setUp, data, at } = judged;
  const all = others(data, at);
  const order = { open: 0, warned: 1, cannot: 2 };
  return setUp.members
    .filter((member) => member.placeId === at.place.id && member.active)
    .map((member): Candidate => {
      const mine = (list: readonly Shift[]): Shift[] => list.filter((one) => one.personId === member.personId && one.id !== shift.id && standing(one));
      const [here, there] = [mine(at.shifts), mine(all)];
      const theirs: Shift = { ...shift, memberId: member.id, personId: member.personId };
      const before = new Set(judge(judged, here, there).map((one) => one.key));
      // What is told too late is told too late to anybody: it says nothing about whom to take.
      const warnings = judge(judged, [...here, theirs], there, (one) => (one.id === shift.id ? busyThen.has(member.id) : data.elsewhere.has(one.id))).filter((one) => !before.has(one.key) && one.rule !== 'late');
      const clash = [...here, ...there].find((one) => one.startsAt < shift.endsAt && shift.startsAt < one.endsAt) ?? null;
      const agreed = setUp.members.filter((one) => one.personId === member.personId && one.active && one.agreed !== null);
      const group = clash !== null || warnings.some((one) => one.rule === 'busy' || one.rule === 'away' || one.rule === 'cannot' || one.rule === 'left') ? 'cannot' : warnings.length > 0 ? 'warned' : 'open';
      const inWeek = [...here, ...there].filter((one) => one.day >= at.weekOf && one.day <= addDays(at.weekOf, 6));
      return { member, group, warnings, clash, minutes: inWeek.reduce((sum, one) => sum + workedMinutes(one), 0) + workedMinutes(theirs), agreed: agreed.length === 0 ? null : agreed.reduce((sum, one) => sum + one.agreed!, 0) };
    })
    .sort((a, b) => order[a.group] - order[b.group] || a.minutes - (a.agreed ?? 0) - (b.minutes - (b.agreed ?? 0)) || a.member.name.localeCompare(b.member.name));
}

/** What somebody's week was when it went out, and is now: one line for each shift that differs. */
export interface Difference {
  memberId: string;
  shiftId: string;
  before: Sent | null;
  after: Shift | null;
  /** Whether the person has opened it: null where nobody can know, for somebody without an account. */
  seen: boolean | null;
}

const same = (sent: Sent, shift: Shift): boolean => sent.from === shift.startsAt && sent.to === shift.endsAt && sent.job === shift.jobId && sent.pause === shift.breakMinutes;

export function differencesIn(setUp: SetUp, data: WeekData, at: PlaceWeek): readonly Difference[] {
  if (at.week?.sent === null || at.week?.sent === undefined) return [];
  const sent = at.week.sent;
  const out: Difference[] = [];
  for (const before of sent) {
    const now = at.shifts.find((shift) => shift.id === before.id);
    if (now === undefined || !standing(now) || now.memberId !== before.member) out.push({ memberId: before.member, shiftId: before.id, before, after: null, seen: hasSeen(setUp, data.notes, before.id, before.member) });
  }
  for (const shift of at.shifts) {
    if (shift.memberId === null || !standing(shift)) continue;
    const before = sent.find((one) => one.id === shift.id && one.member === shift.memberId) ?? null;
    if (before !== null && same(before, shift)) continue;
    out.push({ memberId: shift.memberId, shiftId: shift.id, before, after: shift, seen: hasSeen(setUp, data.notes, shift.id, shift.memberId) });
  }
  const when = (one: Difference): number => one.after?.startsAt ?? one.before?.from ?? 0;
  return out.sort((a, b) => when(a) - when(b));
}

/** What two looks at a week must agree in, or somebody changed it in between. */
export const signatureOf = (shifts: readonly Shift[]): string => [...shifts].sort((a, b) => Number(a.id) - Number(b.id)).map((one) => [one.id, one.memberId, one.startsAt, one.endsAt, one.breakMinutes, one.jobId, one.state].join(':')).join(' ');

export const minutesOf = (shifts: readonly PlannedShift[]): number => shifts.reduce((sum, shift) => sum + workedMinutes(shift), 0);
