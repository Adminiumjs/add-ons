/** A file read back by the published format alone, with nothing of the writer's: what a program that reads it would find in it. */
export interface Read {
  head: string[];
  columns: string[];
  rows: { cents: number; side: string; account: string; against: string; key: string; day: string; number: string; text: string; cells: string[] }[];
}
function cellsOf(line: string): string[] {
  const cells = [...line.matchAll(/(?:^|;)(?:"((?:[^"]|"")*)"|([^;"]*))(?=;|$)/g)].map((one) => (one[1] === undefined ? one[2]! : one[1].replaceAll('""', '"')));
  return cells;
}
export function read(bytes: Uint8Array): Read {
  const text = new TextDecoder('windows-1252').decode(bytes);
  if (!text.endsWith('\r\n')) throw new Error('the last line has no end');
  const lines = text.slice(0, -2).split('\r\n');
  if (lines.some((line) => /[\r\n\0-\x1f]/.test(line))) throw new Error('a line break inside a line');
  const [head, columns, ...rest] = lines.map(cellsOf);
  return {
    head: head!,
    columns: columns!,
    rows: rest.map((cells) => {
      if (cells.length !== columns!.length) throw new Error(`${String(cells.length)} cells under ${String(columns!.length)} columns`);
      if (!/^\d{1,10},\d{2}$/.test(cells[0]!)) throw new Error(`no amount: ${cells[0]!}`);
      return { cents: Number(cells[0]!.replace(',', '')), side: cells[1]!, account: cells[6]!, against: cells[7]!, key: cells[8]!, day: cells[9]!, number: cells[10]!, text: cells[13]!, cells };
    }),
  };
}
/** What each account comes to, in cents: more on the left side is above nothing. Automatic accounts still have their tax in. */
export function balances(files: readonly Read[]): Record<string, number> {
  const sum: Record<string, number> = {};
  for (const { rows } of files)
    for (const row of rows) {
      const left = row.side === 'S' ? row.cents : -row.cents;
      sum[row.account] = (sum[row.account] ?? 0) + left;
      sum[row.against] = (sum[row.against] ?? 0) - left;
    }
  return Object.fromEntries(Object.entries(sum).sort(([a], [b]) => (a < b ? -1 : 1)));
}
