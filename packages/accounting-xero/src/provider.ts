/**
 * `accounting-provider@1` FOR XERO.
 *
 * The engine builds one for each operation, with a client that adds the
 * sign-in; this file never sees a token. A refusal is returned as data and
 * carries no words of Xero, which can hold a customer's name.
 *
 * ─── ONE SIGN-IN, SEVERAL ORGANISATIONS ─────────────────────────────────────
 * Somebody chooses at Xero which organisations this app may reach, and Xero
 * lists them. Each other call names one of them. An organisation that was
 * taken away again, or a demo company that was reset, answers 403.
 */
import { AT_ONCE, createClient, knownOf } from './client.ts';
import type { Company, Provider, ProviderInput } from './contract.ts';
import { find, marked, read } from './look.ts';
import { put } from './put.ts';
import { refuse, refused } from './refusal.ts';
import { halfway } from './settle.ts';
import { CONNECTIONS, XERO_KEY, accountOf, isGuid, linkOf, rowsOf, taxCodeOf } from './wire.ts';

export function createAccountingProvider(input: ProviderInput): Provider {
  const client = createClient(input);
  return {
    key: XERO_KEY,
    traits: { numberMax: 64, batch: 25, readsClosed: true, settleMs: 120_000, zeroTakings: true, findsMarked: true },

    async companies() {
      const said = await client.ask(CONNECTIONS, null);
      if (refused(said)) return said;
      const rows = rowsOf(said.body);
      if (rows === null) return refuse('UNAVAILABLE');
      const tenants = rows.flatMap((row) => (row['tenantType'] === 'ORGANISATION' && isGuid(row['tenantId']) ? [row['tenantId']] : []));
      const companies: Company[] = [];
      for (let from = 0; from < tenants.length; from += AT_ONCE) {
        for (const one of await Promise.all(tenants.slice(from, from + AT_ONCE).map(client.organisation))) {
          if (!refused(one)) companies.push({ id: one.organisation.id, name: one.organisation.name, country: one.organisation.country, currency: one.organisation.currency });
          // One that may not be reached any more is not among those to choose from.
          else if (one.accountingError !== 'COMPANY_MISSING') return one;
        }
      }
      return { companies };
    },

    async accounts({ company }) {
      const said = await client.list('Accounts', company);
      return refused(said) ? said : { accounts: said.rows.map(accountOf).filter((one) => one !== null) };
    },

    async taxCodes({ company }) {
      const said = await client.list('TaxRates', company);
      return refused(said) ? said : { taxCodes: said.rows.map(taxCodeOf).filter((one) => one !== null) };
    },

    async closedUntil({ company }) {
      const said = await client.organisation(company);
      return refused(said) ? said : { known: true, day: said.organisation.closedUntil };
    },

    find: ({ company, kind, numbers, afterPut }) => find(client, company, kind, numbers, afterPut === true),
    async put(asked) {
      const said = await put(client, asked);
      halfway.said(asked.company, asked.document, said);
      return said;
    },
    read: ({ company, documents }) => read(client, company, documents),
    marked: ({ company, mark, since }) => marked(client, company, mark, since),
    link: ({ company, kind, id }) => linkOf(knownOf(company)?.shortCode ?? null, kind, id),
  };
}
