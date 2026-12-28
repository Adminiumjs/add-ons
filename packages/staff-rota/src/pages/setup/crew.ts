/**
 * WHO WORKS WHERE, AS A PLANNER KEEPS IT: one person with a line for each
 * place, and what each save changes. A person is never deleted here: their
 * hours are kept, so whoever leaves is marked as gone.
 */
import { dayAt, dayIn, momentOf } from '../../shared/time.ts';
import type { DataRow, DataValue, TreeNode } from '../shared/host.ts';
import { letGo } from '../shared/leaving.ts';
import { changeShift } from '../week/acts.ts';
import { placeIn, shiftIn, weekIn, type Place, type Shift, type Week } from '../week/data.ts';
import type { Ports as WeekPorts } from '../week/ports.ts';
import { asHours, minutesIn } from './names.ts';
import type { SetupPorts, Values } from './ports.ts';

export interface Job {
  id: string;
  name: string;
  order: number;
  /** It came with the sample. */
  sample?: boolean;
}
/** Somebody at one place. */
export interface AtPlace {
  id: string;
  placeId: string;
  active: boolean;
  lead: boolean;
  staffNo: number | null;
  /** Their row of details at the place; null until something stands in it. */
  detailId: string | null;
  payId: string | null;
  /** Agreed minutes a week. */
  agreed: number | null;
  under18Until: string | null;
  phone: string;
  payrollNo: string;
  jobs: readonly { rowId: string; jobId: string }[];
}
export interface Person {
  id: string;
  short: string;
  userId: string | null;
  active: boolean;
  leftOn: string | null;
  /** The day the row was made. */
  since: string | null;
  detailId: string | null;
  contactId: string | null;
  full: string;
  email: string;
  /** What a planner noted of them. */
  note: string;
  /** Invented: they came with the sample. */
  sample?: boolean;
  at: readonly AtPlace[];
}
export interface CrewPlace extends Place {
  /** Whom staff ask there. */
  contactId: string | null;
  sample?: boolean;
}
export interface Crew {
  settings: DataRow | null;
  /** The places in use. */
  places: readonly CrewPlace[];
  jobs: readonly Job[];
  people: readonly Person[];
}

const text = (value: unknown): string => (value === null || value === undefined ? '' : String(value));
const id = (value: unknown): string | null => (text(value) === '' ? null : String(value));
export const yes = (value: unknown): boolean => value === true || value === 1 || value === '1' || value === 'true';
export const key = (value: string): DataValue => (/^\d+$/.test(value) ? Number(value) : value);
const by = <T,>(rows: readonly T[], of: (one: T) => string): Map<string, T[]> => {
  const out = new Map<string, T[]>();
  for (const row of rows) out.set(of(row), [...(out.get(of(row)) ?? []), row]);
  return out;
};

export async function loadCrew(ports: SetupPorts): Promise<Crew> {
  const [settings, places, jobs, people, members, full, reach, details, pays, trained] = await Promise.all((['settings', 'places', 'jobs', 'people', 'members', 'person_private', 'person_contact', 'member_private', 'member_pay', 'member_jobs'] as const).map((table) => ports.list(table)));
  const [ofPerson, detailOf, jobsOf] = [by(members!, (row) => text(row['person_id'])), new Map(details!.map((row) => [text(row['member_id']), row])), by(trained!, (row) => text(row['member_id']))];
  const payOf = new Map(pays!.map((row) => [text(row['member_id']), row]));
  const reachOf = new Map(reach!.map((row) => [text(row['person_id']), row]));
  const fullOf = new Map(full!.map((row) => [text(row['person_id']), row]));
  return {
    settings: settings![0] ?? null,
    places: places!.filter((row) => yes(row['active'])).map((row): CrewPlace => ({ ...placeIn(row), contactId: id(row['contact_id']), sample: row['sample'] === 'here' })).sort((a, b) => a.name.localeCompare(b.name)),
    jobs: jobs!.filter((row) => yes(row['active'])).map((row) => ({ id: String(row['id']), name: text(row['name']), order: Number(row['position'] ?? 0), sample: row['sample'] === 'here' })).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)),
    people: people!
      .map((row): Person => {
        const own = fullOf.get(String(row['id']));
        const contact = reachOf.get(String(row['id']));
        const made = momentOf(row['created_at']);
        return {
          id: String(row['id']),
          short: text(row['short_name']),
          userId: id(row['user_id']),
          active: yes(row['active']),
          leftOn: dayIn(row['left_on']),
          since: made === null ? null : dayAt('UTC', made),
          detailId: own === undefined ? null : String(own['id']),
          full: text(own?.['full_name']),
          contactId: contact === undefined ? null : String(contact['id']),
          email: text(contact?.['email']),
          note: text(contact?.['note']),
          sample: row['sample'] === 'here',
          at: (ofPerson.get(String(row['id'])) ?? []).map((member): AtPlace => {
            const detail = detailOf.get(String(member['id']));
            const pay = payOf.get(String(member['id']));
            return {
              id: String(member['id']),
              placeId: String(member['place_id']),
              active: yes(member['active']),
              lead: yes(member['lead']),
              staffNo: id(member['staff_no']) === null ? null : Number(member['staff_no']),
              detailId: detail === undefined ? null : String(detail['id']),
              agreed: minutesIn(detail?.['hours_week']),
              under18Until: dayIn(detail?.['under_18_until']),
              phone: text(detail?.['phone']),
              payId: pay === undefined ? null : String(pay['id']),
              payrollNo: text(pay?.['personnel_no']),
              jobs: (jobsOf.get(String(member['id'])) ?? []).map((one) => ({ rowId: String(one['id']), jobId: String(one['job_id']) })),
            };
          }),
        };
      })
      .sort((a, b) => a.short.localeCompare(b.short) || Number(a.id) - Number(b.id)),
  };
}

