/** WHAT THE SET-UP READS AND SAVES, as whoever is signed in: the planner everything of the deliveries, the owner also people and maps. */
import type { DataRow } from '../../shared/host.ts';
import { codeTown } from '../../../import/clean.ts';
import { addDays, dayAt, iso, momentIn, momentOf, timeAt, zoneHere } from '../../../import/time.ts';
import type { ImportPorts } from '../../../import/write.ts';
import { roundsWithDriver, roundsWithVan } from '../../vans/common/acts.ts';
import { isRefused, refusalOf, townsOf, type Ports, type Values } from '../../vans/common/ports.ts';
import { clockIn, clockTrouble, type MailClock } from '../../shared/mail-clock.ts';
import { depotIn, driverIn, reasonIn, roundIn, settingsIn, vanIn, type Depot, type Driver, type Reason, type Round, type Settings, type Van } from '../../vans/common/rows.ts';
import { lawIn, NO_LAW, type Area, type Law } from '../../../shared/days.ts';

/* ── reading ─────────────────────────────────────────────────────────── */

export interface Setup {
  settings: Settings;
  depots: Depot[];
  vans: Van[];
  drivers: Driver[];
  reasons: Reason[];
  /** An app here hands its orders over by itself. */
  fed: boolean;
  me: { id: string; name: string };
  /** May invite people and give roles. */
  mayInvite: boolean;
  maySettings: boolean;
  mapsOn: boolean;
  /** Whether Adminium can send mail at all; null where it does not say. */
  mail: boolean | null;
  /** The clock customers read, as far as this Adminium says. */
  clock: MailClock;
  /** False where mails go out without their link: nobody has said which address customers reach this Adminium at. Null where that is not known. */
  address: boolean | null;
  currency: string | null;
  /** Days, windows and areas; null on an install that does not keep them yet. */
  law: Law | null;
}

const list = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);
const inner = (value: unknown): Readonly<Record<string, unknown>> => {
  const at = value as { data?: unknown } | null | undefined;
  return ((at?.data ?? at) as Readonly<Record<string, unknown>> | null | undefined) ?? {};
};
/** What does not change while a page is open is asked once for it, not after every save. */
const standing = new WeakMap<Ports, Map<string, Promise<Readonly<Record<string, unknown>>>>>();
/** `with_`: the tables of days, windows and areas this install has. */
export async function loadSetup(ports: Ports, with_: { law: boolean }): Promise<Setup> {
  const quiet = (path: string): Promise<Readonly<Record<string, unknown>>> => {
    const known = standing.get(ports) ?? new Map<string, Promise<Readonly<Record<string, unknown>>>>();
    standing.set(ports, known);
    const had = known.get(path);
    if (had !== undefined) return had;
    const asked = ports.ask('GET', path).then(inner, () => (known.delete(path), {}));
    known.set(path, asked);
    return asked;
  };
  const [settings, depots, vans, drivers, reasons, kit, boot, info, law] = await Promise.all([
    ports.list('settings'),
    ports.list('depots'),
    ports.list('vehicles'),
    ports.list('drivers'),
    ports.list('fail_reasons'),
    quiet('/api/v1/add-ons/deliveries/kit'),
    quiet('/api/v1/bootstrap'),
    quiet('/api/v1/system/info'),
    with_.law ? loadLaw(ports) : null,
  ]);
  const own = settingsIn(settings[0] ?? { id: 1 });
  const user = inner(boot['user']);
  const may = list(boot['systemActions']).map(String);
  // Only whoever may change it is told; the others hear nothing of it.
  const post = may.includes('settings.manage') ? await quiet('/api/v1/settings/email') : {};
  const maps = inner(boot['maps']);
  return {
    settings: own,
    depots: depots.map(depotIn),
    vans: vans.map(vanIn),
    drivers: drivers.map(driverIn),
    reasons: reasons.map(reasonIn).sort((a, b) => a.position - b.position || Number(a.id) - Number(b.id)),
    fed: list(kit['hosts']).some((one) => (one as { via?: string }).via === 'posting'),
    me: { id: String(user['id'] ?? ''), name: String(user['name'] ?? '') },
    mayInvite: may.includes('users.manage') && may.includes('roles.manage'),
    maySettings: may.includes('settings.manage'),
    mapsOn: maps['enabled'] !== false,
    mail: typeof info['smtpConfigured'] === 'boolean' ? info['smtpConfigured'] : null,
    clock: clockIn(kit),
    address: 'publicOrigin' in post ? post['publicOrigin'] !== null || inner(inner(post['locks'])['publicOrigin'])['allowed'] === false : null,
    currency: typeof kit['currency'] === 'string' ? kit['currency'] : null,
    law: law === null ? null : { ...law, openDays: own.openDays ?? NO_LAW.openDays },
  };
}

