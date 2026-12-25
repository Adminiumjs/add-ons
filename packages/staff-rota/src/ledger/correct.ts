/**
 * A CORRECTION SOMEBODY SAID YES TO. It makes a new version of a stay, or a
 * stay nobody clocked, and it wins over taps from then on. What was there
 * before stays as the version before.
 */
import type { PostingInput, PostingOutput, PostingReason } from '@adminium/add-on-contracts';

import { dayAt, HOUR, isoOf, MINUTE, momentOf, weekOf, addDays } from '../shared/time.ts';
import { membersOf, momentsOf, placesOf, same, sheetsOf, shiftsOf, stintsOf, type Id } from './read.ts';
import { lengthOf, shiftFor } from './replay.ts';
import { under18By } from './tap.ts';
import { Writing, type Times } from './write.ts';

export function correct(input: PostingInput): PostingOutput {
  const line = input.lines[0]!;
  const no = (reason: PostingReason): PostingOutput => ({ rows: [], refusals: [{ line: line.line, reason }] });
  const moment = momentsOf(input);
  if (moment === null) return no('not-valid');
  const members = membersOf(input, moment);
  const member = members.find((one) => same(one.id, line.inputs['member']));
  const correction = (input.reads['corrections'] ?? []).find((row) => same(row['id'], input.source.row))?.['id'] as Id | undefined;
  if (member === undefined || correction === undefined) return no('not-valid');
  const named = line.inputs['stint'];
  const stint = named === null || named === undefined ? null : (stintsOf(input, moment).find((one) => same(one.id, named)) ?? null);
  // A stay of somebody else, or one that is not there.
  if (named !== null && named !== undefined && (stint === null || !same(stint.memberId, member.id))) return no('not-valid');
  const writing = new Writing(line.line, sheetsOf(input));
  const under18 = under18By(input);
  const what = String(line.inputs['what']);
  let [day, minutes, outAt] = [stint?.day ?? '', 0, stint?.outAt ?? null];

  if (what === 'not-work') {
    if (stint === null || stint.state === 'void') return no('not-valid');
    writing.end(member, stint, correction);
  } else {
    const inAt = what === 'no-break' ? (stint?.inAt ?? null) : moment(line.inputs['came']);
    outAt = what === 'no-break' ? (stint?.outAt ?? null) : moment(line.inputs['left']);
    const pause = what === 'no-break' ? 0 : Math.round(Number(line.inputs['pause'] ?? 0));
    const now = momentOf(input.now);
    // Only what can have happened: an end after the beginning, within a day, not in the future, and a break shorter than the stay.
    if (inAt === null || outAt === null || !(outAt > inAt) || outAt - inAt > 24 * HOUR || (now !== null && outAt > now + 5 * MINUTE)) return no('not-valid');
    if (!(pause >= 0) || pause * MINUTE >= outAt - inAt) return no('not-valid');
    const shift = shiftFor(shiftsOf(input, moment), member.id, inAt);
    const kept = shift === null && stint !== null && stint.shiftId !== null ? stint : null;
    day = shift?.day ?? kept?.day ?? dayAt(member.zone, inAt)!;
    const length = lengthOf(inAt, outAt, pause > 0 ? [pause] : [], false, input.settings, under18(day));
    minutes = length.minutes;
    const times: Times = { shiftId: shift?.id ?? kept?.shiftId ?? null, beganOn: dayAt(member.zone, inAt)!, day, inAt, outAt, breakSince: null, ...length, state: 'done', question: null, askAt: null, corrected: true, unsure: false };
    if (stint === null) writing.begin(member, null, times, correction);
    else writing.change(member, stint, stint.tapId, times, correction);
  }

  // It was the stay they are in right now: the tablet no longer says they are there.
  const current = stint !== null && stint.outAt === null && member.clockState !== 'out' && member.since !== null && (member.since === stint.breakSince || (stint.inAt !== null && Math.abs(member.since - stint.inAt) < MINUTE));
  for (const one of members) {
    const set: Record<string, string | number | null> = {};
    if (current) Object.assign(set, { clock_state: 'out', since: isoOf(outAt ?? momentOf(input.now) ?? member.since!), ask_at: null, break_due_at: null });
    if (same(one.id, member.id)) {
      Object.assign(set, { changed_day: day, changed_minutes: minutes, changed_why: String(line.inputs['why'] ?? '').slice(0, 200) });
      const week = one.weekOf ?? weekOf(day, one.weekStarts);
      const gained = writing.moved.filter((move) => move.day >= week && move.day <= addDays(week, 6));
      if (one.weekOf !== null && gained.length > 0) set['week_minutes'] = Math.max(0, writing.week(one, week));
    }
    if (Object.keys(set).length > 0) writing.update('members', one.id, set);
  }
  writing.clocked(placesOf(input, moment), member.placeId, momentOf(input.now));
  return writing.answer();
}
