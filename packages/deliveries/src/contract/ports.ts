/** The office's screens on a real Adminium: what they read and save, over HTTP, as whoever is signed in. */
import * as acts from '../pages/office/common/acts.ts';
import { Refusal, refusalOf, type Changed, type Ports } from '../pages/office/common/ports.ts';
import { clockIn } from '../pages/shared/mail-clock.ts';
import { Refusal as SetupRefusal, type Each, type Ports as SetupPorts } from '../pages/vans/common/ports.ts';
import { type Caller, ok, type Reply, type Row } from './harness.ts';
import { type Business, T } from './world.ts';

/** The ports as the dashboard's data kit makes them, for somebody signed in over HTTP. */
export function portsOf(b: Business, caller: Caller): Ports {
  const read = <R>(reply: Reply<R>): R => {
    if (reply.status >= 200 && reply.status < 300) return reply.body;
    throw new Refusal({ code: reply.code ?? String(reply.status), message: JSON.stringify(reply.body).slice(0, 600) } as never);
  };
  const OPS: Record<string, string> = { empty: 'is_null', notEmpty: 'not_null' };
  let ids: Record<string, string> | null = null;
  const at = async (ref: string): Promise<string> => {
    ids ??= Object.fromEntries(ok(await b.world.root.send<{ model: { tables: { id: string; name: string }[] } }>('GET', `/api/v1/connections/${b.world.connection}/schema`)).model.tables.map((table) => [table.name, table.id]));
    return `/api/v1/data/${b.world.connection}/${encodeURIComponent(ids[T(ref)]!)}`;
  };
  const ask = async (ref: string, filter: Parameters<Ports['list']>[1], order: string, limit: number, offset: number): Promise<Row[]> => {
    const where = (filter ?? []).map(({ column, op, value }) => op === 'contains' ? { column, op: 'ilike', value: `%${String(value)}%` } : ({ column, op: OPS[op] ?? op, ...(value === undefined ? {} : { value }) }));
    const asked = where.length === 0 ? '' : `&where=${encodeURIComponent(JSON.stringify(where.length === 1 ? where[0] : { and: where }))}`;
    return read(await caller.send<{ data: Row[] }>('GET', `${await at(ref)}?limit=${String(limit)}&offset=${String(offset)}&order=${encodeURIComponent(order)}${asked}`)).data;
  };
  return {
    list: async (ref, filter) => {
      const all: Row[] = [];
      for (;;) {
        const page = await ask(ref, filter, 'id.asc', 200, all.length);
        all.push(...page);
        if (page.length < 200) return all as never;
      }
    },
    few: async (ref, filter, sort, count) => (await ask(ref, filter, `${sort.column}.${sort.direction}`, count, 0)) as never,
    get: async (ref, key) => {
      const reply = await caller.send<{ data: Row }>('GET', `${await at(ref)}/${key}`);
      return reply.status === 404 ? null : (read(reply).data as never);
    },
    create: async (ref, values) => read(await caller.send<{ data: Row }>('POST', await at(ref), { values })).data as never,
    update: async (ref, key, values) => read(await caller.send<{ data: Row }>('PATCH', `${await at(ref)}/${key}`, { values })).data as never,
    changeEach: async (ref, keys, values, from) => {
      const { results } = read(await caller.send<{ results: { ok: boolean; error?: { code: string; message?: string } }[] }>('POST', `${await at(ref)}/one-by-one`, { ids: keys, values, from }));
      return keys.map((key, i): Changed => {
        const result = results[i];
        return result?.ok === true ? { key, ok: true } : { key, ok: false, ...(result?.error === undefined || result.error.code === 'NOT_RUN' ? {} : { error: { code: result.error.code, message: result.error.message ?? '' } as never }) };
      });
    },
    remove: async (ref, key) => void read(await caller.send('DELETE', `${await at(ref)}/${key}?confirm=true`)),
    towns: async (items) => read(await caller.send<{ data: readonly ({ id: number } | null)[] }>('POST', '/api/v1/geo/places/match', { items })).data.map((one) => one?.id ?? null),
    clock: async () => clockIn(read(await caller.send<unknown>('GET', '/api/v1/add-ons/deliveries/kit'))),
    link: async (stopId) => {
      const kit = read(await caller.send<{ connectionId: string; tables: Record<string, { id: string }> }>('GET', '/api/v1/add-ons/deliveries/kit'));
      return read(await caller.send<{ data: { link: string } }>('POST', '/api/v1/status-links', { connection: kit.connectionId, table: kit.tables['stops']!.id, row: stopId, page: 'stop' })).data.link;
    },
  };
}
/** What came of an act: "done", "meanwhile stop", or the code of the refusal. */
export const said = (act: Promise<unknown>): Promise<string> => act.then(() => 'done', (caught: unknown) => (caught instanceof acts.Meanwhile ? `meanwhile ${caught.what}` : refusalOf(caught).code));

/** The same for the vans' pages and the set-up. */
export function setupPortsOf(b: Business, caller: Caller): SetupPorts {
  const read = <R>(reply: Reply<R>): R => {
    if (reply.status >= 200 && reply.status < 300) return reply.body;
    throw new SetupRefusal({ code: reply.code ?? String(reply.status), message: JSON.stringify(reply.body).slice(0, 600) } as never);
  };
  const OPS: Record<string, string> = { empty: 'is_null', notEmpty: 'not_null' };
  let ids: Record<string, string> | null = null;
  const at = async (ref: string): Promise<string> => {
    ids ??= Object.fromEntries(ok(await b.world.root.send<{ model: { tables: { id: string; name: string }[] } }>('GET', `/api/v1/connections/${b.world.connection}/schema`)).model.tables.map((table) => [table.name, table.id]));
    return `/api/v1/data/${b.world.connection}/${encodeURIComponent(ids[T(ref)]!)}`;
  };
  return {
    list: async (ref, filter) => {
      const where = (filter ?? []).map(({ column, op, value }) => ({ column, op: OPS[op] ?? op, ...(value === undefined ? {} : { value }) }));
      const asked = where.length === 0 ? '' : `&where=${encodeURIComponent(JSON.stringify(where.length === 1 ? where[0] : { and: where }))}`;
      const all: Row[] = [];
      for (;;) {
        const page = read(await caller.send<{ data: Row[] }>('GET', `${await at(ref)}?limit=200&offset=${String(all.length)}&order=id.asc${asked}`)).data;
        all.push(...page);
        if (page.length < 200) return all as never;
      }
    },
    get: async (ref, key) => {
      const reply = await caller.send<{ data: Row }>('GET', `${await at(ref)}/${key}`);
      return reply.status === 404 ? null : (read(reply).data as never);
    },
    create: async (ref, values) => read(await caller.send<{ data: Row }>('POST', await at(ref), { values })).data as never,
    createEach: async (ref, rows) => {
      const { results } = read(await caller.send<{ results: { ok: boolean; data?: Row; row?: Row; error?: { code: string; message?: string } }[] }>('POST', `${await at(ref)}/one-by-one`, { creates: rows }));
      return results.map((one): Each => (one.ok ? { ok: true, key: String((one.data ?? one.row)?.['id']) } : one.error?.code === 'NOT_RUN' ? { ok: false, notRun: true } : { ok: false, error: one.error as never }));
    },
    update: async (ref, key, values) => read(await caller.send<{ data: Row }>('PATCH', `${await at(ref)}/${key}`, { values })).data as never,
    remove: async (ref, key) => void read(await caller.send('DELETE', `${await at(ref)}/${key}?confirm=true`)),
    ask: async (method, path, body) => read(await caller.send(method, path, body)),
  };
}
