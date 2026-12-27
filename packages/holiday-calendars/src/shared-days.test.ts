/**
 * The list the apps choose from: what is missing from it, and adding that.
 *
 * Against a stand-in that answers as Adminium's own routes do: the kit says
 * where the table is and what the person may do, the data routes page through
 * its rows and take one row at a time.
 */
import { afterEach, describe, expect, it } from "vitest";

import { daySetFor, expandSet, isSeeded, DAY_SETS } from "./daysets.ts";
import { holidayRows } from "./holidays-seed.ts";
import { addDays, findList, hostApi, missingFrom, type HostApi } from "./shared-days.ts";

interface Row {
  country: string;
  region: string | null;
  day: string;
  name: string;
}
const RUNTIME = "__ADMINIUM_ADD_ON_RUNTIME__";
const LIST = "/api/v1/data/main/add%3Aholiday_calendars_holidays";

function server(rows: Row[], more: { can?: { read: boolean; create: boolean }; refuseAfter?: number; moments?: boolean } = {}) {
  const asked: string[] = [];
  let taken = 0;
  const api: HostApi = {
    get: (path) => {
      asked.push(path);
      if (path === "/api/v1/add-ons/holiday-calendars/kit") {
        return Promise.resolve({ connectionId: "main", tables: { holidays: { id: "add:holiday_calendars_holidays", can: more.can ?? { read: true, create: true } } } });
      }
      const [at, query] = path.split("?");
      expect(at).toBe(LIST);
      const search = new URLSearchParams(query);
      const where = JSON.parse(search.get("where")!) as { and: { column: keyof Row; op: string; value: string }[] };
      const fits = (row: Row) =>
        where.and.every(({ column, op, value }) => (op === "eq" ? row[column] === value : op === "gte" ? row[column]! >= value : op === "lte" ? row[column]! <= value : false));
      const [limit, offset] = [Number(search.get("limit")), Number(search.get("offset"))];
      const data = rows.filter(fits).slice(offset, offset + limit);
      return Promise.resolve({ data: more.moments === true ? data.map((row) => ({ ...row, day: `${row.day}T00:00:00.000Z` })) : data });
    },
    post: (path, body) => {
      expect(path).toBe(LIST);
      if (more.refuseAfter !== undefined && taken >= more.refuseAfter) return Promise.reject(new Error("refused"));
      taken += 1;
      rows.push((body as { values: Row }).values);
      return Promise.resolve({});
    },
  };
  return { api, asked, rows };
}
const HESSEN = daySetFor("DE", "Hessen")!;
const DAYS = expandSet(HESSEN, 2027);

afterEach(() => {
  delete (globalThis as Record<string, unknown>)[RUNTIME];
});

describe("the list the apps choose from", () => {
  it("lacks a state's days until they are added, once, with the state's name on each", async () => {
    const { api, rows } = server(holidayRows());
    const before = rows.length;
    const list = (await findList(api))!;
    expect(list.mayAdd).toBe(true);
    // The nine national days are in the list for the country, which is not this area.
    const missing = await missingFrom(api, list, HESSEN, DAYS);
    expect(missing).toEqual(DAYS);
    await addDays(api, list, HESSEN, missing);
    expect(rows.slice(before)).toEqual(DAYS.map((day) => ({ country: "DE", region: "Hessen", day: day.date, name: day.name })));
    expect(await missingFrom(api, list, HESSEN, DAYS)).toEqual([]);
    // Another year is another question.
    expect(await missingFrom(api, list, HESSEN, expandSet(HESSEN, 2028))).toHaveLength(10);
  });

  it("has every set it starts with, in every year", async () => {
    const { api } = server(holidayRows());
    const list = (await findList(api))!;
    for (const set of DAY_SETS.filter(isSeeded)) for (const year of [2026, 2027, 2028]) expect(await missingFrom(api, list, set, expandSet(set, year)), `${set.labelKey} ${String(year)}`).toEqual([]);
  });

  it("lacks 2028 on an install from before, and gets it with no area on the rows of a whole country", async () => {
    const { api, rows } = server(holidayRows([2026, 2027]));
    const list = (await findList(api))!;
    const denmark = daySetFor("DK")!;
    await addDays(api, list, denmark, await missingFrom(api, list, denmark, expandSet(denmark, 2028)));
    expect(rows.at(-1)).toEqual({ country: "DK", region: null, day: "2028-12-26", name: "Anden juledag" });
  });

  it("knows a day by its date, whatever it is called there and however the database writes it", async () => {
    const held = DAYS.map((day) => ({ country: "DE", region: "Hessen", day: day.date, name: "Closed" }));
    const { api } = server(held, { moments: true });
    expect(await missingFrom(api, (await findList(api))!, HESSEN, DAYS)).toEqual([]);
  });

  it("reads past the first page", async () => {
    const others = Array.from({ length: 450 }, (_, n) => ({ country: "DE", region: `Area ${String(n)}`, day: "2027-05-01", name: "Tag der Arbeit" }));
    const { api, asked } = server([...others, ...DAYS.map((day) => ({ country: "DE", region: "Hessen", day: day.date, name: day.name }))]);
    expect(await missingFrom(api, (await findList(api))!, HESSEN, DAYS)).toEqual([]);
    expect(asked.filter((path) => path.startsWith(LIST))).toHaveLength(3);
  });

  it("keeps what was added before a refusal, and the next press adds the rest", async () => {
    const { api, rows } = server([], { refuseAfter: 4 });
    const list = (await findList(api))!;
    await expect(addDays(api, list, HESSEN, DAYS)).rejects.toThrow("refused");
    expect(rows).toHaveLength(4);
    expect(await missingFrom(api, list, HESSEN, DAYS)).toEqual(DAYS.slice(4));
  });

  it("is none where the person may not read it, and not to be added to where they may only read", async () => {
    expect(await findList(server([], { can: { read: false, create: false } }).api)).toBeNull();
    expect((await findList(server([], { can: { read: true, create: false } }).api))!.mayAdd).toBe(false);
    expect(await findList({ get: () => Promise.resolve({ connectionId: "main", tables: {} }), post: () => Promise.reject(new Error()) })).toBeNull();
  });

  it("uses the client the host hands over, and nothing where it hands none", () => {
    expect(hostApi()).toBeNull();
    const api = { get: () => Promise.resolve(null), post: () => Promise.resolve(null) };
    (globalThis as Record<string, unknown>)[RUNTIME] = { host: { app: { api } } };
    expect(hostApi()).toBe(api);
    (globalThis as Record<string, unknown>)[RUNTIME] = { host: { app: {} } };
    expect(hostApi()).toBeNull();
  });
});
