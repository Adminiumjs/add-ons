/**
 * How far a delivery is, in one number: what a customer's page and an app's
 * order show. The state alone cannot say it: "on the van" belongs to the
 * round, and a stop the shop called back keeps its state until the van is home.
 */
export const STAGE = { stopped: 0, planned: 1, onVan: 2, onWay: 3, delivered: 4, failed: 5 } as const;
/** The highest number of stops before one that is kept or shown: it stands for "more than ten". */
export const MANY_AHEAD = 11;
export type Stage = keyof typeof STAGE;

/** The name of a stored stage; null for a number that is none. */
export function stageOf(value: unknown): Stage | null {
  const found = value === null || value === undefined || value === '' ? undefined : (Object.keys(STAGE) as Stage[]).find((name) => STAGE[name] === Number(value));
  return found ?? null;
}

/** What a mail's column holds once that mail has gone: a day no round is on, so that each new day in it is a mail that is due. */
export const HAS_GONE = '1970-01-01';
