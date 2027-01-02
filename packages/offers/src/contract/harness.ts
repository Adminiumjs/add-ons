/**
 * THE CONTRACT'S ADMINIUM: a built checkout (`ADMINIUM_REPO`) on each
 * database, this add-on's own build uploaded as an operator uploads it, and a
 * small app beside it that posts into it. Everything is said over HTTP, as
 * the dashboard says it.
 *
 * `CONTRACT_ENGINES=postgres` runs one database; `CONTRACT_PORT` is the first
 * port taken. `OFFERS_BEFORE` is the folder of the released package an update
 * starts from.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { packAddOn, type Bundle } from './pack.ts';

export type Engine = 'sqlite' | 'postgres' | 'mysql';
export type Row = Record<string, unknown>;

export const REPO = process.env['ADMINIUM_REPO'] ?? '';
/** The add-on under test: this package, or another folder of it (its manifest without a word the Adminium under test does not know). */
export const PACKAGE = process.env['OFFERS_PACKAGE'] ?? fileURLToPath(new URL('../..', import.meta.url));
const tested = JSON.stringify(JSON.parse(readFileSync(join(PACKAGE, 'manifest.json'), 'utf8')));
/** What the add-on under test says to Adminium: a test of a word it leaves out is left out too. */
export const SAYS = { proof: tested.includes('"proof":{'), unheld: tested.includes('"unheld":'), customers: tested.includes('"table":"points_actions","methods":["POST"]') };
const only = (process.env['CONTRACT_ENGINES'] ?? '').split(',').filter((one) => one !== '');
const reach: Record<Engine, boolean> = { sqlite: true, postgres: (process.env['TEST_POSTGRES_URL'] ?? '') !== '', mysql: (process.env['TEST_MYSQL_URL'] ?? '') !== '' };
export const ENGINES = (['sqlite', 'postgres', 'mysql'] as const).filter((engine) => (only.length === 0 || only.includes(engine)) && reach[engine]);
/** Each database's servers take ten ports of their own; a test file adds its own hundred. */
export const portOf = (engine: Engine, file: number): number => Number(process.env['CONTRACT_PORT'] ?? 47100) + file * 100 + { sqlite: 0, postgres: 10, mysql: 20 }[engine];

const PERSON = { email: 'contract@day-guests.dev', password: `${randomUUID()}Aa1!` };

export interface Reply<T = Row> {
  status: number;
  body: T;
  code: string | undefined;
  details: Row;
}

export class Caller {
  private cookie = '';
  private csrf = '';
  readonly base: string;
  constructor(base: string) {
    this.base = base;
  }
  async send<T = Row>(method: string, path: string, body?: unknown, tries = 6): Promise<Reply<T>> {
    for (let attempt = 0; ; attempt += 1) {
      const response = await fetch(`${this.base}${path}`, {
        method,
        headers: {
          origin: this.base,
          ...(this.cookie === '' ? {} : { cookie: this.cookie }),
          ...(this.csrf === '' || method === 'GET' ? {} : { 'x-adminium-csrf': this.csrf }),
          ...(body === undefined ? {} : { 'content-type': Buffer.isBuffer(body) ? 'application/octet-stream' : 'application/json' }),
        },
        ...(body === undefined ? {} : { body: Buffer.isBuffer(body) ? new Uint8Array(body) : JSON.stringify(body) }),
      });
      const set = response.headers.getSetCookie();
      if (set.length > 0) this.cookie = set.map((one) => one.split(';')[0]).join('; ');
      const said = await response.text();
      let parsed: unknown = said;
      try {
        parsed = said === '' ? null : JSON.parse(said);
      } catch {
        // A page, not JSON.
      }
      const error = (parsed as { error?: { code?: string; details?: Row } } | null)?.error;
      const again = response.status === 429 || (response.status === 409 && error?.code === 'WRITE_CONFLICT');
      // Too many requests in a minute: waited out, as long as that minute lasts.
      if (again && attempt < (response.status === 429 ? 25 : tries)) {
        await new Promise((resolve) => setTimeout(resolve, response.status === 429 ? 3000 : 150 + Math.random() * 200));
        continue;
      }
      return { status: response.status, body: parsed as T, code: error?.code, details: error?.details ?? {} };
    }
  }
  /** A page or a file as it is served. */
  async text(path: string): Promise<string> {
    return String(ok(await this.send<unknown>('GET', path.replace(this.base, ''))));
  }
  async signIn(email: string, password: string): Promise<void> {
    ok(await this.send('POST', '/api/v1/auth/login', { email, password }));
    this.csrf = ok(await this.send<{ data: { csrfToken: string } }>('GET', '/api/v1/bootstrap')).data.csrfToken;
  }
}

