/** THE LIST INTO ADMINIUM: a few lines at a time, each looked up once more before it is written, so that a list brought twice is there once. */
import { against, importKey, needsLook, type Kind, type Known, type Out, type Row } from './check.ts';
import { iso, momentIn } from './time.ts';

export type Value = string | number | boolean | null | { placeId: number } | { lat: number; lng: number };
export type Values = Readonly<Record<string, Value>>;
export interface Told {
  code: string;
  message: string;
}
export interface Each {
  ok: boolean;
  key?: string;
  error?: Told;
  /** The time for one call was up before this row's turn. */
  notRun?: boolean;
}
export interface ImportPorts {
  list: (table: 'stops' | 'stop_items' | 'addresses', filter: readonly { column: string; op: 'in'; value: readonly string[] }[]) => Promise<readonly Readonly<Record<string, unknown>>[]>;
  createEach: (table: 'stops' | 'stop_items' | 'addresses', rows: readonly Values[]) => Promise<readonly Each[]>;
  update: (table: 'addresses', key: string, values: Values) => Promise<unknown>;
  /** The towns of up to 200 addresses out of Adminium's own list. Nobody outside is asked. */
  towns: (items: readonly { town: string; country: string | null }[]) => Promise<readonly (number | null)[]>;
}

/** So many lines are looked up and written at once. */
export const AT_ONCE = 40;
const ENDED = new Set(['delivered', 'withdrawn', 'cancelled', 'failed']);
const parts = <T>(all: readonly T[], size: number): T[][] => Array.from({ length: Math.ceil(all.length / size) }, (_, at) => all.slice(at * size, (at + 1) * size));
const text = (value: unknown): string => (value === null || value === undefined ? '' : String(value));

/** The stops that stand at these doors or carry these numbers. */
export async function knownOf(ports: ImportPorts, rows: readonly Row[]): Promise<Known[]> {
  const found = new Map<string, Known>();
  for (const some of parts(rows, AT_ONCE)) {
    const keys = [...new Set(some.map((row) => row.key))];
    const references = [...new Set(some.filter((row) => !row.unnamed).map((row) => row.reference))];
    const read = [...(await ports.list('stops', [{ column: 'address_key', op: 'in', value: keys }])), ...(references.length === 0 ? [] : await ports.list('stops', [{ column: 'reference', op: 'in', value: references }]))];
    const fresh = read.filter((row) => !found.has(text(row['id'])));
    for (const row of fresh) found.set(text(row['id']), { id: text(row['id']), reference: text(row['reference']), name: text(row['name']), key: text(row['address_key']), day: row['wanted_day'] === null || row['wanted_day'] === undefined ? null : text(row['wanted_day']).slice(0, 10), ended: ENDED.has(text(row['state'])), things: 0 });
    // Only for a stop this list may have left half written.
    const half = some.filter((row) => row.things.length > 0).flatMap((row) => against(row, [...found.values()]).as ?? []);
    if (half.length > 0) for (const item of await ports.list('stop_items', [{ column: 'stop_id', op: 'in', value: [...new Set(half.map((one) => one.id))] }])) {
      const stop = found.get(text(item['stop_id']));
      if (stop !== undefined) stop.things += 1;
    }
  }
  return [...found.values()];
}

export interface KnownAddress {
  id: string;
  key: string;
  note: string;
  placed: boolean;
}
export async function addressesKnown(ports: ImportPorts, rows: readonly Row[]): Promise<KnownAddress[]> {
  const out: KnownAddress[] = [];
  for (const some of parts([...new Set(rows.map((row) => row.key))], 50)) for (const row of await ports.list('addresses', [{ column: 'address_key', op: 'in', value: some }])) out.push({ id: text(row['id']), key: text(row['address_key']), note: text(row['note']), placed: isExact(row['place']) });
  return out;
}
/** A pin set to a door. The middle of a town is no pin: one from the list is better. */
function isExact(place: unknown): boolean {
  const read = typeof place === 'string' ? (JSON.parse(place) as unknown) : place;
  if (typeof read !== 'object' || read === null) return false;
  const one = read as { by?: unknown; placeId?: unknown };
  return one.by === undefined ? one.placeId === undefined || one.placeId === null : one.by !== 'town';
}