const text = (row: DataRow, column: string): string => (row[column] === null || row[column] === undefined ? '' : String(row[column]));
const loadLaw = async (ports: Ports): Promise<Law> => {
  const [windows, closed, areas] = await Promise.all([ports.list('windows'), ports.list('closed_days'), ports.list('areas')]);
  return lawIn(null, { windows, closed, areas });
};

/* ── the business ────────────────────────────────────────────────────── */

export const saveSettings = (ports: Ports, settings: Settings, values: Values): Promise<DataRow> => ports.update('settings', settings.id, values);

export interface TypedDepot {
  name: string;
  line1: string;
  /** Postcode and town in one field, as people say them. */
  town: string;
  country: string;
  /** A map link or two numbers; empty: the middle of the town, or the pin that is there. */
  pin: string;
}
export const typedDepot = (depot: Depot): TypedDepot => ({ name: depot.name, line1: depot.line1, town: [depot.postcode, depot.town].filter((one) => one !== '').join(' '), country: depot.country, pin: '' });
/** A depot, with the middle of its town as its place until somebody sets the pin. */
export async function saveDepot(ports: Ports, depot: Depot | null, typed: TypedDepot): Promise<Depot> {
  const line1 = typed.line1.trim();
  const said = typed.town.trim();
  const found = codeTown(said);
  const at = found ?? (/^\d[\d ]*$/.test(said) ? { postcode: said, town: '' } : { postcode: '', town: said });
  const country = typed.country.trim().toUpperCase();
  // A postcode nobody here can see stays unless another one is typed.
  const kept = depot?.hidden === true && at.postcode === '' && at.town === depot.town;
  const moved = depot === null || depot.line1 !== line1 || (!kept && depot.postcode !== at.postcode) || depot.town !== at.town || depot.country !== country;
  let place: unknown;
  if (typed.pin.trim() !== '') place = typed.pin.trim();
  else if ((moved || depot.pin === null) && at.town !== '') {
    // Where nobody knows the town the depot stands without a place, as before.
    const [town] = await townsOf(ports, [{ town: at.town, country: country === '' ? null : country }]).catch(() => [null]);
    if (town !== null && town !== undefined) place = { placeId: town };
    else if (moved && depot?.pin !== null && depot !== null) place = null;
  }
  const values = { name: typed.name.trim() === '' ? null : typed.name.trim(), line1: line1 === '' ? null : line1, ...(kept ? {} : { postcode: at.postcode === '' ? null : at.postcode }), town: at.town === '' ? null : at.town, country: country === '' ? null : country, ...(place === undefined ? {} : { place }) } as Values;
  return depotIn(depot === null ? await ports.create('depots', values) : await ports.update('depots', depot.id, values));
}
export const useDepot = async (ports: Ports, id: string, active: boolean): Promise<Depot> => depotIn(await ports.update('depots', id, { active }));

/* ── who drives ──────────────────────────────────────────────────────── */

