/** What the add-on is proved with: itself as it was built, and an app that writes invoices. */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { pack, type Bundle } from '@adminium/add-on-books-console/contract';

type Doc = Record<string, unknown>;
const ROOT = join(import.meta.dirname, '../..');
const FLOOR = '0.4.22';

/** The package as it is on disk: `npm run build` comes first. */
export function built(): Bundle {
  const files: Record<string, string> = { 'package.json': readFileSync(join(ROOT, 'package.json'), 'utf8') };
  for (const folder of ['dist', 'translations'])
    for (const one of readdirSync(join(ROOT, folder), { recursive: true, withFileTypes: true })) if (one.isFile()) files[relative(ROOT, join(one.parentPath, one.name))] = readFileSync(join(one.parentPath, one.name), 'utf8');
  return pack(JSON.parse(readFileSync(join(ROOT, 'manifest.json'), 'utf8')) as { key: string; version: string }, files);
}

const id: Doc = { ref: 'id', type: 'int', role: 'pk' };
const money = (ref: string): Doc => ({ ref, type: 'decimal', scale: 2, default: 0 });
const day = (ref: string): Doc => ({ ref, type: 'date', nullable: true });
const text = (ref: string, maxLength = 40): Doc => ({ ref, type: 'text', maxLength, nullable: true });
const of: Doc = { ref: 'document_id', type: 'fk', references: 'document' };

const SHAPE: Readonly<Record<string, readonly Doc[]>> = {
  document: [text('number'), { ref: 'status', type: 'enum', enum: ['draft', 'sent', 'void'], default: 'draft' }, day('issued_on'), day('due_on'), text('currency', 3), text('tax_note'), ...['net', 'tax', 'total', 'paid', 'balance'].map(money)],
  lines: [of, ...['net', 'tax'].map(money), { ref: 'tax_rate', type: 'decimal', scale: 3, default: 0 }, text('exempt_reason')],
  payments: [of, ...['amount', 'given_back'].map(money), { ref: 'method', type: 'enum', enum: ['bank-transfer', 'cash', 'online'], default: 'cash' }, text('provider'), day('paid_on'), { ref: 'voided', type: 'bool', default: false }],
  credits: [of, text('number'), day('issued_on'), money('amount')],
};
const about = (key: string, name: string): Doc => ({ manifestVersion: 1, key, name, version: '1.0.0', license: 'MIT', compatibility: { minAdminiumVersion: FLOOR } });

/** The shape of an invoice, and what the books need of it, said once. */
export const invoices = (): Bundle =>
  pack({
    ...about('invoices', 'Invoices'),
    kind: 'add-on',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    description: { key: 'addon.invoices.line', fallback: 'The shape of an invoice.' },
    categories: ['data'],
    addOn: {
      attaches: [{ app: '*' }],
      connect: { kind: 'none' },
      slots: [],
      shapes: [
        {
          name: 'invoice',
          version: 3,
          parts: Object.fromEntries(Object.entries(SHAPE).map(([part, columns]) => [part, { columns: [id, ...columns] }])),
          books: {
            document: { number: 'number', day: 'issued_on', due: 'due_on', currency: 'currency', when: { column: 'status', in: ['sent'] }, void: { column: 'status', in: ['void'] }, net: 'net', tax: 'tax', total: 'total', lines: { part: 'lines', net: 'net', tax: 'tax', rate: 'tax_rate', exempt: 'exempt_reason' }, note: 'tax_note' },
            payments: { part: 'payments', day: 'paid_on', amount: 'amount', less: ['given_back'], method: 'method', provider: 'provider', unless: 'voided' },
            credits: { part: 'credits', number: 'number', day: 'issued_on', amount: 'amount' },
          },
        },
      ],
    },
  } as never, { 'package.json': JSON.stringify({ name: '@adminiumjs/add-on-invoices', version: '1.0.0' }) });

/** An app whose invoices have that shape. */
export function biller(): Bundle {
  const own = (part: string): Doc[] => [id, ...SHAPE[part]!.map((column) => (column['references'] === 'document' ? { ...column, references: 'bills' } : column))];
  return pack({
    ...about('practice-biller', 'Office'),
    kind: 'app',
    publisher: { id: 'local', name: 'Made here' },
    description: { key: 'd', fallback: 'Writes invoices.' },
    categories: ['commerce'],
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'clients', keyField: 'company', columns: [id, text('company', 120), text('address', 400), text('tax_number')] },
        { ref: 'bills', keyField: 'number', builtOn: 'invoices/invoice@3', part: 'document', columns: [...own('document'), { ref: 'client_id', type: 'fk', references: 'clients', nullable: true }] },
        ...['lines', 'payments', 'credits'].map((part) => ({ ref: `bill_${part}`, builtOn: 'invoices/invoice@3', part, columns: own(part) })),
      ],
    },
    addOns: { requires: [{ key: 'invoices', range: '>=1.0.0', reason: { 'en-US': 'Draws the invoices.' } }] },
    documents: [{ kind: 'invoice', addOn: 'invoices', table: 'bills', name: { 'en-US': 'Bill' }, mapping: { customerName: { via: 'client_id', column: 'company' }, customerLines: { via: 'client_id', column: 'address' }, customerTaxNumber: { via: 'client_id', column: 'tax_number' } } }],
    roles: [{ key: 'clerk', name: 'Office clerk', permissions: ['table:@bills:read', 'page:@practice-biller-bills:view'] }],
    pages: [{ ref: 'practice-biller-bills', template: 'page-crud', title: { key: 't', fallback: 'Bills' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'bills' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  } as never, {
    'staff/index.html': '<!doctype html><html lang="en"><head><title>Staff</title></head><body></body></html>',
    'staff/surface.json': JSON.stringify({ v: 1, appLabels: { 'en-US': 'Office' }, nav: [{ id: 'home', path: '', icon: 'house', labels: { 'en-US': 'Desk' } }] }),
  });
}
