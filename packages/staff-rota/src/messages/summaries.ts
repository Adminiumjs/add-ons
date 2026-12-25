/**
 * TWO MAILS THAT ARE LISTS, each read as the person it goes to: what they may
 * not open is not in it, and somebody with nothing to do gets none. Adminium
 * sends them to the address of the account, in its language; whoever does not
 * want them says so in their own account.
 */
import { words, type Doc } from '../manifest/words.ts';
import { templateOf } from './outbox.ts';

const is = (field: string, right: string): Doc => ({ left: { field }, op: 'is', right });
const everything = { reach: 'readable', limit: 20 } as const;

const rule = (key: string, name: string, trigger: Doc, action: Doc): Doc => ({
  key,
  name: words(name),
  enabled: true,
  trigger,
  graph: { version: 1, nodes: [{ id: 't', kind: 'trigger', title: words(name) }, { id: 'send', kind: 'action', title: words(name), action }] },
});

export const summaries: readonly Doc[] = [
  rule('to-clear-up', 'To clear up in the rota', { kind: 'schedule', schedule: { kind: 'daily', time: '08:00' } }, {
    kind: 'digest',
    templateKey: templateOf('clear-up'),
    to: { roles: ['lead', 'planner'] },
    sections: [
      { key: 'missing', table: 'stints', ...everything, where: [is('state', 'asks')], orderBy: { column: 'day' } },
      { key: 'corrections', table: 'corrections', ...everything, where: [is('state', 'asked')], orderBy: { column: 'day' } },
      { key: 'requests', table: 'requests', ...everything, where: [is('state', 'asked')], orderBy: { column: 'begins_at' } },
      { key: 'swaps', table: 'requests', ...everything, where: [is('state', 'agreed')], orderBy: { column: 'begins_at' } },
    ],
  }),
  // As soon as the file is there. It holds hours: the mail says only from when to when.
  rule('pay-file', 'A pay file is ready', { kind: 'record', event: 'updated', table: 'exports', changedColumn: 'file', when: [{ left: { field: 'file' }, op: 'not_empty' }] }, {
    kind: 'digest',
    templateKey: templateOf('pay-file'),
    to: { roles: ['payroll'] },
    sections: [{ key: 'files', table: 'exports', reach: 'readable', limit: 1, where: [{ left: { field: 'file' }, op: 'not_empty' }], within: { column: 'created_at', lastDays: 1 }, orderBy: { column: 'id', dir: 'desc' } }],
  }),
];
