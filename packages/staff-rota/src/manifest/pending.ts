/**
 * WHAT WAITS FOR A NEWER ADMINIUM, and nowhere else: each word that is not in
 * the oldest one this add-on runs on yet (`FLOOR`), the place it goes to, and
 * what stands there until then. Nothing in this file is in `manifest.json`.
 *
 * When the word is there: move its entry to its place, raise `FLOOR` in
 * `index.ts`, and take it out of `PENDING`.
 */
import { words, type Doc } from './words.ts';

/**
 * How old hours go: Adminium's nightly pass removes what is older than the
 * law asks for, and leaves whoever is on hold. One class, so that every row of
 * a week goes in the same night: `kept_from` is the end of the week on the
 * week, its stays, their versions and what a pay file says of them, and the
 * day itself on a tap and a correction, which wait for the stay they made. A
 * pay file and its bytes are not among them.
 */
export const HOURS_KEPT: Doc = {
  key: 'hours-worked',
  label: words('Hours worked'),
  what: words('Taps, stays at work with every version, corrections, the hours of each week and the lines of pay files. The pay files stay.'),
  tables: ['sheets', 'stints', 'stint_versions', 'export_lines', 'corrections', 'taps'],
  person: { sheets: 'person_id', stints: 'person_id', stint_versions: 'person_id', export_lines: 'person_id', corrections: 'person_id', taps: 'person_id' },
  keep: { n: 2, unit: 'years', from: ['kept_from'] },
  then: 'delete',
  law: 'working-time',
};

export interface Pending {
  /** The word, as the manifest will write it. */
  word: string;
  /** The part of this add-on it goes to. */
  place: string;
  /** What it says, where that is decided. */
  value?: unknown;
  /** What stands there until then. */
  until: string;
}

export const PENDING: readonly Pending[] = [
  { word: "access: 'named' on a table the shared tablet writes", place: 'taps. A door may name no table with `access`, not even the one it only makes rows in', value: 'named', until: 'A role of the business that was given every table reads the taps, and no other table of hours.' },
  { word: 'a moment kept to the instant', place: 'every moment, on SQLite and MySQL; until it is there, a sentence on the settings page (src/pages/setup/settings), shown only where the database is one of these two and the server’s own clock is not UTC', until: 'On a server whose own clock is not UTC, the hour that is there twice in autumn is kept once: a stay in it is an hour short. A server on UTC keeps it.' },
  { word: 'a list with a condition of its own', place: 'the lists Adminium draws (`LISTS` in pages.ts): without what was put away with the sample', value: { sample: { not: 'away' } }, until: 'A place or a job of a sample that was put away still stands on those lists; no screen of the rota shows it.' },
  { word: 'recordClasses', place: 'the manifest, beside `roles`: today only an app may have it, and the nightly pass and the page "Record keeping" read apps alone. With it `REMOVES` in src/shared/keeping.ts goes to true', value: [HOURS_KEPT], until: 'Hours stay for ever. The page "Old hours" says so, and names the days they would go on.' },
  { word: 'a class that waits for a yes', place: 'the class `hours-worked`: its years are `settings.keep_years`, and nothing goes unless `settings.keep_agreed` is the same number', value: { table: 'settings', years: 'keep_years', agreed: 'keep_agreed', since: 'keep_agreed_at' }, until: 'As above. `recordClasses` alone must not be switched on without it: the first night after an update would count, and a week later remove, with nobody asked.' },
  { word: 'the people of an add-on, for the tools that find, export and erase', place: '`people`, and with it `keep: { law: "working-time" }` on the tables of `HOURS_KEPT`: a table may say it today, but nothing looks for an add-on’s people, so it would change nothing', until: 'Hours are not offered for erasing there.' },
  { word: 'an invitation for somebody an add-on lists', place: '`people.user_id`', until: 'The planner picks an account that is there already; it is not in `belongs`, so it gives no rows by itself.' },
  { word: 'people read from another app', place: 'People, "Add people" (src/pages/setup/people): a third way beside typing and a list, "Take over from another app"', until: 'An add-on reads no table of an app it is not attached to. The planner types the people in or brings a list.' },
  { word: 'text messages of an add-on', place: 'src/messages and `settings.texts_on`', until: 'News of the rota goes by e-mail and in Adminium.' },
];
