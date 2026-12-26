/**
 * THE MANIFEST AS THE PUBLISHED VALIDATOR KNOWS IT: this package's own, less
 * the words of Adminium 0.4.17, which the validator it is tested with does
 * not have yet. They are read by the server's own validator in the contract
 * tests. Once `@adminiumjs/manifest` 0.4.17 is out and pinned here, this file
 * goes and the tests hand over the manifest itself.
 */
type Loose = Record<string, unknown>;
interface Doc {
  pinDoors?: unknown;
  roles: { permissions: string[] }[];
  requiredSchema: { tables: (Loose & { states?: { effects?: Loose[] } })[] };
  addOn: { pages: Loose[]; ledgers: { actions: Record<string, Loose & { inputs: Record<string, string> }> }[] };
}

export function asReleased<T>(manifest: T): T {
  const copy = structuredClone(manifest);
  const doc = copy as unknown as Doc;
  delete doc.pinDoors;
  for (const role of doc.roles) role.permissions = role.permissions.filter((one) => !one.endsWith(':history'));
  for (const table of doc.requiredSchema.tables) {
    delete table['access'];
    delete table['history'];
    if (table.states?.effects?.some((one) => 'exchange' in one || 'hand' in one) === true) delete table.states.effects;
  }
  for (const page of doc.addOn.pages) delete page['offline'];
  for (const { actions } of doc.addOn.ledgers) {
    for (const action of Object.values(actions)) {
      delete action['again'];
      delete action['holdsPeople'];
      for (const [name, type] of Object.entries(action.inputs)) if (type === 'timestamp?') action.inputs[name] = 'text?';
    }
  }
  return copy;
}
