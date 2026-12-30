/**
 * The manifest, put together. `node scripts/manifest.mjs` writes it to
 * `manifest.json`; nobody edits that file by hand, and a test fails when it is
 * behind.
 *
 * WHERE THINGS ARE SAID. Tables, states and roles: here. The ledgers:
 * `src/ledger/manifest.ts`. The messages and their words:
 * `src/messages/table.ts`. The customer's page: `src/status/page.ts`. A word
 * no Adminium knows yet: `pending.ts`, and nowhere in here.
 */
import { ledgers, stopReceipts } from '../ledger/manifest.ts';
import { emailTemplates, messages, outbox } from '../messages/table.ts';
import { statusPages } from '../status/page.ts';
import { automations } from './automations.ts';
import type { Doc } from './build.ts';
import { areas, closedDays, depots, drivers, failReasons, settings, vehicleFaults, vehicles, windows } from './business.ts';
import { addresses, handovers, lateActs, proofs, removals, tries } from './doorstep.ts';
import { navGroups, pages, recordTabs } from './pages.ts';
import { roles } from './roles.ts';
import { runs } from './rounds.ts';
import { seeds } from './seeds.ts';
import { stopItems, stops } from './stops.ts';

/** The oldest Adminium this runs on: it says which time zone mails are written in, and takes the sample on MySQL as on any other database. */
export const NEEDS = '0.4.17';
export const TABLES: readonly Doc[] = [settings, depots, vehicles, vehicleFaults, drivers, windows, closedDays, areas, runs, stops, stopItems, failReasons, handovers, tries, proofs, lateActs, addresses, messages, removals, stopReceipts];

export function manifest(version: string): Doc {
  return {
    kind: 'add-on',
    manifestVersion: 1,
    key: 'deliveries',
    name: 'Deliveries',
    version,
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'addon.deliveries.description', fallback: 'Rounds for your own vans: stops put together at a desk, handed over with a phone, and the customer told when.' },
    categories: ['delivery'],
    compatibility: { minAdminiumVersion: NEEDS, requires: [] },
    capabilities: [],
    requiredSchema: { prefixed: true, tables: TABLES },
    roles,
    seeds,
    sampleData: { file: 'seeds/deliveries.sample.json' },
    outbox,
    emailTemplates,
    statusPages,
    automations,
    addOn: {
      attaches: [{ app: '*' }],
      connect: { kind: 'none' },
      settingsTable: 'settings',
      provides: [{ contract: 'posting-rows', version: 1, server: 'dist/server.js' }],
      hostApi: 2,
      navGroups,
      pages,
      ledgers,
      recordTabs,
    },
  };
}
