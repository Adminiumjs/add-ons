/**
 * PRELOADED INTO A SERVER THAT IS TRIED WITHOUT XERO (`node --import`): what it
 * asks Xero's three addresses is answered by the stand-in, and everything else
 * goes where it always went. `STAND_IN_PAIR` is `id:secret`, both invented.
 * `STAND_IN_BOOKS` names a file that holds, after each call, what the demo
 * company then has.
 */
import { writeFileSync } from 'node:fs';

import { createFakeXero, DEMO } from './fake-xero.ts';

const [clientId = '', clientSecret = ''] = (process.env['STAND_IN_PAIR'] ?? '').split(':');
const xero = createFakeXero({ pair: { clientId, clientSecret } });
const HOSTS = new Set(['login.xero.com', 'identity.xero.com', 'api.xero.com']);
const real = globalThis.fetch;
const books = process.env['STAND_IN_BOOKS'];
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (!HOSTS.has(url.host)) return real(input, init);
  const answer = await xero.http(url, { ...init, ...(init?.body === undefined || init.body === null ? {} : { body: typeof init.body === 'string' ? init.body : await new Response(init.body).text() }) });
  const { contacts, invoices, notes, payments } = xero.books(DEMO.tenantId);
  if (books !== undefined) writeFileSync(books, JSON.stringify({ contacts, invoices, notes, payments }));
  return answer;
};
