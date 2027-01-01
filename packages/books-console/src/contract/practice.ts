/**
 * WHAT THE PRACTICE BOOKS ARE FED FROM: a till and a shop as two apps say
 * them, and two add-ons that do nothing but show the screens, one for books
 * that are sent to and one for books that read a file.
 */
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { pack, type Bundle } from './pack.ts';

type Doc = Record<string, unknown>;
/** The first Adminium whose apps can say what belongs in the books. */
export const FLOOR = '0.4.22';
/** The first that asks whether every payment is entered, and that books the gift cards an add-on sells on its own page. */
export const NEWER_FLOOR = '0.4.23';
/** The first that says what changed of a day that was left out. */
export const CHANGED_FLOOR = '0.4.25';
/** The first whose apps say what a refund gave back at each rate, and that tells of one that handed out another sum. */
export const REFUNDS_FLOOR = '0.4.27';
const pk = { ref: 'id', type: 'int', role: 'pk' };
const money = (ref: string): Doc => ({ ref, type: 'decimal', scale: 2, default: 0 });
const moment = (ref: string): Doc => ({ ref, type: 'timestamptz', nullable: true });
const text = (ref: string, maxLength = 40): Doc => ({ ref, type: 'text', maxLength, nullable: true });
const WAYS = ['cash', 'card', 'gift_card', 'transfer', 'online'];

