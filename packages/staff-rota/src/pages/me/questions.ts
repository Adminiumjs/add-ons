/**
 * EVERY LIST THE PHONE READS. Each one names the person or their own
 * memberships, although the role of staff reads no others: rights add up, and
 * somebody who also makes the week, or does the hours, would read everybody's
 * here. This page is about one person.
 */
import { addDays } from '../../shared/time.ts';
import type { DataFilter } from '../shared/host.ts';
import { keyIn, type Question } from './ports.ts';

const is = (column: string, value: string | number | boolean): DataFilter => ({ column, op: 'eq', value });
const among = (column: string, ids: readonly string[]): DataFilter => ({ column, op: 'in', value: ids.map(keyIn) as never });
const from = (column: string, value: string): DataFilter => ({ column, op: 'gte', value });
const until = (column: string, value: string): DataFilter => ({ column, op: 'lte', value });
const OUT: DataFilter = { column: 'week_state', op: 'in', value: ['published', 'past'] };
const byStart = [{ column: 'starts_at', direction: 'asc' as const }, { column: 'id', direction: 'asc' as const }];

export const ask = {
  memberships: (userId: string): Question => ({ table: 'members', filter: [is('user_id', userId)], sort: [{ column: 'id', direction: 'asc' }] }),
  places: (placeIds: readonly string[]): Question => ({ table: 'places', filter: [among('id', placeIds)] }),
  /** How long hours are kept: all of the settings staff read. */
  settings: (): Question => ({ table: 'settings', filter: [] }),
  jobs: (): Question => ({ table: 'jobs', filter: [], sort: [{ column: 'position', direction: 'asc' }] }),
  trained: (memberIds: readonly string[]): Question => ({ table: 'member_jobs', filter: [among('member_id', memberIds)] }),
  details: (memberIds: readonly string[]): Question => ({ table: 'member_private', filter: [among('member_id', memberIds)] }),
  mails: (personId: string): Question => ({ table: 'person_contact', filter: [is('person_id', keyIn(personId) as string)] }),
  people: (): Question => ({ table: 'people', filter: [], sort: [{ column: 'id', direction: 'asc' }] }),
  shifts: (memberIds: readonly string[], first: string, last: string): Question => ({ table: 'shifts', filter: [among('member_id', memberIds), OUT, from('day', first), until('day', last)], sort: byStart }),
  colleagues: (placeIds: readonly string[], first: string, last: string): Question => ({ table: 'shifts', filter: [among('place_id', placeIds), OUT, is('state', 'assigned'), from('day', first), until('day', last)], sort: byStart }),
  open: (placeIds: readonly string[], today: string): Question => ({ table: 'shifts', filter: [among('place_id', placeIds), OUT, is('state', 'open'), from('day', today)], sort: byStart }),
  weeks: (placeIds: readonly string[], first: string): Question => ({ table: 'weeks', filter: [among('place_id', placeIds), { column: 'state', op: 'in', value: ['published', 'past'] }, from('week_of', first)] }),
  /** One shift, whoever has it now: to say what became of it. */
  these: (shiftIds: readonly string[]): Question => ({ table: 'shifts', filter: [among('id', shiftIds), OUT] }),
  notes: (memberIds: readonly string[]): Question => ({ table: 'shift_notes', filter: [among('member_id', memberIds), is('for_whom', 'person')], sort: [{ column: 'id', direction: 'desc' }] }),
  answers: (memberIds: readonly string[]): Question => ({ table: 'shift_answers', filter: [among('member_id', memberIds)], sort: [{ column: 'id', direction: 'desc' }] }),
  away: (memberIds: readonly string[], today: string): Question => ({ table: 'away', filter: [among('member_id', memberIds), is('state', 'active'), from('last_day', today)] }),
  asked: (memberIds: readonly string[]): Question => ({ table: 'requests', filter: [among('from_member', memberIds)], sort: [{ column: 'id', direction: 'desc' }] }),
  askedOfMe: (memberIds: readonly string[]): Question => ({ table: 'requests', filter: [among('to_member', memberIds)], sort: [{ column: 'id', direction: 'desc' }] }),
  cannot: (memberIds: readonly string[]): Question => ({ table: 'availability', filter: [among('member_id', memberIds)], sort: [{ column: 'id', direction: 'desc' }] }),
  /** The stays of the last weeks: the one going on, the last one, and those with a question. */
  lately: (memberIds: readonly string[], today: string): Question => ({ table: 'stints', filter: [among('member_id', memberIds), from('day', addDays(today, -35))], sort: [{ column: 'id', direction: 'desc' }] }),
  stays: (memberIds: readonly string[], first: string): Question => ({ table: 'stints', filter: [among('member_id', memberIds), from('day', first), until('day', addDays(first, 6))], sort: [{ column: 'in_at', direction: 'asc' }] }),
  stay: (memberIds: readonly string[], id: string): Question => ({ table: 'stints', filter: [among('member_id', memberIds), is('id', keyIn(id) as string)] }),
  sheets: (memberIds: readonly string[], first: string): Question => ({ table: 'sheets', filter: [among('member_id', memberIds), from('to_day', first), until('from_day', addDays(first, 6))] }),
  versions: (memberIds: readonly string[], stintIds: readonly string[]): Question => ({ table: 'stint_versions', filter: [among('member_id', memberIds), among('stint_id', stintIds)], sort: [{ column: 'id', direction: 'asc' }] }),
  corrections: (memberIds: readonly string[], first: string, last: string): Question => ({ table: 'corrections', filter: [among('member_id', memberIds), from('day', first), until('day', last)], sort: [{ column: 'id', direction: 'asc' }] }),
} as const;