export const here = (person: Pick<Person, 'at'>): readonly AtPlace[] => person.at.filter((one) => one.active);
/** The jobs somebody is trained for, wherever. */
export const jobsOf = (person: Person): ReadonlySet<string> => new Set(here(person).flatMap((one) => one.jobs.map((job) => job.jobId)));
/** The day after which somebody is under no protection of their age any more, whatever place wrote it down. */
export const under18Until = (person: Person, today: string): string | null => person.at.map((one) => one.under18Until).filter((day): day is string => day !== null && day > today).sort().at(-1) ?? null;
export const agreedOf = (person: Person): number | null => here(person).reduce<number | null>((sum, one) => (one.agreed === null ? sum : (sum ?? 0) + one.agreed), null);

export interface NewPlaceLine {
  placeId: string;
  agreed: number | null;
  lead?: boolean;
}
export interface NewPerson {
  full: string;
  short: string;
  email?: string;
  userId?: string | null;
  phone?: string;
  staffNo?: number | null;
  payrollNo?: string;
  under18Until?: string | null;
  jobIds: readonly string[];
  at: readonly NewPlaceLine[];
}

const detailValues = (one: { agreed: number | null; phone?: string | undefined; under18Until?: string | null | undefined }): Values => ({
  ...(one.agreed === null ? {} : { hours_week: asHours(one.agreed) }),
  ...(one.phone === undefined || one.phone === '' ? {} : { phone: one.phone }),
  ...(one.under18Until === undefined || one.under18Until === null ? {} : { under_18_until: one.under18Until }),
});
const memberNode = (person: Pick<NewPerson, 'phone' | 'staffNo' | 'payrollNo' | 'under18Until' | 'jobIds'>, line: NewPlaceLine): TreeNode => ({
  values: { place_id: key(line.placeId), ...(line.lead === true ? { lead: true } : {}), ...(person.staffNo === undefined || person.staffNo === null ? {} : { staff_no: person.staffNo }) },
  children: { member_private: [{ values: detailValues({ agreed: line.agreed, phone: person.phone, under18Until: person.under18Until }) }], ...(person.payrollNo === undefined || person.payrollNo === '' ? {} : { member_pay: [{ values: { personnel_no: person.payrollNo } }] }), ...(person.jobIds.length === 0 ? {} : { member_jobs: person.jobIds.map((job) => ({ values: { job_id: key(job) } })) }) },
});

export const addPerson = (ports: SetupPorts, person: NewPerson): Promise<DataRow> =>
  ports.createPerson({
    values: { short_name: person.short, ...(person.userId === undefined || person.userId === null ? {} : { user_id: person.userId }) },
    children: {
      person_private: [{ values: { full_name: person.full } }],
      // Without an address too: then the list of messages names whoever could not be told.
      person_contact: [{ values: person.email === undefined || person.email === '' ? {} : { email: person.email } }],
      members: person.at.map((line) => memberNode(person, line)),
    },
  });

