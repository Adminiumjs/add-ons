/**
 * `invoice@3` (plan 92, CR-INV-1 and CR-INV-2): credit notes beside a paid
 * invoice that never reopen its balance, and VAT per line with a buyer's VAT
 * number and the notes that take a whole invoice out of tax.
 *
 * `@2` stays exactly as it shipped: an app moves to `@3` by its own update.
 */
import { createHash } from 'node:crypto';

import { evaluateFormula, rollupValue } from '@adminiumjs/manifest';
import { describe, expect, it } from 'vitest';

import manifest from '../manifest.json' with { type: 'json' };
import { describe as outlineOf } from './kinds.ts';
import { DEFAULT_SETTINGS, DEFAULT_SETTING_VALUES } from './settings.ts';
import { documentTotalsByLine, lineTax } from './shape-money.ts';

type Json = Record<string, unknown>;
type Column = Json & { ref: string; references?: string; rules?: Json };
type Part = { columns: Column[]; states?: Json };
type Shape = { name: string; version: number; parts: Record<string, Part>; documentProfiles: { kind: string; part: string; mapping: Record<string, Json> }[]; outbox: Json };
type Formula = Parameters<typeof evaluateFormula>[0];

const SHAPES = (manifest.addOn as unknown as { shapes: Shape[] }).shapes;
const shape = (version: number) => SHAPES.find((entry) => entry.name === 'invoice' && entry.version === version)!;
const v2 = shape(2);
const v3 = shape(3);
const column = (entry: Shape, part: string, ref: string) => entry.parts[part]!.columns.find((one) => one.ref === ref)!;
const formula = (part: string, ref: string) => column(v3, part, ref).rules!['formula'] as Formula;

describe('invoice@2 is left as it shipped', () => {
  it('has the bytes release 1.0.47 shipped', () => {
    // What the books are told came later, beside what an app builds on.
    const { books, ...shipped } = v2 as Shape & { books?: unknown };
    expect(books).toBeDefined();
    expect(createHash('sha256').update(JSON.stringify(shipped)).digest('hex')).toBe('0392933a52ca0bfddd88fbf20517dd6d88ae5fc8a372efd3ff8945ca737f2c37');
  });
  it('sits right after it, and @4 is the newest invoice shape', () => {
    const versions = SHAPES.filter((entry) => entry.name === 'invoice').map((entry) => entry.version);
    expect(versions).toEqual([1, 2, 3, 4]);
  });
});

describe('CR-INV-1: a refund on a paid invoice issues a credit note; the balance never reopens', () => {
  it('counts paid as what was taken, so a refund leaves the balance at zero', () => {
    const paid = column(v3, 'document', 'paid').rules!['rollup'] as Json;
    expect(paid).toEqual({ ...(column(v2, 'document', 'paid').rules!['rollup'] as Json), sum: 'amount' });
    const rows = [{ amount: '360.00', refunded_amount: '120.00', voided: false }];
    expect(rollupValue(rows, { sum: 'amount' }, 2)).toBe('360.00');
  });

  it('shows what was refunded beside it, never subtracted', () => {
    expect(column(v3, 'document', 'refunded').rules!['rollup']).toEqual({ from: 'payments', via: 'document_id', sum: 'refunded_amount', where: { column: 'voided', eq: false } });
    expect(column(v3, 'document', 'refunded').rules!['rollup']).not.toHaveProperty('balance');
  });

  it('caps what the notes credit at what was paid', () => {
    expect(column(v3, 'document', 'credited').rules!['rollup']).toEqual({
      from: 'credits',
      via: 'document_id',
      sum: 'amount',
      balance: { column: 'creditable', of: 'paid' },
      cap: true,
    });
    expect(column(v3, 'document', 'creditable')).toEqual({ ref: 'creditable', type: 'decimal', scale: 'currency', nullable: true });
  });

  it('numbers credit notes in their own gapless series, read from two new settings', () => {
    expect(column(v3, 'credits', 'number_seq').rules).toEqual({ sequence: { gapless: true, startSetting: { addOn: 'invoices', setting: 'number_start_credit_note' } } });
    expect(column(v3, 'credits', 'number').rules).toEqual({ format: { from: 'number_seq', prefixSetting: { addOn: 'invoices', setting: 'prefix_credit_note' }, pad: 4 } });
    expect(DEFAULT_SETTING_VALUES['prefix_credit_note']).toBe('CN-');
    expect(DEFAULT_SETTINGS.prefixes.credit_note).toBe('CN-');
    const keys = manifest.settings.map((setting) => setting.key);
    expect(keys).toContain('prefix_credit_note');
    expect(keys).toContain('number_start_credit_note');
  });

  it('keeps one note per refund, stamps who and when, and copies the invoice’s number and currency', () => {
    expect(column(v3, 'credits', 'refund_ref')).toEqual({ ref: 'refund_ref', type: 'text', maxLength: 80, nullable: true, unique: true });
    expect(column(v3, 'credits', 'issued_on').rules).toEqual({ stamp: { set: 'today', on: 'create' } });
    expect(column(v3, 'credits', 'invoice_number').rules).toEqual({ copy: { via: 'document_id', from: 'number', mode: 'always' } });
    expect(column(v3, 'credits', 'currency').rules).toEqual({ copy: { via: 'document_id', from: 'currency', mode: 'always' } });
    expect(column(v3, 'credits', 'payment_id')).toMatchObject({ type: 'fk', references: 'payments', nullable: true });
  });

  it('locks a note from birth and never deletes it', () => {
    expect(v3.parts['credits']!.states).toEqual({ column: 'status', initial: 'issued', moves: { issued: [] }, lock: { when: ['issued'] }, noDelete: { when: 'numbered' } });
  });

  it('takes notes only on a sent invoice, and holds the payment a note names', () => {
    expect((v3.parts['document']!.states!['children'] as Json)['credits']).toEqual({ via: 'document_id', createIn: ['sent'], lockLinked: { payment_id: ['amount', 'voided'] } });
  });
});

