/**
 * TWO PLACES AND WHO WORKS THERE, each signed in as themselves.
 *
 * A: Lena (leads it), Mia, Jon, Olga without an account, and Kai who only
 * works there. B: Kai (leads it) and Mia. Pia sets up the rota, Pat does the
 * payroll.
 */
import type { Caller, Reply, Row, World } from './harness.ts';

export const STAFF = 'Member of staff';
export const LEAD = 'Place lead';
export const PLANNER = 'Rota planner';
export const PAYROLL = 'Payroll';

export type Name = 'lena' | 'mia' | 'jon' | 'kai' | 'olga';
export type At = 'lena@A' | 'mia@A' | 'jon@A' | 'olga@A' | 'kai@A' | 'kai@B' | 'mia@B';

export async function crewOf(world: World, zone = 'Europe/Berlin') {
  if ((await world.rows('settings')).length === 0) await world.make('settings', {});
  const pia = await world.hire(PLANNER);
  const pat = await world.hire(PAYROLL);
  const signed = { lena: await world.hire(STAFF, LEAD), mia: await world.hire(STAFF), jon: await world.hire(STAFF), kai: await world.hire(STAFF, LEAD) };
  const as = (caller: Caller) => ({ make: async (table: string, values: Row): Promise<Row> => made(await world.save(table, values, undefined, caller)) });
  const made = (reply: Reply<{ data: Row }>): Row => {
    if (reply.status !== 201 && reply.status !== 200) throw new Error(`got ${String(reply.status)}: ${JSON.stringify(reply.body).slice(0, 1500)}`);
    return reply.body.data;
  };
  // The planner sets it all up: nobody needs an administrator for it.
  const planner = as(pia);
  const places = { A: await planner.make('places', { name: 'Mill Lane', time_zone: zone }), B: await planner.make('places', { name: 'Harbour', time_zone: zone }) };
  const jobs = { bar: await planner.make('jobs', { name: 'Bar' }), till: await planner.make('jobs', { name: 'Till' }) };
  const people = {} as Record<Name, Row>;
  for (const [name, short] of [['lena', 'Lena P.'], ['mia', 'Mia K.'], ['jon', 'Jon B.'], ['kai', 'Kai W.'], ['olga', 'Olga S.']] as const) {
    people[name] = await planner.make('people', { short_name: short, ...(name === 'olga' ? {} : { user_id: signed[name].id }) });
  }
  const members = {} as Record<At, Row>;
  for (const [at, lead] of [['lena@A', true], ['mia@A', false], ['jon@A', false], ['olga@A', false], ['kai@A', false], ['kai@B', true], ['mia@B', false]] as const) {
    const [name, place] = at.split('@') as [Name, 'A' | 'B'];
    members[at] = await planner.make('members', { place_id: places[place]['id'], person_id: people[name]['id'], lead });
  }
  /** Whose rows these are, by the memberships they hang on. */
  const whose = (rows: readonly Row[], column = 'member_id'): string[] => [...new Set(rows.map((row) => (Object.entries(members).find(([, member]) => String(member['id']) === String(row[column]))?.[0] ?? `nobody (${String(row[column])})`)))].sort();
  return { ...signed, pia, pat, places, jobs, people, members, whose, id: (at: At): unknown => members[at]['id'] };
}
export type Crew = Awaited<ReturnType<typeof crewOf>>;
