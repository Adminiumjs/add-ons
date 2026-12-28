/**
 * `accounting-provider@1` FOR QUICKBOOKS ONLINE.
 *
 * The engine builds one for each operation, with a client that adds the
 * sign-in; this file never sees a token. A refusal is returned as data and
 * carries no words of Intuit's, which can hold a customer's name.
 *
 * ─── ONE SIGN-IN, ONE COMPANY ───────────────────────────────────────────────
 * Whoever signs in chooses one company at Intuit, and the sign-in names it. It
 * is what the engine knows as the subject, and no other company is ever asked
 * for with it.
 */
import { createClient } from './client.ts';
import type { Provider, ProviderInput } from './contract.ts';
import { find, marked, read } from './look.ts';
import { put } from './put.ts';
import { refuse, refused } from './refusal.ts';
import { codesOf } from './tax.ts';
import { QUICKBOOKS_KEY, accountOf, companyOf, isId, linkOf } from './wire.ts';

export function createAccountingProvider(input: ProviderInput): Provider {
  const client = createClient(input);
  return {
    key: QUICKBOOKS_KEY,
    // Intuit lets a call run for two minutes.
    traits: { numberMax: 21, batch: 25, readsClosed: true, settleMs: 150_000, zeroTakings: true, findsMarked: true },

    async companies() {
      if (!isId(input.subject)) return refuse('COMPANY_MISSING');
      const said = await client.about(input.subject);
      if (refused(said)) return said;
      const company = companyOf(input.subject, said.company, said.rules);
      return company === null ? refuse('UNAVAILABLE') : { companies: [company] };
    },

    async accounts({ company }) {
      const said = await client.all(company, 'Account', 'Active IN (true, false)');
      return refused(said) ? said : { accounts: said.rows.map(accountOf).filter((one) => one !== null) };
    },

    async taxCodes({ company }) {
      const about = await client.about(company);
      if (refused(about)) return about;
      if (!about.rules.taxes) return { taxCodes: [] };
      const said = await codesOf(client, company, about.rules.country === 'US');
      return refused(said) ? said : { taxCodes: said.codes.map(({ id, name, rateBp, active }) => ({ id, name, rateBp, active })) };
    },

    async closedUntil({ company }) {
      const about = await client.about(company);
      return refused(about) ? about : { known: true, day: about.rules.closedUntil };
    },

    find: ({ company, kind, numbers, afterPut }) => find(client, company, kind, numbers, afterPut === true),
    put: (asked) => put(client, asked),
    read: ({ company, documents }) => read(client, company, documents),
    marked: ({ company, mark, since }) => marked(client, company, mark, since),
    link: ({ id }) => linkOf(id),
  };
}
