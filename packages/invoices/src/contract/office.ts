// SPDX-License-Identifier: MIT
/** The small app of the shape tests as an operator uploads it, and the practice books its invoices go to. */
import { ok, type Row, type World } from '../../../offers/src/contract/harness.ts';
import { pack, type Bundle } from '../../../offers/src/contract/pack.ts';
import { sampleApp } from '../testing/desk-app.ts';

/** A page to manage its clients, and who an invoice is for (an app on `invoice@4` says that itself). */
export function office(version: number, as = '0.1.0'): Bundle {
  const app = sampleApp(version);
  const documents = app['documents'] as unknown[];
  return pack('desk', as, {
    'package.json': JSON.stringify({ name: '@adminiumjs/app-desk', version: as }),
    'staff/index.html': '<!doctype html><html><body></body></html>',
    'manifest.json': JSON.stringify({
      ...app,
      version: as,
      addOns: { requires: [{ key: 'invoices', range: '>=1.0.0', reason: { 'en-US': 'Draws the invoices.' } }] },
      documents: [
        ...documents,
        ...(version > 3 ? [] : [{ kind: 'invoice', addOn: 'invoices', table: 'invoices', name: { 'en-US': 'Invoice' }, mapping: { customerName: { via: 'client_id', column: 'company' } } }]),
      ],
    }),
  });
}

export interface Entry { id: string; kind: string; number: string; day: string; total: number; tax: number | null; state: string; code: string | null; say: string | null }

/** The practice books Adminium keeps for tests, from November 2026 on, with every rule on: `at` is its company. */
export async function bookKeeper(w: World) {
  const { apps } = ok(await w.root.send<{ apps: { key: string; installId?: string; id?: string }[] }>('GET', '/api/v1/apps'));
  const app = apps.find((one) => one.key === 'desk')!;
  const by = async <T = Row>(method: string, path: string, body?: unknown): Promise<T> => ok(await w.root.send<T>(method, `/api/v1/books${path}`, body));
  const { accountId } = await by<{ accountId: string }>('POST', '/demo', { install: app.installId ?? app.id, company: 'acme', name: 'Acme Ltd' });
  const { id } = await by<{ id: string }>('POST', '/company', { accountId, company: 'acme', name: 'Acme Ltd', startDay: '2026-11-01' });
  const at = `/company/${id}`;
  // Every kind of sale to one account, each with the code of its own rate, as the practice books name them.
  const { lines } = await by<{ lines: { line: string; group: string; taxed: boolean; rateBp: number | null }[] }>('GET', `${at}/lines`);
  await by('PUT', `${at}/lines`, { lines: lines.map((one) => ({ line: one.line, account: one.group === 'money' ? 'acc-cash' : 'acc-sales', taxCode: one.taxed ? `tax-${String((one.rateBp ?? 0) / 100)}` : null })) });
  const state = await by<{ company: { rules: { rule: string }[] } }>('GET', '');
  if (!state.company.rules.some((one) => one.rule === 'invoices')) throw new Error('the books keep no invoices of this app');
  for (const { rule } of state.company.rules) await by('PUT', `${at}/switches/${rule}`, { gear: 'self' });

  const entries = async (): Promise<Entry[]> => {
    const all: Entry[] = [];
    for (const list of ['waiting', 'needs-you', 'on-its-way', 'sent', 'left-out']) all.push(...(await by<{ entries: Entry[] }>('GET', `${at}/entries?list=${list}&limit=100`)).entries);
    return all;
  };
  /** What an entry says of its sales, by kind of sale (`sales.1900`), in cents without a sign. */
  const sales = async (entry: Entry): Promise<Record<string, [net: number, tax: number]>> => {
    const { sides } = await by<{ sides: { lines: { line: string; net: number; tax: number }[] } | null }>('GET', `/entries/${entry.id}`);
    return Object.fromEntries((sides?.lines ?? []).filter((one) => one.net !== 0 || one.tax !== 0).map((one) => [one.line.slice(one.line.lastIndexOf(':') + 1), [Math.abs(one.net), Math.abs(one.tax)]]));
  };
  return { by, at, entries, sales };
}
