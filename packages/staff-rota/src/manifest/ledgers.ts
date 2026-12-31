/**
 * TWO LEDGERS. `hours`: a tap, or a correction a lead said yes to, becomes
 * stays at work, their versions, the hours of the week and what the tablet
 * says. `days`: another app says somebody is away, and nothing about why; and
 * a lead asks whether somebody is busy elsewhere, and hears yes or nothing.
 *
 * Every read is short: the two days a tap can belong to and the day after,
 * for one person. The person is locked, so a tap on the tablet, a tap on the
 * phone and a correction can never make two different truths.
 */
import type { Doc } from './words.ts';

const day = (column: string): Doc => ({ column, from: ['input.before', 'input.on', 'input.after'] });
/** The person's memberships, everywhere they work: the lock is on the person. */
const MEMBERS: Doc = { as: 'members', table: 'members', by: [{ column: 'person_id', from: 'input.person' }] };
const PLACES: Doc = { as: 'places', table: 'places', by: [{ column: 'id', from: 'members.place_id' }] };
const PERSON_LOCK: Doc = { read: 'members', column: 'person_id', table: 'people' };

/** What a stay's times are written as: the same columns when it is made and when it changes. */
const TIMES = ['sheet_id', 'tap_id', 'shift_id', 'began_on', 'day', 'in_at', 'out_at', 'break_minutes', 'break_since', 'minutes', 'no_break_seen', 'state', 'question', 'ask_at', 'version', 'corrected', 'tap_since', 'unsure'];

const hours: Doc = {
  id: 'hours',
  receipts: 'hour_receipts',
  refusal: 'value',
  writes: {
    sheets: { insert: ['member_id', 'person_id', 'from_day', 'to_day'], update: { by: ['id'], set: ['state'] } },
    stints: { insert: ['member_id', 'person_id', ...TIMES], update: { by: ['id'], set: TIMES } },
    stint_versions: { insert: ['member_id', 'stint_id', 'version', 'state', 'day', 'in_at', 'out_at', 'break_minutes', 'minutes', 'source', 'correction_id'] },
    places: { update: { by: ['id'], set: ['clocks_since', 'clocked_on'] } },
    members: { update: { by: ['id'], set: ['clock_state', 'since', 'ask_at', 'break_due_at', 'week_of', 'week_minutes', 'changed_day', 'changed_minutes', 'changed_why'] } },
  },
  actions: {
    tap: {
      inputs: { member: 'link', person: 'link?', kind: 'text', on: 'date?', before: 'date?', after: 'date?' },
      phases: ['post'],
      reads: [
        MEMBERS,
        PLACES,
        { as: 'stints', table: 'stints', by: [{ column: 'person_id', from: 'input.person' }, day('began_on')] },
        { as: 'taps', table: 'taps', by: [{ column: 'person_id', from: 'input.person' }, day('said_on')] },
        { as: 'shifts', table: 'shifts', by: [{ column: 'member_id', from: 'members.id' }, day('day')], where: [{ column: 'state', eq: 'assigned' }] },
        { as: 'sheets', table: 'sheets', by: [{ column: 'member_id', from: ['input.member', 'stints.member_id', 'taps.member_id'] }] },
      ],
      locks: [PERSON_LOCK],
      // A tap is never refused: while this code cannot answer it is kept, and its hours are worked out later.
      unavailable: { allow: { read: 'members', column: 'taps_kept' } },
      // Whoever answers corrections, and never who may ask for one: every member of staff may, and would work out other people's hours.
      again: { table: 'corrections', may: 'update' },
    },
    correct: {
      inputs: { member: 'link', person: 'link?', stint: 'link?', what: 'text', day: 'date?', came: 'timestamp?', left: 'timestamp?', pause: 'number?', why: 'text' },
      phases: ['post'],
      reads: [
        MEMBERS,
        PLACES,
        { as: 'stints', table: 'stints', by: [{ column: 'id', from: 'input.stint' }] },
        { as: 'corrections', table: 'corrections', by: [{ column: 'id', from: 'source.row' }] },
        { as: 'shifts', table: 'shifts', by: [{ column: 'member_id', from: 'input.member' }, { column: 'day', from: 'input.day' }], where: [{ column: 'state', eq: 'assigned' }] },
        { as: 'sheets', table: 'sheets', by: [{ column: 'member_id', from: 'input.member' }] },
      ],
      locks: [PERSON_LOCK],
    },
  },
};

const days: Doc = {
  id: 'days',
  receipts: 'day_receipts',
  refusal: 'value',
  writes: { away: { insert: ['member_id', 'first_day', 'last_day', 'first_part', 'last_part', 'by_hand', 'person_table', 'person_row', 'who'], update: { by: ['id'], set: ['state'] } } },
  actions: {
    away: {
      // Whose row it is over there, the name it goes by, and the days. There is no input for a kind or a reason, so none can be handed over.
      inputs: { employee: 'rowRef', who: 'text?', first_day: 'date?', last_day: 'date?', first_part: 'text?', last_part: 'text?' },
      phases: ['post', 'reverse'],
      // The name somebody goes by over there. Asked for, it is found here; to be forgotten, it goes, and the days stay.
      holdsPeople: { away: ['who'] },
      reads: [
        { as: 'people', table: 'people', by: [{ column: 'source_table', from: 'input.employee.table' }, { column: 'source_row', from: 'input.employee.row' }] },
        { as: 'members', table: 'members', by: [{ column: 'person_id', from: 'people.id' }] },
        { as: 'mine', table: 'away', by: [{ column: 'receipt_id', from: 'receipt.id' }] },
        // Where somebody was linked afterwards and works at two places, the row at the second one has no receipt.
        { as: 'linked', table: 'away', by: [{ column: 'person_table', from: 'input.employee.table' }, { column: 'person_row', from: 'input.employee.row' }] },
        { as: 'kept', table: 'settings', by: [{ column: 'only', from: 'setting.only' }] },
      ],
      locks: [{ read: 'people', column: 'id', table: 'people' }],
      // Nobody is kept from being ill, or from having leave approved, because the rota is switched off or cannot answer: the days arrive when it can.
      unavailable: { allow: { read: 'kept', column: 'away_kept' } },
    },
    // Asked before a shift is given: only ever tried, never saved, and answered with yes or nothing.
    busy: {
      inputs: { ask: 'link', person: 'link?', before: 'date?', on: 'date?', after: 'date?' },
      phases: ['post'],
      reads: [
        { as: 'lines', table: 'busy_lines', by: [{ column: 'ask_id', from: 'input.ask' }] },
        { as: 'shifts', table: 'shifts', by: [{ column: 'person_id', from: 'input.person' }, day('day')], where: [{ column: 'state', in: ['draft', 'assigned'] }] },
      ],
      locks: [{ read: 'lines', column: 'person_id', table: 'people' }],
      writes: ['away'],
    },
  },
};

export const LEDGERS: readonly Doc[] = [hours, days];
