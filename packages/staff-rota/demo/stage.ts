/** THE BAKERY ON STAGE: the sample in a small Adminium in memory, and the four people a visitor can be. */
import { buildSample } from '../sample/bundle.ts';
import { resolveSample, type Rows } from '../sample/resolve.ts';
import { SCREENS } from '../src/manifest/pages.ts';
import { ROLES } from '../src/manifest/roles.ts';
import { CLEAR_UP, ME, PAY_FILE, WEEK } from '../src/pages/shared/paths.ts';
import { addDays, dayAt, weekOf } from '../src/shared/time.ts';
import { Door } from './door.ts';
import { Kernel, type Row, type Who } from './kernel.ts';

export type Part = 'planner' | 'lead' | 'staff' | 'payroll';
export interface Visitor extends Who {
  name: string;
  pages: readonly string[];
}
const refOf = (path: string): string => path.split('/')[3] ?? '';
/** Whether one of these roles opens a page, as the manifest gives it to them. */
export const opens = (roles: readonly string[], path: string): boolean => ROLES.some((role) => roles.includes(String(role['key'])) && (role['permissions'] as string[]).includes(`page:@${path.startsWith('/p/') ? path.slice(3) : refOf(path)}:view`));
/** The menu somebody with these roles has: what is on the rail, in its order. */
const menuOf = (roles: readonly string[]): string[] =>
  SCREENS.filter((one) => one['nav'] !== undefined)
    .map((one) => `/add-ons/staff-rota/${String(one['ref'])}`)
    .filter((path) => opens(roles, path));
const visitor = (id: string, name: string, ...roles: string[]): Visitor => ({ id, name, roles, pages: menuOf(roles) });
export const VISITORS: Readonly<Record<Part, Visitor>> = {
  planner: visitor('u-selin', 'Selin', 'planner'),
  // She works there herself, as most leads do.
  lead: visitor('u-lena', 'Lena', 'staff', 'lead'),
  staff: visitor('u-jon', 'Jon', 'staff'),
  payroll: visitor('u-pat', 'Pat', 'payroll'),
};
export const PARTS = Object.keys(VISITORS) as readonly Part[];

export const STEPS = ['copy', 'publish', 'back', 'clear', 'file'] as const;
export type Step = (typeof STEPS)[number];
/** Whose step it is, and where it is done: of the week, how many weeks ahead. */
export const WHERE: Readonly<Record<Step, { part: Part; path: string; ahead?: number }>> = {
  copy: { part: 'planner', path: WEEK, ahead: 2 },
  publish: { part: 'planner', path: WEEK, ahead: 1 },
  back: { part: 'staff', path: ME },
  clear: { part: 'lead', path: CLEAR_UP },
  file: { part: 'payroll', path: PAY_FILE },
};

const accountOf = (short: string): string => `u-${short.split(' ')[0]!.toLowerCase()}`;

export class Stage {
  kernel!: Kernel;
  door!: Door;
  /** The files that were made here, by their reference: handed to the visitor's own computer when asked for, and to nobody else. */
  files = new Map<string, Blob>();
  turn = 0;
  private readonly zone: string;
  private readonly now: () => number;
  private readonly heard = new Set<() => void>();

  constructor(now: () => number, zone: string, locale: string) {
    this.now = now;
    this.zone = zone;
    this.begin(locale);
  }
  begin(locale: string): void {
    const rows: Rows = resolveSample(buildSample(), { now: this.now(), zone: this.zone, locale });
    // Here they are the people of the shop: nothing is to be put away.
    for (const table of Object.values(rows)) for (const row of table) delete row['sample'];
    // Whoever has an address signs in here as well. The others are the reason for a shared tablet.
    const written = new Set(rows['person_contact']!.filter((one) => one['email'] !== undefined).map((one) => one['person_id']));
    for (const row of rows['people']!) if (written.has(row['id']!)) row['user_id'] = accountOf(String(row['short_name']));
    // The clock of whoever is there says what their stay says: somebody is on a break as it opens.
    for (const stay of rows['stints']!.filter((one) => one['state'] === 'running')) {
      const member = rows['members']!.find((one) => one['id'] === stay['member_id'])!;
      const pause = stay['break_since'] ?? null;
      Object.assign(member, { clock_state: pause === null ? 'in' : 'break', since: pause ?? stay['in_at'], ask_at: stay['ask_at'] ?? null });
    }
    this.kernel = new Kernel(rows, this.now, this.zone);
    this.kernel.tick();
    // What a tap says it came from.
    this.door = new Door(this.kernel, this.now, String(rows['taps']!.find((one) => one['via'] === 'tablet')?.['device'] ?? 'Tablet'));
    this.files = new Map();
    this.changed();
  }
  changed(): void {
    this.turn += 1;
    for (const one of this.heard) one();
  }
  listen = (one: () => void): (() => void) => {
    this.heard.add(one);
    return () => this.heard.delete(one);
  };
  /** What somebody does: whole or not at all, and every page hears of it. */
  act<T>(does: () => T): T {
    const out = this.kernel.save(does);
    this.changed();
    return out;
  }
  tick(): void {
    if (this.kernel.tick()) this.changed();
  }
  /** The first day of a week, so many weeks from this one. */
  week(ahead: number): string {
    return addDays(weekOf(dayAt(this.zone, this.now())!), ahead * 7);
  }
  /** Whether the hours that are approved begin in this month: then that is the one to choose. */
  thisMonth(): boolean {
    const month = dayAt(this.zone, this.now())!.slice(0, 7);
    const days = this.rows('stints').filter((one) => one['sheet_state'] === 'approved').map((one) => String(one['day']));
    return days.some((day) => day.startsWith(month)) && !days.some((day) => day.slice(0, 7) < month && day >= addDays(`${month}-01`, -14));
  }
  /** Who has an account here: the visitors, and the staff who sign in. */
  accounts(): readonly { id: string; name: string }[] {
    const staff = this.rows('people').filter((one) => typeof one['user_id'] === 'string').map((one) => ({ id: String(one['user_id']), name: String(one['short_name']) }));
    return [...staff, ...PARTS.map((part) => VISITORS[part]).filter((one) => !staff.some((each) => each.id === one.id)).map(({ id, name }) => ({ id, name }))];
  }
  private rows(ref: string): Row[] {
    return this.kernel.tables[ref]!;
  }
  /** What of the five things is done: read from the rows, whichever way it was done. */
  done(): ReadonlySet<Step> {
    const weeks = this.rows('weeks');
    const jon = this.rows('people').find((one) => one['user_id'] === 'u-jon');
    const out = new Set<Step>();
    if (weeks.some((one) => String(one['week_of']) >= this.week(2) && this.rows('shifts').some((shift) => shift['week_id'] === one['id']))) out.add('copy');
    if (weeks.filter((one) => one['week_of'] === this.week(1)).every((one) => one['state'] === 'published')) out.add('publish');
    if (this.rows('members').some((one) => one['person_id'] === jon?.['id'] && one['clock_state'] !== 'break')) out.add('back');
    if (this.rows('stints').filter((one) => one['state'] === 'asks').length < 2) out.add('clear');
    if (this.rows('exports').some((one) => one['file'] !== null)) out.add('file');
    return out;
  }
}
