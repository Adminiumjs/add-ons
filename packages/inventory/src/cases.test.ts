/**
 * THE WORKED EXAMPLES, RUN.
 *
 * Every case is run against the source and against the built file, in the
 * bare context a save runs it in: the answers must be the ones written down,
 * and the same from both.
 */

import { beforeAll, describe, expect, it } from 'vitest';

import type { PostingInput, PostingRowsProvider } from '@adminium/add-on-contracts';

import manifest from '../manifest.json' with { type: 'json' };
import server from './server/index.ts';
import { CASES } from './server/cases/index.ts';
import { buildForReal } from './testing/build.ts';
import { builtProvider } from './testing/vm.ts';

let built: PostingRowsProvider;
beforeAll(() => {
  buildForReal();
  built = builtProvider();
}, 180_000);

type Read = { as: string; by: { column: string }[]; columns?: string[] };
const READS = new Map((manifest.addOn.ledgers as unknown as { id: string; actions: Record<string, { reads: Read[] }> }[]).flatMap((ledger) => Object.entries(ledger.actions).map(([name, action]) => [`${ledger.id}/${name}`, action.reads] as const)));

/** The call as Adminium hands it over: of a read that names its columns, those and no other. */
function asRead(input: PostingInput): PostingInput {
  const reads = structuredClone(input.reads) as Record<string, Record<string, unknown>[]>;
  for (const read of READS.get(`${input.ledger}/${input.action}`) ?? []) {
    if (read.columns === undefined || reads[read.as] === undefined) continue;
    const kept = new Set(['id', ...read.columns, ...read.by.map((by) => by.column)]);
    reads[read.as] = reads[read.as]!.map((row) => Object.fromEntries(Object.entries(row).filter(([column]) => kept.has(column))));
  }
  return { ...structuredClone(input), reads } as PostingInput;
}

describe('the worked examples', () => {
  it('are each named once', () => {
    expect(CASES.length).toBeGreaterThan(20);
    expect(new Set(CASES.map((one) => one.name)).size).toBe(CASES.length);
  });

  it.each(CASES.map((one) => [one.name, one] as const))('%s', (_name, one) => {
    const answer = server.rows(structuredClone(one.input));
    if (one.expect.rows !== undefined) expect(answer.rows).toEqual(one.expect.rows);
    expect(answer.refusals ?? []).toEqual(one.expect.refusals ?? []);
    expect(answer.notes ?? []).toEqual(one.expect.notes ?? []);
    if (one.expect.words !== undefined) expect(answer.words).toEqual(one.expect.words);
    // Nothing it goes by is left out of what the manifest reads.
    expect(server.rows(asRead(one.input))).toEqual(answer);
    // The built file, in the bare context, says the same.
    expect(built.rows(structuredClone(one.input))).toEqual(JSON.parse(JSON.stringify(answer)));
  });
});
