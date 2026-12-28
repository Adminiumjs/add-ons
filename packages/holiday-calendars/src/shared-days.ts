/**
 * THE LIST THE APPS CHOOSE FROM: which of a set's days are in it, and adding
 * the ones that are not.
 *
 * The add-on's `holidays` table is that list. It starts with the days of
 * `holidays-seed.ts`, and an update never adds to a table that is there
 * already. So a year or an area this add-on learned later, and every German
 * state, comes into the list from the panel: by somebody who may add rows to
 * it, one area and year at a time.
 *
 * ONLY EVER ADDED TO, AND NEVER TWICE. A day is in the list when a row has its
 * country, its area and its date, whatever that row calls it: a name somebody
 * changed there is theirs. Nothing here changes a row or takes one away,
 * because an app's closed day may stand on it.
 *
 * Every read and write goes through the dashboard's own client, which the host
 * hands to an add-on: as the person signed in, to Adminium itself. Where the
 * host hands none over, or has no such list, there is nothing to show.
 */
import type { DaySet, ResolvedDay } from "./daysets.ts";

/** The part of the dashboard's client this reads and writes with. */
export interface HostApi {
  get(path: string): Promise<unknown>;
  post(path: string, body?: unknown): Promise<unknown>;
}

/** Where the list is, and whether this person may add to it. */
export interface SharedList {
  /** The data route of the table. */
  readonly path: string;
  readonly mayAdd: boolean;
}

/** One row as it is asked for: enough to say which day it is. */
interface Row {
  readonly region?: unknown;
  readonly day?: unknown;
}

const PAGE = 200;

/** The dashboard's client, where the host hands one over. */
export function hostApi(): HostApi | null {
  const runtime = (globalThis as Record<string, unknown>)["__ADMINIUM_ADD_ON_RUNTIME__"] as
    | { host?: { app?: { api?: Partial<HostApi> } } }
    | undefined;
  const api = runtime?.host?.app?.api;
  return typeof api?.get === "function" && typeof api.post === "function" ? (api as HostApi) : null;
}

/** The list, or null where there is none this person may read. */
export async function findList(api: HostApi): Promise<SharedList | null> {
  const kit = (await api.get("/api/v1/add-ons/holiday-calendars/kit")) as {
    connectionId?: unknown;
    tables?: Record<string, { id?: unknown; can?: { read?: unknown; create?: unknown } } | undefined>;
  } | null;
  const table = kit?.tables?.["holidays"];
  if (typeof kit?.connectionId !== "string" || typeof table?.id !== "string" || table.can?.read !== true) return null;
  return {
    path: `/api/v1/data/${encodeURIComponent(kit.connectionId)}/${encodeURIComponent(table.id)}`,
    mayAdd: table.can.create === true,
  };
}

/** The days of a set that no row of the list has yet, in order. */
export async function missingFrom(api: HostApi, list: SharedList, set: DaySet, days: readonly ResolvedDay[]): Promise<readonly ResolvedDay[]> {
  const first = days[0]?.date;
  const last = days.at(-1)?.date;
  if (first === undefined || last === undefined) return [];
  const where = encodeURIComponent(
    JSON.stringify({
      and: [
        { column: "country", op: "eq", value: set.country },
        { column: "day", op: "gte", value: first },
        { column: "day", op: "lte", value: last },
      ],
    }),
  );
  const held = new Set<string>();
  for (let offset = 0; ; offset += PAGE) {
    const read = (await api.get(`${list.path}?where=${where}&order=id.asc&limit=${String(PAGE)}&offset=${String(offset)}`)) as { data?: readonly Row[] };
    const rows = read.data ?? [];
    for (const row of rows) {
      const region = typeof row.region === "string" ? row.region : "";
      // A date comes as a day or as that day's midnight, by the database.
      if (region === (set.region ?? "") && typeof row.day === "string") held.add(row.day.slice(0, 10));
    }
    if (rows.length < PAGE) break;
  }
  return days.filter((day) => !held.has(day.date));
}

/** Adds these days, one after another. A refused one ends it; what is in by then stays in. */
export async function addDays(api: HostApi, list: SharedList, set: DaySet, days: readonly ResolvedDay[]): Promise<void> {
  for (const day of days) {
    await api.post(list.path, { values: { country: set.country, region: set.region ?? null, day: day.date, name: day.name } });
  }
}
