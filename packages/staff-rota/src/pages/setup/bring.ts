/**
 * A LIST SOMEBODY BRINGS: pasted from a spreadsheet, or a file saved out of
 * one. One name in each line is enough. What the other columns are is read
 * from the first line, or else from what stands in them.
 */
import type { Crew, Person } from './crew.ts';
import { dayTyped } from './dates.ts';
import { hoursOf, maybeSame, shortOf } from './names.ts';

export interface Line {
  full: string;
  place: string;
  jobs: readonly string[];
  /** Agreed minutes a week. */
  agreed: number | null;
  email: string;
  phone: string;
  staffNo: number | null;
  under18Until: string | null;
}
type Part = 'full' | 'first' | 'last' | 'place' | 'jobs' | 'agreed' | 'email' | 'phone' | 'staffNo' | 'under18Until';

/** What a column may be called, in the languages Adminium speaks. */
const CALLED: Readonly<Record<Part, RegExp>> = {
  first: /^(first ?name|given ?name|vorname|prénom|prenom|nombre de pila|fornavn|jméno|الاسم الأول)$/i,
  last: /^(last ?name|surname|family ?name|nachname|familienname|nom de famille|apellidos?|efternavn|příjmení|اسم العائلة)$/i,
  full: /^(full ?name|name|names|nom|nombre|navn|celé jméno|mitarbeiter(in)?|employee|person|staff|الاسم)$/i,
  place: /^(place|site|location|branch|filiale|standort|ort|betrieb|lieu|lugar|sted|místo|المكان)$/i,
  jobs: /^(jobs?|role|position|tätigkeit(en)?|aufgaben?|stelle|poste|puesto|stilling|práce|الوظيفة)$/i,
  agreed: /^((agreed |contract |weekly )?hours( a week| per week)?|(wochen)?stunden( ?\/? ?woche| \w{2,3} woche)?|heures|horas|timer|hodiny|الساعات)$/i,
  email: /^(e-?mail( address)?|mail|correo|courriel|البريد)$/i,
  phone: /^(phone|mobile|telefon(nummer)?|handy|tel\.?|téléphone|teléfono|الهاتف)$/i,
  staffNo: /^(staff (no|number)\.?|(personal|mitarbeiter)(nr\.?|nummer)|number|nr\.?|no\.?)$/i,
  under18Until: /^(under 18( until)?|unter 18( bis)?|18 on|18 am)$/i,
};

