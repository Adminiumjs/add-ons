/**
 * WHO IS TOLD WHAT, AND WHEN.
 *
 * EACH ONE ALONE. A message goes from the row it is about to the memberships
 * and from there to the one address of a person; nobody is ever in copy.
 *
 * ONCE. The week goes out one time, whatever is pressed again. Changes after
 * that are gathered: one mail an hour for each person, however many shifts
 * were moved, and only to those they are about. A change to a shift of the
 * next hours is the exception: it goes at once, at night too. So does the week
 * itself, to whoever begins in the hours after it went out.
 *
 * NOT AT NIGHT. Everything else waits for seven in the morning, on the clock
 * of the business. What nobody needs by then is not sent: a shift somebody
 * has, a request that was taken back.
 *
 * WHOEVER HAS LEFT is told nothing any more.
 *
 * NOTHING ANYBODY ELSE MAY NOT SEE. A mail names a day, a place or a job. It
 * never says how long somebody worked, why a shift changed, that somebody is
 * away, or who a colleague is. A time of day is left out as well: Adminium
 * writes one on its own clock, and a place may have another.
 *
 * NO ADDRESS. The message is kept all the same, as "not sent", with the
 * person's name beside it: the planner's list of messages shows whom to tell
 * in another way.
 */
import type { Doc } from '../manifest/words.ts';
import { CAN_BE_SWITCHED_OFF, EVERY_KIND, type Kind } from './kinds.ts';

export const NIGHT = { from: '21:00', to: '07:00' } as const;
/** The minutes changes are gathered, and those for a shift of the next hours. */
export const GATHERED = 60;
export const GATHERED_SOON = 2;
/** Requests for one shift come in together: the lead hears of them once. */
export const GATHERED_REQUESTS = 10;

export const templateOf = (name: string): string => `staff-rota-${name}`;

const HERE: Doc = { column: 'active', in: [true] };
/** Whoever has an account can answer on their phone; the others are asked by their lead. */
const CAN_ANSWER: Doc = { column: 'user_id', empty: false };
const address: Doc = { table: 'person_contact', from: 'person_id', to: 'id', where: [{ column: 'here', in: [true] }] };
const member = (from: string, ...where: Doc[]): Doc => ({ table: 'members', from, to: 'person_id', ...(where.length === 0 ? {} : { where }) });
const toPerson: Doc = { each: { from: 'person_id', through: [address] } };
const toMember = (column: string): Doc => ({ each: { from: column, through: [member('id'), address] } });
const eq = (column: string, value: unknown): Doc => ({ column, eq: value });
const turns = (table: string, column: string, to: unknown, more: Doc = {}): Doc => ({ onChange: { table, column, to, ...more } });
const waits: Doc = { quiet: NIGHT };
const asLongAs = (column: string, gone: readonly string[]): Doc => ({ dropWhen: [{ column, in: gone, reason: 'no-longer-needed' }] });

const TOLD = [eq('what', 'changed'), eq('for_whom', 'person')];
const changes = (soon: 0 | 1): Doc => ({ link: 'person_id', onCreate: { table: 'shift_notes', via: 'person_id', where: [...TOLD, eq('soon', soon)] }, ...toPerson });
const lacking = { where: { column: 'question', in: ['no-out', 'no-in'] } };
const missing: Doc = { link: 'stint_id', ...toPerson, ...waits, ...asLongAs('state', ['running', 'done', 'void']) };
/**
 * To everybody trained for it who works here, and not beyond their last day:
 * but for whoever gave it away because they cannot work it, and whoever wants
 * no offers. Before it goes that is looked at once more, and whether any of
 * them is still open.
 */
