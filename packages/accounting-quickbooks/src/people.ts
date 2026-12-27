/**
 * WHO A DOCUMENT IS MADE OUT TO. QuickBooks allows a name once, over
 * customers, suppliers and employees together. A customer who is there under
 * the same name is used as they are, when no other e-mail address stands
 * beside it; a customer who is there is never changed.
 */
import { keyFrom, quoted, turned, type Client } from './client.ts';
import type { Answer, Party } from './contract.ts';
import { nameTaken, refuse, refused } from './refusal.ts';
import { inside, isId, refOf, textOf, type Json, type Rules } from './wire.ts';

const NAME_MAX = 500;
const low = (text: string | null): string => (text ?? '').trim().toLowerCase();
/** A colon stands between a customer and a part of them there. */
const nameOf = (text: string): string | null => textOf(text.replaceAll(':', ' ').replaceAll('\\', ' ').replace(/ {2,}/g, ' '), NAME_MAX);
const gone = refuse('NOT_MATCHED', { part: 'party' });

export async function customerFor(client: Client, company: string, rules: Rules, party: Party | null, currency: string): Promise<Answer<{ customer: string }>> {
  const name = party === null ? 'Daily sales' : nameOf(party.name);
  if (name === null) return gone;
  const email = low(party?.email ?? null);
  const abroad = currency !== rules.home;
  // A name that is taken gets a word beside it: whose it is, else what they are.
  const beside = ` (${party?.email ?? 'customer'})${abroad ? ` ${currency}` : ''}`;
  const second = nameOf(`${name.slice(0, NAME_MAX - beside.length)}${beside}`)!;

  for (const called of [name, second]) {
    const there = await client.all(company, 'Customer', `DisplayName = ${quoted(called)!} AND Active IN (true, false)`, '');
    if (refused(there)) return there;
    const row = there.rows.find((one) => low(textOf(one['DisplayName'], NAME_MAX)) === low(called));
    if (row !== undefined) {
      const theirs = low(textOf(inside(row, 'PrimaryEmailAddr')['Address'], 320));
      const same = (party === null || theirs === '' || theirs === email || called === second) && (refOf(row, 'CurrencyRef') ?? rules.home) === currency;
      if (!same) continue;
      // Somebody put them away: only they can bring them back.
      return row['Active'] === false || !isId(row['Id']) ? gone : { customer: row['Id'] };
    }
    const body = { DisplayName: called, ...about(party, rules), ...(abroad ? { CurrencyRef: { value: currency } } : {}) };
    const made = await client.create(company, 'Customer', body, await keyFrom('customer', company, JSON.stringify(body)));
    if (turned(made)) {
      // A supplier or an employee has that name.
      if (nameTaken(made.codes) && called !== second) continue;
      return gone;
    }
    if (refused(made)) return made;
    return isId(made.row['Id']) ? { customer: made.row['Id'] } : refuse('UNAVAILABLE');
  }
  return gone;
}

function about(party: Party | null, rules: Rules): Json {
  if (party === null) return {};
  const street = party.address.flatMap((line) => textOf(line, 500) ?? []);
  const lines = [...street.slice(0, 4), street.slice(4).join(', ')].flatMap((line, at) => (line === undefined || line === '' ? [] : [[`Line${String(at + 1)}`, line.slice(0, 500)]]));
  const address = { ...Object.fromEntries(lines), ...(party.country ? { Country: party.country } : {}) } as Json;
  return {
    ...(party.email ? { PrimaryEmailAddr: { Address: party.email } } : {}),
    // The United States have no such field.
    ...(party.taxNumber && rules.country !== 'US' ? { PrimaryTaxIdentifier: party.taxNumber } : {}),
    ...(lines.length > 0 ? { BillAddr: address } : {}),
  };
}
