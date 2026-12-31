/** The absences nobody here is linked to: whose they may be, and what a yes changes. */
import type { DataRow, DataValue } from '../../shared/host.ts';
import { here, key, type Person } from '../crew.ts';
import type { SetupPorts } from '../ports.ts';

export interface Unknown {
  key: string;
  who: string;
  table: string | null;
  row: string | null;
  rows: readonly DataRow[];
}
const text = (value: unknown): string | null => (value === null || value === undefined || value === '' ? null : String(value));

export async function unknownAway(ports: Pick<SetupPorts, 'list'>): Promise<readonly Unknown[]> {
  const out = new Map<string, Unknown>();
  for (const row of await ports.list('away', [{ column: 'member_id', op: 'empty' }, { column: 'state', op: 'eq', value: 'active' }])) {
    const [table, source, who] = [text(row['person_table']), text(row['person_row']), text(row['who']) ?? ''];
    const at = JSON.stringify([table, source, source === null ? who : '']);
    const had = out.get(at);
    out.set(at, { key: at, who: had?.who || who, table, row: source, rows: [...(had?.rows ?? []), row] });
  }
  return [...out.values()].sort((a, b) => a.who.localeCompare(b.who));
}

/** The rows become the person's at every place they work, and the link is kept, so that the next absence finds its way alone. */
export async function itIs(ports: SetupPorts, unknown: Unknown, person: Person): Promise<void> {
  const [first, ...more] = here(person);
  if (first === undefined) return;
  for (const row of unknown.rows) {
    // With where it came from, so that it is taken back with the first one.
    for (const at of more) await ports.create('away', { member_id: key(at.id), by_hand: false, person_table: unknown.table, person_row: unknown.row, ...(Object.fromEntries(['first_day', 'last_day', 'first_part', 'last_part'].map((column) => [column, (row[column] ?? null) as DataValue]))) });
    await ports.update('away', String(row['id']), { member_id: key(first.id) });
  }
  if (unknown.table !== null && unknown.row !== null) await ports.update('people', person.id, { source_table: unknown.table, source_row: unknown.row });
}
