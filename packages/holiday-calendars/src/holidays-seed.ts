/**
 * THE ROWS THE `holidays` TABLE STARTS WITH.
 *
 * An app's own closures table links to a holiday row (`rules.addOnLink` into
 * this add-on's `holidays`), so "Add as a closure" is the app's action on a
 * row it can read. That needs the days as rows, not only as a setting: this is
 * every set but the German states (`isSeeded` says why) over every reviewed
 * year, written once at install (or by the update that makes the table). An
 * install that has the table already gets nothing by an update; what its list
 * lacks is added from the panel. The names stay in the country's own language,
 * as everywhere in this add-on (see `NamedDay`).
 *
 * TWO FILES, because the installer refuses one of more than 200 rows.
 */
import { DAY_SETS, YEARS, expandSet, isSeeded } from "./daysets.ts";

/** One starting row: which set, which day, what the state calls it. */
export interface HolidayRow {
  readonly country: string;
  /** The set's own area key, or null for a national set. */
  readonly region: string | null;
  /** ISO `YYYY-MM-DD`. */
  readonly day: string;
  readonly name: string;
}

/** The files the rows are kept in, and the years in each. */
export const SEED_FILES: Readonly<Record<string, readonly number[]>> = {
  "seeds/holidays.json": YEARS.filter((year) => year < 2028),
  "seeds/holidays-2028.json": YEARS.filter((year) => year === 2028),
};

/** The sets an app finds from the start, over these years: in the picker's order and then by date. */
export function holidayRows(years: readonly number[] = YEARS): HolidayRow[] {
  return DAY_SETS.filter(isSeeded).flatMap((set) =>
    years.flatMap((year) =>
      expandSet(set, year).map((day) => ({
        country: set.country,
        region: set.region ?? null,
        day: day.date,
        name: day.name,
      })),
    ),
  );
}
