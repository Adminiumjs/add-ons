/** A day as somebody types it into a list: `2028-02-14`, `14.02.2028`, `14/02/2028`, `02/14/2028`, `2028/2/14`, `2028年2月14日`. Null where it is none, or could be two. */
export function dayTyped(typed: string): string | null {
  // 2028年2月14日
  const text = typed.trim().replace(/^(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日$/, '$1-$2-$3').replace(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/, '$1-$2-$3');
  const parts = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  const turned = /^(\d{1,2})([./])(\d{1,2})\2(\d{4})$/.exec(text);
  if (parts === null && turned === null) return null;
  let [year, month, day] = parts === null ? [turned![4]!, turned![3]!, turned![1]!] : [parts[1]!, parts[2]!, parts[3]!];
  if (turned !== null && turned[2] === '/' && day !== month) {
    // With strokes the month comes first in some countries: only a number over 12 says which is which.
    if (Number(day) <= 12 && Number(month) <= 12) return null;
    if (Number(month) > 12) [day, month] = [month, day];
  }
  const made = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const at = Date.parse(`${made}T00:00:00Z`);
  return Number.isFinite(at) && new Date(at).toISOString().slice(0, 10) === made ? made : null;
}
