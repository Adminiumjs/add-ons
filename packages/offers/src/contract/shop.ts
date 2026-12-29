/** The app of the contract: a counter that rings up orders, takes Offers' codes and says when somebody earns points. Its words are its own; Offers knows none of them. */
import { pack, type Bundle } from './pack.ts';

type Doc = Record<string, unknown>;

const pk = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength: number, more: Doc = {}): Doc => ({ ref, type: 'text', maxLength, ...more });
const money = (ref: string, more: Doc = {}): Doc => ({ ref, type: 'money', scale: 'currency', ...more });
const fk = (ref: string, references: string, more: Doc = {}): Doc => ({ ref, type: 'fk', references, ...more });
const link = (ref: string, table: string, rules: Doc = {}): Doc => ({ ref, type: 'int', nullable: true, rules: { addOnLink: { addOn: 'offers', table }, ...rules } });
const nullable = { nullable: true };

/** `points: false` is the shop as it was before Offers had points. `change` makes one table of it another shop's, or adds some; `customers` gives it a page its customers sign in to by mail. */
export function shopBundle(points: boolean, version = '1.0.0', change?: (table: (ref: string) => any, tables: Doc[]) => void, customers = false): Bundle {
  const manifest = {
    kind: 'app',
    manifestVersion: 1,
    key: 'counter',
    name: 'Counter',
    version,
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.counter.desc', fallback: 'A counter that takes offers and gives points.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: '0.4.0', engines: ['postgres', 'mysql', 'sqlite'] },
    pages: [{ ref: 'counter-orders', template: 'page-crud', title: { key: 'mft.counter.orders', fallback: 'Orders' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'orders' } }],
    frontends: [{ side: 'staff', kind: 'spa' }],
    ...(customers ? { publicAccess: [{ table: 'customers', methods: ['GET'], select: ['id'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true }] } : {}),
    addOns: {
      suggests: [{ key: 'offers', range: '>=1.0.0', reason: { 'en-US': 'Codes, gift cards and points.' } }],
      features: [{ id: 'offers', label: { 'en-US': 'Offers' }, requires: ['offers'] }],
    },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'customers', columns: [pk, text('name', 80, nullable), text('email', 200, { nullable: true, rules: { personal: true } })] },
        { ref: 'items', columns: [pk, text('name', 80), money('price', { default: 0 })] },
        {
          ref: 'orders',
          adjust: {
            by: { addOn: 'offers' },
            needs: 'offers',
            lines: [{ table: 'order_lines', via: 'order_id', price: 'unit_price', quantity: 'qty', discount: 'discount', what: [{ column: 'item_id', as: 'item' }] }],
            order: {
              discount: 'discount',
              customer: { link: 'customer_id', address: 'email', proved: 'proved', counts: { column: 'status', in: ['paid', 'done'] } },
              staff: { kind: 'discount_kind', value: 'discount_value', reason: 'discount_reason', by: 'discount_by' },
              currency: { value: 'EUR' },
            },
            codes: { table: 'order_codes', via: 'order_id', typed: 'typed', code: 'code_id', voucher: 'voucher_id', removed: 'removed_at' },
            uses: 'uses',
            frozen: { to: ['paid', 'cancelled'] },
            expect: 'total',
          },
          postings: [
            { id: 'uses', into: { addOn: 'offers', ledger: 'value', action: 'redeem' }, reserve: { on: { create: true } }, post: { on: { to: ['paid'] } }, reverse: { on: { to: ['cancelled'] } }, map: { reason: 'discount_reason', label: 'note' } },
            ...(points
              ? [{ id: 'points', into: { addOn: 'offers', ledger: 'points', action: 'points-earn' }, post: { on: { to: ['done'] } }, reverse: { on: { to: ['paid'], from: ['done'] } }, map: { member: 'member_id', email: 'guest_email', base: 'net', app: { value: 'counter' }, label: 'note' } }]
              : []),
          ],
          states: { column: 'status', initial: 'open', moves: { open: ['paid', 'cancelled'], paid: ['done', 'cancelled'], done: ['paid'] } },
          columns: [
            pk,
            { ref: 'status', type: 'enum', enum: ['open', 'paid', 'done', 'cancelled'], default: 'open' },
            fk('customer_id', 'customers', nullable),
            { ref: 'proved', type: 'bool', nullable: true },
            text('guest_email', 200, { nullable: true, rules: { normalize: 'email' } }),
            ...(points ? [link('member_id', 'points_members')] : []),
            text('note', 80, nullable),
            money('subtotal', { default: 0, rules: { rollup: { from: 'order_lines', via: 'order_id', sum: 'amount' } } }),
            money('discount', { default: 0 }),
            money('net', { nullable: true, rules: { formula: { sub: ['subtotal', 'discount'] } } }),
            { ref: 'tax_rate', type: 'decimal', scale: 2, default: 0 },
            money('tax', { nullable: true, rules: { formula: { round: [{ div: [{ mul: ['net', 'tax_rate'] }, 100] }, 2] } } }),
            // Money on the ticket that no goods stand for: a gift card sold with them, a deposit.
            money('extra', { default: 0 }),
            money('total', { nullable: true, rules: { formula: { add: ['net', 'tax', 'extra'] } } }),
            { ref: 'discount_kind', type: 'enum', enum: ['percent', 'amount', 'comp'], nullable: true },
            { ref: 'discount_value', type: 'decimal', scale: 3, nullable: true },
            link('discount_reason', 'reasons'),
            text('discount_by', 120, nullable),
          ],
        },
        {
          ref: 'order_lines',
          columns: [pk, fk('order_id', 'orders'), fk('item_id', 'items', nullable), money('unit_price', { default: 0 }), { ref: 'qty', type: 'int', default: 1 }, money('amount', { nullable: true, rules: { formula: { mul: ['unit_price', 'qty'] } } }), money('discount', { default: 0 })],
        },
        { ref: 'order_codes', columns: [pk, fk('order_id', 'orders'), text('typed', 64, nullable), link('code_id', 'codes'), link('voucher_id', 'vouchers'), { ref: 'removed_at', type: 'timestamptz', nullable: true }] },
        {
          ref: 'payments',
          postings: [{ id: 'card', into: { addOn: 'offers', ledger: 'value', action: 'spend' }, via: 'order_id', post: { on: { create: true } }, map: { card: 'card_id', due: { parent: 'total' }, ask: 'ask', amount: 'amount', balance_after: 'balance_after' } }],
          columns: [pk, fk('order_id', 'orders'), link('card_id', 'gift_cards'), money('ask', nullable), money('amount', nullable), money('balance_after', nullable)],
        },
        {
          ref: 'refunds',
          ...(points
            ? {
                postings: [
                  {
                    id: 'points-back',
                    into: { addOn: 'offers', ledger: 'points', action: 'points-return' },
                    via: 'order_id',
                    post: { on: { create: true } },
                    reverse: { on: { column: 'state', in: ['not-sent'], own: true } },
                    map: { order: 'order_id', amount: 'amount', order_base: { parent: 'net' }, order_total: { parent: 'total' } },
                  },
                ],
              }
            : {}),
          columns: [pk, fk('order_id', 'orders'), money('amount', { default: 0 }), { ref: 'state', type: 'enum', enum: ['sent', 'not-sent'], default: 'sent' }],
        },
        // What a guest asks for at this counter: the app's own row, so its own cashier may write it, and Offers does the rest.
        ...(points
          ? [
              {
                ref: 'asks',
                postings: [
                  { id: 'join', into: { addOn: 'offers', ledger: 'points', action: 'points-join' }, only: { column: 'kind', eq: 'join' }, post: { on: { create: true } }, map: { email: 'email', name: 'name', app: { value: 'counter' }, by: 'by' } },
                  { id: 'swap', into: { addOn: 'offers', ledger: 'points', action: 'points-swap' }, only: { column: 'kind', in: ['swap', 'undo'] }, post: { on: { create: true } }, map: { kind: 'kind', member: 'member_id', proof: 'proof', reward: 'reward_id', voucher: 'voucher_id', app: { value: 'counter' } } },
                  { id: 'leave', into: { addOn: 'offers', ledger: 'points', action: 'points-close' }, only: { column: 'kind', eq: 'leave' }, post: { on: { create: true } }, map: { kind: { value: 'leave' }, member: 'member_id', app: { value: 'counter' } } },
                ],
                columns: [pk, { ref: 'kind', type: 'enum', enum: ['join', 'swap', 'undo', 'leave'] }, link('member_id', 'points_members'), link('reward_id', 'points_rewards'), link('voucher_id', 'vouchers'), text('email', 200, { nullable: true, rules: { normalize: 'email' } }), text('name', 80, nullable), text('proof', 200, nullable), text('by', 120, nullable)],
              },
            ]
          : []),
      ],
    },
    ...(points
      ? {
          roles: [
            {
              key: 'cashier',
              name: 'Cashier',
              permissions: ['table:@asks:read', 'table:@asks:create'],
              tables: [
                { addOn: 'offers', table: 'points_members', actions: ['read', 'read_pii'], limit: { readable: ['id', 'name', 'state', 'balance', 'level_id'] } },
                { addOn: 'offers', table: 'points_rewards', actions: ['read'] },
              ],
            },
          ],
        }
      : {}),
  };
  change?.((ref) => manifest.requiredSchema.tables.find((one) => one.ref === ref), manifest.requiredSchema.tables);
  return pack('counter', version, {
    'package.json': JSON.stringify({ name: '@adminiumjs/app-counter', version }),
    'manifest.json': JSON.stringify(manifest),
    'staff/index.html': '<!doctype html><html><body></body></html>',
  });
}
