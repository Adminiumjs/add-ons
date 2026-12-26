/**
 * A BAKERY ON A WEDNESDAY MORNING, for the pages about hours: a handful of
 * people, a week that is over, and one of each thing there is to clear up.
 * Its hours are made by the ledger out of taps, never written here, so
 * a page is checked against figures no page has worked out.
 */
import { littleStage, type Little } from './little.ts';
import { berlinDay, wall, type Kind, type Row } from './stage.ts';
import type { PostingRowsProvider } from '@adminium/add-on-contracts';

export const BAKERY_NOW = Date.parse('2027-06-09T07:20:00Z');

export interface Bakery {
  little: Little;
  /** Memberships by name; at the second place with `@B`. */
  who: Record<string, number>;
  /** Tables as a page reads them: the very rows the ledger writes. */
  tables: Record<string, Row[]>;
  tap: (name: string, kind: Kind, at: string, more?: Parameters<Little['tap']>[3]) => Promise<void>;
  /** In, a break where one is given, and out. */
  day: (name: string, date: string, from: string, to: string, pause?: readonly [string, string]) => Promise<void>;
  /** What Adminium does when a correction is said yes to: asks the ledger, and keeps the row as it was where it refuses. */
  apply: (correction: Row, by: string) => string | null;
  /** What Adminium does when a tap that made nothing is worked out again. */
  again: (tap: string) => 'made' | 'nothing';
  stay: (name: string, day: string) => Row;
  sheet: (name: string, from: string) => Row;
}

const TABLES = ['settings', 'places', 'people', 'person_private', 'members', 'member_private', 'member_pay', 'jobs', 'weeks', 'week_private', 'shifts', 'taps', 'stints', 'stint_versions', 'corrections', 'sheets', 'exports', 'export_lines', 'away'];
const PEOPLE: readonly (readonly [name: string, places: readonly ('A' | 'B')[], user: string | null, agreed: number])[] = [
  ['Lena H.', ['A'], 'u-lena', 40],
  ['Mia K.', ['A', 'B'], 'u-mia', 14],
  ['Jon P.', ['A'], 'u-jon', 38],
  ['Ali D.', ['A'], 'u-ali', 30],
  ['Tom R.', ['A'], 'u-tom', 20],
  ['Sara C.', ['A'], 'u-sara', 30],
  ['Olga P.', ['A'], null, 30],
  ['Viktor M.', ['A'], null, 40],
  ['Kai B.', ['B'], 'u-kai', 40],
];
const FULL: Record<string, string> = { 'Lena H.': 'Lena Hartmann', 'Mia K.': 'Mia Keller', 'Jon P.': 'Jon Petersen', 'Ali D.': 'Ali Demir', 'Tom R.': 'Tom Richter', 'Sara C.': 'Sara Conti', 'Olga P.': 'Olga Petrova', 'Viktor M.': 'Viktor Maier', 'Kai B.': 'Kai Brandt' };

export async function emptyBakery(built: PostingRowsProvider): Promise<Bakery> {
  const little = littleStage(built);
  let now = BAKERY_NOW;
  const stamp = (): void => {
    for (const table of ['stint_versions', 'corrections']) for (const row of little.all(table)) if (typeof row['created_at'] !== 'string' || !row['created_at'].includes('T')) row['created_at'] = new Date(now).toISOString();
  };
  const at = async (moment: number): Promise<void> => {
    now = moment;
    await little.at(new Date(moment).toISOString());
  };
  const who: Record<string, number> = {};
  await at(Date.parse('2027-05-17T00:00:00Z'));
  for (const [index, [name, places, user, agreed]] of PEOPLE.entries()) {
    const member = await little.person(name, places);
    for (const place of places) {
      const id = Number(member[place]);
      who[place === 'A' || places.length === 1 ? name : `${name}@B`] = id;
      Object.assign(little.all('members').find((row) => row['id'] === id)!, { short_name: name, user_id: user, lead: name === 'Lena H.' || name === 'Kai B.', active: true });
      little.all('member_private').push({ id, member_id: id, hours_week: place === 'A' ? agreed : 6, under_18_until: null });
      little.all('member_pay').push({ id, member_id: id, personnel_no: String(101 + index) });
    }
    little.all('person_private').push({ id: index + 1, person_id: index + 1, full_name: FULL[name] ?? name });
  }
  Object.assign(little.all('settings')[0]!, { keep_years: 2, tablet: false });
  for (const [index, name] of ['Markt', 'Weststadt'].entries()) Object.assign(little.all('places')[index]!, { name, time_zone: 'Europe/Berlin', week_starts: 'mon', active: true });
  const bakery: Bakery = {
    little,
    who,
    tables: Object.fromEntries(TABLES.map((table) => [table, little.all(table)])),
    tap: async (name, kind, time, more) => {
      const moment = wall(time);
      if (Date.parse(moment) > now) await at(Date.parse(moment));
      await little.tap(who[name], kind, moment, more);
      stamp();
    },
    day: async (name, date, from, to, pause) => {
      const next = (time: string): string => (time < from ? new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10) : date);
      await bakery.tap(name, 'in', `${date} ${from}`);
      if (pause !== undefined) {
        await bakery.tap(name, 'break', `${next(pause[0])} ${pause[0]}`);
        await bakery.tap(name, 'back', `${next(pause[1])} ${pause[1]}`);
      }
      await bakery.tap(name, 'out', `${next(to)} ${to}`);
    },
    apply: (row, by) => {
      now = Date.now();
      const said = little.post('hours', 'correct', 'applied', 'post', { table: 'corrections', row: String(row['id']) }, { member: row['member_id'] as number, person: little.all('members').find((one) => String(one['id']) === String(row['member_id']))!['person_id'] as number, stint: (row['stint_id'] ?? null) as number, what: row['what'] as string, day: String(row['day']), came: (row['in_at'] ?? null) as string, left: (row['out_at'] ?? null) as string, pause: (row['break_minutes'] ?? 0) as number, why: row['reason'] as string });
      if (said.refused === null) Object.assign(row, { decided_by: by, decided_at: new Date(now).toISOString() });
      stamp();
      return said.refused;
    },
    again: (key) => {
      const row = little.all('taps').find((one) => String(one['id']) === key)!;
      const said = little.post('hours', 'tap', 'worked-out', 'post', { table: 'taps', row: key }, { member: row['member_id'] as number, person: row['person_id'] as number, kind: row['kind'] as string, on: row['said_on'] as string, before: row['said_prev'] as string, after: row['said_next'] as string }, 2);
      stamp();
      return said.rows > 0 ? 'made' : 'nothing';
    },
    stay: (name, day) => little.all('stints').find((row) => row['member_id'] === who[name] && String(row['day']).slice(0, 10) === day && row['state'] !== 'void')!,
    sheet: (name, from) => little.all('sheets').find((row) => row['member_id'] === who[name] && String(row['from_day']).slice(0, 10) === from)!,
  };
  return bakery;
}

