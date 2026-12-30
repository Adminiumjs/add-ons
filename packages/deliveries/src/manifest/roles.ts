/**
 * Who sees what. Three roles, and one short list for the apps.
 *
 * THE DRIVER reads through the round that names them and no other way: the
 * round, its stops, their lines, what they handed over there. When the round
 * closes its driver is emptied, and nothing is left to read. Of a customer the
 * driver sees what the door needs: name, address, phone, note. Never the mail
 * address (only whether there is one), never where an order came from.
 *
 * THE READER is somebody at the shop who is asked "where is my box": the
 * stop's state and window, and no address.
 */
import { en, type Doc } from './build.ts';

const all = (table: string, ...verbs: string[]): string[] => verbs.map((verb) => `table:@${table}:${verb}`);
const pages = (...refs: string[]): string[] => refs.map((ref) => `page:@${ref}:view`);
const ALL = ['read', 'create', 'update', 'delete', 'export', 'import'];

/** What a driver reads of a stop. */
export const DRIVER_READS_OF_A_STOP = [
  'name', 'phone', 'line1', 'line2', 'postcode', 'town', 'country', 'place', 'reference', 'note', 'amount_open', 'currency', 'package_count',
  'window_from', 'window_to', 'changed_at', 'recalled', 'run_id', 'position', 'run_state', 'run_day', 'on_way_said_at', 'on_way_at', 'pin_wrong', 'pin_note',
  'state', 'ended_at', 'outcome', 'is_open', 'on_phone', 'stage', 'has_mail',
] as const;
/** The four things of a stop a driver writes. */
export const DRIVER_WRITES_OF_A_STOP = ['state', 'on_way_said_at', 'pin_wrong', 'pin_note'] as const;
/** What the office writes of a stop: all but where it came from, what its order gave, and what a removal leaves behind. */
export const PLANNER_WRITES_OF_A_STOP = [
  'name', 'phone', 'email', 'language', 'line1', 'line2', 'postcode', 'town', 'country', 'address_key', 'place', 'reference', 'note', 'amount_open', 'currency', 'package_count',
  'wanted_day', 'window_from', 'window_to', 'changed_at', 'recalled', 'needs_look', 'run_id', 'position', 'comes_at', 'released_at', 'loaded_at', 'left_news_at', 'on_way_said_at',
  'pin_wrong', 'pin_note', 'told_delivered', 'state', 'ended_at', 'outcome', 'again_on', 'before', 'asked_at', 'ended_how', 'left_note', 'again_said', 'kept_from', 'kept_to', 'left_run_id', 'rest_settled',
] as const;
export const READER_READS_OF_A_STOP = ['reference', 'town', 'state', 'stage', 'window_from', 'window_to', 'run_day', 'again_on', 'ended_at', 'outcome', 'source_table', 'source_row'] as const;

/** The same rows to read and to change. */
const both = (reach: Doc): Doc => ({ read: reach, update: reach });

