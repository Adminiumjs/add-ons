/** Leaves the contract's server running, with days in it, to look at the screens in a browser: `ADMINIUM_REPO=… npm run show`. Ends with Ctrl-C. */
import { writeFileSync } from 'node:fs';

import { openWorld } from './harness.ts';
import { SAMPLES, showingAddOn } from './practice.ts';
import { tradeAWeek } from './stage.ts';

const world = await openWorld({ now: Date.parse('2027-06-01T06:00:00Z'), addOns: await Promise.all((['service', 'file', ...SAMPLES] as const).map((kind) => showingAddOn(kind))) });
process.once('SIGINT', () => void world.close().then(() => process.exit(0)));
process.once('SIGTERM', () => void world.close().then(() => process.exit(0)));
try {
  await world.practice();
  const keeper = await world.hire('Ben Keeper', ['Bookkeeper']);
  const staff = await world.hire('Tom Staff', ['Point of Sale clerk']);
  if (process.argv[2] !== 'new') await tradeAWeek(world);
  const people = Object.fromEntries(Object.entries({ owner: world.owner, keeper, staff }).map(([who, { email, password }]) => [who, { email, password }]));
  // Made up for this server alone, which is gone with it. Written beside it, never printed.
  if (process.env['SHOW_FILE'] !== undefined) writeFileSync(process.env['SHOW_FILE'], JSON.stringify({ base: world.base, pid: world.pid, people }), { mode: 0o600 });
  console.log(`SHOWING ${world.base}`);
} catch (error) {
  // Nothing is left running of a world that did not open.
  await world.close();
  throw error;
}
