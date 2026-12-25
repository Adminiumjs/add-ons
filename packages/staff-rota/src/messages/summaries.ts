/**
 * TWO MAILS THAT ARE LISTS, and what is looked up for the first. Each is read
 * as the person it goes to: what they may not open is not in it, and somebody
 * with nothing to do gets none. Adminium sends them to the address of the
 * account, in its language; whoever does not want them says so in their own
 * account.
 *
 * TO CLEAR UP names what the page of that name asks. A list looks at one row
 * at a time, so what the page finds by laying rows side by side (hours that
 * came late or without a shift, a rest that was too short, a long day) is
 * named with its week, on the first morning after it: nobody can approve
 * those hours before it is answered, and until the week is over nobody could
 * anyway.
 */
import { words, type Doc } from '../manifest/words.ts';
import { ASKED_BACK, BACK } from '../shared/keeping.ts';
import { templateOf } from './outbox.ts';

const is = (field: string, right: string | number): Doc => ({ left: { field }, op: 'is', right });
const everything = { reach: 'readable', limit: 20 } as const;
/** Whom the sample invented and somebody has put away, nobody has to look after. */
const REAL: Doc = { left: { field: 'sample' }, op: 'is_not', right: 'away' };
/** Of a day before today, and over: a night ends in the morning. */
const BEFORE_TODAY: Doc = { left: { field: 'day' }, op: 'more_than_ago', right: { amount: 1, unit: 'hours' } };
const ENDED: Doc = { left: { field: 'ends_at' }, op: 'more_than_ago', right: { amount: 1, unit: 'minutes' } };
const LATELY: Doc = { left: { field: 'ends_at' }, op: 'within_last', right: { amount: ASKED_BACK, unit: 'days' } };
const NOT_LONG_AGO: Doc = { left: { field: 'to_day' }, op: 'within_last', right: { amount: BACK, unit: 'days' } };
const OVER: Doc = { left: { field: 'to_day' }, op: 'more_than_ago', right: { amount: 1, unit: 'hours' } };

const rule = (key: string, name: string, trigger: Doc, actions: readonly Doc[], only?: Doc): Doc => ({
  key,
  name: words(name),
  enabled: true,
  trigger,
  graph: {
    version: 1,
    nodes: [
      { id: 't', kind: 'trigger', title: words(name) },
      ...(only === undefined ? [] : [{ id: 'only', kind: 'condition', title: words(name), condition: only }]),
      ...actions.map((action, i) => ({ id: i === 0 ? 'send' : `then${String(i)}`, kind: 'action', title: words(name), action })),
    ],
  },
});

export const summaries: readonly Doc[] = [
  // Before the list is read: whose shift is over, and nobody clocked it. Each is written down once, for leads only.
  rule('nobody-clocked', 'Shifts nobody clocked', { kind: 'schedule', schedule: { kind: 'daily', time: '07:35' }, forEach: { table: 'shifts', where: [is('unclocked', 1), BEFORE_TODAY, ENDED, LATELY], once: true } }, [
    { kind: 'record.create', table: 'missed', values: { shift_id: '{{record.id}}' } },
  ]),
  // Then each of them once more: an answer may have come, or a press that was late.
  rule(
    'still-asked',
    'Shifts nobody clocked: still asked',
    { kind: 'schedule', schedule: { kind: 'daily', time: '07:45' }, forEach: { table: 'missed', where: [{ left: { field: 'day' }, op: 'within_last', right: { amount: ASKED_BACK, unit: 'days' } }], once: false } },
    [{ kind: 'record.update', values: { asked_on: { now: true } } }],
    { left: { count: { table: 'shifts', matchColumn: 'id', equalsField: 'shift_id', where: is('unclocked', 1) } }, op: 'is', right: 1 },
  ),
  rule('to-clear-up', 'To clear up in the rota', { kind: 'schedule', schedule: { kind: 'daily', time: '08:00' } }, [{
    kind: 'digest',
    templateKey: templateOf('clear-up'),
    to: { roles: ['lead', 'planner'] },
    sections: [
      { key: 'missing', table: 'stints', ...everything, where: [is('state', 'asks'), REAL], orderBy: { column: 'day' } },
      { key: 'look', table: 'stints', ...everything, where: [is('look', 1), REAL], orderBy: { column: 'day' } },
      { key: 'unclocked', table: 'missed', ...everything, where: [{ left: { field: 'asked_on' }, op: 'within_last', right: { amount: 1, unit: 'hours' } }], orderBy: { column: 'day' } },
      { key: 'corrections', table: 'corrections', ...everything, where: [is('state', 'asked'), REAL], orderBy: { column: 'day' } },
      { key: 'requests', table: 'requests', ...everything, where: [is('waits', 1)], orderBy: { column: 'begins_at' } },
      // One line, for the oldest: a place has as many of them as people.
      { key: 'weeks', table: 'sheets', reach: 'readable', limit: 1, where: [{ left: { field: 'state' }, op: 'is_not', right: 'approved' }, { left: { field: 'minutes' }, op: 'gt', right: 0 }, OVER, NOT_LONG_AGO, REAL], orderBy: { column: 'from_day' } },
    ],
  }]),
  // As soon as the file is there. It holds hours: the mail says only from when to when.
  rule('pay-file', 'A pay file is ready', { kind: 'record', event: 'updated', table: 'exports', changedColumn: 'file', when: [{ left: { field: 'file' }, op: 'not_empty' }] }, [{
    kind: 'digest',
    templateKey: templateOf('pay-file'),
    to: { roles: ['payroll'] },
    sections: [{ key: 'files', table: 'exports', reach: 'readable', limit: 1, where: [{ left: { field: 'file' }, op: 'not_empty' }], within: { column: 'created_at', lastDays: 1 }, orderBy: { column: 'id', dir: 'desc' } }],
  }]),
];
