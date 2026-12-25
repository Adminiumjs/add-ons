/** The page behind the link in a customer's message: how far the delivery is, and nothing that says whose it is. */
import { en, type Doc } from '../manifest/build.ts';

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
      { column: 'reference', label: en('Number') },
      { column: 'run_day', label: en('Day') },
      { column: 'window_from', to: 'window_to', label: en('Between') },
      { column: 'again_on', label: en('Comes again on') },
    ],
    language: 'language',
    until: { after: 'closes_at', days: 14 },
  },
];
