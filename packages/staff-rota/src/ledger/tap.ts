/**
 * ONE TAP MORE. The days around it are played without it and with it, and
 * only the stays that come out different are written: whatever this tap did
 * not touch stays as it is stored, in the numbers of its own day.
 *
 * A stay somebody corrected is never changed by a tap. The correction stands,
 * the stay is marked, and whoever approved the week is asked again.
 */
import type { PostingInput, PostingOutput } from '@adminium/add-on-contracts';

import { breakCounted, clockNumbers, workNumbers } from '../shared/numbers.ts';
import { addDays, dayAt, dayBegins, dayIn, HOUR, isoOf, MINUTE, momentOf, toMinute, weekOf } from '../shared/time.ts';
import { membersOf, momentsOf, placesOf, same, sheetsOf, shiftsOf, stintsOf, tapsOf, yes, type Member, type Moment, type Stint, type Tap } from './read.ts';
import { apart, replay, type Setting, type Stay } from './replay.ts';
import { stands, Writing, type Times } from './write.ts';

export function under18By(input: PostingInput): (day: string) => boolean {
  const until = (input.reads['members'] ?? []).map((row) => dayIn(row['young_until'])).filter((day): day is string => day !== null);
  return (day) => until.some((birthday) => day < birthday);
}

const timesOf = (stay: Stay): Times => ({ shiftId: stay.shiftId, beganOn: stay.beganOn, day: stay.day, inAt: stay.inAt, outAt: stay.outAt, breakMinutes: stay.breakMinutes, breakSince: stay.breakSince, minutes: stay.minutes, noBreakSeen: stay.noBreakSeen, state: stay.state, question: stay.question, askAt: stay.askAt, corrected: false, unsure: stay.unsure });
const print = (stay: Stay): string => JSON.stringify([timesOf(stay), String(stay.key), String(stay.memberId)]);
/** What was pressed, without what follows from it. */
const pressed = (stay: Stay): string => JSON.stringify([stay.inAt, stay.outAt, stay.breakMinutes]);

/** When the rule will want a break nobody took yet. */
function breakDue(stay: Stay, about: Setting): number | null {
  if (stay.inAt === null || stay.outAt !== null) return null;
  const numbers = workNumbers(about.settings, about.under18(stay.day));
  const counted = breakCounted(stay.pieces, numbers);
  const after = counted < numbers.break1Minutes ? numbers.break1After : counted < numbers.break2Minutes ? numbers.break2After : null;
  return after === null ? null : toMinute(stay.inAt) + after * HOUR + stay.breakMinutes * MINUTE;
}

/** What the tablet says when the person comes back: the same at every place they work at, but for the hours of the week. */
function sayAtTheDoor(writing: Writing, tap: Tap, stays: readonly Stay[], moved: (stay: Stay) => boolean, members: readonly Member[], about: Setting): void {
  const newest = stays.reduce<Stay | null>((last, stay) => (last === null || stay.last >= last.last ? stay : last), null);
  // A tap from days ago says nothing about now: only one that changes the newest stay moves the clock, and only if nothing newer is known.
  const current = newest !== null && moved(newest) && members.every((member) => member.since === null || newest.last >= member.since);
  const open = newest !== null && newest.outAt === null;
  for (const member of members) {
    const set: Record<string, string | number | null> = {};
    if (current && newest !== null) {
      const due = open ? breakDue(newest, about) : null;
      set['clock_state'] = !open ? 'out' : newest.breakSince !== null ? 'break' : 'in';
      set['since'] = isoOf(!open ? newest.outAt! : (newest.breakSince ?? newest.inAt ?? newest.began));
      // Kept once it is past: from then on nobody can know whether they are still there.
      set['ask_at'] = open ? isoOf(newest.askAt ?? about.now) : null;
      set['break_due_at'] = due === null ? null : isoOf(due);
    }
    if (same(member.id, tap.memberId) || writing.moved.some((one) => same(one.memberId, member.id))) {
      const week = weekOf(tap.day, member.weekStarts);
      const shown = member.weekOf !== null && member.weekOf > week ? member.weekOf : week;
      set['week_of'] = shown;
      set['week_minutes'] = Math.max(0, writing.week(member, shown));
    }
    if (same(member.id, tap.memberId) && member.changedDay !== null) Object.assign(set, { changed_day: null, changed_minutes: null, changed_why: null });
    if (Object.keys(set).length > 0) writing.update('members', member.id, set);
  }
}

/** A press that has just arrived; one that waited to be worked out was taken long ago. */
const JUST = 5 * MINUTE;

/**
 * Whoever does not work here any more presses nothing new. What was pressed
 * before the end and waited on their phone counts, and so does the way out of
 * a night that began on the last day.
 */
function isOver(input: PostingInput, member: Member, fresh: Tap, stored: readonly Stint[], moment: Moment): boolean {
  if (member.active && (member.leftOn === null || fresh.day <= member.leftOn)) return false;
  const row = (input.reads['taps'] ?? []).find((one) => same(one['id'], fresh.id)) ?? {};
  const [received, now] = [moment(row['received_at']), momentOf(input.now)];
  if (received === null || now === null || Math.abs(now - received) > JUST) return false;
  if (fresh.kind !== 'in' && stored.some((stint) => stint.state === 'running')) return false;
  return !(yes(row['late']) && (member.leftOn === null || fresh.day <= member.leftOn));
}

