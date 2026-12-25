/** What each screen of the office reads, in as few questions as it takes. */
import type { DataFilter, DataRow } from '../../shared/host.ts';
import type { Ports } from './ports.ts';
import { handoverIn, itemIn, lateIn, messageIn, proofIn, roundIdOf, roundIn, shopIn, stopIn, tryIn, type Item, type LateAct, type Message, type Proof, type Round, type Said, type Shop, type Stop } from './rows.ts';
import { addDays, momentOf } from './time.ts';

const inIds = (column: string, ids: readonly (string | null)[]): DataFilter => ({ column, op: 'in', value: [...new Set(ids)].filter((id): id is string => id !== null).map(Number) });

export async function loadShop(ports: Ports): Promise<Shop> {
  const [clock, settings, vehicles, faults, drivers, depots, reasons, windows, closed, areas] = await Promise.all([
    ports.clock(),
    ports.get('settings', '1'),
    ports.list('vehicles'),
    ports.list('vehicle_faults', [{ column: 'state', op: 'eq', value: 'open' }]),
    ports.list('drivers'),
    ports.list('depots'),
    ports.list('fail_reasons'),
    ports.list('windows'),
    ports.list('closed_days'),
    ports.list('areas'),
  ]);
  return shopIn({ clock, settings, vehicles, faults, drivers, depots, reasons, windows, closed, areas });
}

/** A list the screen follows: the question it was read with, and the rows it had then. */
export interface Followed {
  table: string;
  filter: readonly DataFilter[];
  columns: readonly string[];
  rows: readonly DataRow[];
}
export const RUN_MARKS = ['id', 'state', 'name', 'number', 'vehicle_id', 'driver_id', 'starts_at', 'ends_at', 'note', 'stops_open', 'end_reason'];
export const STOP_MARKS = ['id', 'state', 'run_id', 'position', 'recalled', 'changed_at', 'window_from', 'kept_from', 'wanted_day', 'again_on', 'line1', 'place', 'pin_wrong'];
export const VAN_MARKS = ['id', 'has_bar', 'active', 'name'];

export interface Day {
  day: string;
  today: string;
  rounds: readonly Round[];
  /** Today's rounds, for the line on top while another day is shown. */
  now: readonly Round[];
  waiting: readonly Stop[];
  stops: readonly Stop[];
  /** When a phone was last heard, by round. */
  heard: ReadonlyMap<string, number>;
  /** The rounds of the same weekday a week before. */
  before: readonly Round[];
  follows: readonly Followed[];
}

/** When each round's phone was last heard: the latest thing it said. */
async function heardOf(ports: Ports, rounds: readonly Round[]): Promise<Map<string, number>> {
  const out = rounds.filter((one) => one.state === 'out');
  const heard = new Map<string, number>();
  const note = (id: string | null, at: number | null): void => {
    if (id !== null && at !== null && at > (heard.get(id) ?? 0)) heard.set(id, at);
  };
  for (const one of out) note(one.id, one.leftAt);
  if (out.length > 0) {
    const said = await Promise.all(out.flatMap((one) => (['handovers', 'tries'] as const).map((table) => ports.few(table, [{ column: 'run_id', op: 'eq', value: Number(one.id) }, { column: 'by_office', op: 'eq', value: false }], { column: 'id', direction: 'desc' }, 1))));
    for (const row of said.flat()) note(String(row['run_id']), tryIn(row).receivedAt);
  }
  return heard;
}

const GONE = new Set(['dropped']);
export async function loadDay(ports: Ports, day: string, today: string): Promise<Day> {
  const week = addDays(day, -7);
  const asked: DataFilter[] = [{ column: 'day', op: 'in', value: [...new Set([day, today])] }];
  const wait: DataFilter[] = [{ column: 'state', op: 'eq', value: 'waiting' }];
  const [runRows, waitRows, lastRows] = await Promise.all([ports.list('runs', asked), ports.list('stops', wait), ports.list('runs', [{ column: 'day', op: 'eq', value: week }])]);
  const all = runRows.map(roundIn).filter((one) => !GONE.has(one.state));
  const rounds = all.filter((one) => one.day === day);
  const now = all.filter((one) => one.day === today);
  const on = [inIds('run_id', rounds.map((one) => one.id))];
  const [stopRows, heard] = await Promise.all([rounds.length === 0 ? [] : ports.list('stops', on), heardOf(ports, all)]);
  return {
    day,
    today,
    rounds,
    now,
    waiting: waitRows.map(stopIn),
    stops: stopRows.map(stopIn),
    heard,
    before: lastRows.map(roundIn).filter((one) => !GONE.has(one.state)),
    follows: [
      { table: 'runs', filter: asked, columns: RUN_MARKS, rows: runRows },
      { table: 'stops', filter: wait, columns: STOP_MARKS, rows: waitRows },
      ...(rounds.length === 0 ? [] : [{ table: 'stops', filter: on, columns: STOP_MARKS, rows: stopRows }]),
    ],
  };
}

