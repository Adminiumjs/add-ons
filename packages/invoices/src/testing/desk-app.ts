/**
 * A SMALL APP BUILT ON THIS ADD-ON'S SHAPES, spelled out from the manifest the
 * way an app's own sync script does it: every part's columns and rules under
 * the app's table names, then the app's own columns beside them. The shape
 * tests check it; the contract installs it in a real Adminium.
 */
import manifest from '../../manifest.json' with { type: 'json' };

export type Json = Record<string, unknown>;
export type Column = Json & { ref: string; references?: string; rules?: Json };
export type Part = { columns: Column[]; states?: Json };
export type Shape = {
  name: string;
  version: number;
  parts: Record<string, Part>;
  documentProfiles?: { kind: string; part: string; mapping: Record<string, Json> }[];
  outbox?: { producers: (Json & { kind: string })[]; templates?: (Json & { kind: string })[] };
};

export const clone = <T>(value: T): T => structuredClone(value);
export const SHAPES = (manifest.addOn as unknown as { shapes: Shape[] }).shapes;
export const shape = (name: string, version = 1): Shape => SHAPES.find((entry) => entry.name === name && entry.version === version)!;

/** The app's table for each part, by the name a shape's rule uses (`lines`, `quote@1/document`). */
export const TABLE_OF: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  invoice: { document: 'invoices', lines: 'invoice_lines', payments: 'payments', credits: 'credit_notes', 'quote@1/document': 'quotes' },
  quote: { document: 'quotes', lines: 'quote_lines', 'invoice@1/document': 'invoices' },
};

/** A part's columns under the app's table names — the spelled-out copy an app vendors. */
function spelledOut(shapeName: string, part: Part): Column[] {
  const table = (ref: string) => TABLE_OF[shapeName]![ref] ?? ref;
  return clone(part.columns).map((column) => {
    const out: Column = { ...column };
    if (column.references !== undefined) out.references = table(column.references);
    const rollup = column.rules?.['rollup'] as Json | undefined;
    if (rollup !== undefined) out.rules = { ...column.rules, rollup: { ...rollup, from: table(rollup['from'] as string) } };
    return out;
  });
}

function spelledStates(shapeName: string, states: Json): Json {
  const table = (ref: string) => TABLE_OF[shapeName]![ref] ?? ref;
  const out = clone(states);
  const children = out['children'] as Record<string, Json> | undefined;
  if (children !== undefined) out['children'] = Object.fromEntries(Object.entries(children).map(([ref, rule]) => [table(ref), rule]));
  const moves = out['moves'] as Record<string, (string | Json)[]>;
  for (const list of Object.values(moves)) {
    for (const move of list) {
      if (typeof move === 'string') continue;
      const requires = move['requires'] as Json | undefined;
      const kids = requires?.['children'] as Record<string, number> | undefined;
      if (kids !== undefined) requires!['children'] = Object.fromEntries(Object.entries(kids).map(([ref, n]) => [table(ref), n]));
    }
  }
  return out;
}

export const L = ['en-US', 'de-DE', 'fr-FR', 'cs-CZ', 'da-DK', 'zh-CN', 'zh-TW', 'ar-EG'];
const name = (text: string) => Object.fromEntries(L.map((l) => [l, text]));

// A credit note names whom its invoice is for: the app keeps the invoice's client on it, copied, never typed.
const CLIENT_OF_THE_INVOICE: Column = { ref: 'client_id', type: 'fk', references: 'clients', nullable: true, rules: { copy: { via: 'document_id', from: 'client_id', mode: 'always' } } };
const TO_THE_CLIENT = { customerName: { via: 'client_id', column: 'company' } };

