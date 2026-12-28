/** The mails as Adminium keeps them: the words of `words/`, set in its own blocks. No address of a page in them: an add-on is given none. */
import { words as label, type Doc } from '../manifest/words.ts';
import { CAN_BE_SWITCHED_OFF, KINDS, type Kind } from './kinds.ts';
import { templateOf } from './outbox.ts';
import { IN_EVERY_LANGUAGE, type Mail, type Said } from './words/index.ts';

/** Whether whoever reads this signs in here: the account of the person it goes to. */
const SIGNS_IN = 'person.user_id';

const heading = (text: string): Doc => ({ block: 'email.heading', data: { text } });
const line = (text: string, more: Doc = {}): Doc => ({ block: 'email.text', data: { text, ...more } });
const lookOr = (look: string, otherwise: string): Doc[] => [line(look, { onlyWith: SIGNS_IN }), line(otherwise, { onlyWithout: SIGNS_IN })];

const varsOf = (blocks: unknown): string[] => [...new Set([...JSON.stringify(blocks).matchAll(/\{\{([a-z_.]+)\}\}/g)].map((found) => found[1]!))].filter((name) => !name.startsWith('row.'));

function template(name: string, called: string, pick: (words: Said) => Mail, body: (words: Said) => readonly Doc[], more: Doc = {}): Doc {
  const locales = Object.fromEntries(
    Object.entries(IN_EVERY_LANGUAGE).map(([tag, words]) => [tag, { subject: pick(words).subject, blocks: [heading(pick(words).heading), ...body(words)], ...more }]),
  );
  return { key: templateOf(name), name: label(called), vars: varsOf(locales), locales };
}

/** A mail to one person: what it is about, then where to look, and below it the name of the business. A list (`summaries.ts`) is not told that name. */
const toOne = (kind: Kind, pick: (words: Said) => Mail, then: (words: Said) => readonly Doc[], more: (words: Said) => readonly Doc[] = () => []): Doc =>
  template(kind, KINDS[kind], pick, (words) => [line(pick(words).text), ...more(words), ...then(words), ...(CAN_BE_SWITCHED_OFF.includes(kind) ? [line(words.enough)] : [])], { footer: '{{appName}}' });

const theirs = (words: Said): Doc[] => lookOr(words.look, words.askLead);
const onPaper = (words: Said): Doc[] => lookOr(words.look, words.paper);

/** The shifts of the week nobody has yet: a day and a job, for whoever works there anyway. */
const stillOpen = (words: Said): Doc[] => [
  { block: 'email.rows', data: { from: { link: 'week', table: 'shifts', via: 'week_id', orderBy: 'day', where: { column: 'state', in: ['open'] }, limit: 20 }, row: { title: `${words.week.open}: {{row.day}}`, meta: '{{row.job_name}}' } } },
];
const section = (key: string, title: string, meta: string): Doc => ({ block: 'email.rows', id: `rows-${key}`, data: { section: key, row: { title, meta } } });

export const templates: readonly Doc[] = [
  toOne('week', (words) => words.week, onPaper, stillOpen),
  toOne('changed', (words) => words.changed, onPaper),
  toOne('changed-soon', (words) => words.changedSoon, theirs),
  toOne('open', (words) => words.open, (words) => [line(words.look)]),
  toOne('swap', (words) => words.swap, theirs),
  toOne('decide', (words) => words.decide, (words) => [line(words.lookRequests)]),
  toOne('yes', (words) => words.yes, theirs),
  toOne('no', (words) => words.no, theirs),
  toOne('missing', (words) => words.missing, theirs),
  toOne('hours', (words) => words.hours, theirs),
  toOne('hours-no', (words) => words.hoursNo, theirs),
  template('clear-up', 'To clear up in the rota', (words) => words.clearUp, (words) => [
    section('missing', words.clearUp.missing, '{{row.day}}'),
    section('look', words.clearUp.look, '{{row.day}}'),
    section('unclocked', words.clearUp.unclocked, '{{row.day}}'),
    section('corrections', words.clearUp.corrections, '{{row.day}}'),
    section('requests', words.clearUp.requests, '{{row.day}}'),
    section('weeks', words.clearUp.weeks, '{{row.from_day}} – {{row.to_day}}'),
    line(words.lookClearUp),
    line(words.lookRequests),
    line(words.clearUp.text),
  ]),
  template('pay-file', 'A pay file is ready', (words) => words.payFile, (words) => [
    { block: 'email.rows', id: 'rows-files', data: { section: 'files', row: { title: words.payFile.file } } },
    line(words.payFile.text),
    line(words.lookPayFile),
  ]),
];