describe('CR-INV-2: VAT per line, the buyer’s VAT number, reverse charge and exemptions', () => {
  it('fills a line’s rate from the document’s, else from the default', () => {
    expect(column(v3, 'lines', 'tax_rate')).toEqual({
      ref: 'tax_rate',
      type: 'decimal',
      scale: 3,
      nullable: true,
      rules: { copy: { via: 'document_id', from: 'tax_rate' }, default: { from: { addOn: 'invoices', setting: 'default_tax_rate' } }, validation: { min: 0, max: 100 } },
    });
  });

  it.each([
    ['23 % on 360.00', '360.00', '23', null, 2, '82.80'],
    ['6 % on 15.00', '15.00', '6', null, 2, '0.90'],
    ['a cent rounded half away', '0.05', '23', null, 2, '0.01'],
    ['an exempt line', '40.00', '23', 'Art. 132(1)(i)', 2, '0.00'],
    ['yen, no decimals', '1234', '10', null, 0, '123'],
    ['dinars, three', '12.345', '5', null, 3, '0.617'],
    ['no rate', '40.00', null, null, 2, '0.00'],
  ])('works out the line’s tax: %s', (_, amount, rate, exempt, scale, expected) => {
    expect(evaluateFormula(formula('lines', 'tax'), { amount, tax_rate: rate, exempt_reason: exempt }, scale)).toBe(expected);
    expect(lineTax(amount, rate, exempt, scale)).toBe(expected);
  });

  it('sums the lines’ tax, unless a note takes the document out', () => {
    const lines = [
      { amount: '360.00', tax: '82.80' },
      { amount: '15.00', tax: '0.90' },
      { amount: '40.00', tax: '0.00' },
    ];
    const sum = rollupValue(lines, { sum: 'tax' }, 2);
    expect(sum).toBe('83.70');
    expect(evaluateFormula(formula('document', 'tax'), { tax_note: null, lines_tax: sum }, 2)).toBe('83.70');
    expect(evaluateFormula(formula('document', 'tax'), { tax_note: 'reverse-charge', lines_tax: sum }, 2)).toBe('0.00');
    expect(evaluateFormula(formula('document', 'tax'), { tax_note: 'exempt', lines_tax: sum }, 2)).toBe('0.00');
    expect(documentTotalsByLine(lines, null, 2)).toEqual({ subtotal: '415.00', tax: '83.70', total: '498.70' });
    expect(documentTotalsByLine(lines, 'reverse-charge', 2)).toEqual({ subtotal: '415.00', tax: '0.00', total: '415.00' });
    const total = column(v3, 'document', 'total').rules!['formula'] as Formula;
    expect(evaluateFormula(total, { subtotal: '415.00', tax: '83.70' }, 2)).toBe('498.70');
  });

  it('asks for the buyer’s VAT number under reverse charge', () => {
    expect(column(v3, 'document', 'buyer_tax_id')).toEqual({
      ref: 'buyer_tax_id',
      type: 'text',
      maxLength: 32,
      nullable: true,
      rules: { requiredWhen: { column: 'tax_note', in: ['reverse-charge'] } },
    });
    expect(column(v3, 'document', 'tax_note')).toEqual({ ref: 'tax_note', type: 'enum', enum: ['reverse-charge', 'exempt'], nullable: true });
  });

  it('changes nothing else of the document, the lines or the payments', () => {
    const added: Record<string, string[]> = {
      document: ['refunded', 'credited', 'creditable', 'buyer_tax_id', 'tax_note', 'tax_note_text', 'lines_tax'],
      lines: ['tax_rate', 'exempt_reason', 'tax'],
      payments: [],
    };
    const changed: Record<string, string[]> = { document: ['paid', 'tax'], lines: [], payments: [] };
    for (const part of ['document', 'lines', 'payments']) {
      const old = v2.parts[part]!.columns;
      expect(v3.parts[part]!.columns.map((one) => one.ref).filter((ref) => !added[part]!.includes(ref))).toEqual(old.map((one) => one.ref));
      for (const one of old) if (!changed[part]!.includes(one.ref)) expect(column(v3, part, one.ref), `${part}.${one.ref}`).toEqual(one);
    }
    expect(v3.outbox).toEqual(v2.outbox);
  });
});

describe('what an invoice@3 document maps', () => {
  it.each(SHAPES.filter((entry) => entry.version === 3).flatMap((entry) => entry.documentProfiles.map((profile) => [profile.kind, profile] as const)))(
    '%s maps only slots its kind describes',
    (_, profile) => {
      const outline = outlineOf(profile.kind);
      for (const [slot, mapping] of Object.entries(profile.mapping)) {
        const described = outline.slots.find((entry) => entry.id === slot);
        expect(described, `${profile.kind} has no slot ${slot}`).toBeDefined();
        const collection = (mapping as { collection?: { columns: Record<string, string> } }).collection;
        if (collection !== undefined) for (const id of Object.keys(collection.columns)) expect(described!.columns?.map((entry) => entry.id), `${slot}.${id}`).toContain(id);
      }
    },
  );

  it('draws a credit note from the credits part, naming the invoice it corrects', () => {
    const profile = v3.documentProfiles.find((entry) => entry.kind === 'credit-note')!;
    expect(profile.part).toBe('credits');
    expect(profile.mapping['references']).toEqual({ column: 'invoice_number' });
    expect(profile.mapping['amount']).toEqual({ column: 'amount' });
  });
});
