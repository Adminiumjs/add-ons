/** Signing in at the stand-in's page, and opening the one company it names. */
import { ok, stateOf, type World } from '@adminium/add-on-books-console/contract';
import { visit } from '@adminium/add-on-books-console/contract/visit';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { expect } from 'vitest';

import { QUICKBOOKS } from '../service.ts';
import { codeOf, type FakeCompany } from '../testing/fake-quickbooks.ts';

const LONG = { timeout: 30_000 };

export async function signIn(world: World, company: FakeCompany, clientId: string, home: string): Promise<void> {
  const { url } = ok(await world.owner.send<{ url: string }>('POST', `/api/v1/add-ons/${QUICKBOOKS.key}/connect/accounts/link`, {}));
  const door = async (path: string, body: unknown, cookie = ''): Promise<{ said: Record<string, unknown>; cookie: string }> => {
    const reply = await fetch(`${world.base}/x/connect/api/${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: world.base, ...(cookie === '' ? {} : { cookie }) }, body: JSON.stringify(body) });
    return { said: (await reply.json()) as Record<string, unknown>, cookie: reply.headers.getSetCookie()[0]?.split(';')[0] ?? '' };
  };
  const token = /[#?&](?:token=|t=)?([^&=#]+)$/.exec(url)![1]!;
  const opened = await door('open', { token });
  const provider = (opened.said['providers'] as { id?: string; key?: string }[])[0]!;
  const { said, cookie } = await door('start', { token, provider: provider.id ?? provider.key });
  const asked = new URL(said['authorizeUrl'] as string);
  expect([asked.origin, asked.searchParams.get('redirect_uri')]).toEqual(['https://appcenter.intuit.com', `${home}/api/v1/add-ons/accounting-quickbooks/oauth/callback`]);
  const code = codeOf({ realm: company.realm, challenge: asked.searchParams.get('code_challenge')!, redirectUri: asked.searchParams.get('redirect_uri')!, clientId });
  expect((await door('complete', { state: asked.searchParams.get('state'), code, token }, cookie)).said).toMatchObject({ outcome: 'connected' });
  visit(world.owner, QUICKBOOKS, 'start', 'company');
  fireEvent.change(await screen.findByLabelText('Type its name, so nothing lands in the wrong books', {}, LONG), { target: { value: company.name } });
  fireEvent.change(screen.getByLabelText('Start day'), { target: { value: '2027-06-01' } });
  fireEvent.click(screen.getByRole('button', { name: 'Yes, this is my company' }));
  await waitFor(async () => expect((await stateOf(world.owner)).company).toMatchObject({ name: company.name, startDay: '2027-06-01' }), LONG);
}
