/**
 * WHERE A LINE GOES. A line names a product or service there, and that names
 * the account. So each account somebody chose gets one service of its own, made
 * the first time it is needed and known again by its SKU, whatever its name
 * becomes. One that is there is never changed.
 */
import { keyFrom, turned, type Client } from './client.ts';
import type { Answer } from './contract.ts';
import { refuse, refused } from './refusal.ts';
import { accountOf, isId, refOf, textOf, type Json } from './wire.ts';

const NAME_MAX = 100;
export const skuOf = (account: string): string => `adminium-${account}`;
const wrong = (ref: string) => refuse('NOT_MATCHED', { part: 'account', ref });

/** The accounts themselves, each open and one a line may go to; else the first that is not. */
export async function accountsFor(client: Client, company: string, ids: readonly string[]): Promise<Answer<{ accounts: Map<string, Json> }>> {
  const bad = ids.find((one) => !isId(one));
  if (bad !== undefined) return wrong(bad);
  const said = await client.some(company, 'Account', ids);
  if (refused(said)) return said;
  const accounts = new Map(said.rows.flatMap((row) => { const one = accountOf(row); return one?.active === true ? [[one.id, row] as const] : []; }));
  const missing = ids.find((one) => !accounts.has(one));
  return missing === undefined ? { accounts } : wrong(missing);
}

/** The service of each account. `key`: the document's own, as for its customer (`people.ts`). */
export async function itemsFor(client: Client, company: string, ids: readonly string[], key: string): Promise<Answer<{ items: Map<string, string> }>> {
  const wanted = [...new Set(ids)];
  const items = new Map<string, string>();
  if (wanted.length === 0) return { items };
  const accounts = await accountsFor(client, company, wanted);
  if (refused(accounts)) return accounts;
  const there = await client.among(company, 'Item', 'Sku', wanted.map(skuOf), ' AND Active IN (true, false)', '');
  if (refused(there)) return there;
  for (const account of wanted) {
    const row = there.rows.find((one) => textOf(one['Sku'], 100) === skuOf(account));
    if (row !== undefined) {
      // Somebody put it away, or gave it another account: a person looks.
      if (!isId(row['Id']) || row['Active'] === false || refOf(row, 'IncomeAccountRef') !== account) return wrong(account);
      items.set(account, row['Id']);
      continue;
    }
    const named = ` (Adminium ${account})`;
    const own = (textOf(accounts.accounts.get(account)?.['Name']) ?? 'Account').replace(/[:"\\]/g, ' ').replace(/ {2,}/g, ' ').trim();
    const body = { Name: `${own.slice(0, NAME_MAX - named.length)}${named}`, Sku: skuOf(account), Type: 'Service', IncomeAccountRef: { value: account } };
    const made = await client.create(company, 'Item', body, await keyFrom('item', company, key, JSON.stringify(body)));
    if (turned(made)) return wrong(account);
    if (refused(made)) return made;
    if (!isId(made.row['Id'])) return refuse('UNAVAILABLE');
    items.set(account, made.row['Id']);
  }
  return { items };
}