export const roles: Doc[] = [
  {
    key: 'planner',
    name: 'Delivery planner',
    names: en('Delivery planner'),
    permissions: [
      ...all('settings', 'read', 'read_pii', 'update'),
      ...all('depots', ...ALL, 'read_pii'),
      ...all('vehicles', ...ALL),
      ...all('vehicle_faults', ...ALL),
      ...all('drivers', ...ALL, 'read_pii'),
      ...all('windows', ...ALL),
      ...all('closed_days', ...ALL),
      ...all('areas', ...ALL),
      ...all('fail_reasons', ...ALL),
      ...all('runs', ...ALL),
      ...all('stops', ...ALL, 'read_pii'),
      ...all('stop_items', ...ALL),
      ...all('handovers', 'read', 'read_pii', 'create', 'export'),
      ...all('tries', 'read', 'read_pii', 'create', 'export'),
      ...all('proofs', 'read', 'read_pii', 'create', 'delete'),
      ...all('late_acts', 'read', 'read_pii', 'update'),
      ...all('removals', 'read', 'create'),
      ...all('addresses', 'read', 'read_pii', 'create', 'update', 'delete'),
      ...all('messages', 'read', 'read_pii', 'delete'),
      ...all('stop_receipts', 'read'),
      ...pages('deliveries-day', 'deliveries-round', 'deliveries-stop', 'deliveries-not-finished', 'deliveries-vans', 'deliveries-setup', 'deliveries-import', 'deliveries-my-round', 'deliveries-where'),
    ],
    limits: { stops: { writable: [...PLANNER_WRITES_OF_A_STOP], creatable: [...PLANNER_WRITES_OF_A_STOP, 'import_key'] } },
  },
  {
    key: 'driver',
    name: 'Driver',
    names: en('Driver'),
    permissions: [
      // The shop's number to call: Adminium holds back any column called "phone" without it. The list below is what is read of it.
      ...all('settings', 'read', 'read_pii'),
      ...all('fail_reasons', 'read'),
      ...all('vehicles', 'read'),
      ...all('vehicle_faults', 'read', 'create'),
      ...all('runs', 'read', 'update'),
      ...all('stops', 'read', 'read_pii', 'update'),
      ...all('stop_items', 'read', 'update'),
      ...all('handovers', 'read', 'read_pii', 'create'),
      ...all('tries', 'read', 'read_pii', 'create'),
      ...all('proofs', 'read', 'read_pii', 'create'),
      ...all('late_acts', 'read', 'create'),
      ...pages('deliveries-my-round'),
    ],
    limits: {
      settings: { readable: ['business_name', 'phone', 'proof_door', 'proof_left', 'amount_shown', 'tell_left', 'tell_next'] },
      fail_reasons: { readable: ['code', 'name', 'names', 'again', 'needs_photo', 'position', 'active'] },
      vehicles: { readable: ['name', 'plate', 'has_bar', 'active'] },
      vehicle_faults: { readable: ['vehicle_id', 'text', 'photo', 'stops_use', 'state', 'raised_name', 'fixed_at', 'fixed_name', 'fixed_note', 'created_at'], creatable: ['vehicle_id', 'text', 'photo', 'stops_use'] },
      runs: {
        rows: both({ reach: 'own', by: 'driver_id', while: { column: 'state', in: ['ready', 'out', 'done'] } }),
        readable: ['day', 'name', 'number', 'vehicle_id', 'driver_id', 'starts_at', 'ends_at', 'state', 'note', 'released_at', 'left_at', 'back_at', 'left_said_at', 'back_said_at', 'stops_all', 'stops_open', 'stops_done', 'stops_failed', 'may_end'],
        writable: ['state', 'left_said_at', 'back_said_at'],
      },
      stops: {
        rows: both({ reach: 'own', via: 'run_id', by: 'driver_id', while: { column: 'on_phone', in: [1] } }),
        readable: [...DRIVER_READS_OF_A_STOP],
        writable: [...DRIVER_WRITES_OF_A_STOP],
      },
      stop_items: {
        rows: both({ reach: 'own' }),
        readable: ['stop_id', 'name', 'quantity', 'unit', 'gone', 'short', 'damaged', 'not_wanted', 'item_note'],
        writable: ['short', 'damaged', 'not_wanted', 'item_note'],
      },
      handovers: {
        rows: { read: { reach: 'own', via: 'run_id', by: 'driver_id' } },
        readable: ['stop_id', 'run_id', 'kind', 'by_customer', 'to_name', 'left_at', 'left_where', 'note', 'no_proof', 'short_paid', 'replaces_id', 'said_at', 'received_at', 'by_name'],
        creatable: ['stop_id', 'kind', 'by_customer', 'to_name', 'left_at', 'left_where', 'note', 'no_proof', 'short_paid', 'replaces_id', 'said_at'],
      },
      tries: {
        rows: { read: { reach: 'own', via: 'run_id', by: 'driver_id' } },
        readable: ['stop_id', 'run_id', 'reason_id', 'note', 'no_proof', 'replaces_id', 'said_at', 'received_at', 'by_name'],
        creatable: ['stop_id', 'reason_id', 'note', 'no_proof', 'replaces_id', 'said_at'],
      },
      proofs: {
        rows: { read: { reach: 'own' } },
        readable: ['handover_id', 'try_id', 'kind', 'file', 'said_at', 'received_at'],
        creatable: ['handover_id', 'try_id', 'kind', 'file', 'said_at'],
      },
      late_acts: {
        rows: { read: { reach: 'own', by: 'by_id' } },
        readable: ['stop_ref', 'run_ref', 'kind', 'said_at', 'why', 'state', 'received_at'],
        creatable: ['stop_ref', 'run_ref', 'kind', 'words', 'how', 'by_customer', 'to_name', 'left_at', 'left_where', 'no_proof', 'short_paid', 'reason_ref', 'why', 'said_at'],
      },
    },
  },
  {
    key: 'reader',
    name: 'Delivery reader',
    names: en('Delivery reader'),
    permissions: [...all('stops', 'read'), ...pages('deliveries-where')],
    limits: { stops: { readable: [...READER_READS_OF_A_STOP] } },
  },
];
