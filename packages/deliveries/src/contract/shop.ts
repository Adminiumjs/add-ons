/**
 * The app of the contract: a shop that posts as real shops do. An order goes
 * to packed or shipped and has a stop; its address may be corrected while it
 * is packed or on the road; its lines are frozen while the stop stands. A line
 * asks no `only`: a copy that follows its order cannot be read by a rule, and
 * the line of an order without a stop writes nothing and is not frozen. From
 * shipped on the order is locked but for what it hears.
 *
 * WHO ITS CUSTOMERS ARE it says only where asked: `known` names them and their
 * orders, `reached` also that the van's stop carries them.
 */
import { type Bundle, pack } from './pack.ts';

type Doc = Record<string, unknown>;

const pk = { ref: 'id', type: 'int', role: 'pk' };
const nullable = { nullable: true };
const text = (ref: string, maxLength: number, more: Doc = {}): Doc => ({ ref, type: 'text', maxLength, ...nullable, ...more });
const at = { to: ['packed', 'shipped'] };
const back = { to: ['paid', 'cancelled'], from: ['packed'] };
const heard = ['delivery_state', 'delivery_stage', 'delivered_at', 'delivery_note', 'window_from', 'window_to', 'delivery_day', 'again_on'];

type People = 'known' | 'reached';
/** What an erasure takes off an order. */
const COPIES = [['ship_name', 'name'], ['email', 'email'], ['address_line1', 'details'], ['phone', 'details'], ['note', 'details']];
const people = (how: People): Doc[] => [
  { table: 'customers', kind: 'people', email: 'email', name: 'name', copies: [...COPIES.map(([column, holds]) => ({ table: 'orders', column, holds, via: 'customer_id' })), ...(how === 'reached' ? [{ posting: 'van' }] : [])] },
];

export function shopBundle(version = '1.0.0', who?: People): Bundle {
  const manifest = {
    kind: 'app',
    manifestVersion: 1,
    key: 'counter',
    name: 'Counter',
    version,
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.counter.desc', fallback: 'A shop that sends orders out with its own van.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: who === 'reached' ? '0.4.17' : '0.4.15', engines: ['postgres', 'mysql', 'sqlite'] },
    pages: [{ ref: 'counter-orders', template: 'page-crud', title: { key: 'mft.counter.orders', fallback: 'Orders' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'orders' } }],
    frontends: [{ side: 'staff', kind: 'spa' }],
    addOns: {
      suggests: [{ key: 'deliveries', range: '>=1.0.0', reason: { 'en-US': 'Your own van.' } }],
      features: [{ id: 'own-van', label: { 'en-US': 'Own van' }, requires: ['deliveries'] }],
    },
    roles: [{ key: 'packer', name: 'Packer', permissions: ['table:@orders:read', 'table:@orders:read_pii', 'table:@orders:update', 'table:@order_lines:read'] }],
    ...(who === undefined ? {} : { people: people(who) }),
    requiredSchema: {
      prefixed: true,
      tables: [
        ...(who === undefined ? [] : [{ ref: 'customers', keyField: 'name', columns: [pk, text('name', 300, { rules: { personal: true } }), text('email', 254, { rules: { personal: true, normalize: 'email' } })] }]),
        {
          ref: 'orders',
          postings: [
            { id: 'van', needs: 'own-van', into: { addOn: 'deliveries', ledger: 'stops', action: 'stop' }, only: { column: 'by_van', eq: true }, post: { on: at }, reverse: { on: back }, map: { reference: 'number', language: 'language', currency: { value: 'EUR' } }, receipt: 'van_receipt', hears: { delivery_state: 'state', delivery_stage: 'stage', delivered_at: 'ended_at', delivery_note: 'outcome', window_from: 'window_from', window_to: 'window_to', delivery_day: 'run_day', again_on: 'again_on' } },
            { id: 'van-address', needs: 'own-van', into: { addOn: 'deliveries', ledger: 'stops', action: 'address' }, only: { column: 'by_van', eq: true }, post: { on: at }, reverse: { on: back }, onChange: 'repost', map: { name: 'ship_name', line1: 'address_line1', postcode: 'zip', town: 'city', country: 'ship_country', phone: 'phone', email: 'email', note: 'note', amount_open: 'open' } },
            // Fires on its own column, in the save that packs the order: one that does not ask never reaches it, and neither does an older Deliveries.
            { id: 'van-next', needs: 'own-van', into: { addOn: 'deliveries', ledger: 'yard', action: 'next' }, post: { on: { column: 'next_round', in: [true] } }, reverse: { on: back }, map: { day: 'ship_on', by: 'promised_at', minutes: 'way_minutes', forget: { value: true } } },
          ],
          states: { column: 'status', initial: 'paid', moves: { paid: ['packed', 'cancelled'], packed: ['paid', 'shipped', 'cancelled'], shipped: ['done'] }, lock: { when: ['shipped', 'done'], except: ['address_line1', ...heard] } },
          columns: [
            pk,
            ...(who === undefined ? [] : [{ ref: 'customer_id', type: 'fk', references: 'customers', ...nullable }]),
            { ref: 'status', type: 'enum', enum: ['paid', 'packed', 'shipped', 'done', 'cancelled'], default: 'paid' },
            text('number', 40),
            { ref: 'by_van', type: 'bool', default: true },
            { ref: 'next_round', type: 'bool', default: false },
            { ref: 'ship_on', type: 'date', ...nullable },
            { ref: 'promised_at', type: 'timestamptz', ...nullable },
            { ref: 'way_minutes', type: 'int', ...nullable },
            text('ship_name', 300, { rules: { personal: true } }),
            text('address_line1', 300, { rules: { personal: true } }),
            text('zip', 20),
            text('city', 120),
            text('ship_country', 40),
            text('phone', 60, { rules: { personal: true } }),
            text('email', 254, { rules: { personal: true } }),
            text('language', 12),
            text('note', 900),
            { ref: 'open', type: 'decimal', scale: 2, ...nullable },
            { ref: 'van_receipt', type: 'int', nullable: true },
            { ref: 'delivery_state', type: 'enum', enum: ['waiting', 'planned', 'on_way', 'in_doubt', 'delivered', 'failed', 'withdrawn', 'cancelled'], ...nullable },
            { ref: 'delivery_stage', type: 'int', ...nullable },
            { ref: 'delivered_at', type: 'timestamptz', ...nullable },
            text('delivery_note', 120),
            { ref: 'window_from', type: 'timestamptz', ...nullable },
            { ref: 'window_to', type: 'timestamptz', ...nullable },
            { ref: 'delivery_day', type: 'date', ...nullable },
            { ref: 'again_on', type: 'date', ...nullable },
          ],
        },
        {
          ref: 'order_lines',
          postings: [{ id: 'van-line', needs: 'own-van', via: 'order_id', into: { addOn: 'deliveries', ledger: 'stops', action: 'line' }, post: { on: at }, reverse: { on: back }, map: { name: 'label', quantity: 'qty' } }],
          columns: [pk, { ref: 'order_id', type: 'fk', references: 'orders' }, text('label', 300), { ref: 'qty', type: 'int', default: 1 }],
        },
      ],
    },
  };
  return pack('counter', version, {
    'package.json': JSON.stringify({ name: '@adminiumjs/app-counter', version }),
    'manifest.json': JSON.stringify(manifest),
    'staff/index.html': '<!doctype html><html><body></body></html>',
  });
}
