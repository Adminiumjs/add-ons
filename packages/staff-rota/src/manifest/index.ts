/**
 * THE MANIFEST, written from these files into `manifest.json` by
 * `npm run manifest` (and by every build). Nobody edits the JSON by hand; a
 * test fails when it is behind.
 */
import { AUTOMATIONS, EMAIL_TEMPLATES, OUTBOX } from '../messages/index.ts';
import { CLOCK_DOOR } from './door.ts';
import { LEDGERS } from './ledgers.ts';
import { LISTS, NAV_GROUPS, SCREEN_GROUPS, SCREENS } from './pages.ts';
import { ROLES } from './roles.ts';
import { HOURS } from './tables/hours.ts';
import { PEOPLE } from './tables/people.ts';
import { SETUP } from './tables/setup.ts';
import { WEEK } from './tables/week.ts';
import { message, type Doc } from './words.ts';

export const KEY = 'staff-rota';
/** The oldest Adminium that knows every word used here. */
export const FLOOR = '0.4.17';
export const TABLES: readonly Doc[] = [...SETUP, ...PEOPLE, ...WEEK, ...HOURS];

export function buildManifest(version: string): Doc {
  return {
    kind: 'add-on',
    manifestVersion: 1,
    key: KEY,
    name: 'Staff rota and time clock',
    version,
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: message('description', 'Shifts for each week, clocking in and out on a phone or a shared tablet, and hours a lead signs off before they go to payroll.'),
    categories: ['data'],
    compatibility: { minAdminiumVersion: FLOOR, requires: [] },
    capabilities: [],
    requiredSchema: { prefixed: true, tables: TABLES },
    roles: ROLES,
    pinDoors: [CLOCK_DOOR],
    navGroups: NAV_GROUPS,
    pages: LISTS,
    // One row of numbers from the first day: the planner looks at them and changes them, nobody has to make them.
    seeds: [{ table: 'settings', rows: [{ texts_on: false }] }],
    sampleData: { file: 'seeds/staff-rota.sample.json' },
    ...(OUTBOX === null ? {} : { outbox: OUTBOX }),
    ...(EMAIL_TEMPLATES.length === 0 ? {} : { emailTemplates: EMAIL_TEMPLATES }),
    ...(AUTOMATIONS.length === 0 ? {} : { automations: AUTOMATIONS }),
    addOn: {
      attaches: [{ app: '*' }],
      connect: { kind: 'none' },
      settingsTable: 'settings',
      hostApi: 2,
      ledgers: LEDGERS,
      provides: [{ contract: 'posting-rows', version: 1, server: 'dist/server.js' }],
      navGroups: SCREEN_GROUPS,
      pages: SCREENS,
    },
  };
}