export function tap(input: PostingInput): PostingOutput {
  const line = input.lines[0]!;
  const moment = momentsOf(input);
  if (moment === null) return { rows: [] };
  const members = membersOf(input, moment);
  const taps = tapsOf(input, members, moment);
  const fresh = taps.find((one) => same(one.id, input.source.row));
  if (fresh === undefined) return { rows: [] };
  const at = (memberId: Tap['memberId']): Member => members.find((member) => same(member.id, memberId))!;
  const about: Setting = { members, shifts: shiftsOf(input, moment), settings: input.settings, under18: under18By(input), now: momentOf(input.now) ?? fresh.at };
  const stored = stintsOf(input, moment);
  if (isOver(input, at(fresh.memberId), fresh, stored, moment)) return { rows: [], refusals: [{ line: line.line, reason: 'not-valid' }] };
  const writing = new Writing(line.line, sheetsOf(input));

  const said = dayIn(line.inputs['on']);
  const [first, last] = said === null ? [fresh.day, fresh.day] : [addDays(said, -1), addDays(said, 1)];
  const inside = (one: Tap): boolean => first <= one.day && one.day <= last;
  if (!inside(fresh)) {
    // The rows of its real days were not read, so nothing is worked out from it.
    if (!stored.some((stint) => same(stint.tapId, fresh.id))) writing.begin(at(fresh.memberId), fresh.id, timesOf(apart(fresh, at(fresh.memberId).zone)), null);
    return writing.answer();
  }

  const days = taps.filter(inside);
  const live = (stint: Stint): boolean => stint.state !== 'void';
  const late = clockNumbers(input.settings).lateOutHours * HOUR;
  /** So long after these days begin that no stay from before them can still be going on; or a question that is there already. */
  const asks = (one: Tap): boolean => same(one.id, fresh.id) || one.at - late >= dayBegins(at(one.memberId).zone, first) || stored.some((stint) => live(stint) && same(stint.tapId, one.id));
  const before = replay(days.filter((one) => !same(one.id, fresh.id)), asks, about);
  const after = replay(days, asks, about);
  const was = new Map(before.map((stay) => [String(stay.key), stay]));
  const done = new Set<string>();
  /** Somebody's own words about the same hours. */
  const answered = (stay: Stay): Stint | undefined => {
    const from = stay.inAt ?? stay.began;
    return stored.find((stint) => stint.corrected && live(stint) && stint.tapId === null && stint.inAt !== null && stint.outAt !== null && from < stint.outAt && from > stint.inAt - 3 * HOUR);
  };

  for (const stay of after) {
    const old = was.get(String(stay.key));
    const mine = stored.filter((stint) => same(stint.tapId, stay.key) || stay.taps.some((id) => same(stint.tapId, id)));
    const known = mine.find((stint) => same(stint.tapId, stay.key) && live(stint)) ?? mine.find(live) ?? mine.find((stint) => stint.corrected && same(stint.tapId, stay.key));
    const other = old === undefined || print(old) !== print(stay);
    // A stay that should be there and is not (its own tap could not be worked out when it came) is made now.
    const missing = known === undefined && (dayAt(at(stay.memberId).zone, stay.began - 2 * MINUTE) ?? '') >= first;
    if (!other && !missing) continue;
    if (known !== undefined) done.add(String(known.id));
    const member = at(stay.memberId);
    if (known?.corrected === true) {
      if (old === undefined || pressed(old) !== pressed(stay)) writing.tapSince(known);
      continue;
    }
    const words = known === undefined ? answered(stay) : undefined;
    if (words !== undefined) {
      writing.tapSince(words);
      continue;
    }
    if (known !== undefined && stands(known, stay.key, timesOf(stay))) continue;
    if (known === undefined) writing.begin(member, stay.key, timesOf(stay), null);
    else if (same(known.memberId, stay.memberId)) writing.change(member, known, stay.key, timesOf(stay), null);
    else {
      writing.end(at(known.memberId), known);
      writing.begin(member, stay.key, timesOf(stay), null);
    }
  }
  // A question that has its answer now: its tap belongs to another stay.
  for (const stay of after) {
    for (const stint of stored) {
      if (!live(stint) || stint.corrected || done.has(String(stint.id)) || same(stint.tapId, stay.key)) continue;
      if (stay.taps.some((id) => same(stint.tapId, id))) {
        done.add(String(stint.id));
        writing.end(at(stint.memberId), stint);
      }
    }
  }
  const moved = (stay: Stay): boolean => {
    const old = was.get(String(stay.key));
    return old === undefined || print(old) !== print(stay);
  };
  sayAtTheDoor(writing, fresh, after, moved, members, about);
  writing.clocked(placesOf(input, moment), at(fresh.memberId).placeId, about.now);
  return writing.answer();
}