export function ok<T>(reply: Reply<T>, ...statuses: number[]): T {
  if (!(statuses.length === 0 ? [200, 201] : statuses).includes(reply.status)) throw new Error(`got ${String(reply.status)}: ${JSON.stringify(reply.body).slice(0, 2500)}`);
  return reply.body;
}

export async function until<T>(ask: () => Promise<T | undefined>, what: string, within = 60_000): Promise<T> {
  const giveUp = Date.now() + within;
  for (;;) {
    const found = await ask();
    if (found !== undefined) return found;
    if (Date.now() > giveUp) throw new Error(`gave up waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
}

const e2e = createRequire(join(REPO === '' ? PACKAGE : REPO, 'apps', 'e2e', 'package.json'));
const driver = async (name: string): Promise<Record<string, never> & { default: never }> => import(pathToFileURL(e2e.resolve(name)).href) as never;

/** Runs one statement on the server itself, outside any Adminium. */
export async function sql(engine: Engine, url: string, statement: string): Promise<void> {
  if (engine === 'postgres') {
    const { default: pg } = (await driver('pg')) as unknown as { default: { Client: new (o: object) => { connect(): Promise<void>; query(s: string): Promise<unknown>; end(): Promise<void> } } };
    const client = new pg.Client({ connectionString: url });
    await client.connect();
    await client.query(statement).finally(() => client.end());
  } else {
    const mysql = (await driver('mysql2/promise')) as unknown as { createConnection(o: object): Promise<{ query(s: string): Promise<unknown>; end(): Promise<void> }> };
    const client = await mysql.createConnection({ uri: url });
    await client.query(statement).finally(() => client.end());
  }
}
const urlTo = (base: string, database: string): string => Object.assign(new URL(base), { pathname: `/${database}` }).href;

async function serve(env: Record<string, string>): Promise<{ base: string; clock(at: number): Promise<void>; stop(): Promise<void>; log(): string }> {
  const port = env['CONTRACT_PORT']!;
  const clockFile = join(env['CONTRACT_DATA']!, `clock-${port}`);
  const child: ChildProcess = spawn(process.execPath, [`--import=${new URL('./clock.mjs', import.meta.url).href}`, fileURLToPath(new URL('./server.mjs', import.meta.url))], {
    cwd: join(REPO, 'apps', 'e2e'),
    env: { ...process.env, NODE_OPTIONS: '', NODE_ENV: 'test', ADMINIUM_ADD_ON_DEV_TRUST: 'offers,invoices,earnings', ADMINIUM_RATE_LIMIT_SCALE: '20', ADMINIUM_REPO: REPO, CONTRACT_CLOCK_FILE: clockFile, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let said = '';
  child.stdout?.on('data', (chunk: Buffer) => (said += chunk.toString()));
  child.stderr?.on('data', (chunk: Buffer) => (said += chunk.toString()));
  await until(async () => {
    if (child.exitCode !== null) throw new Error(`the server went away:\n${said.slice(-4000)}`);
    return said.includes('READY') ? true : undefined;
  }, `a server at ${port}`, 180_000).catch((error: unknown) => {
    child.kill('SIGKILL');
    throw new Error(`${String(error)}\n${said.slice(-4000)}`);
  });
  return {
    base: `http://127.0.0.1:${port}`,
    log: () => said,
    clock: async (at) => {
      const turn = randomUUID();
      writeFileSync(clockFile, `${String(at)} ${turn}`);
      child.kill('SIGUSR2');
      await until(async () => (existsSync(`${clockFile}.done`) && readFileSync(`${clockFile}.done`, 'utf8') === turn ? true : undefined), 'the clock');
    },
    stop: () =>
      new Promise((resolve) => {
        if (child.exitCode !== null) return resolve();
        child.once('exit', () => resolve());
        child.kill('SIGTERM');
        setTimeout(() => child.kill('SIGKILL'), 5000).unref();
      }),
  };
}

export type World = Awaited<ReturnType<typeof open>>;

/** The small sum a page works out to show it is no flood: the number whose hash with the salt starts with so many noughts. */
function solved(salt: string, difficulty: number): string {
  for (let n = 0; ; n += 1) {
    const hash = createHash('sha256').update(`${salt}${String(n)}`).digest();
    if (hash.readUInt32BE(0) >>> (32 - difficulty) === 0) return String(n);
  }
}

/** A customer's browser on the app's own page. */
export class Visitor {
  session = '';
  private readonly base: string;
  private readonly key: string;
  /** Each from an address of their own, as customers are: Adminium counts requests by it. */
  private from = 0;
  constructor(base: string, key: string) {
    this.base = base;
    this.key = key;
  }
  async send<T = Row>(method: string, path: string, body?: unknown, more: Record<string, string> = {}): Promise<Reply<T>> {
    const response = await fetch(`${this.base}/api/v1/public${path}`, {
      method,
      headers: { origin: this.base, authorization: `Bearer ${this.key}`, 'x-forwarded-for': `10.${String(randomBytes(1)[0])}.${String(randomBytes(1)[0])}.${String((this.from += 1) % 250)}`, ...(this.session === '' ? {} : { 'x-adminium-public-session': this.session }), ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...more },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const said = (await response.json().catch(() => ({}))) as T & { error?: { code?: string; details?: Row } };
    return { status: response.status, body: said, code: said.error?.code, details: said.error?.details ?? {} };
  }
  /** What the add-on shows this person of one of its tables. */
  reads = (table: string): Promise<Reply<{ data: Row[] }>> => this.send('GET', `/records/${table}`);
  asks = (values: Row): Promise<Reply<{ data: Row; replayed?: boolean }>> => this.send('POST', '/records/offers_points_actions_verified', { values });
}

/** One business: its database, its server (two of them where the test is about two at once), this add-on and the app. */
type Options = { engine: Engine; file: number; now: number; /** Adminium's own currency; null where nobody has set one yet. */ currency?: string | null; addOn?: Bundle; /** More add-ons the app asks for. */ beside?: readonly Bundle[]; app: Bundle; twoServers?: boolean; /** The app has a page for its customers, and the owner lets both answer them. */ customers?: boolean };

export async function openWorld(options: Options) {
  const started: { stop(): Promise<void> }[] = [];
  try {
    return await open(options, started);
  } catch (error) {
    // Nothing is left running of a world that did not open.
    for (const one of started) await one.stop();
    throw error;
  }
}

async function open(options: Options, started: { stop(): Promise<void> }[]) {
  const { engine, now } = options;
  const port = portOf(engine, options.file);
  const data = mkdtempSync(join(tmpdir(), 'offers-contract-'));
  const secret = randomBytes(32).toString('hex');
  const server = engine === 'postgres' ? process.env['TEST_POSTGRES_URL']! : engine === 'mysql' ? process.env['TEST_MYSQL_URL']! : '';
  const name = `offers_contract_${String(port)}${process.env['CONTRACT_DB_SUFFIX'] ?? ''}`;
  const databases = engine === 'sqlite' ? [] : [name, `${name}_meta`];
  for (const database of databases) {
    await sql(engine, server, `DROP DATABASE IF EXISTS ${database}`);
    await sql(engine, server, `CREATE DATABASE ${database}`);
  }
  if (engine === 'sqlite') {
    const { default: Database } = (await driver('better-sqlite3')) as unknown as { default: new (path: string) => { exec(s: string): void; close(): void } };
    const made = new Database(join(data, 'shop.sqlite'));
    made.exec('PRAGMA journal_mode = WAL');
    made.close();
  }
  const env = (at: number, seed: boolean): Record<string, string> => ({
    CONTRACT_PORT: String(at),
    CONTRACT_ENGINE: engine,
    CONTRACT_DSN: engine === 'sqlite' ? `file:${join(data, 'shop.sqlite')}` : urlTo(server, name),
    CONTRACT_META: engine === 'sqlite' ? '' : urlTo(server, `${name}_meta`),
    CONTRACT_SECRET: secret,
    CONTRACT_DATA: data,
    CONTRACT_SEED: seed ? '1' : '',
    CONTRACT_EMAIL: PERSON.email,
    CONTRACT_PASSWORD: PERSON.password,
    CONTRACT_NOW: String(now),
  });
  const first = await serve(env(port, true));
  const servers = [first];
  started.push(first);
  const root = new Caller(first.base);
  await root.signIn(PERSON.email, PERSON.password);
  const { connections } = ok(await root.send<{ connections: { id: string }[] }>('GET', '/api/v1/connections'));
  const connection = connections[0]!.id;
  ok(await root.send('PATCH', `/api/v1/connections/${connection}`, { timezone: 'Europe/Berlin', currency: options.currency === undefined ? 'EUR' : options.currency }));

  const upload = async (kind: 'apps' | 'add-ons', bundle: Bundle): Promise<void> => void ok(await root.send('POST', `/api/v1/${kind}/upload?expectedSha512=${encodeURIComponent(bundle.integrity)}`, bundle.buffer));
  const addOn = options.addOn ?? packAddOn(PACKAGE);
  const beside = options.beside ?? [];
  for (const one of [addOn, ...beside]) await upload('add-ons', one);
  await upload('apps', options.app);
  const what = { key: options.app.key, version: options.app.version, connectionId: connection };
  const { plan } = ok(await root.send<{ plan: { checksum: string; installable: boolean } }>('POST', '/api/v1/apps/plan', what));
  if (!plan.installable) throw new Error(`the app cannot be installed: ${JSON.stringify((plan as Row)["problems"] ?? plan).slice(0, 3000)}`);
  const installed = ok(await root.send<{ rules: { skipped: unknown[] }; publicAccess?: { keyId: string } }>('POST', '/api/v1/apps/install', { ...what, planChecksum: plan.checksum, addOns: [addOn, ...beside].map((one) => ({ key: one.key, version: one.version })), ...(options.customers === true ? { publicAccess: true } : {}) }));
  if (installed.rules.skipped.length > 0) throw new Error(`rules left out: ${JSON.stringify(installed.rules.skipped)}`);

  const key = options.customers === true ? ok(await root.send<{ token: string }>('GET', `/api/v1/public-keys/${installed.publicAccess!.keyId}/reveal`)).token : '';

  let ids: Record<string, string> = {};
  const readTables = async (): Promise<void> => {
    const { model } = ok(await root.send<{ model: { tables: { id: string; name: string }[] } }>('GET', `/api/v1/connections/${connection}/schema`));
    ids = Object.fromEntries(model.tables.map((table) => [table.name, table.id]));
  };
  await readTables();
  if (options.twoServers === true && engine !== 'sqlite') {
    servers.push(await serve(env(port + 5, false)));
    started.push(servers[1]!);
  }
  const second = new Caller(servers[1]?.base ?? first.base);
  await second.signIn(PERSON.email, PERSON.password);

  const at = (table: string): string => {
    const id = ids[table];
    if (id === undefined) throw new Error(`no table ${table} among ${Object.keys(ids).join(', ')}`);
    return `/api/v1/data/${connection}/${encodeURIComponent(id)}`;
  };
  const rows = async (table: string, caller: Caller = root): Promise<Row[]> => {
    const all: Row[] = [];
    for (;;) {
      const { data: page } = ok(await caller.send<{ data: Row[] }>('GET', `${at(table)}?limit=200&offset=${String(all.length)}`));
      all.push(...page);
      if (page.length < 200) return all.sort((a, b) => Number(a['id']) - Number(b['id']));
    }
  };
  const save = (table: string, values: Row, children?: Record<string, Row[]>, caller: Caller = root): Promise<Reply<{ data: Row }>> =>
    caller.send('POST', at(table), { values, ...(children === undefined ? {} : { children: Object.fromEntries(Object.entries(children).map(([key, list]) => [key, list.map((one) => ({ values: one }))])) }) });
  const change = (table: string, id: unknown, values: Row, caller: Caller = root): Promise<Reply<{ data: Row }>> => caller.send('PATCH', `${at(table)}/${String(id)}`, { values });
  const letters = async (): Promise<{ to: string[]; subject: string; html: string; text: string }[]> => (await fetch(`http://127.0.0.1:${String(port + 2)}`)).json() as never;
  return {
    engine,
    connection,
    root,
    /** The other server of the same business; the same one again where the database is a file. */
    second,
    rows,
    save,
    change,
    readTables,
    tables: () => Object.keys(ids),
    /** Where the rows of a table are read and written. */
    at,
    row: async (table: string, id: unknown): Promise<Row> => ok(await root.send<{ data: Row }>('GET', `${at(table)}/${String(id)}`)).data,
    make: async (table: string, values: Row, children?: Record<string, Row[]>): Promise<Row> => ok(await save(table, values, children)).data,
    set: async (table: string, id: unknown, values: Row): Promise<Row> => ok(await change(table, id, values)).data,
    remove: (table: string, id: unknown): Promise<Reply> => root.send('DELETE', `${at(table)}/${String(id)}`),
    upload,
    /** The add-on taken to another version, as the dashboard does it: the plan read, then the update. */
    update: async (bundle: Bundle): Promise<void> => {
      await upload('add-ons', bundle);
      const plan = ok(await root.send<Row>('POST', `/api/v1/add-ons/${bundle.key}/update/plan`, { to: bundle.version }));
      ok(await root.send('POST', `/api/v1/add-ons/${bundle.key}/update`, { to: bundle.version, planChecksum: plan['checksum'], publicAccess: true, roleTables: true, publicWider: true }));
      await readTables();
    },
    /** The app taken to another version, with what its new rules need of the add-on. */
    updateApp: async (bundle: Bundle): Promise<void> => {
      await upload('apps', bundle);
      const { plan: next } = ok(await root.send<{ plan: { checksum: string } }>('POST', '/api/v1/apps/plan', { key: bundle.key, version: bundle.version, connectionId: connection }));
      ok(await root.send('POST', `/api/v1/apps/${bundle.key}/update`, { planChecksum: next.checksum, publicAccess: true, roleTables: true }));
      await readTables();
    },
    mails: letters,
    clock: async (moment: number): Promise<void> => {
      for (const one of servers) await one.clock(moment);
      for (const caller of [root, second]) await caller.signIn(PERSON.email, PERSON.password);
    },
    /** Somebody on the app's own page for customers: nobody in particular, or whoever reads the mail of this address. */
    visitor: async (address?: string): Promise<Visitor> => {
      const visitor = new Visitor(first.base, key);
      if (address === undefined) return visitor;
      const before = (await letters()).length;
      const { id, salt, difficulty } = ok(await visitor.send<{ data: { id: string; salt: string; difficulty: number } }>('GET', '/challenge?purpose=claim')).data;
      ok(await visitor.send('POST', '/claim/link', { email: address }, { 'x-adminium-proof': `${id}.${solved(salt, difficulty)}` }), 202);
      const token = await until(async () => (await letters()).slice(before).filter((one) => one.to.some((to) => to.includes(address))).map((one) => /\/c#([A-Za-z0-9_-]{43})/.exec(one.text + one.html)?.[1]).find(Boolean), 'the link to sign in');
      visitor.session = ok(await visitor.send<{ data: { session: string } }>('POST', '/claim/link/verify', { token })).data.session;
      return visitor;
    },
    /** A person with one role, or several, signed in. */
    hire: async (...names: string[]): Promise<Caller> => {
      const { roles } = ok(await root.send<{ roles: { id: string; name: string }[] }>('GET', '/api/v1/roles'));
      const found = names.map((name) => {
        const role = roles.find((one) => one.name === name);
        if (role === undefined) throw new Error(`no role ${name} among ${roles.map((one) => one.name).join(', ')}`);
        return role.id;
      });
      const email = `${randomUUID().slice(0, 8)}@day-guests.dev`;
      const password = `${randomUUID()}Aa1!`;
      const { invite } = ok(await root.send<{ invite: { token: string } }>('POST', '/api/v1/users', { email, name: `${names[0]!} person`, roleIds: found }));
      ok(await new Caller(first.base).send('POST', '/api/v1/auth/password/reset', { token: invite.token, newPassword: password }));
      const caller = new Caller(first.base);
      await caller.signIn(email, password);
      return caller;
    },
    /** Why the ledger's answers were not taken, as an operator reads it. */
    why: async (): Promise<string> => JSON.stringify(ok(await root.send<{ entries: Row[] }>('GET', '/api/v1/audit?limit=100')).entries.filter((one) => JSON.stringify(one).includes('planner-failed')).map((one) => one['meta'] ?? one['details'] ?? one)),
    log: () => servers.map((one) => one.log()).join('\n'),
    close: async (): Promise<void> => {
      for (const one of servers) await one.stop();
      for (const database of databases) await sql(engine, server, `DROP DATABASE IF EXISTS ${database}`).catch(() => undefined);
      rmSync(data, { recursive: true, force: true });
    },
  };
}
