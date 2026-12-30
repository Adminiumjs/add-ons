/**
 * PRELOADED INTO A SERVER THAT IS TRIED WITHOUT INTUIT (`node --import`): what
 * it asks Intuit's addresses is answered by the stand-in, and everything else
 * goes where it always went. `STAND_IN_PAIR` is `id:secret`, both invented.
 * `STAND_IN_BOOKS` names a file that holds, after each call, what the practice
 * company then has. `STAND_IN_OWN_NUMBERS=off`: the companies count by themselves.
 * `STAND_IN_COMPANY`: which one the file is about (`british`, `american`, `new-york`).
 * `STAND_IN_TAXES=off`: no company has tax set up.
 */
import { writeFileSync } from 'node:fs';

import { AMERICAN, API_HOSTS, BRITISH, NEW_YORK, createFakeQuickBooks, type FakeCompany } from './fake-quickbooks.ts';

const [clientId = '', clientSecret = ''] = (process.env['STAND_IN_PAIR'] ?? '').split(':');
const COMPANIES: Readonly<Record<string, FakeCompany>> = { british: BRITISH, american: AMERICAN, 'new-york': NEW_YORK };
const company = COMPANIES[process.env['STAND_IN_COMPANY'] ?? 'british'] ?? BRITISH;
const quickbooks = createFakeQuickBooks({ companies: [company.country === 'US' ? BRITISH : AMERICAN, company], pair: { clientId, clientSecret } });
if (process.env['STAND_IN_OWN_NUMBERS'] === 'off') for (const one of quickbooks.companies) one.ownNumbers = false;
if (process.env['STAND_IN_TAXES'] === 'off') for (const one of quickbooks.companies) one.taxes = false;
const HOSTS = new Set([...API_HOSTS, 'appcenter.intuit.com', 'oauth.platform.intuit.com', 'developer.api.intuit.com']);
const real = globalThis.fetch;
const books = process.env['STAND_IN_BOOKS'];
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (!HOSTS.has(url.host)) return real(input, init);
  const answer = await quickbooks.http(url, { ...init, ...(init?.body === undefined || init.body === null ? {} : { body: typeof init.body === 'string' ? init.body : await new Response(init.body).text() }) });
  if (books !== undefined) writeFileSync(books, JSON.stringify(quickbooks.books(company.realm).lists));
  return answer;
};
