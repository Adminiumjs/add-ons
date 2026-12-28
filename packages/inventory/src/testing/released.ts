/**
 * THE MANIFEST AS THE PUBLISHED VALIDATOR KNOWS IT: this package's own, less
 * the words of Adminium 0.4.17 (`settledFirst` and `unless`), which the
 * validator it is tested with does not have yet. The server's own validator reads them in the
 * tests inside Adminium. Once `@adminiumjs/manifest` 0.4.17 is out and pinned
 * here, this file goes and the tests hand over the manifest itself.
 */
export function asReleased<T extends { addOn: { ledgers: { actions: object }[] } }>(manifest: T): T {
  const copy = structuredClone(manifest);
  for (const ledger of copy.addOn.ledgers) for (const action of Object.values(ledger.actions) as Record<string, unknown>[]) {
    delete action['settledFirst'];
    delete (action['unavailable'] as { allow: { unless?: unknown } } | undefined)?.allow.unless;
  }
  return copy;
}
