/** The bakery behind a page's own tests: signed in as somebody, with what Adminium does on a save done by the ledger itself. */
import { world } from '../pages/testing/host.tsx';
import { emptyBakery, fullBakery, type Bakery } from './bakery.ts';
import ledger from '../server.ts';

export const openEmpty = (): Promise<Bakery> => emptyBakery(ledger);
export const openFull = (): Promise<Bakery> => fullBakery(ledger);

export function signIn(bakery: Bakery, userId: string, planner = false): void {
  world.tables = bakery.tables as typeof world.tables;
  if (!planner) world.cannot.add('create:places');
  world.api = (_method, path) => (path.endsWith('/bootstrap') ? { data: { user: { id: userId } } } : { data: {} });
  world.decide = (table, row) => {
    if (table === 'sheets' && row['state'] === 'approved') return { ...row, approved_by: userId, approved_at: new Date().toISOString() };
    if (table !== 'corrections') return row;
    if (row['state'] === undefined) return { stint_id: null, in_at: null, out_at: null, break_minutes: 0, decided_by: null, decided_at: null, ...row, state: 'asked', asked_by: userId };
    if (row['state'] === 'refused') return { ...row, decided_by: userId };
    return row['state'] === 'applied' && row['decided_by'] === null && bakery.apply(row, userId) !== null ? { ...row, state: 'asked' } : row;
  };
}