/** One line into its cells; a quoted cell keeps what separates the others. */
function cells(line: string, by: string): string[] {
  const out: string[] = [];
  let [cell, quoted] = ['', false];
  for (let i = 0; i < line.length; i += 1) {
    const letter = line[i]!;
    if (letter === '"') {
      if (quoted && line[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else quoted = !quoted;
    } else if (letter === by && !quoted) {
      out.push(cell.trim());
      cell = '';
    } else cell += letter;
  }
  return [...out, cell.trim()];
}
const separatorOf = (lines: readonly string[]): string => ['\t', ';', ','].map((by) => ({ by, count: lines.reduce((sum, line) => sum + (cells(line, by).length - 1), 0) })).sort((a, b) => b.count - a.count).find((one) => one.count > 0)?.by ?? '\t';

const isMail = (cell: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cell);
const isPhone = (cell: string): boolean => /^[+0(][\d\s()/.-]{5,}$/.test(cell);

export const MOST_LINES = 500;

/** The people in a list; what is no name is left out and counted. */
export function readList(typed: string, crew: Pick<Crew, 'places' | 'jobs'>): { lines: readonly Line[]; left: number } {
  const all = typed.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/).filter((line) => line.replace(/[\s;,]/g, '') !== '');
  if (all.length === 0) return { lines: [], left: 0 };
  const by = separatorOf(all);
  const table = all.map((line) => cells(line, by));
  const wide = Math.max(...table.map((row) => row.length));
  const heads = table[0]!.map((cell) => (Object.keys(CALLED) as Part[]).find((part) => CALLED[part].test(cell)));
  const headed = heads.some((part) => part !== undefined);
  const body = headed ? table.slice(1) : table;
  const parts: (Part | undefined)[] = headed ? heads : [];
  if (!headed) {
    const has = (test: (cell: string) => boolean, column: number): boolean => {
      const filled = body.map((row) => row[column] ?? '').filter((cell) => cell !== '');
      return filled.length > 0 && filled.filter(test).length * 2 > filled.length;
    };
    const known = (names: readonly { name: string }[]) => (cell: string) => cell.split('/').some((one) => names.some(({ name }) => name.toLowerCase() === one.trim().toLowerCase()));
    for (let column = 0; column < wide; column += 1) {
      const taken = (part: Part): boolean => parts.includes(part);
      const part: Part | undefined = has(isMail, column) ? 'email' : has(isPhone, column) ? 'phone' : has(known(crew.places), column) ? 'place' : has(known(crew.jobs), column) ? 'jobs' : has((cell) => typeof hoursOf(cell) === 'number', column) ? 'agreed' : !taken('full') ? 'full' : undefined;
      parts.push(part !== undefined && taken(part) ? undefined : part);
    }
  }
  const lines = body.flatMap((row): Line[] => {
    const cell = (part: Part): string => row[parts.indexOf(part)] ?? '';
    // A name in two cells nobody labelled: "Weber, Anna" with a comma, "Anna | Weber" out of a table.
    const [one, two] = [cell('full'), row[parts.indexOf('full') + 1] ?? ''];
    const split = !headed && parts[parts.indexOf('full') + 1] === undefined && /^\p{L}\S*$/u.test(one) && /^\p{L}/u.test(two);
    const said = split ? (by === ',' ? `${two} ${one}` : `${one} ${two}`) : parts.includes('full') ? one : `${cell('first')} ${cell('last')}`;
    // "Weber, Paul" is how a list by last name has it.
    const turned = /^([^,]+),\s*([^,]+)$/.exec(said);
    const full = (turned === null ? said : `${turned[2]!} ${turned[1]!}`).replace(/\s+/g, ' ').trim();
    if (!/\p{L}/u.test(full)) return [];
    const agreed = hoursOf(cell('agreed'));
    const number = /^\d{1,6}$/.test(cell('staffNo')) ? Number(cell('staffNo')) : null;
    return [{ full: full.slice(0, 120), place: cell('place'), jobs: cell('jobs').split(/[/,+|]/).map((one) => one.trim()).filter((one) => one !== ''), agreed: typeof agreed === 'number' && agreed <= 168 * 60 ? agreed : null, email: isMail(cell('email')) ? cell('email') : '', phone: cell('phone').slice(0, 40), staffNo: number === 0 ? null : number, under18Until: dayTyped(cell('under18Until')) }];
  });
  return { lines: lines.slice(0, MOST_LINES), left: body.length - Math.min(lines.length, MOST_LINES) };
}

export interface Row {
  line: Line;
  short: string;
  placeId: string | null;
  /** Somebody here already who may be the same person. */
  same: Person | null;
}
/** Each line with its short name, its place and who it may be: nobody is saved twice, and nobody is joined without a yes. */
export function rowsOf(lines: readonly Line[], crew: Pick<Crew, 'places' | 'people'>, otherwise: string | null): readonly Row[] {
  const taken = crew.people.map((one) => one.short);
  return lines.map((line) => {
    const short = shortOf(line.full, taken);
    taken.push(short);
    const place = crew.places.find((one) => one.name.toLowerCase() === line.place.toLowerCase());
    return { line, short, placeId: place?.id ?? otherwise, same: crew.people.find((one) => maybeSame({ full: line.full, short: shortOf(line.full) }, { full: one.full, short: one.short }) || (line.email !== '' && one.email.toLowerCase() === line.email.toLowerCase())) ?? null };
  });
}
