/** What the pages ask through, over HTTP: the same rows and the same refusals as the dashboard's own data kit hands them. */
import type { TreeNode } from '../pages/shared/host.ts';
import { inUse } from '../pages/shared/in-use.ts';
import { meIn, peopleIn, type SetupPorts } from '../pages/setup/ports.ts';
import { busyIn, Refusal, type Changed, type Ports } from '../pages/week/ports.ts';
import type { Caller, Reply, Row, World } from './harness.ts';

const read = <T>(reply: Reply<T>): T => {
  if (reply.status >= 200 && reply.status < 300) return reply.body;
  throw new Refusal({ code: reply.code ?? String(reply.status), message: JSON.stringify(reply.body).slice(0, 600), details: reply.details });
};
/** The link a child table points at its parent with, as this Adminium names it. */
const linksOf = (world: World, caller: Caller) => {
  type Model = { relations: { id: string; from: { tableId: string }; to: { tableId: string } }[] };
  let model: Promise<Model> | undefined;
  return async (from: string, to: string): Promise<string> => {
    model ??= caller.send<{ model: Model }>('GET', `/api/v1/connections/${world.connection}/schema`).then((reply) => read(reply).model);
    return (await model).relations.find((one) => one.from.tableId === world.idOf(from) && one.to.tableId === world.idOf(to))!.id;
  };
};

/** The ports as the dashboard's data kit makes them, for somebody signed in over HTTP. */
export function portsOf(world: World, caller: Caller): Ports {
  const OPS: Record<string, string> = { empty: 'is_null', notEmpty: 'not_null' };
  const linkOf = linksOf(world, caller);
  return {
    list: async (table, filter = []) => {
      const where = filter.map(({ column, op, value }) => ({ column, op: OPS[op] ?? op, ...(value === undefined ? {} : { value }) }));
      const all: Row[] = [];
      for (;;) {
        const { data } = read(await caller.send<{ data: Row[] }>('GET', `${world.at(table)}?limit=200&offset=${String(all.length)}&order=${encodeURIComponent('id.asc')}${where.length === 0 ? '' : `&where=${encodeURIComponent(JSON.stringify(where.length === 1 ? where[0] : { and: where }))}`}`));
        all.push(...data);
        if (data.length < 200) return inUse(all as never, filter) as never;
      }
    },
    get: async (table, key) => {
      const reply = await caller.send<{ data: Row }>('GET', `${world.at(table)}/${key}`);
      return reply.status === 404 ? null : (read(reply).data as never);
    },
    create: async (table, values) => read(await caller.send<{ data: Row }>('POST', world.at(table), { values })).data as never,
    createWeek: async (values, shifts) => {
      const relation = await linkOf('shifts', 'weeks');
      return read(await caller.send<{ data: Row }>('POST', world.at('weeks'), { values, children: { [relation]: shifts.map((one) => ({ values: one })) } })).data as never;
    },
    update: async (table, key, values) => read(await caller.send<{ data: Row }>('PATCH', `${world.at(table)}/${key}`, { values })).data as never,
    changeEach: async (table, keys, values, from) => {
      const { results } = read(await caller.send<{ results: { ok: boolean; error?: { code: string; message?: string } }[] }>('POST', `${world.at(table)}/one-by-one`, { ids: keys, values, from }));
      return keys.map((key, i): Changed => {
        const result = results[i];
        return result?.ok === true ? { key, ok: true } : { key, ok: false, ...(result?.error === undefined || result.error.code === 'NOT_RUN' ? {} : { error: { code: result.error.code, message: result.error.message ?? '' } }) };
      });
    },
    remove: async (table, key) => void read(await caller.send('DELETE', `${world.at(table)}/${key}?confirm=true`)),
    busy: async (placeId, lines) => busyIn(read(await caller.send('POST', `${world.at('busy_asks')}/dry-run`, { values: { place_id: placeId }, children: { [await linkOf('busy_lines', 'busy_asks')]: lines.map((one) => ({ values: one })) } }))),
  };
}

export function setupPortsOf(world: World, caller: Caller): SetupPorts {
  const ports = portsOf(world, caller);
  const linkOf = linksOf(world, caller);
  const childrenOf = async (table: string, node: TreeNode): Promise<Row> => {
    const children: Row = {};
    for (const [child, rows] of Object.entries(node.children ?? {})) children[await linkOf(child, table)] = await Promise.all(rows.map((row) => childrenOf(child, row)));
    return { values: node.values, ...(node.children === undefined ? {} : { children }) };
  };
  return {
    list: ports.list,
    create: (table, values) => ports.create(table as never, values),
    update: (table, key, values) => ports.update(table as never, key, values),
    remove: (table, key) => ports.remove(table as never, key),
    createPerson: async (tree) => read(await caller.send<{ data: Row }>('POST', world.at('people'), await childrenOf('people', tree))).data as never,
    accounts: async () => peopleIn(read(await caller.send('GET', '/api/v1/people?limit=200'))),
    namesOf: async (ids) => new Map(peopleIn(read(await caller.send('GET', `/api/v1/people?ids=${ids.join(',')}`))).map((one) => [one.id, one.name])),
    me: async () => meIn(read(await caller.send('GET', '/api/v1/bootstrap'))),
  };
}
