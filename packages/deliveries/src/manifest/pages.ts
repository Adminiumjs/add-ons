/**
 * The screens. Each is code of its own under `src/pages/`; what is not built
 * yet is a stub that says so, so that its address, its place in the rail and
 * who may open it are settled before its words are.
 */
import { en, type Doc } from './build.ts';

export interface Screen {
  ref: string;
  /** The folder and file under `src/pages/`, and so the built file's name. */
  file: string;
  title: string;
  icon: string;
  order: number;
  /** Opened by the address of one record: `/…/<id>`. */
  detail?: true;
  /** Opened from another screen, not from the rail. */
  hidden?: true;
}

export const SCREENS: readonly Screen[] = [
  { ref: 'deliveries-day', file: 'office/day', title: 'Day board', icon: 'columns-2', order: 10 },
  { ref: 'deliveries-round', file: 'office/round', title: 'Round', icon: 'route', order: 11, detail: true, hidden: true },
  { ref: 'deliveries-stop', file: 'office/stop', title: 'Stop', icon: 'map-pin', order: 12, detail: true, hidden: true },
  { ref: 'deliveries-not-finished', file: 'office/not-finished', title: 'Not finished', icon: 'clipboard-list', order: 20 },
  { ref: 'deliveries-vans', file: 'vans/vans', title: 'Vans', icon: 'truck', order: 30, detail: true },
  { ref: 'deliveries-my-round', file: 'driver/my-round', title: 'My round', icon: 'navigation', order: 40, detail: true },
  { ref: 'deliveries-where', file: 'office/where', title: 'Where is it', icon: 'search', order: 50 },
  { ref: 'deliveries-setup', file: 'setup/setup', title: 'Set-up', icon: 'sliders-horizontal', order: 60 },
  { ref: 'deliveries-import', file: 'setup/import', title: 'Bring a list', icon: 'upload', order: 61, hidden: true },
];

/** `office/not-finished` is built to `dist/pages/not-finished.js`. */
export const builtName = (screen: Screen): string => screen.file.split('/')[1]!;

const key = (words: string): string => words.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());

export const navGroups: Doc[] = [{ key: 'deliveries', label: { key: 'addon.deliveries.nav.deliveries', fallback: 'Deliveries' }, labels: en('Deliveries'), order: 45 }];

export const pages: Doc[] = SCREENS.map((screen) => ({
  ref: screen.ref,
  title: { key: `addon.deliveries.page.${key(screen.ref.replace('deliveries-', ''))}`, fallback: screen.title },
  titles: en(screen.title),
  icon: screen.icon,
  client: `dist/pages/${builtName(screen)}.js`,
  ...(screen.hidden === true ? {} : { nav: { group: 'deliveries', order: screen.order } }),
  ...(screen.detail === true ? { detail: true } : {}),
}));

/** The van on the order it came from, for whoever may read stops there. */
export const recordTabs: Doc[] = [
  {
    id: 'van',
    label: { key: 'addon.deliveries.tab.van', fallback: 'Delivery' },
    labels: en('Delivery'),
    table: 'stops',
    match: { table: 'source_table', row: 'source_row' },
    on: 'linked',
    columns: ['reference', 'state', 'run_day', 'window_from', 'window_to', 'ended_at', 'outcome', 'again_on'],
    empty: { key: 'addon.deliveries.tab.vanEmpty', fallback: 'Nothing of this goes out with your own van.' },
    empties: en('Nothing of this goes out with your own van.'),
  },
];