/** Somebody at one more place, or back at one they had left. */
export async function addToPlace(ports: SetupPorts, person: Person, line: NewPlaceLine): Promise<void> {
  if (!person.active) await ports.update('people', person.id, { active: true, left_on: null });
  const had = person.at.find((one) => one.placeId === line.placeId);
  if (had !== undefined) {
    if (!had.active) await ports.update('members', had.id, { active: true });
    if (line.agreed !== null && had.agreed === null) await keepDetail(ports, had, { hours_week: asHours(line.agreed) });
    return;
  }
  const member = await ports.create('members', { place_id: key(line.placeId), person_id: key(person.id) });
  // Under 18 at one place is under 18 at the other.
  const until = person.at.map((one) => one.under18Until).find((day) => day !== null) ?? null;
  await ports.create('member_private', { member_id: member['id'] as DataValue, ...detailValues({ agreed: line.agreed, under18Until: until }) });
  for (const job of jobsOf(person)) await ports.create('member_jobs', { member_id: member['id'] as DataValue, job_id: key(job) });
}

export async function keepDetail(ports: SetupPorts, at: AtPlace, values: Values): Promise<void> {
  if (at.detailId === null) await ports.create('member_private', { member_id: key(at.id), ...values });
  else await ports.update('member_private', at.detailId, values);
}
export async function keepFull(ports: SetupPorts, person: Person, full: string): Promise<void> {
  if (person.detailId === null) await ports.create('person_private', { person_id: key(person.id), full_name: full });
  else await ports.update('person_private', person.detailId, { full_name: full });
}
const orNothing = (typed: string): string | null => (typed === '' ? null : typed);
export async function keepPayrollNo(ports: SetupPorts, at: AtPlace, typed: string): Promise<void> {
  if (at.payId === null) await ports.create('member_pay', { member_id: key(at.id), personnel_no: orNothing(typed) });
  else await ports.update('member_pay', at.payId, { personnel_no: orNothing(typed) });
}
export async function keepEmail(ports: SetupPorts, person: Person, email: string): Promise<void> {
  if (person.contactId === null) await ports.create('person_contact', { person_id: key(person.id), email: orNothing(email) });
  else await ports.update('person_contact', person.contactId, { email: orNothing(email) });
}
/** Trained for a job is trained for it at every place. */
export async function setJob(ports: SetupPorts, person: Person, jobId: string, can: boolean): Promise<void> {
  for (const at of here(person)) {
    const had = at.jobs.find((one) => one.jobId === jobId);
    if (can && had === undefined) await ports.create('member_jobs', { member_id: key(at.id), job_id: key(jobId) });
    if (!can && had !== undefined) await ports.remove('member_jobs', had.rowId);
  }
}
/** The jobs of these names, the new ones made. */
export async function jobsNamed(ports: SetupPorts, had: readonly Job[], names: readonly string[]): Promise<ReadonlyMap<string, string>> {
  const out = new Map(had.map((job) => [job.name.toLowerCase(), job.id]));
  let order = Math.max(0, ...had.map((job) => job.order));
  for (const name of names.map((one) => one.trim()).filter((one) => one !== '')) {
    if (out.has(name.toLowerCase())) continue;
    out.set(name.toLowerCase(), String((await ports.create('jobs', { name, position: (order += 1) }))['id']));
  }
  return out;
}

/* ── leaving ────────────────────────────────────────────────────────────── */

export interface Freed {
  shift: Shift;
  week: Week;
}
/** The shifts somebody still has after a day, of these memberships. What has begun already is not taken from anybody: it was worked, or missed. */
export async function shiftsAfter(week: WeekPorts, places: readonly Place[], members: readonly AtPlace[], day: string, now = Date.now()): Promise<readonly Freed[]> {
  if (members.length === 0) return [];
  const rows = await week.list('shifts', [{ column: 'member_id', op: 'in', value: members.map((one) => one.id) }, { column: 'day', op: 'gt', value: day }]);
  const shifts = rows.map((row) => shiftIn(row, (placeId) => places.find((place) => place.id === placeId)?.zone ?? 'UTC')).filter((shift) => shift.state !== 'cancelled' && shift.startsAt > now);
  if (shifts.length === 0) return [];
  const weeks = new Map((await week.list('weeks', [{ column: 'id', op: 'in', value: [...new Set(shifts.map((shift) => shift.weekId))] }])).map((row) => [String(row['id']), weekIn(row)]));
  return shifts.flatMap((shift) => (weeks.has(shift.weekId) ? [{ shift, week: weeks.get(shift.weekId)! }] : []));
}
const openUp = async (week: WeekPorts, freed: readonly Freed[], personId: string): Promise<void> => {
  for (const one of freed) await changeShift(week, one.week, one.shift, { memberId: null }, [], personId);
};