/** The bakery with its week: seven questions, one of them the lead's own. */
export async function fullBakery(built: PostingRowsProvider): Promise<Bakery> {
  const bakery = await emptyBakery(built);
  const { little, who } = bakery;
  const shift = async (name: string, date: string, from: string, to: string): Promise<void> => {
    const end = to <= from ? new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10) : date;
    const id = await little.shift(who[name], wall(`${date} ${from}`), wall(`${end} ${to}`));
    Object.assign(little.all('shifts').find((row) => row['id'] === id)!, { place_id: 1, job_name: 'Counter', planned_minutes: (Date.parse(wall(`${end} ${to}`)) - Date.parse(wall(`${date} ${from}`))) / 60_000 });
  };
  await shift('Olga P.', '2027-05-31', '09:30', '15:30');
  await shift('Olga P.', '2027-06-01', '09:30', '15:30');
  await shift('Olga P.', '2027-06-07', '09:30', '15:30');
  await shift('Olga P.', '2027-06-08', '09:30', '15:30');
  await shift('Ali D.', '2027-06-08', '14:00', '20:00');
  await shift('Tom R.', '2027-06-09', '09:00', '15:00');
  // Last week: nobody has to say anything about it.
  await bakery.day('Olga P.', '2027-05-31', '09:30', '15:30');
  await bakery.day('Jon P.', '2027-05-31', '06:00', '14:00', ['10:00', '10:33']);
  await bakery.day('Olga P.', '2027-06-01', '09:30', '15:20');
  await bakery.day('Lena H.', '2027-06-01', '06:00', '14:30', ['10:00', '10:30']);
  await bakery.day('Jon P.', '2027-06-06', '13:00', '20:20', ['16:00', '16:30']);
  await bakery.day('Viktor M.', '2027-06-07', '02:00', '10:00');
  await bakery.tap('Jon P.', 'in', '2027-06-07 06:00');
  await bakery.tap('Lena H.', 'in', '2027-06-07 06:20');
  await bakery.tap('Olga P.', 'in', '2027-06-07 09:30');
  await bakery.tap('Jon P.', 'break', '2027-06-07 10:00');
  await bakery.tap('Jon P.', 'back', '2027-06-07 10:33');
  await bakery.tap('Lena H.', 'break', '2027-06-07 11:00');
  await bakery.tap('Lena H.', 'back', '2027-06-07 11:30');
  await bakery.tap('Jon P.', 'out', '2027-06-07 14:00');
  await bakery.tap('Lena H.', 'out', '2027-06-07 14:27');
  await bakery.tap('Olga P.', 'out', '2027-06-07 15:10');
  await bakery.day('Olga P.', '2027-06-08', '09:28', '15:28');
  await bakery.tap('Ali D.', 'in', '2027-06-08 13:58');
  await bakery.tap('Tom R.', 'in', '2027-06-09 08:57');
  await little.at(new Date(BAKERY_NOW).toISOString());
  const ask = (name: string, date: string, values: Row): void => {
    const stay = bakery.stay(name, date);
    little.all('corrections').push({ id: little.all('corrections').length + 1, member_id: who[name], stint_id: stay['id'], what: 'times', day: date, in_at: stay['in_at'], out_at: stay['out_at'], break_minutes: stay['break_minutes'], state: 'asked', asked_by: PEOPLE.find(([one]) => one === name)![2], decided_by: null, decided_at: null, refused_why: null, created_at: new Date(BAKERY_NOW - 3_600_000).toISOString(), ...values });
  };
  ask('Jon P.', '2027-06-07', { out_at: wall('2027-06-07 14:25'), reason: 'Waited for the late delivery' });
  ask('Lena H.', '2027-06-07', { in_at: wall('2027-06-07 05:55'), reason: 'Tablet had no signal' });
  return bakery;
}
export { berlinDay, wall };