const payments = (name: string, rates: boolean): Doc[] => [
  { ref: `${name}_payments`, columns: [pk, { ref: 'order_id', type: 'fk', references: 'orders', nullable: true }, { ref: 'method', type: 'enum', enum: WAYS, default: 'cash' }, money('amount'), money('tip'), { ...text('payment_ref', 64), unique: true }, text('provider'), moment('paid_at')] },
  { ref: `${name}_refunds`, columns: [pk, { ref: 'payment_id', type: 'fk', references: `${name}_payments` }, { ref: 'method', type: 'enum', enum: WAYS, default: 'cash' }, money('amount'), text('refund_ref', 64), { ref: 'refund_state', type: 'enum', enum: ['asked', 'pending', 'done', 'not-sent'], nullable: true }, moment('made_at'), ...(rates ? ['net_1', 'tax_1', 'net_2', 'tax_2'].map(money) : [])] },
];
function seller(key: string, name: string, asks = false, rates = false): Bundle {
  const manifest = {
    kind: 'app',
    manifestVersion: 1,
    key,
    name,
    version: '1.0.0',
    publisher: { id: 'local', name: 'Made here' },
    license: 'MIT',
    description: { key: 'd', fallback: 'Sells, and says what of it belongs in the books.' },
    categories: ['commerce'],
    compatibility: { minAdminiumVersion: rates ? REFUNDS_FLOOR : asks ? NEWER_FLOOR : FLOOR },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'orders', keyField: 'number', columns: [pk, text('number'), { ref: 'status', type: 'enum', enum: ['open', 'paid', 'void'], default: 'open' }, ...['total', 'net', 'tax', 'cards_sold', 'tip', 'paid', 'due'].map(money), { ref: 'rate', type: 'decimal', scale: 3, default: 0 }, ...(rates ? [money('net_2'), money('tax_2'), { ref: 'rate_2', type: 'decimal', scale: 3, default: 0 }] : []), moment('closed_at')] },
        ...payments('order', rates),
      ],
    },
    payments: {
      payables: [
        {
          table: 'orders',
          label: 'number',
          amount: { column: 'total' },
          due: { column: 'due' },
          currency: { connection: true },
          payments: { kind: 'table', table: 'order_payments', link: 'order_id', amount: 'amount', paidAt: 'paid_at', method: { column: 'method', values: { '*': 'online' } }, reference: 'payment_ref', provider: 'provider' },
          refunds: { model: 'rows', table: 'order_refunds', payment: 'payment_id', amount: 'amount', when: [{ column: 'method', eq: 'online' }], providerRef: 'refund_ref', state: 'refund_state' },
          receipt: 'engine',
        },
      ],
    },
    books: {
      takings: [
        {
          id: 'orders',
          table: 'orders',
          number: 'number',
          sold: { when: { column: 'status', in: ['paid'] }, at: 'closed_at' },
          kept: ['void'],
          none: ['open'],
          total: 'total',
          parts: [
            { as: 'sales', net: 'net', tax: 'tax', rate: 'rate', ...(rates ? { back: { net: 'net_1', tax: 'tax_1' } } : {}) },
            ...(rates ? [{ as: 'sales', net: 'net_2', tax: 'tax_2', rate: 'rate_2', back: { net: 'net_2', tax: 'tax_2' } }] : []),
            { as: 'cards', amount: 'cards_sold' },
          ],
          money: { tips: 'tip', tipNow: 'tip' },
          paid: { column: 'paid', refunds: 'left-in' },
          refunds: { at: 'made_at', way: 'method' },
          ...(asks ? { unentered: 'ask' } : {}),
        },
      ],
    },
    roles: [{ key: 'clerk', name: `${name} clerk`, permissions: ['table:@orders:read', `page:@${key}-orders:view`] }],
    pages: [{ ref: `${key}-orders`, template: 'page-crud', title: { key: 't', fallback: 'Orders' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'orders' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
  return pack(manifest, {
    'staff/index.html': '<!doctype html><html lang="en"><head><title>Staff</title></head><body></body></html>',
    'staff/surface.json': JSON.stringify({ v: 1, appLabels: { 'en-US': name }, nav: [{ id: 'home', path: '', icon: 'house', labels: { 'en-US': 'Desk' } }] }),
  });
}
export const till = (): Bundle => seller('practice-till', 'Point of Sale');
export const shop = (): Bundle => seller('practice-shop', 'Online Shop');
/** A till with two tax rates on a ticket, whose refunds say what came back at each. */
export const deli = (): Bundle => seller('practice-till', 'Point of Sale', false, true);
/** An app in which not every payment has to be entered. */
export const desk = (): Bundle => seller('practice-desk', 'Bookings', true);

/** An add-on that sells gift cards on a page of its own, as Offers does. */
export function counter(attachTo: readonly string[]): Bundle {
  const key = 'practice-counter';
  const manifest = {
    kind: 'add-on',
    manifestVersion: 1,
    key,
    name: 'Card Counter',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: `addon.${key}.line`, fallback: 'Sells gift cards.' },
    categories: ['marketing'],
    compatibility: { minAdminiumVersion: NEWER_FLOOR, requires: [] },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'gift_cards', columns: [pk, text('code'), money('balance')] },
        { ref: 'card_ledger', columns: [pk, { ref: 'card_id', type: 'fk', references: 'gift_cards' }, money('amount'), { ref: 'source_table', type: 'text', maxLength: 96, default: '', rules: { tableRef: true } }, { ref: 'books_way', type: 'enum', enum: ['app', 'cash', 'card', 'corrected', 'ended'], nullable: true }, moment('at')] },
      ],
    },
    books: { cards: { table: 'card_ledger', amount: 'amount', at: 'at', source: 'source_table', way: { column: 'books_way', money: ['cash', 'card'], other: ['corrected', 'ended'], elsewhere: ['app'] }, balances: { table: 'gift_cards', amount: 'balance' } } },
    addOn: { attaches: [{ app: '*' }], slots: [{ slot: 'settings.add-on.panel', client: 'dist/client.js', order: 10 }], connect: { kind: 'none' } },
  };
  return { ...pack(manifest, { 'package.json': JSON.stringify({ name: `@adminiumjs/add-on-${key}`, version: '1.0.0' }), 'dist/client.js': 'export const register = () => {};' }), attachTo };
}

