/**
 * WHAT GOES BY ITSELF BEFORE THE STOP DOES. A stop is kept for a good year, for
 * the office to look things up. An app that empties its own order's address
 * after some weeks says so of its stop, and then the stop's name, address and
 * number go as early: so many days after it ended as the shop has set.
 *
 * It writes the row the office writes by hand for "remove a person's details",
 * and that row's rule does the rest. What was delivered, when and by whom stays.
 */
import { en, type Doc } from './build.ts';

const NAME = 'Removes name and address of a finished delivery whose app asks for it';
const is = (field: string, right: string): Doc => ({ left: { field }, op: 'is', right });

export const automations: readonly Doc[] = [
  {
    key: 'details-go',
    name: en(NAME),
    enabled: true,
    trigger: {
      kind: 'schedule',
      schedule: { kind: 'daily', time: '03:40' },
      forEach: {
        table: 'stops',
        where: [is('details_early', 'true'), is('emptied', 'false'), { left: { field: 'closes_at' }, op: 'more_than_ago', right: { amount: 30, unit: 'days', setting: { table: 'settings', column: 'details_days' } } }],
        once: true,
      },
    },
    graph: {
      version: 1,
      nodes: [
        { id: 't', kind: 'trigger', title: en(NAME) },
        { id: 'go', kind: 'action', title: en(NAME), action: { kind: 'record.create', table: 'removals', values: { stop_id: '{{record.id}}' } } },
      ],
    },
  },
];
