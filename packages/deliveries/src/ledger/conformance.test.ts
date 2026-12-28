/** The contract's own checks over the built file, one worked example after another. */
import { postingRowsConformance, type PostingRowsCase } from '@adminium/add-on-contracts/testing';

import manifest from '../../manifest.json' with { type: 'json' };
import { CASES } from '../cases/index.ts';
import { buildForReal } from '../testing/build.ts';
import { builtProvider, builtServer } from '../testing/vm.ts';

buildForReal();
const ledgers = (manifest.addOn as unknown as { ledgers: { id: string; writes: Record<string, { insert?: string[]; update?: { by: string[]; set: string[] } }> }[] }).ledgers;
postingRowsConformance(builtProvider(), {
  ledgers: Object.fromEntries(ledgers.map((ledger) => [ledger.id, { writes: ledger.writes }])),
  cases: CASES.map((one): PostingRowsCase => ({ name: one.name, input: one.input, expect: { rows: one.expect.rows as unknown as Record<string, unknown>[] } })),
  source: builtServer(),
});
