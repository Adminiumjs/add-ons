/**
 * The page behind the link in a customer's message: how far the delivery is,
 * and nothing that says whose it is. Adminium draws and serves it, in the
 * reader's language, with the business's name and look.
 *
 * Not on it, on purpose: the address (whoever is sent the link would read it),
 * who drives, where the van is, pictures, what is still to be paid, and the
 * driver's own words about where something was left.
 */
import { en, type Doc } from '../manifest/build.ts';

/** So long after it was delivered or called off the link still opens. */
export const LINK_DAYS = 30;

export const statusPages: Doc[] = [
  {
    id: 'stop',
    table: 'stops',
    title: en('Your delivery'),
    steps: {
      column: 'state',
      path: [
        { in: ['waiting'], label: en('Being prepared') },
        { in: ['planned'], label: en('Has a day'), at: 'released_at' },
        { in: ['on_way', 'in_doubt'], label: en('On its way to you'), at: 'on_way_at' },
        { in: ['delivered'], label: en('Delivered'), at: 'ended_at' },
      ],
      stopped: [
        { in: ['failed'], label: en('Not delivered'), at: 'ended_at' },
        { in: ['withdrawn', 'cancelled'], label: en('Will not be delivered') },
      ],
    },
    show: [
      { column: 'news', label: en('How it stands') },
      { column: 'run_day', label: en('Day') },
      { column: 'window_from', to: 'window_to', label: en('Planned for') },
      { column: 'again_on', label: en('Comes again on') },
      { column: 'reference', label: en('Number') },
    ],
    lines: { table: 'stop_items', via: 'stop_id', show: [{ column: 'name', label: en('What is in it') }, { column: 'page_note', label: en('Note') }] },
    language: 'language',
    until: { after: 'closes_at', days: LINK_DAYS },
  },
];
