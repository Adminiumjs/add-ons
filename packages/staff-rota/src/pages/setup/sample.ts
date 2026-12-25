/**
 * THE SAMPLE'S PEOPLE, PUT AWAY FOR GOOD. Adminium takes a sample out again,
 * but for what somebody changed or built on: hours that were approved, a pay
 * file, and the people and places behind them. Those cannot be deleted. Here
 * they go out of every list instead, nobody can give them a shift or a mail
 * any more, and an account that tried one of them out can be used elsewhere.
 */
import type { DataValue } from '../shared/host.ts';
import { takeAway } from '../week/acts.ts';
import type { Ports as WeekPorts } from '../week/ports.ts';
import { key, shiftsAfter, type Crew, type CrewPlace, type Job, type Person } from './crew.ts';
import type { SetupPorts, SetupTable } from './ports.ts';

export interface Invented {
  people: readonly Person[];
  /** Where nobody else works. */
  places: readonly CrewPlace[];
}
const worksAt = (crew: Crew, place: CrewPlace, but: ReadonlySet<string>): boolean => crew.people.some((one) => !but.has(one.id) && one.at.some((at) => at.placeId === place.id));

/** What came with the sample and is still here; null where nothing is. */
export function inventedIn(crew: Crew): Invented | null {
  const people = crew.people.filter((one) => one.sample);
  const ids = new Set(people.map((one) => one.id));
  const places = crew.places.filter((one) => one.sample && !worksAt(crew, one, ids));
  return people.length === 0 && places.length === 0 ? null : { people, places };
}

/** `real`: those the owner says are people of theirs. Each step is a save; cut short, it goes on where it stopped. */
export async function putAway(ports: SetupPorts, week: WeekPorts, crew: Crew, real: ReadonlySet<string>, today: string): Promise<void> {
  const invented = crew.people.filter((one) => one.sample && !real.has(one.id));
  const gone = new Set(invented.map((one) => one.id));
  const places = crew.places.filter((one) => one.sample);
  const away = new Set(places.filter((one) => !worksAt(crew, one, gone)).map((one) => one.id));
  const others = crew.people.filter((one) => !gone.has(one.id));
  const keep = async (table: SetupTable, id: string, isAway: boolean, more: Readonly<Record<string, DataValue>> = {}): Promise<void> => void (await ports.update(table, id, isAway ? { ...more, sample: 'away' } : { sample: null }));

  for (const one of crew.people.filter((person) => person.sample && real.has(person.id))) {
    for (const at of one.at) await keep('members', at.id, false);
    await keep('people', one.id, false);
  }
  for (const one of invented) {
    // Where somebody real works too, their shifts to come are called off; a place that goes takes its weeks with it.
    const left = one.at.filter((at) => !away.has(at.placeId));
    for (const { shift, week: of } of await shiftsAfter(week, crew.places, left, today)) await takeAway(week, of, shift);
    for (const at of one.at) await keep('members', at.id, true, { active: false });
    await keep('people', one.id, true, { active: false, user_id: null });
  }
  for (const row of await ports.list('requests', [{ column: 'sample', op: 'eq', value: 'away' }, { column: 'state', op: 'in', value: ['asked', 'agreed'] }])) await ports.update('requests', String(row['id']), { state: 'refused' });

  // A file somebody made to try it out: once nobody else is in it.
  const files = new Set((await ports.list('export_lines', [{ column: 'sample', op: 'eq', value: 'away' }])).map((row) => String(row['export_id'])));
  for (const id of files) if ((await ports.list('export_lines', [{ column: 'export_id', op: 'eq', value: key(id) }])).length === 0) await keep('exports', id, true);

  const used = (job: Job): boolean => others.some((one) => one.at.some((at) => at.jobs.some((had) => had.jobId === job.id)));
  for (const job of crew.jobs.filter((one) => one.sample)) await keep('jobs', job.id, !used(job), { active: false });
  // The place last: while one is here, the page still offers to go on.
  for (const place of places) await keep('places', place.id, away.has(place.id), { active: false, contact_id: null });

  const { settings } = crew;
  if (settings !== null && settings['sample'] === 'here') await ports.update('settings', String(settings['id']), { sample: null, ...(others.length === 0 ? { set_up: null } : {}) });
}
