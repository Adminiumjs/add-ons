/**
 * A SMALL ADD-ON THAT PROVES WHAT THIS ONE STANDS ON, apart from its own
 * tables: a ledger that locks a row it found through another read, two
 * postings in one save where the second sees what the first wrote, copies
 * that follow into a table the ledger writes, and a save let through while
 * the add-on cannot answer.
 */
import { pack, type Bundle } from './pack.ts';

type Doc = Record<string, unknown>;

const pk = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength: number, more: Doc = {}): Doc => ({ ref, type: 'text', maxLength, ...more });
const fk = (ref: string, references: string, more: Doc = {}): Doc => ({ ref, type: 'fk', references, ...more });
const follows = (via: string, from: string): Doc => ({ nullable: true, rules: { copy: { via, from, mode: 'always', follow: true } } });
const receipt = fk('receipt_id', 'receipts', { nullable: true });
const posting = (id: string): Doc => ({ id, into: { addOn: 'rota-proof', ledger: 'proof', action: 'note' }, post: { on: { create: true } }, map: { member: 'member_id', person: 'person_id', next: 'next_day' } });

/** The code: a line for each posting, numbered by how many the person has; the member's row counts them; "stop" is never answered. */
const SERVER = `module.exports = { rows: function (input) {
  var line = input.lines[0];
  if (line === undefined) return { rows: [] };
  var reads = input.reads;
  if ((reads.rules[0] || {}).broken === true) throw new Error('broken');
  var n = reads.lines.length + 1;
  var rows = [{ op: 'insert', table: 'lines', line: line.line, values: { member_id: line.inputs.member, person_id: line.inputs.person, n: n, next_day: line.inputs.next } }];
  reads.members.forEach(function (member) { rows.push({ op: 'update', table: 'members', line: line.line, key: { id: member.id }, set: { count: n } }); });
  return { rows: rows };
} };`;

export function proofBundle(server: string | null = SERVER, version = '1.0.0'): Bundle {
  const manifest = {
    kind: 'add-on',
    manifestVersion: 1,
    key: 'rota-proof',
    name: 'Rota proof',
    version,
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'addon.rota-proof.description', fallback: 'What a time clock needs of a ledger.' },
    categories: ['data'],
    compatibility: { minAdminiumVersion: '0.4.15', requires: [] },
    capabilities: [],
    pages: [{ ref: 'rota-proof-taps', template: 'page-crud', title: { key: 'addon.rota-proof.taps', fallback: 'Taps' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'taps' } }],
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'settings', columns: [pk, { ref: 'broken', type: 'bool', default: false }, { ref: 'take_later', type: 'bool', default: true }] },
        { ref: 'people', columns: [pk, text('name', 80)] },
        { ref: 'places', columns: [pk, text('name', 80), text('time_zone', 64)] },
        { ref: 'members', columns: [pk, fk('place_id', 'places'), fk('person_id', 'people'), text('name', 80, follows('person_id', 'name')), text('time_zone', 64, follows('place_id', 'time_zone')), { ref: 'count', type: 'int', default: 0 }] },
        {
          ref: 'taps',
          postings: [posting('first'), posting('second')],
          columns: [pk, fk('member_id', 'members'), fk('person_id', 'people', { nullable: true, rules: { copy: { via: 'member_id', from: 'person_id', mode: 'always' } } }), { ref: 'day', type: 'date' }, { ref: 'next_day', type: 'date', nullable: true, rules: { stamp: { set: { addDays: { date: 'day', days: 1 } }, on: 'create', strict: true } } }],
        },
        { ref: 'lines', columns: [pk, fk('member_id', 'members'), fk('person_id', 'people'), { ref: 'n', type: 'int' }, { ref: 'next_day', type: 'date', nullable: true }, receipt] },
        {
          ref: 'receipts',
          columns: [
            pk,
            text('source_table', 96, { rules: { tableRef: true } }),
            text('source_row', 64),
            text('source_line', 64),
            text('line_table', 96, { rules: { tableRef: true } }),
            text('ledger', 40),
            text('action', 40),
            text('posting', 40),
            { ref: 'phase', type: 'enum', enum: ['reserve', 'post', 'reverse'] },
            { ref: 'round', type: 'int' },
            { ref: 'state', type: 'enum', enum: ['planned', 'unplanned'] },
            { ref: 'rows', type: 'int' },
            text('add_on_version', 40),
            { ref: 'origin', type: 'enum', enum: ['staff', 'public', 'system'] },
            text('by', 80),
            { ref: 'at', type: 'timestamptz' },
            { ref: 'held_until', type: 'timestamptz', nullable: true },
          ],
        },
      ],
    },
    addOn: {
      attaches: [{ app: '*' }],
      connect: { kind: 'none' },
      settingsTable: 'settings',
      provides: [{ contract: 'posting-rows', version: 1, server: 'dist/server.js' }],
      ledgers: [
        {
          id: 'proof',
          receipts: 'receipts',
          refusal: 'value',
          writes: { lines: { insert: ['member_id', 'person_id', 'n', 'next_day'] }, members: { update: { by: ['id'], set: ['count'] } } },
          actions: {
            note: {
              inputs: { member: 'link', person: 'link?', next: 'date?' },
              phases: ['post'],
              reads: [
                { as: 'rules', table: 'settings', by: [{ column: 'id', from: 'setting.id' }] },
                { as: 'members', table: 'members', by: [{ column: 'person_id', from: 'input.person' }] },
                { as: 'lines', table: 'lines', by: [{ column: 'person_id', from: 'members.person_id' }] },
              ],
              locks: [
                { read: 'rules', column: 'id', table: 'settings' },
                { read: 'members', column: 'person_id', table: 'people' },
              ],
              unavailable: { allow: { read: 'rules', column: 'take_later' } },
            },
          },
        },
      ],
    },
  };
  return pack('rota-proof', version, {
    'package.json': JSON.stringify({ name: '@adminiumjs/add-on-rota-proof', version }),
    'manifest.json': JSON.stringify(manifest),
    ...(server === null ? {} : { 'dist/server.js': server }),
  });
}
