/** THE PAY FILE, and the export of old hours: from the rows a page has read to the lines of a file. Pure: the page asks, this writes. */
export interface PayLine {
  personnelNo: string;
  name: string;
  place: string;
  day: string;
  inAt: string;
  outAt: string;
  breakMinutes: number;
  minutes: number;
}

/** One cell of the file. A cell a spreadsheet would run as a formula is text instead. */
export function cell(value: string | number): string {
  const text = typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return /[";\n\r,]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
