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
  payrollNo: string;
  under18Until: string | null;
}
type Part = 'full' | 'first' | 'last' | 'short' | 'place' | 'jobs' | 'agreed' | 'email' | 'phone' | 'staffNo' | 'payrollNo' | 'under18Until';

/** What people call a column, and what a spreadsheet of theirs may say. Our own names for it stand in `OURS`. */
const CALLED: Readonly<Record<Part, RegExp>> = {
  first: /^(first ?name|given ?name|vorname|prénom|prenom|nombre de pila|fornavn|jméno|الاسم الأول)$/i,
  last: /^(last ?name|surname|family ?name|nachname|familienname|nom de famille|apellidos?|efternavn|příjmení|اسم العائلة)$/i,
  full: /^(full ?name|name|names|nom|nombre|navn|celé jméno|mitarbeiter(in|name)?|employee|person|staff|الاسم|name des mitarbeiters|姓名|名字|员工|員工)$/i,
  short: /^(nick ?name|spitzname|surnom|kaldenavn|přezdívka|اللقب|昵称|暱稱)$/i,
  place: /^(place|site|location|branch|filiale|standort|ort|betrieb|lieu|lugar|sted|afdeling|místo|pobočka|المكان|الفرع|门店|門市|分店)$/i,
  jobs: /^(jobs?|role|position|tätigkeit(en)?|aufgaben?|stelle|poste|puesto|stilling|práce|الوظيفة|职位|職位|職務)$/i,
  agreed: /^((agreed |contract |weekly )?hours( a week| per week)?|(wochen)?stunden( ?\/? ?woche| \w{2,3} woche)?|heures|horas|timer|hodiny|الساعات|工时|工時|每周工时|每週工時)$/i,
  email: /^(e-?mail( address)?|mail|correo|courriel|البريد|邮件|电子邮件|郵件|信箱)$/i,
  phone: /^(phone|mobile|telefon(nummer)?|handy|tel\.?|téléphone|teléfono|mobil|الهاتف|الجوال|手机|手機|手机号|手機號碼)$/i,
  staffNo: /^(staff (no|number)\.?|(personal|mitarbeiter)(nr\.?|nummer)|number|nr\.?|no\.?)$/i,
  payrollNo: /^(payroll (no|nr)\.?|personnel (no|number)\.?|lohn(nr\.?|konto)|matricule de paie|薪号)$/i,
  under18Until: /^(under 18( until)?|unter 18( bis)?|18 on|18 am)$/i,
};

/** Our own names for these columns, in every language we ship: a list saved out of Adminium, or typed after our own page, is read by them. */
const OURS: Readonly<Record<Exclude<Part, 'first' | 'last'>, string>> = {
  full: 'Full name|Name|Names|Voller Name|Namen|Nom complet|Nom|Noms|Fulde navn|Navn|Navne|Celé jméno|Jméno|Jména|Název|الاسم الكامل|الاسم|الأسماء|全名|姓名|名称|名稱',
  short: 'Short name|Kurzer Name|Nom court|Kort navn|Krátké jméno|الاسم المختصر|简称|簡稱',
  place: 'Place|Places|Name of the place|Standort|Standorte|Name des Standorts|Lieu|Lieux|Nom du lieu|Arbejdssted|Arbejdssteder|Arbejdsstedets navn|Pracoviště|Název pracoviště|الموقع|المواقع|اسم الموقع|地点|地点名称|地點|地點名稱',
  jobs: 'Job|Jobs|Name of the job|Trained for|Bereich|Bereiche|Name des Bereichs|Eingearbeitet für|Poste|Postes|Nom du poste|Formation pour|Funktion|Funktioner|Funktionens navn|Oplært i|Pozice|Název pozice|Zaškolení|المهمة|المهام|اسم المهمة|التدريب على المهام|岗位|岗位名称|受过培训的岗位|崗位|崗位名稱|受過訓練的崗位',
  agreed: 'Agreed hours|Agreed hours a week|Vereinbarte Stunden|Vereinbarte Wochenstunden|Heures convenues|Heures convenues par semaine|Aftalte timer|Aftalte timer om ugen|Sjednané hodiny|Sjednané hodiny týdně|الساعات المتفق عليها|الساعات المتفق عليها أسبوعيًا|约定工时|每周约定工时|約定工時|每週約定工時',
  email: 'E-mail|Email|البريد الإلكتروني|邮箱|電子郵件',
  phone: 'Phone|Telefon|Téléphone|الهاتف|电话|電話',
  staffNo: 'Staff number|Staff numbers|Personalnummer|Personalnummern|Matricule|Matricules|Medarbejdernummer|Medarbejdernumre|Osobní číslo|Osobní čísla|رقم الموظف|أرقام الموظفين|工号|員工編號',
  payrollNo: 'Payroll number|Lohnnummer|Numéro de paie|Lønnummer|Mzdové číslo|الرقم في الرواتب|薪资编号|薪資編號',
  under18Until: 'Under 18 until|Under 18|Unter 18 bis|Unter 18|Moins de 18 ans jusqu’au|Moins de 18 ans|Under 18 indtil|18 let dosáhne|Mladší 18 let|دون 18 سنة حتى|دون 18 سنة|未满 18 岁，直到|未满 18 岁|未滿 18 歲，直到|未滿 18 歲',
};
const bare = (text: string): string => text.normalize('NFC').replace(/[\s\u00a0]+/g, ' ').replaceAll('’', "'").trim().toLowerCase();
const NAMED = new Map((Object.entries(OURS) as [Part, string][]).flatMap(([part, names]) => names.split('|').map((name) => [bare(name), part] as const)));
/** What a column holds, by its first cell. */
export const partNamed = (cell: string): Part | undefined => NAMED.get(bare(cell)) ?? (Object.keys(CALLED) as Part[]).find((part) => CALLED[part].test(cell));

