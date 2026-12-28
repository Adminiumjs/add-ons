/**
 * WRITES `src/shared/zones.ts`: how far each time zone is from UTC, and when
 * that changes, from 2024 to 2050. The code that works out hours runs with no
 * list of time zones, so it carries this one. Zones that share their changes
 * share a row. Run it again when a country changes its clocks
 * (`npm run zones`); a test compares it with the time zones of the machine.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FROM = Date.UTC(2024, 0, 1);
const TO = Date.UTC(2051, 0, 1);

/** Every name a place may be set up with: what Intl lists, and the other names it takes. */
function names() {
  const listed = new Set([...Intl.supportedValuesOf('timeZone'), 'UTC', 'GMT', 'Etc/UTC', 'Etc/GMT']);
  const more = execFileSync('find', ['-L', '/usr/share/zoneinfo', '-type', 'f'], { encoding: 'utf8' }).split('\n').map((file) => file.replace(/^\/usr\/share\/zoneinfo\/(posix\/|right\/)?/, ''));
  for (const name of more) {
    if (!/^[A-Z][A-Za-z_]+(\/[A-Za-z0-9_+-]+){1,2}$/.test(name)) continue;
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: name });
      listed.add(name);
    } catch {
      // Not a zone this machine takes.
    }
  }
  return [...listed].sort();
}

export function offsetBy(zone) {
  const format = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  return (at) => {
    const part = Object.fromEntries(format.formatToParts(at).map((one) => [one.type, Number(one.value)]));
    return Math.round((Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute, part.second) - at) / 60_000);
  };
}

/** The offset at the start, then each change: its minute since 1970 and the offset from then on. */
function changesOf(zone) {
  const offset = offsetBy(zone);
  const out = [offset(FROM)];
  const step = 7 * 86_400_000;
  for (let at = FROM, held = out[0]; at < TO; at += step) {
    while (offset(Math.min(at + step, TO)) !== held) {
      let [low, high] = [at, Math.min(at + step, TO)];
      while (high - low > 60_000) {
        const middle = low + Math.floor((high - low) / 120_000) * 60_000;
        if (offset(middle) === held) low = middle;
        else high = middle;
      }
      held = offset(high);
      out.push(`${(high / 60_000).toString(36)}:${String(held)}`);
      at = high;
    }
  }
  return out.join(' ');
}

/**
 * The changes in short, where a zone goes back and forth between two offsets
 * by the week: `first other start shift weeks`. Each letter of `weeks` is how
 * many weeks (base 36) there are to the next change, and `shift` the minutes
 * the first of these comes later than that, the second earlier, and so on.
 * What does not fit stays as it is.
 */
export function short(long) {
  const [first, ...changes] = long.split(' ');
  const at = changes.map((one) => parseInt(one.split(':')[0], 36));
  const [other] = changes.map((one) => one.split(':')[1]);
  if (changes.length < 6 || changes.some((one, i) => one.split(':')[1] !== (i % 2 === 0 ? other : first))) return long;
  const steps = at.slice(1).map((minute, i) => minute - at[i]);
  const shift = steps[0] - Math.round(steps[0] / 10_080) * 10_080;
  const weeks = steps.map((step, i) => (step - (i % 2 === 0 ? shift : -shift)) / 10_080);
  if (weeks.some((one) => !Number.isInteger(one) || one < 1 || one > 35)) return long;
  return [first, other, at[0].toString(36), shift, weeks.map((one) => one.toString(36)).join('')].join(' ');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const rows = new Map();
  for (const zone of names()) {
    const changes = changesOf(zone);
    rows.set(changes, [...(rows.get(changes) ?? []), zone]);
  }
  const lines = [...rows].map(([changes, zones]) => `  [${JSON.stringify(zones.join(' ').replaceAll('/', '~'))}, ${JSON.stringify(short(changes))}],`);
  writeFileSync(
    fileURLToPath(new URL('../src/shared/zones.ts', import.meta.url)),
    `/** Written by \`npm run zones\`: zones (a \`~\` for the slash, which a sweep for price words would trip over), then minutes from UTC at the start of 2024 and each change to 2050 (its minute since 1970 in base 36, and the minutes from UTC from then on). A row of five parts is a zone that goes back and forth by the week: see \`short\` in scripts/zones.mjs. */\nexport const ZONES: readonly (readonly [string, string])[] = [\n${lines.join('\n')}\n];\n`,
  );
  console.log(`${String([...rows.values()].flat().length)} zones in ${String(rows.size)} rows`);
}