export const loadStopsOf = async (ports: Ports, rounds: readonly Round[]): Promise<Stop[]> => (rounds.length === 0 ? [] : (await ports.list('stops', [inIds('run_id', rounds.map((one) => one.id))])).map(stopIn));

export interface OneRound {
  round: Round;
  stops: readonly Stop[];
  /** Those it left behind, wherever they are by now. */
  left: readonly Stop[];
  /** The things of all of these. */
  items: readonly Item[];
  said: readonly Said[];
  heard: number | null;
  follows: readonly Followed[];
}
export async function loadRound(ports: Ports, id: string): Promise<OneRound | null> {
  const asked: DataFilter[] = [{ column: 'id', op: 'eq', value: Number(id) }];
  const on: DataFilter[] = [{ column: 'run_id', op: 'eq', value: Number(id) }];
  const [runRows, stopRows, leftRows] = await Promise.all([ports.list('runs', asked), ports.list('stops', on), ports.list('stops', [{ column: 'left_run_id', op: 'eq', value: Number(id) }])]);
  if (runRows[0] === undefined) return null;
  const round = roundIn(runRows[0]);
  // Back on the same round, a stop is one of its own again.
  const left = leftRows.map(stopIn).filter((one) => one.runId !== id);
  const things = [...stopRows.map((one) => String(one['id'])), ...left.map((one) => one.id)];
  const items = things.length === 0 ? [] : (await ports.list('stop_items', [inIds('stop_id', things)])).map(itemIn);
  const been = round.state !== 'planning' && round.state !== 'ready';
  const said = been ? [...(await ports.list('handovers', on)).map(handoverIn), ...(await ports.list('tries', on)).map(tryIn)] : [];
  const heard = said.filter((one) => !one.byOffice).reduce((most, one) => Math.max(most, one.receivedAt), round.leftAt ?? 0);
  return {
    round,
    stops: stopRows.map(stopIn),
    left,
    items,
    said,
    heard: heard === 0 ? null : heard,
    follows: [
      { table: 'runs', filter: asked, columns: RUN_MARKS, rows: runRows },
      { table: 'stops', filter: on, columns: STOP_MARKS, rows: stopRows },
    ],
  };
}

export interface OneStop {
  stop: Stop;
  round: Round | null;
  /** The stops of its round, for "stop 9 of 24". */
  beside: readonly Stop[];
  items: readonly Item[];
  said: readonly Said[];
  messages: readonly Message[];
  proofs: readonly Proof[];
  lates: readonly LateAct[];
  /** When a person's details were removed, and by whom. */
  removals: readonly { id: string; at: number; byName: string }[];
  follows: readonly Followed[];
}
export async function loadStop(ports: Ports, id: string): Promise<OneStop | null> {
  const asked: DataFilter[] = [{ column: 'id', op: 'eq', value: Number(id) }];
  const of: DataFilter[] = [{ column: 'stop_id', op: 'eq', value: Number(id) }];
  const rows = await ports.list('stops', asked);
  if (rows[0] === undefined) return null;
  const stop = stopIn(rows[0]);
  const [items, handed, tried, mails, lates, removed, run, beside] = await Promise.all([
    ports.list('stop_items', of),
    ports.list('handovers', of),
    ports.list('tries', of),
    ports.list('messages', of),
    ports.list('late_acts', [{ column: 'stop_ref', op: 'eq', value: Number(id) }]),
    ports.list('removals', of),
    stop.runId === null ? null : ports.get('runs', stop.runId),
    stop.runId === null ? [] : ports.list('stops', [{ column: 'run_id', op: 'eq', value: Number(stop.runId) }]),
  ]);
  const [ofHandovers, ofTries] = await Promise.all([
    handed.length === 0 ? [] : ports.list('proofs', [inIds('handover_id', handed.map((one) => String(one['id'])))]),
    tried.length === 0 ? [] : ports.list('proofs', [inIds('try_id', tried.map((one) => String(one['id'])))]),
  ]);
  return {
    stop,
    round: run === null ? null : roundIn(run),
    beside: beside.map(stopIn),
    items: items.map(itemIn),
    said: [...handed.map(handoverIn), ...tried.map(tryIn)],
    messages: mails.map(messageIn),
    proofs: [...ofHandovers, ...ofTries].map(proofIn),
    lates: lates.map(lateIn),
    removals: removed.map((row) => ({ id: String(row['id']), at: momentOf(row['received_at']) ?? 0, byName: String(row['by_name'] ?? '') })),
    follows: [{ table: 'stops', filter: asked, columns: [...STOP_MARKS, 'ended_at', 'run_state'], rows }],
  };
}

