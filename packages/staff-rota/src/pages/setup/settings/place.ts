/** A PLACE, AS THE FIRST RUN ASKS FOR IT: its name, whose clock it lives by, and the day its week begins. */
import type { PresetKey } from '../../../rules/presets.ts';
import { offsetAt } from '../../../shared/time.ts';
import { COMMAS } from '../bring.ts';
import { jobsNamed, key, type Crew } from '../crew.ts';
import type { SetupPorts, Values } from '../ports.ts';
import { presetIn, presetValues } from './numbers.ts';

export type Starts = 'mon' | 'sun' | 'sat';
export interface PlaceDraft {
  name: string;
  zone: string;
  starts: Starts;
  /** Names with commas between them. */
  jobs: string;
}

export function isZone(zone: string): boolean {
  try {
    // A bare offset or a short name is a clock too, but not one that knows summer from winter.
    return (zone === 'UTC' || zone.includes('/')) && Number.isFinite(offsetAt(zone, Date.now()));
  } catch {
    return false;
  }
}
export const zones = (): readonly string[] => (Intl as { supportedValuesOf?: (of: string) => string[] }).supportedValuesOf?.('timeZone') ?? [];
/** Where a week begins on Sunday by custom. Only a first guess: it stands there to be changed. */
export const startsIn = (zone: string): Starts => (/^(America\/(?!Argentina|Montevideo|Santiago)|US\/|Canada\/|Pacific\/Honolulu|Asia\/(Tokyo|Seoul|Jerusalem|Kolkata))/.test(zone) ? 'sun' : /^(Africa\/Cairo|Asia\/(Dubai|Amman|Baghdad|Kuwait|Qatar))/.test(zone) ? 'sat' : 'mon');
/** The country whose numbers we have, by the clock of the place. Anywhere else somebody chooses. */
const presetOf = (zone: string): PresetKey | null => (/^Europe\/(Berlin|Busingen)$/.test(zone) ? 'de' : zone === 'Europe/London' || zone === 'Europe/Belfast' ? 'uk' : null);

/** Saves the place, new or changed, its jobs, and the numbers to start from where nobody chose any yet. */
export async function savePlace(ports: SetupPorts, crew: Crew, draft: PlaceDraft): Promise<void> {
  const values: Values = { name: draft.name.trim(), time_zone: draft.zone.trim(), week_starts: draft.starts };
  const had = crew.places[0];
  if (had === undefined) await ports.create('places', values);
  else if (had.name !== values['name'] || had.zone !== values['time_zone'] || had.starts !== values['week_starts']) await ports.update('places', had.id, values);
  await jobsNamed(ports, crew.jobs, draft.jobs.split(COMMAS));
  const preset = presetOf(draft.zone.trim());
  if (preset !== null && crew.settings !== null && presetIn(crew.settings) === null) await ports.update('settings', String(crew.settings['id']), presetValues(preset));
}

export const STEPS = ['place', 'people', 'numbers', 'tablet', 'done'] as const;
export type Step = (typeof STEPS)[number];
export const stepOf = (crew: Crew): Step => {
  const kept = STEPS.find((one) => one === crew.settings?.['set_up']) ?? 'place';
  // A place that went away since is asked for again.
  return crew.places.length === 0 ? 'place' : kept;
};
/** How far somebody has come. Going back to look at a step takes nothing away. */
export async function reach(ports: SetupPorts, crew: Crew, step: Step, more: Values = {}): Promise<void> {
  if (crew.settings === null) return;
  const further = STEPS.indexOf(step) > Math.max(0, STEPS.findIndex((one) => one === crew.settings!['set_up']));
  if (further || Object.keys(more).length > 0) await ports.update('settings', String(crew.settings['id']), { ...(further ? { set_up: step } : {}), ...more });
}
export const setContact = (ports: SetupPorts, placeId: string, personId: string | null): Promise<unknown> => ports.update('places', placeId, { contact_id: personId === null ? null : key(personId) });
