/**
 * Writes `seeds/*.json`: the day-sets an app finds from the start, expanded
 * over the reviewed years, as the rows the add-on's `holidays` table starts
 * with. The day-sets in `src/daysets.ts` stay the one source;
 * `src/holidays-table.test.ts` fails when these files and that source
 * disagree, so re-run this after a change there: `npm run seed`.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const { holidayRows, SEED_FILES } = await import("../src/holidays-seed.ts");
for (const [file, years] of Object.entries(SEED_FILES)) {
  const rows = holidayRows(years);
  writeFileSync(fileURLToPath(new URL(`../${file}`, import.meta.url)), `${JSON.stringify(rows, null, 2)}\n`);
  console.log(`wrote ${String(rows.length)} rows to ${file}`);
}
