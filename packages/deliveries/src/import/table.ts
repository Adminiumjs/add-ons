/** TEXT INTO LINES AND CELLS. Every line keeps the number a spreadsheet shows beside it, empty ones counted. */

export interface Line {
  /** From 1, as a spreadsheet counts. */
  no: number;
  cells: readonly string[];
}
export interface Cut {
  lines: Line[];
  by: string;
}

const CUTS = [';', '\t', ',', '|'] as const;
/** A cell in quotes that goes on for longer than this was never closed. */
const LONGEST = 40;

/** One text into cells. Quotes hold a line break, a separator and, written twice, a quote. */
export function cellsOf(text: string, by: string, most = Number.POSITIVE_INFINITY): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let at = 0;
  const end = text.length;
  const lineEnds = (from: number): number => {
    let to = from;
    while (to < end && text[to] !== '\n' && text[to] !== '\r') to += 1;
    return to;
  };
  while (at <= end && out.length < most) {
    let cell = '';
    let start = at;
    while (text[start] === ' ') start += 1;
    let closed = -1;
    if (text[start] === '"') {
      let to = start + 1;
      let breaks = 0;
      while (to < end) {
        if (text[to] === '"') {
          if (text[to + 1] !== '"') {
            closed = to;
            break;
          }
          cell += '"';
          to += 2;
          continue;
        }
        if (text[to] === '\n' && (breaks += 1) > LONGEST) break;
        cell += text[to];
        to += 1;
      }
    }
    if (closed >= 0) {
      at = closed + 1;
      // Whatever stands between the closing quote and the next separator belongs to the cell.
      while (at < end && text[at] !== by && text[at] !== '\n' && text[at] !== '\r') {
        cell += text[at];
        at += 1;
      }
    } else {
      // No quote, or one that never closes: the letters as they stand.
      const stop = lineEnds(at);
      const next = text.indexOf(by, at);
      const to = next >= 0 && next < stop ? next : stop;
      cell = text.slice(at, to);
      at = to;
    }
    row.push(cell);
    if (at < end && text[at] === by) {
      at += 1;
      continue;
    }
    out.push(row);
    row = [];
    if (at >= end) break;
    at += text[at] === '\r' && text[at + 1] === '\n' ? 2 : 1;
    if (at >= end) break;
  }
  return out;
}

/** A line of separators and dashes says nothing. */
const filled = (row: readonly string[]): boolean => row.some((cell) => /[\p{L}\p{N}\ufffd]/u.test(cell));

/** What parts the cells: the sign that gives most lines the same number of them. */
export function cutOf(text: string): string {
  let best: string = ',';
  let most = 0;
  for (const by of CUTS) {
    const rows = cellsOf(text.slice(0, 60_000), by, 60).filter(filled);
    if (rows.length > 1 && text.length > 60_000) rows.pop();
    const counts = new Map<number, number>();
    for (const row of rows) if (row.length > 1) counts.set(row.length, (counts.get(row.length) ?? 0) + 1);
    let score = 0;
    for (const [width, times] of counts) score = Math.max(score, (times / rows.length) * (1 + Math.min(width, 12) / 24));
    if (score > most) [best, most] = [by, score];
  }
  return most === 0 ? '' : best;
}

export function linesOf(text: string, asked?: string): Cut {
  // Spreadsheets write the separator into the first line; it is no row of the list.
  const told = /^sep=(.)\r?\n/i.exec(text);
  const by = asked ?? told?.[1] ?? cutOf(text);
  const body = told === null ? text : text.slice(told[0].length);
  const first = told === null ? 1 : 2;
  const rows = by === '' ? body.split(/\r\n|\n|\r/).map((line) => cellsOf(line, '\u0001')[0] ?? ['']) : cellsOf(body, by);
  return { by, lines: rows.map((cells, at) => ({ no: at + first, cells })).filter((line) => filled(line.cells)) };
}
