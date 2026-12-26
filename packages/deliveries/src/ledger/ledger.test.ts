/** The worked examples, from the source and from the built file; and what happens when something goes wrong inside. */
import { beforeAll, describe, expect, it } from 'vitest';

import type { PostingInput, PostingRowsProvider } from '@adminium/add-on-contracts';

import manifest from '../../manifest.json' with { type: 'json' };
import { CASES } from '../cases/index.ts';
import server from '../server.ts';
import { buildForReal } from '../testing/build.ts';
import { builtProvider } from '../testing/vm.ts';
import { LENGTHS } from './lengths.ts';

let built: PostingRowsProvider;
beforeAll(() => {
  buildForReal();
  built = builtProvider();
}, 180_000);

describe('the worked examples', () => {
  it('are each named once', () => {
    expect(new Set(CASES.map((one) => one.name)).size).toBe(CASES.length);
  });
  it.each(CASES.map((one) => [one.name, one] as const))('%s', (_name, one) => {
    const answer = server.rows(structuredClone(one.input));
    expect(answer.rows).toEqual(one.expect.rows);
    expect(answer.notes ?? []).toEqual(one.expect.notes ?? []);
    expect(answer.refusals ?? []).toEqual([]);
    expect(built.rows(structuredClone(one.input))).toEqual(JSON.parse(JSON.stringify(answer)));
  });
});

/** The same call with rows that throw as soon as they are looked at. */
function broken(input: PostingInput, ...names: string[]): PostingInput {
  const trap = new Proxy({}, { get: () => { throw new Error('broken'); } });
  return { ...input, reads: { ...input.reads, ...Object.fromEntries(names.map((name) => [name, trap as never])) } };
}

describe('when the code itself fails', () => {
  const find = (name: string): PostingInput => CASES.find((one) => one.name === name)!.input;

  it('never stops the save of an order: there is a stop to look at', () => {
    const input = find('an order packed is a stop nobody has yet');
    const inputs = Object.defineProperty({ ...input.lines[0]!.inputs }, 'reference', { get: () => { throw new Error('broken'); } });
    const answer = server.rows({ ...input, lines: [{ ...input.lines[0]!, inputs }] });
    expect(answer.rows).toHaveLength(1);
    expect(answer.rows[0]).toMatchObject({ op: 'insert', table: 'stops', values: { source_row: '7', needs_look: true, state: 'waiting' } });
    expect(answer.notes).toEqual([{ line: '', note: 'to-check' }]);
  });

  it('answers nothing where nothing can be made, and says so', () => {
    for (const name of ['another street takes the pin with it', 'a line is a thing to deliver', 'an order packed is a stop nobody has yet', 'let out: each stop is told once']) {
      const answer = server.rows(broken(find(name), 'stops'));
      expect(answer.rows, name).toEqual([]);
      expect(answer.notes?.map((one) => one.note), name).toEqual(find(name).lines.map(() => 'to-check'));
    }
  });

  it('never refuses a giving back', () => {
    for (const { input } of CASES.filter((one) => one.input.phase === 'reverse')) expect(server.rows(broken(input, 'stops', 'runs'))).toMatchObject({ rows: [] });
  });
});

describe('the lengths the code cuts to', () => {
  const tables = manifest.requiredSchema.tables as unknown as { ref: string; columns: { ref: string; maxLength?: number }[] }[];
  const most = (table: string, column: string): number | undefined => tables.find((one) => one.ref === table)?.columns.find((one) => one.ref === column)?.maxLength;
  it('are those of the columns', () => {
    const { unit, item, item_note, ...ofAStop } = LENGTHS;
    for (const [column, length] of Object.entries(ofAStop)) expect(most('stops', column), column).toBe(length);
    expect([most('stop_items', 'unit'), most('stop_items', 'name'), most('stop_items', 'item_note')]).toEqual([unit, item, item_note]);
  });
});