export interface Unfinished {
  lates: readonly LateAct[];
  failed: readonly Stop[];
  back: readonly Stop[];
  /** Left behind by a round that is over, and without a new day. */
  open: readonly Stop[];
  /** Handed over, but not all of it; nobody has settled what lacked. */
  part: readonly { stop: Stop; items: readonly Item[] }[];
  /** Handed over, and taken back by the driver: open until somebody says what became of it. */
  doubt: readonly Stop[];
  /** Every stop a late act speaks of, wherever it stands now. */
  spoken: ReadonlyMap<string, Stop>;
  rounds: ReadonlyMap<string, Round>;
  said: readonly Said[];
  /** The stops of yesterday's rounds, all of them: what "finished" is said of. */
  yesterday: number;
  follows: readonly Followed[];
}
/** Days for which a stop that was taken back still stands in the list. */
const BACK_DAYS = 3;
export async function loadUnfinished(ports: Ports, today: string): Promise<Unfinished> {
  const late: DataFilter[] = [{ column: 'state', op: 'eq', value: 'open' }];
  const failed: DataFilter[] = [{ column: 'state', op: 'eq', value: 'failed' }];
  const back: DataFilter[] = [{ column: 'state', op: 'eq', value: 'withdrawn' }, { column: 'run_day', op: 'gte', value: addDays(today, -BACK_DAYS) }];
  const open: DataFilter[] = [{ column: 'state', op: 'eq', value: 'waiting' }, { column: 'left_run_id', op: 'notEmpty' }, { column: 'again_on', op: 'empty' }];
  const part: DataFilter[] = [{ column: 'rest_open', op: 'eq', value: 1 }];
  const doubt: DataFilter[] = [{ column: 'state', op: 'eq', value: 'in_doubt' }];
  const [lateRows, failedRows, backRows, openRows, partRows, doubtRows, lastRuns] = await Promise.all([ports.list('late_acts', late), ports.list('stops', failed), ports.list('stops', back), ports.list('stops', open), ports.list('stops', part), ports.list('stops', doubt), ports.list('runs', [{ column: 'day', op: 'eq', value: addDays(today, -1) }])]);
  const lates = lateRows.map(lateIn);
  const known = [...failedRows, ...backRows, ...openRows, ...partRows, ...doubtRows];
  const missing = lates.flatMap((one) => (one.stopId === null || known.some((row) => String(row['id']) === one.stopId) ? [] : [one.stopId]));
  const more = missing.length === 0 ? [] : await ports.list('stops', [inIds('id', missing)]);
  const spoken = new Map([...known, ...more].map((row) => [String(row['id']), stopIn(row)] as const));
  const runIds = [...spoken.values()].map(roundIdOf).concat(lates.map((one) => one.runId)).filter((id) => id !== null);
  // What a driver's phone still says of a stop is asked first: until then it is neither brought again nor called unanswered.
  const asked = new Set(lates.filter((one) => one.kind === 'handover' || one.kind === 'try').map((one) => one.stopId));
  const [things, runs, tries] = await Promise.all([
    partRows.length === 0 ? [] : ports.list('stop_items', [inIds('stop_id', partRows.map((row) => String(row['id'])))]),
    runIds.length === 0 ? [] : ports.list('runs', [inIds('id', runIds)]), failedRows.length === 0 ? [] : ports.list('tries', [inIds('stop_id', failedRows.map((row) => String(row['id'])))])]);
  return {
    lates,
    // One that was called back while the van was out is not planned again by itself: it stands with those taken back.
    failed: failedRows.map(stopIn).filter((one) => !one.recalled && !asked.has(one.id)),
    back: [...backRows.map(stopIn), ...failedRows.map(stopIn).filter((one) => one.recalled)],
    open: openRows.map(stopIn).filter((one) => !asked.has(one.id)),
    part: partRows.map((row) => ({ stop: stopIn(row), items: things.map(itemIn).filter((one) => one.stopId === String(row['id'])) })),
    doubt: doubtRows.map(stopIn),
    spoken,
    rounds: new Map(runs.map((row) => [String(row['id']), roundIn(row)] as const)),
    said: tries.map(tryIn),
    yesterday: lastRuns.map(roundIn).reduce((sum, one) => sum + one.all, 0),
    follows: [
      { table: 'late_acts', filter: late, columns: ['id', 'state'], rows: lateRows },
      { table: 'stops', filter: failed, columns: STOP_MARKS, rows: failedRows },
      { table: 'stops', filter: open, columns: STOP_MARKS, rows: openRows },
      { table: 'stops', filter: part, columns: [...STOP_MARKS, 'rest_open', 'things_in'], rows: partRows },
      { table: 'stops', filter: doubt, columns: STOP_MARKS, rows: doubtRows },
    ],
  };
}

/** A few stops by name, reference or phone, wherever they are: somebody is on the line. */
export async function findStops(ports: Ports, typed: string, columns: readonly string[]): Promise<Stop[]> {
  const words = typed.trim();
  if (words.length < 2) return [];
  const found = await Promise.all(columns.map((column) => ports.few('stops', [{ column, op: 'contains', value: words }], { column: 'id', direction: 'desc' }, 8)));
  const seen = new Set<string>();
  return found.flat().map(stopIn).filter((one) => !seen.has(one.id) && seen.add(one.id) !== undefined).sort((a, b) => Number(b.id) - Number(a.id));
}