/** The commas and semicolons of every language we ship. */
export const COMMAS = /[,;،؛，、；\n]/;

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
const separatorOf = (lines: readonly string[]): string => ['\t', ';', ',', '；', '，', '؛', '،'].map((by) => ({ by, count: lines.reduce((sum, line) => sum + (cells(line, by).length - 1), 0) })).sort((a, b) => b.count - a.count).find((one) => one.count > 0)?.by ?? '\t';

/** Digits as our own numbers have them: ٤٠ is 40. */
const latin = (text: string): string => text.replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660));

const isMail = (cell: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cell);
const isPhone = (cell: string): boolean => /^[+0(][\d\s()/.-]{5,}$/.test(cell);

export const MOST_LINES = 500;

/** The people in a list; what is no name is left out and counted. */
export function readList(typed: string, crew: Pick<Crew, 'places' | 'jobs'>): { lines: readonly Line[]; left: number } {
  const all = latin(typed).replace(/^\uFEFF/, '').split(/\r\n|\r|\n/).filter((line) => line.replace(/[\s;,،؛，、；]/g, '') !== '');
  if (all.length === 0) return { lines: [], left: 0 };
  const by = separatorOf(all);
  const table = all.map((line) => cells(line, by));
  const wide = Math.max(...table.map((row) => row.length));
  const heads = table[0]!.map((cell) => partNamed(cell));
  const headed = heads.some((part) => part !== undefined);
  const body = headed ? table.slice(1) : table;
  const parts: (Part | undefined)[] = headed ? heads : [];
  if (!headed) {
    const has = (test: (cell: string) => boolean, column: number): boolean => {
      const filled = body.map((row) => row[column] ?? '').filter((cell) => cell !== '');
      return filled.length > 0 && filled.filter(test).length * 2 > filled.length;
    };
    const known = (names: readonly { name: string }[]) => (cell: string) => cell.split(/[/,+|،，、]/).some((one) => names.some(({ name }) => name.toLowerCase() === one.trim().toLowerCase()));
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
    const [first, last] = [cell('first'), cell('last')];
    // "Name" beside "First name" is the last one, and beside "Last name" the first.
    const named = [first, one, last].filter((part) => part !== '').join(' ');
    const said = split ? (/[,،，]/.test(by) ? `${two} ${one}` : `${one} ${two}`) : parts.includes('first') && parts.includes('last') && one !== '' ? one : named !== '' ? named : cell('short');
    // "Weber, Paul" is how a list by last name has it.
    const turned = /^([^,،，]+)[,،，]\s*([^,،，]+)$/.exec(said);
    const full = (turned === null ? said : `${turned[2]!} ${turned[1]!}`).replace(/\s+/g, ' ').trim();
    if (!/\p{L}/u.test(full)) return [];
    const agreed = hoursOf(cell('agreed'));
    const number = /^\d{1,6}$/.test(cell('staffNo')) ? Number(cell('staffNo')) : null;
    return [{ full: full.slice(0, 120), place: cell('place'), jobs: cell('jobs').split(/[/+|,;،؛，、；]/).map((one) => one.trim()).filter((one) => one !== ''), agreed: typeof agreed === 'number' && agreed <= 168 * 60 ? agreed : null, email: isMail(cell('email')) ? cell('email') : '', phone: cell('phone').slice(0, 40), staffNo: number === 0 ? null : number, payrollNo: cell('payrollNo').slice(0, 40), under18Until: dayTyped(cell('under18Until')) }];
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