export interface Person {
  id: string;
  name: string;
  email: string;
  status: string;
  drives: boolean;
}
export interface People {
  roleId: string;
  people: Person[];
}
interface UserRow {
  id: string;
  name: string | null;
  email: string | null;
  status: string;
  roles?: { id: string; slug: string }[];
}
/** The accounts here, and the role a driver has. Null for whoever may not see them. */
export async function loadPeople(ports: Ports): Promise<People | null> {
  try {
    const { roles } = (await ports.ask('GET', '/api/v1/roles')) as { roles: { id: string; slug: string; appKey?: string }[] };
    // The add-on's own, whatever language its name is in and whatever else is called a driver here.
    const role = roles.find((one) => one.appKey?.split('~')[0] === 'deliveries' && one.slug.endsWith('-driver'));
    if (role === undefined) return null;
    const people: Person[] = [];
    let cursor: string | null = null;
    do {
      const page = (await ports.ask('GET', `/api/v1/users?limit=100${cursor === null ? '' : `&cursor=${encodeURIComponent(cursor)}`}`)) as { users: UserRow[]; nextCursor: string | null };
      people.push(...page.users.map((one) => ({ id: one.id, name: one.name ?? one.email ?? '', email: one.email ?? '', status: one.status, drives: (one.roles ?? []).some((had) => had.id === role.id) })));
      cursor = page.nextCursor;
    } while (cursor !== null && people.length < 1000);
    return { roleId: role.id, people };
  } catch (caught) {
    if (isRefused(caught, 'FORBIDDEN')) return null;
    throw caught;
  }
}

export interface Invited {
  driver: Driver;
  /** The invitation went out by mail. */
  sent: boolean;
  /** The way in, to be handed over where no mail goes out. */
  link: string | null;
}
/** The driver's own row, once for each account. */
async function rowFor(ports: Ports, userId: string, name: string, phone: string): Promise<Driver> {
  const [had] = await ports.list('drivers', [{ column: 'user_id', op: 'eq', value: userId }]);
  if (had === undefined) return driverIn(await ports.create('drivers', { user_id: userId, name, phone: phone.trim() === '' ? null : phone.trim() }));
  return driverIn(await ports.update('drivers', String(had['id']), { active: true, ...(phone.trim() === '' ? {} : { phone: phone.trim() }) }));
}
/** A new account with the driver's role and nothing more. `waiting`: a driver whose name was written down before. */
export async function invite(ports: Ports, roleId: string, typed: { name: string; email: string; phone: string }, waiting?: Driver): Promise<Invited> {
  const said = (await ports.ask('POST', '/api/v1/users', { email: typed.email.trim(), name: typed.name.trim(), roleIds: [roleId] })) as { user: { id: string }; invite?: { activationPath?: string } | null; emailSent?: boolean };
  const values = { name: typed.name.trim(), phone: typed.phone.trim() === '' ? null : typed.phone.trim() };
  const driver = waiting === undefined ? await rowFor(ports, said.user.id, typed.name.trim(), typed.phone) : driverIn(await ports.update('drivers', waiting.id, { ...values, user_id: said.user.id, active: true }));
  return { driver, sent: said.emailSent === true, link: said.emailSent === true ? null : (said.invite?.activationPath ?? null) };
}
export async function inviteAgain(ports: Ports, userId: string): Promise<{ sent: boolean; link: string | null }> {
  const said = (await ports.ask('POST', `/api/v1/users/${encodeURIComponent(userId)}/invite/resend`)) as { invite?: { activationPath?: string } | null; emailSent?: boolean };
  return { sent: said.emailSent === true, link: said.emailSent === true ? null : (said.invite?.activationPath ?? null) };
}
/** Somebody who has an account here already: from the counter, or a driver of a second shop. Their other roles stay. */
export async function letDriveToo(ports: Ports, roleId: string, person: Person, phone: string, waiting?: Driver): Promise<Driver> {
  if (!person.drives) await ports.ask('POST', `/api/v1/users/${encodeURIComponent(person.id)}/roles`, { roleId });
  if (waiting === undefined) return rowFor(ports, person.id, person.name, phone);
  return driverIn(await ports.update('drivers', waiting.id, { user_id: person.id, active: true }));
}
/** Whoever puts the rounds together may drive one as well: their rights are enough, they only have to be on the list. */
export const iDrive = (ports: Ports, me: { id: string; name: string }): Promise<Driver> => rowFor(ports, me.id, me.name, '');
/** A name, written down before there is an account. */
export const nameDriver = async (ports: Ports, name: string, phone: string): Promise<Driver> => driverIn(await ports.create('drivers', { name: name.trim(), phone: phone.trim() === '' ? null : phone.trim() }));

