/** The screens. One that is code is a file of its own; a list of a table is Adminium's. */
import { message, words, type Doc } from './words.ts';

/** A screen of code: its page, its file, and its place in the menu (none: it is opened from another screen). */
const screen = (name: string, title: string, icon: string, order: number | null, detail = false): Doc => ({
  ref: `staff-rota-${name}`,
  title: message(`page.${name}`, title),
  titles: words(title),
  icon,
  client: `dist/pages/${name}.js`,
  ...(order === null ? {} : { nav: { group: 'staff-rota', order } }),
  ...(detail ? { detail: true } : {}),
});

export const SCREENS: readonly Doc[] = [
  // On the way to work there may be no signal: whoever opens it reads their own shifts, the notes with them and the clock, until the day after.
  { ...screen('me', 'My shifts', 'smartphone', 5, true), offline: { reads: ['members', 'places', 'weeks', 'people', 'shifts', 'shift_notes', 'shift_answers', 'stints', 'away', 'requests', 'availability', 'member_jobs'], hours: 36, rows: 500 } },
  screen('week', 'Week', 'calendar-days', 10, true),
  screen('requests', 'Requests', 'arrow-left-right', 20),
  screen('clear-up', 'To clear up', 'circle-question-mark', 30),
  screen('hours', 'Hours of the week', 'clock', 40, true),
  screen('pay-file', 'Pay file', 'file-spreadsheet', 50),
  screen('people', 'People', 'users', 60, true),
  screen('tablets', 'Tablets and start codes', 'tablet-smartphone', 70),
  screen('settings', 'Rota settings', 'settings', 80, true),
  screen('old-hours', 'Old hours', 'archive', null),
];

/** Opened from the settings and from the week: in the menu they would stand before the screens, and the first of them would be the first thing anybody sees. */
const list = (name: string, title: string, icon: string, order: number, table: string): Doc => ({
  ref: `staff-rota-${name}`,
  template: 'page-crud',
  title: message(`page.${name}`, title),
  titles: words(title),
  nav: { group: 'manifest:staff-rota', icon, order, offRail: true },
  bindings: { rows: table },
});

export const LISTS: readonly Doc[] = [list('places', 'Places', 'store', 85, 'places'), list('jobs', 'Jobs', 'tag', 86, 'jobs'), list('shift-templates', 'Shift templates', 'copy', 87, 'shift_templates'), list('messages', 'Messages', 'mail', 88, 'messages')];

const GROUP = 'Staff rota';
export const NAV_GROUPS: readonly Doc[] = [{ key: 'staff-rota', label: words(GROUP), order: 42 }];
export const SCREEN_GROUPS: readonly Doc[] = [{ key: 'staff-rota', label: message('nav.group', GROUP), labels: words(GROUP), order: 42 }];