/** An app — a small studio desk — built on both shapes (its invoices on `invoice@<version>`). */
export function sampleApp(version = 1): Json {
  const invoice = shape('invoice', version);
  const builtOn = `invoices/invoice@${String(version)}`;
  const quote = shape('quote');
  const id = { ref: 'id', type: 'int', role: 'pk' };
  const producers = invoice.outbox!.producers.map((producer) => {
    const out = clone(producer);
    for (const trigger of ['onChange', 'onCreate'] as const) {
      const source = out[trigger] as Json | undefined;
      if (source !== undefined) source['table'] = TABLE_OF['invoice']![source['table'] as string];
    }
    return out;
  });
  const kinds = invoice.outbox!.producers.map((producer) => producer.kind);
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'desk',
    name: 'Desk',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'desk.description', fallback: 'A small desk' },
    categories: ['crm'],
    // The first Adminium that reads every word of the shape.
    compatibility: { minAdminiumVersion: version > 3 ? '0.4.33' : '0.3.1' },
    pages: [{ ref: 'overview', template: 'page-dashboard', title: { key: 'desk.overview', fallback: 'Overview' }, nav: { group: 'desk', icon: 'home', order: 1 } }],
    frontends: [{ side: 'staff', kind: 'spa' }],
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'clients',
          columns: [
            id,
            { ref: 'company', type: 'text', maxLength: 160 },
            { ref: 'email', type: 'text', maxLength: 254, unique: true },
            { ref: 'tax_rate', type: 'decimal', scale: 3, nullable: true },
          ],
        },
        {
          ref: 'invoices',
          builtOn,
          part: 'document',
          columns: [
            // The client's own rate first; the add-on's default fills in when it is empty.
            ...spelledOut('invoice', invoice.parts['document']!).map((column) =>
              column.ref === 'tax_rate' ? { ...column, rules: { ...column.rules, copy: { via: 'client_id', from: 'tax_rate' } } } : column,
            ),
            { ref: 'client_id', type: 'fk', references: 'clients' },
            { ref: 'title', type: 'text', maxLength: 160, nullable: true },
            { ref: 'client_paid_at', type: 'timestamptz', nullable: true },
          ],
          states: (() => {
            const states = spelledStates('invoice', invoice.parts['document']!.states!);
            // An app may add to the lock's exceptions and to what a child clears.
            (states['lock'] as Json)['except'] = [...((states['lock'] as Json)['except'] as string[]), 'client_paid_at'];
            ((states['children'] as Json)['payments'] as Json)['clearOnCreate'] = ['client_paid_at'];
            return states;
          })(),
        },
        { ref: 'invoice_lines', builtOn, part: 'lines', columns: spelledOut('invoice', invoice.parts['lines']!) },
        {
          ref: 'payments',
          builtOn,
          part: 'payments',
          columns: [
            ...spelledOut('invoice', invoice.parts['payments']!),
            // A statement lists a client's payments by the client, one hop: the
            // app keeps the invoice's client on each payment, copied, never typed.
            { ref: 'client_id', type: 'fk', references: 'clients', nullable: true, rules: { copy: { via: 'document_id', from: 'client_id', mode: 'always' } } },
          ],
        },
        // invoice@3: the credit notes beside the invoices.
        ...(invoice.parts['credits'] === undefined
          ? []
          : [{ ref: 'credit_notes', builtOn, part: 'credits', columns: [...spelledOut('invoice', invoice.parts['credits']), ...(version > 3 ? [CLIENT_OF_THE_INVOICE] : [])], states: spelledStates('invoice', invoice.parts['credits'].states!) }]),
        {
          ref: 'quotes',
          builtOn: 'invoices/quote@1',
          part: 'document',
          columns: [...spelledOut('quote', quote.parts['document']!), { ref: 'client_id', type: 'fk', references: 'clients' }],
          states: spelledStates('quote', quote.parts['document']!.states!),
        },
        { ref: 'quote_lines', builtOn: 'invoices/quote@1', part: 'lines', columns: spelledOut('quote', quote.parts['lines']!) },
        {
          ref: 'messages',
          columns: [
            id,
            { ref: 'kind', type: 'enum', enum: kinds },
            { ref: 'status', type: 'enum', enum: ['held', 'queued', 'sent', 'failed', 'skipped'], default: 'queued' },
            { ref: 'to', type: 'text', maxLength: 254, nullable: true },
            { ref: 'client_id', type: 'fk', references: 'clients', nullable: true },
            { ref: 'invoice_id', type: 'fk', references: 'invoices', nullable: true },
            { ref: 'payment_id', type: 'fk', references: 'payments', nullable: true },
            { ref: 'due', type: 'timestamptz', nullable: true },
            { ref: 'skip_reason', type: 'text', maxLength: 24, nullable: true },
          ],
        },
      ],
    },
    outbox: {
      table: 'messages',
      columns: { kind: 'kind', status: 'status', to: 'to', due: 'due', skipReason: 'skip_reason' },
      links: { invoice: 'invoice_id', payment: 'payment_id', client: 'client_id' },
      recipient: { via: 'client_id', table: 'clients', email: 'email' },
      kinds: Object.fromEntries(kinds.map((kind) => [kind, `desk-${kind}`])),
      producers,
      ...(version > 3 ? { classes: Object.fromEntries(kinds.map((kind) => [kind, 'service'])) } : {}),
    },
    emailTemplates: invoice.outbox!.templates!.map(({ kind, ...template }) => ({ key: `desk-${kind}`, ...template })),
    addOns: { requires: [{ key: 'invoices', range: '>=1.1.0', reason: name('Invoices are made by this add-on.') }] },
    ...(version > 3 ? { people: [{ table: 'clients', kind: 'people', email: 'email', name: 'company' }] } : {}),
    documents: [
      // From invoice@4 on the app says whom its invoices are issued to, and what each paper calls them.
      ...(version > 3
        ? [
            { kind: 'invoice', addOn: 'invoices', table: 'invoices', name: name('Invoice'), issuedTo: { column: 'client_id' }, mapping: TO_THE_CLIENT },
            { kind: 'credit-note', addOn: 'invoices', table: 'credit_notes', name: name('Credit note'), mapping: TO_THE_CLIENT },
          ]
        : []),
      {
        kind: 'statement',
        addOn: 'invoices',
        table: 'clients',
        name: name('Statement'),
        mapping: { customerName: { column: 'company' }, customerEmail: { column: 'email' } },
        statement: {
          documents: { table: 'invoices', via: 'client_id', date: 'issued_on', amount: 'total', number: 'number', where: { column: 'status', in: ['sent'] } },
          payments: { table: 'payments', via: 'client_id', date: 'paid_on', amount: 'amount', number: 'number', unless: 'voided' },
        },
      },
    ],
  };
}