export interface TypedDriver {
  name: string;
  phone: string;
  active: boolean;
  days: string;
  awayFrom: string;
  awayTo: string;
}
export const typedDriver = (driver: Driver): TypedDriver => ({ name: driver.name, phone: driver.phone, active: driver.active, days: driver.days, awayFrom: driver.awayFrom ?? '', awayTo: driver.awayTo ?? '' });
/** `days`: whether this install keeps the days somebody drives. */
export const saveDriver = async (ports: Ports, id: string, typed: TypedDriver, days: boolean): Promise<Driver> =>
  driverIn(await ports.update('drivers', id, { name: typed.name.trim(), phone: typed.phone.trim() === '' ? null : typed.phone.trim(), active: typed.active, ...(days ? { days: typed.days === '' ? null : typed.days, away_from: typed.awayFrom === '' ? null : typed.awayFrom, away_to: typed.awayTo === '' ? null : typed.awayTo, presence: typed.awayFrom === '' ? 'here' : 'away' } : {}) }));
/** No longer drives here. Their name stays on the rounds they drove; the driver's role goes, the account and its other roles stay. `clear`: their phone, the days they drove and when they were away go too. */
export async function letGo(ports: Ports, driver: Driver, roleId: string | null, clear = false): Promise<void> {
  if (roleId !== null && driver.userId !== null) {
    await ports.ask('DELETE', `/api/v1/users/${encodeURIComponent(driver.userId)}/roles/${encodeURIComponent(roleId)}`).catch((caught: unknown) => {
      // They never had it: whoever puts the rounds together drives without.
      if (!isRefused(caught, 'NOT_FOUND')) throw caught;
    });
  }
  await ports.update('drivers', driver.id, { active: false, ...(clear ? { phone: null, days: null, away_from: null, away_to: null, presence: 'here' } : {}) });
}
export { roundsWithDriver, roundsWithVan };

/* ── reasons, maps ───────────────────────────────────────────────────── */

export const saveReason = async (ports: Ports, id: string, values: { active?: boolean; again?: boolean; needs_photo?: boolean }): Promise<Reason> => reasonIn(await ports.update('fail_reasons', id, values));
export const addReason = async (ports: Ports, name: string, reasons: readonly Reason[]): Promise<Reason> => reasonIn(await ports.create('fail_reasons', { name: name.trim(), again: true, position: Math.min(9999, Math.max(0, ...reasons.map((one) => one.position)) + 10) }));
/** For the whole of Adminium, not for the deliveries alone. */
export async function setMaps(ports: Ports, enabled: boolean): Promise<void> {
  await ports.ask('PUT', '/api/v1/settings/maps', { enabled });
  standing.delete(ports);
}

/* ── days, windows, areas ────────────────────────────────────────────── */

export const addWindow = (ports: Ports, from: string, to: string): Promise<DataRow> => ports.create('windows', { starts: from, ends: to });
export const addClosed = (ports: Ports, day: string, name: string): Promise<DataRow> => ports.create('closed_days', { day, name: name.trim() === '' ? null : name.trim() });
export const saveArea = (ports: Ports, id: string | null, typed: Omit<Area, 'id'>): Promise<DataRow> => {
  const values = { name: typed.name.trim(), postcodes: typed.codes.trim(), days: typed.days === '' ? null : typed.days, active: typed.active };
  return id === null ? ports.create('areas', values) : ports.update('areas', id, values);
};
export const dropRow = (ports: Ports, table: 'windows' | 'closed_days' | 'areas', id: string): Promise<void> => ports.remove(table, id);

