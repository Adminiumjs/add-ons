/** The parts of an address in one text: columns, and what stands between two that are both filled. The manifest and the ledger both read this, and must write the same. */
export const WHOLE_ADDRESS = ['line1', ', ', 'postcode', ' ', 'town', ', ', 'line2', 'country'] as const;
const isColumn = (part: string): boolean => /^[a-z]/.test(part);

/** As Adminium joins the columns: an empty one is left out, with the text beside it. */
export function wholeAddress(row: Readonly<Record<string, unknown>>): string | null {
  const filled = (at: number): string => {
    const part = WHOLE_ADDRESS[at];
    return part === undefined ? '' : String(row[part] ?? '').trim();
  };
  const said = WHOLE_ADDRESS.map((part, at) => (isColumn(part) ? filled(at) : filled(at - 1) !== '' && filled(at + 1) !== '' ? part : '')).join('').trim();
  return said === '' ? null : said;
}
