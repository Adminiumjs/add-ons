/**
 * THE MANIFEST AS THE PUBLISHED VALIDATOR KNOWS IT: this package's own, less
 * the words of Adminium 0.4.17, which the validator it is tested with does
 * not have yet. They are read by the server's own validator in the contract
 * tests. Once `@adminiumjs/manifest` 0.4.17 is out and pinned here, this file
 * goes and the tests hand over the manifest itself.
 */
interface Doc {
  compatibility: { minAdminiumVersion: string };
  publicAccess: { table: string }[];
  requiredSchema: { tables: { ref: string; holders?: { people: Record<string, unknown>[] } }[] };
  addOn: { adjuster: { vouchers: Record<string, unknown> }; ledgers: { actions: Record<string, Record<string, unknown>> }[] };
}

export function asReleased<T>(manifest: T): T {
  const copy = structuredClone(manifest);
  const doc = copy as unknown as Doc;
  delete doc.addOn.adjuster.vouchers['unheld'];
  for (const ledger of doc.addOn.ledgers) for (const action of Object.values(ledger.actions)) delete action['proof'];
  for (const table of doc.requiredSchema.tables) for (const person of table.holders?.people ?? []) delete person['phone'];
  // What a member does for themselves adds a row by the address they proved, and shows rows with one they hold.
  doc.publicAccess = doc.publicAccess.filter((entry) => !['points_actions', 'points_lots', 'points_entries'].includes(entry.table));
  return copy;
}