const offered = (staying: Doc): Doc => ({
  link: 'offer_id',
  onCreate: { table: 'offers' },
  holdSeconds: GATHERED * 60,
  ...waits,
  dropWhen: [{ column: 'open', lte: 0, reason: 'no-longer-needed' }],
  except: [{ is: 'given_up_contact' }, { table: 'person_contact', person: 'self_id', other: 'no_offers_id', is: 'settings_id' }],
  each: { from: 'fits_whom', through: [{ table: 'member_jobs', from: 'fits_whom', to: 'member_id' }, member('id', HERE, CAN_ANSWER, { column: 'left_on', ...staying }), address] },
});
const leads: Doc = { each: { from: 'shift_id', through: [{ table: 'shifts', from: 'id', to: 'place_id' }, member('place_id', HERE, { column: 'lead', in: [true] }), address] } };
/** Nobody is told of their own request: they may not answer it. */
const asked: Doc = { link: 'shift_id', ...waits, batchMinutes: GATHERED_REQUESTS, dropWhen: [{ column: 'to_answer', lte: 0, reason: 'no-longer-needed' }], except: [{ is: 'from_contact' }], ...leads };
const answered = (state: string, who: 'from_member' | 'to_member', where?: Doc): Doc => ({ link: 'request_id', ...waits, ...turns('requests', 'state', state, where === undefined ? {} : { where }), ...toMember(who) });
/** The other side of a swap is told only where they had said yes: whoever refuses knows it. */
const HAD_AGREED: Doc = { column: 'agreed_at', isNull: false };
const corrected = (state: string): Doc => ({ link: 'person_id', ...waits, batchMinutes: GATHERED, ...turns('corrections', 'state', state, { via: 'person_id' }), ...toPerson });

/** The week, to whoever has a shift in it. */
const published = (...when: Doc[]): Doc => ({ link: 'week_id', ...turns('weeks', 'state', 'published'), each: { from: 'id', through: [{ table: 'shifts', from: 'week_id', to: 'person_id', where: [{ column: 'state', in: ['assigned'] }, ...when] }, address] } });

const PRODUCERS: readonly (Doc & { kind: Kind })[] = [
  // First whoever begins in the next hours: what they were told once is not told again by the second.
  { kind: 'week', ...published({ column: 'soon', in: [1] }) },
  { kind: 'week', ...published(), ...waits },
  { kind: 'changed', ...changes(0), ...waits, batchMinutes: GATHERED },
  { kind: 'changed-soon', ...changes(1), batchMinutes: GATHERED_SOON },
  // Open shifts of a week that is out, and those of a week that goes out stand in its own mail. No last day, or one that is not over.
  { kind: 'open', ...offered({ empty: true }) },
  { kind: 'open', ...offered({ notBefore: 'today' }) },
  { kind: 'swap', link: 'request_id', ...waits, ...asLongAs('state', ['agreed', 'approved', 'refused', 'withdrawn', 'over']), onCreate: { table: 'requests', where: eq('kind', 'swap') }, ...toMember('to_member') },
  { kind: 'decide', ...asked, onCreate: { table: 'requests', via: 'shift_id', where: { column: 'kind', in: ['take', 'drop'] } } },
  { kind: 'decide', ...asked, ...turns('requests', 'state', 'agreed', { via: 'shift_id' }) },
  { kind: 'yes', ...answered('approved', 'from_member') },
  { kind: 'yes', ...answered('approved', 'to_member', HAD_AGREED) },
  { kind: 'no', ...answered('refused', 'from_member') },
  { kind: 'no', ...answered('refused', 'to_member', HAD_AGREED) },
  { kind: 'missing', ...missing, onCreate: { table: 'stints', where: [eq('state', 'asks'), lacking.where] } },
  { kind: 'missing', ...missing, ...turns('stints', 'state', 'asks', lacking) },
  { kind: 'hours', ...corrected('applied') },
  { kind: 'hours-no', ...corrected('refused') },
];

export const outbox: Doc = {
  table: 'messages',
  columns: { kind: 'kind', status: 'status', to: 'to_address', language: 'language', due: 'due', sentAt: 'sent_at', error: 'error', skipReason: 'skip_reason', repeatKey: 'repeat_key' },
  links: { contact: 'contact_id', person: 'person_id', offer: 'offer_id', place: 'place_id', week: 'week_id', shift: 'shift_id', request: 'request_id', correction: 'correction_id', stint: 'stint_id' },
  recipient: { via: 'contact_id', table: 'person_contact', email: 'email', language: 'language', optIn: 'mails' },
  settings: { table: 'settings', name: 'business_name' },
  kinds: Object.fromEntries(EVERY_KIND.map((kind) => [kind, templateOf(kind)])),
  classes: Object.fromEntries(EVERY_KIND.map((kind) => [kind, 'service'])),
  producers: PRODUCERS.map((producer) => (CAN_BE_SWITCHED_OFF.includes(producer.kind) ? { ...producer, optIn: true } : producer)),
};
