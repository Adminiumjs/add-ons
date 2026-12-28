const WRITTEN = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?\s*(?:[zZ]|([+-])(\d{2}):?(\d{2})?)?$/;

/** Days from the first of January 1970 to a day of the calendar; the year begins in March, so that the odd day is its last. */
function days(year: number, month: number, day: number): number {
  const y = month > 2 ? year : year - 1;
  const era = Math.floor(y / 400);
  const inEra = y - era * 400;
  const inYear = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  return era * 146_097 + inEra * 365 + Math.floor(inEra / 4) - Math.floor(inEra / 100) + inYear - 719_468;
}

/**
 * A moment out of a row, in milliseconds: one database writes a zone, another
 * none and means UTC. Worked out by hand, because the ledger's code runs where
 * there is no `Date`, and asks the same question as the screens.
 */
export function momentOf(value: unknown): number | null {
  if (typeof value === 'number') return value;
  const found = WRITTEN.exec(typeof value === 'string' ? value.trim() : '');
  if (found === null) return null;
  const at = (part: number): number => Number(found[part] ?? 0);
  if (at(2) < 1 || at(2) > 12 || at(3) < 1 || at(3) > 31 || at(4) > 24 || at(5) > 59 || at(6) > 60) return null;
  const zone = (at(9) * 60 + at(10)) * (found[8] === '-' ? -1 : 1);
  return ((days(at(1), at(2), at(3)) * 24 + at(4)) * 60 + at(5) - zone) * 60_000 + at(6) * 1000 + Math.floor(Number(`0.${found[7] ?? '0'}`) * 1000 + 1e-6);
}