export interface Wanted {
  id: string;
  name: string;
  day: string;
  from: number | null;
  to: number | null;
  postcode: string;
}
export interface OnDay {
  /** Wanted that day and on no round yet: nobody has been told, they can be moved. */
  loose: Wanted[];
  /** Rounds that stand on that day; their stops are changed on the round. */
  rounds: Round[];
}
const wantedIn = (row: DataRow): Wanted => ({ id: text(row, 'id'), name: text(row, 'name') || text(row, 'reference'), day: text(row, 'wanted_day').slice(0, 10), from: momentOf(row['window_from']), to: momentOf(row['window_to']), postcode: text(row, 'postcode') });
/** What stands on a day that is to be closed. */
export async function onDay(ports: Ports, day: string): Promise<OnDay> {
  const [stops, runs] = await Promise.all([ports.list('stops', [{ column: 'wanted_day', op: 'eq', value: day }, { column: 'state', op: 'eq', value: 'waiting' }]), ports.list('runs', [{ column: 'day', op: 'eq', value: day }, { column: 'state', op: 'in', value: ['planning', 'ready', 'out'] }])]);
  return { loose: stops.map(wantedIn), rounds: runs.map(roundIn) };
}
/** Waiting stops to another day, at the same time of day. */
export async function moveDay(ports: Ports, stops: readonly Wanted[], day: string, zone: string): Promise<void> {
  const over = (at: number): string => iso(momentIn(zone, addDays(day, 0), timeAt(zone, at)));
  for (const one of stops) await ports.update('stops', one.id, { wanted_day: day, ...(one.from === null || one.to === null ? {} : { window_from: over(one.from), window_to: over(one.to) }) });
}
/** Customers who have been told a window that is still to come: it stays theirs whatever the shop changes. */
export async function promised(ports: Ports, now: number): Promise<number> {
  return (await ports.list('stops', [{ column: 'released_at', op: 'notEmpty' }, { column: 'state', op: 'in', value: ['planned', 'on_way'] }])).filter((row) => (momentOf(row['window_to']) ?? 0) > now).length;
}

/* ── what is still missing ───────────────────────────────────────────── */

export type Lack = 'business' | 'phone' | 'depot' | 'van' | 'vanBarred' | 'driver' | 'mail' | 'phones' | 'clock' | 'address';
export const STEPS = ['business', 'vans', 'proof', 'messages', 'maps'] as const;
export type Step = (typeof STEPS)[number];
export const AT: Readonly<Record<Lack, Step>> = { business: 'business', phone: 'business', depot: 'business', van: 'vans', vanBarred: 'vans', driver: 'vans', phones: 'vans', mail: 'messages', clock: 'business', address: 'messages' };
/** What a first round, or a customer, would stumble over, the hardest first. */
export function lacks(setup: Setup): Lack[] {
  const vans = setup.vans.filter((one) => one.active);
  const depot = setup.depots.find((one) => one.active);
  const out: Lack[] = [];
  if (vans.length === 0) out.push('van');
  else if (vans.every((one) => one.barred)) out.push('vanBarred');
  if (!setup.drivers.some((one) => one.active && one.userId !== null)) out.push('driver');
  if (depot === undefined || depot.line1 === '' || (depot.postcode === '' && depot.town === '')) out.push('depot');
  if (clockTrouble(setup.clock, setup.settings.clockSaid, zoneHere(), Date.now()) !== null) out.push('clock');
  if (setup.settings.business === '') out.push('business');
  if (setup.settings.phone === '') out.push('phone');
  if (setup.mail === false && Object.values(setup.settings.tell).some(Boolean)) out.push('mail');
  else if (setup.address === false && Object.values(setup.settings.tell).some(Boolean)) out.push('address');
  if (setup.settings.ownPhones === null) out.push('phones');
  return out;
}
/** Where somebody goes on: the step they left, or the first one something is missing in. */
export function stepOf(setup: Setup): Step {
  if (setup.settings.step !== null) return STEPS[Math.min(STEPS.length, Math.max(1, setup.settings.step)) - 1]!;
  const missing = lacks(setup);
  if (missing.some((one) => AT[one] === 'business')) return 'business';
  return missing.some((one) => AT[one] === 'vans') ? 'vans' : 'proof';
}

/** The import's own needs, from the same ports. */
export const importPorts = (ports: Ports): ImportPorts => ({
  list: (table, filter) => ports.list(table, filter as never),
  createEach: (table, rows) => ports.createEach(table, rows as readonly Values[]),
  update: (table, key, values) => ports.update(table, key, values as Values),
  towns: (items) => townsOf(ports, items),
});
export { dayAt, refusalOf };