/** Looks the whole list up and says of each line what would become of it. Nothing is written. */
export async function lookUp(ports: ImportPorts, kind: Kind, rows: readonly Row[], done?: (count: number) => void): Promise<Row[]> {
  const open = rows.filter((row) => row.out === null);
  const news = new Map<Row, { out?: Out; before?: true }>();
  let count = 0;
  for (const some of parts(open, AT_ONCE)) {
    if (kind === 'orders') {
      const known = await knownOf(ports, some);
      for (const row of some) {
        const said = against(row, known);
        if (said.out !== undefined) news.set(row, { out: said.out });
        else if (said.before === true) news.set(row, { before: true });
      }
    } else {
      const known = new Map((await addressesKnown(ports, some)).map((one) => [one.key, one] as const));
      for (const row of some) {
        const one = known.get(row.key);
        if (one !== undefined && (one.note !== '' || row.note === '') && (one.placed || row.point === null)) news.set(row, { out: { code: 'here' } });
      }
    }
    count += some.length;
    done?.(count);
  }
  return rows.map((row) => {
    const said = news.get(row);
    if (said === undefined) return row;
    return said.out !== undefined ? { ...row, out: said.out } : { ...row, marks: [...row.marks, { code: 'before' as const }] };
  });
}

const orNull = (value: string): string | null => (value === '' ? null : value);
/** What a line without a number is called by: the list it came in with, by the minute, and its line. No name, for whoever reads the number may not read that. */
export const listNumber = (row: Pick<Row, 'lines'>, at: number): string => `${Math.floor((at - Date.UTC(2026, 0, 1)) / 60_000).toString(36).toUpperCase()}-${String(row.lines[0] ?? 0)}`;
export const stopValues = (row: Row, zone: string, currency: string | null, at: number): Values => ({
  name: orNull(row.name),
  phone: orNull(row.phone),
  email: orNull(row.email),
  ...(row.language === '' ? {} : { language: row.language }),
  line1: orNull(row.line1),
  line2: orNull(row.line2),
  postcode: orNull(row.postcode),
  town: orNull(row.town),
  country: orNull(row.country),
  address_key: orNull(row.key),
  reference: row.unnamed ? listNumber(row, at) : row.reference,
  import_key: importKey(row),
  note: orNull(row.note),
  amount_open: row.amount,
  ...(row.amount === null || (row.currency ?? currency) === null ? {} : { currency: row.currency ?? currency }),
  package_count: row.parcels,
  wanted_day: row.day,
  ...(row.day === null || row.from === null || row.to === null ? {} : { window_from: iso(momentIn(zone, row.day, row.from)), window_to: iso(momentIn(zone, row.day, row.to)) }),
  ...(row.point === null ? {} : { place: row.point }),
  ...(needsLook(row) ? { needs_look: true } : {}),
});

export interface Written {
  /** Rows of the list that are now there. */
  made: number;
  /** Rows that were there and got what was missing. */
  filled: number;
  /** Rows that were there already. */
  here: number;
  refused: { row: Row; error: Told }[];
  /** Rows nobody got to: it was stopped, or the line went dead. */
  left: number;
  /** Addresses that stand on the middle of their town. */
  byTown: number;
}

/** Every row in turn, whatever the time one call has. */
async function all(ports: ImportPorts, table: 'stops' | 'stop_items' | 'addresses', rows: readonly Values[]): Promise<Each[]> {
  const out: Each[] = [];
  while (out.length < rows.length) {
    const said = await ports.createEach(table, rows.slice(out.length));
    const ran = said.findIndex((one) => one.notRun === true);
    const did = ran < 0 ? said : said.slice(0, ran);
    if (did.length === 0) throw new Error('nothing was saved');
    out.push(...did);
  }
  return out;
}

export interface Bring {
  ports: ImportPorts;
  kind: Kind;
  rows: readonly Row[];
  zone: string;
  currency: string | null;
  onStep?: (soFar: Written) => void;
  stopped?: () => boolean;
}
/** Writes what is ready. A failed call ends it with what is written so far; the same list brought again goes on from there. */
export async function bring({ ports, kind, rows, zone, currency, onStep, stopped }: Bring): Promise<Written & { trouble: unknown }> {
  const at = Date.now();
  const open = rows.filter((row) => row.out === null);
  const so: Written = { made: 0, filled: 0, here: 0, refused: [], left: open.length, byTown: 0 };
  try {
    for (const some of parts(open, AT_ONCE)) {
      if (stopped?.() === true) break;
      if (kind === 'orders') await someOrders(ports, some, zone, currency, so, at);
      else await someAddresses(ports, some, so);
      so.left -= some.length;
      onStep?.({ ...so });
    }
  } catch (caught) {
    return { ...so, trouble: caught };
  }
  return { ...so, trouble: null };
}