export const SERVICE_ADD_ON = 'practice-service';
export const FILE_ADD_ON = 'practice-writer';
/** The same screens over the sample, under the names of two services, to be looked at. `?at=new` shows them before anything is connected. */
export const SAMPLES = ['accounting-xero', 'accounting-datev'] as const;
type Shown = 'service' | 'file' | (typeof SAMPLES)[number];
const PAGES = [
  ['start', 'Accounting', 'landmark', 'StartPage'],
  ['documents', 'Documents', 'files', 'DocumentsPage'],
  ['matching', 'Matching', 'arrow-left-right', 'MatchingPage'],
  ['switches', 'Switches', 'sliders-horizontal', 'SwitchesPage'],
  ['files', 'Files', 'file-text', 'FilesPage'],
] as const;

/** One of the screens as an add-on ships it. Built in a process of its own: the bundler does not run beside a page's window. */
const screen = async (...said: [service: Doc, exported: string, sample: boolean]): Promise<string> => (await promisify(execFile)(process.execPath, [join(import.meta.dirname, 'screen.ts'), JSON.stringify(said)], { maxBuffer: 64 * 1024 * 1024, env: { ...process.env, NODE_OPTIONS: '', NODE_ENV: 'production' } })).stdout;

/** Halves that do nothing: the engine's own practice books are behind these screens. */
const NO_PROVIDER = "const no = async () => ({ ok: false, code: 'UNAVAILABLE' }); export const createAccountingProvider = () => ({ key: 'none', traits: {}, companies: no, accounts: no, taxCodes: no, closedUntil: no, find: no, put: no, read: no, marked: no });\n";
const NO_WRITER = "export const accountingFile = { key: 'none', about: () => ({ company: null, files: [], accounts: [], taxCodes: [], problems: [], customer: [] }), build: () => null };\n";

export async function showingAddOn(shown: Shown): Promise<Bundle> {
  const sample = shown !== 'service' && shown !== 'file';
  const kind = shown === 'file' || shown === 'accounting-datev' ? 'file' : 'service';
  const key = sample ? shown : kind === 'service' ? SERVICE_ADD_ON : FILE_ADD_ON;
  const name = sample ? (kind === 'service' ? 'Xero' : 'DATEV') : kind === 'service' ? 'Practice books' : 'Practice file';
  const pages = PAGES.filter(([page]) => kind === 'file' || page !== 'files');
  const files = Object.fromEntries(await Promise.all(pages.map(async ([page, , , exported]) => [`dist/pages/${page}.js`, await screen({ key, name, kind, home: 'https://example.com' }, exported, sample)] as const)));
  const manifest = {
    kind: 'add-on',
    manifestVersion: 1,
    key,
    name,
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: `addon.${key}.line`, fallback: 'Shows the screens of the books.' },
    categories: ['data'],
    compatibility: { minAdminiumVersion: FLOOR, requires: [] },
    capabilities: [],
    addOn: {
      attaches: [{ app: '*' }],
      scope: 'server',
      connect: { kind: 'none' },
      // What makes an add-on one for the books, so that a bookkeeper sees its pages.
      provides: [{ contract: kind === 'file' ? 'accounting-file' : 'accounting-provider', version: 1, server: 'dist/server.js' }],
      hostApi: 2,
      navGroups: [{ key, label: { key: `addon.${key}.nav`, fallback: 'Accounting' }, labels: { 'en-US': 'Accounting' }, order: 5 }],
      pages: pages.map(([page, title, icon], order) => ({ ref: `${key}-${page}`, title: { key: `addon.${key}.page.${page}`, fallback: title }, titles: { 'en-US': title }, icon, client: `dist/pages/${page}.js`, nav: { group: key, order } })),
    },
    settings: [],
  };
  return pack(manifest, { 'package.json': JSON.stringify({ name: `@adminiumjs/add-on-${key}`, version: '1.0.0' }), 'dist/server.js': kind === 'file' ? NO_WRITER : NO_PROVIDER, ...files });
}