/**
 * Somebody's last day. The day first, so that nobody gives them another shift
 * meanwhile. Once it is over, no place and no PIN are theirs here, and no mail
 * goes to them any more: that before their shifts are open, or they would be
 * offered them. Their own hours they go on reading. Cut short, it goes on
 * where it stopped when it is pressed again.
 */
export async function leave(ports: SetupPorts, week: WeekPorts, crew: Crew, person: Person, day: string, today: string): Promise<number> {
  if (person.leftOn !== day) await ports.update('people', person.id, { left_on: day });
  const freed = await shiftsAfter(week, crew.places, person.at, day);
  if (day < today) await close(ports, person);
  await openUp(week, freed, person.id);
  return freed.length;
}
export const close = (ports: SetupPorts, person: Pick<Person, 'id' | 'at'>): Promise<void> =>
  letGo({ members: (id, values) => ports.update('members', id, values), people: (id, values) => ports.update('people', id, values) }, { personId: person.id, members: here(person).map((one) => one.id) });
/** What is kept of somebody and is needed for nothing once they have left. The hours stay, and so do the name and the number payroll knows them by. */
export type Personal = { what: readonly ('phone' | 'email' | 'note' | 'birthday' | 'cannot')[]; cannot: readonly string[]; /** Mails that went to them: each says where, and what was sent stays as it was sent or goes. */ mails: readonly string[] };
export async function personalOf(ports: Pick<SetupPorts, 'list'>, person: Person): Promise<Personal> {
  const cannot = person.at.length === 0 ? [] : (await ports.list('availability', [{ column: 'member_id', op: 'in', value: person.at.map((one) => key(one.id)) }])).map((row) => String(row['id']));
  const mails = person.contactId === null ? [] : (await ports.list('messages', [{ column: 'contact_id', op: 'eq', value: key(person.contactId) }])).map((row) => String(row['id']));
  return {
    what: [
      ...(person.at.some((one) => one.phone !== '') ? ['phone' as const] : []),
      ...(person.email === '' && mails.length === 0 ? [] : ['email' as const]),
      ...(person.note === '' ? [] : ['note' as const]),
      ...(person.at.some((one) => one.under18Until !== null) ? ['birthday' as const] : []),
      ...(cannot.length === 0 ? [] : ['cannot' as const]),
    ],
    cannot,
    mails,
  };
}
export async function forget(ports: SetupPorts, person: Person): Promise<void> {
  for (const at of person.at) if (at.detailId !== null && (at.phone !== '' || at.under18Until !== null)) await ports.update('member_private', at.detailId, { phone: null, under_18_until: null });
  if (person.contactId !== null && (person.email !== '' || person.note !== '')) await ports.update('person_contact', person.contactId, { email: null, note: null });
  const { cannot, mails } = await personalOf(ports, person);
  for (const id of cannot) await ports.remove('availability', id);
  for (const id of mails) await ports.remove('messages', id);
}
/** Whose last day is over and who is still here: said once, on the next look at the list. */
export const overdue = (crew: Crew, today: string): readonly Person[] => crew.people.filter((one) => one.active && one.leftOn !== null && one.leftOn < today);
export async function isBack(ports: SetupPorts, person: Person, placeIds: readonly string[]): Promise<void> {
  await ports.update('people', person.id, { active: true, left_on: null });
  for (const at of person.at) if (!at.active && placeIds.includes(at.placeId)) await ports.update('members', at.id, { active: true });
}
/** Not at this place any more, from today on: what is still to come there is open. */
export async function leavePlace(ports: SetupPorts, week: WeekPorts, crew: Crew, person: Person, at: AtPlace, today: string): Promise<number> {
  const freed = await shiftsAfter(week, crew.places, [at], today);
  await ports.update('members', at.id, { active: false });
  await openUp(week, freed, person.id);
  return freed.length;
}