async function someOrders(ports: ImportPorts, rows: readonly Row[], zone: string, currency: string | null, so: Written, at: number): Promise<void> {
  const known = await knownOf(ports, rows);
  const fresh: Row[] = [];
  const things: { row: Row; stop: string }[] = [];
  for (const row of rows) {
    const said = against(row, known);
    if (said.doing === 'new') fresh.push(row);
    else if (said.doing === 'things') {
      so.filled += 1;
      things.push({ row, stop: said.as!.id });
    } else so.here += 1;
  }
  const made = fresh.length === 0 ? [] : await all(ports, 'stops', fresh.map((row) => stopValues(row, zone, currency, at)));
  made.forEach((one, at) => {
    const row = fresh[at]!;
    // Not made where somebody else brought the same line a moment ago.
    if (one.ok && one.key !== undefined) {
      so.made += 1;
      if (row.things.length > 0) things.push({ row, stop: one.key });
    } else if (one.error?.code === 'UNIQUE_VIOLATION') so.here += 1;
    else so.refused.push({ row, error: one.error ?? { code: 'CLIENT_ERROR', message: '' } });
  });
  const lines = things.flatMap(({ row, stop }) => row.things.map((thing, no) => ({ row, values: { stop_id: stop, import_key: `${stop}|${String(no + 1)}`, name: thing.name, quantity: thing.quantity, ...(thing.unit === '' ? {} : { unit: thing.unit }) } })));
  if (lines.length === 0) return;
  const said = await all(ports, 'stop_items', lines.map((one) => one.values));
  const bad = new Set<Row>();
  said.forEach((one, at) => {
    const row = lines[at]!.row;
    if (one.ok || one.error?.code === 'UNIQUE_VIOLATION' || bad.has(row)) return;
    bad.add(row);
    so.refused.push({ row, error: one.error ?? { code: 'CLIENT_ERROR', message: '' } });
  });
}

async function someAddresses(ports: ImportPorts, rows: readonly Row[], so: Written): Promise<void> {
  const known = new Map((await addressesKnown(ports, rows)).map((one) => [one.key, one] as const));
  const fresh: Row[] = [];
  for (const row of rows) {
    const one = known.get(row.key);
    if (one === undefined) {
      fresh.push(row);
      continue;
    }
    const news: Values = { ...(one.note === '' && row.note !== '' ? { note: row.note } : {}), ...(!one.placed && row.point !== null ? { place: row.point } : {}) };
    if (Object.keys(news).length === 0) so.here += 1;
    else {
      await ports.update('addresses', one.id, news);
      so.filled += 1;
    }
  }
  if (fresh.length === 0) return;
  const bare = [...new Map(fresh.filter((row) => row.point === null && row.town !== '').map((row) => [`${row.town.toLowerCase()}|${row.country}`, { town: row.town, country: orNull(row.country) }] as const))];
  const ids = bare.length === 0 ? [] : await ports.towns(bare.map(([, one]) => one));
  const towns = new Map(bare.map(([key], at) => [key, ids[at] ?? null] as const));
  const townOf = (row: Row): number | null => towns.get(`${row.town.toLowerCase()}|${row.country}`) ?? null;
  const made = await all(
    ports,
    'addresses',
    fresh.map((row) => {
      const town = townOf(row);
      return { address_key: row.key, note: orNull(row.note), ...(row.point !== null ? { place: row.point } : town === null ? {} : { place: { placeId: town } }) };
    }),
  );
  made.forEach((one, at) => {
    const row = fresh[at]!;
    // Somebody else brought the same address a moment ago.
    if (one.error?.code === 'UNIQUE_VIOLATION') so.here += 1;
    else if (one.ok) {
      so.made += 1;
      if (row.point === null && townOf(row) !== null) so.byTown += 1;
    } else so.refused.push({ row, error: one.error ?? { code: 'CLIENT_ERROR', message: '' } });
  });
}
