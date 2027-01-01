/**
 * THE CONTRACT'S ADMINIUM: a built checkout (`ADMINIUM_REPO`) with the
 * practice apps and the add-ons that show the screens, uploaded as an operator
 * uploads them. On SQLite; on PostgreSQL and MySQL where `TEST_POSTGRES_URL`
 * and `TEST_MYSQL_URL` say where one is (`CONTRACT_ENGINES` picks some). Everything is said over HTTP, as the dashboard says
 * it, and every person signs in as themselves. The clock is the contract's.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import type { Bundle } from './pack.ts';
import { CHANGED_FLOOR, NEWER_FLOOR, REFUNDS_FLOOR, SERVICE_ADD_ON, shop, showingAddOn, till } from './practice.ts';

export const REPO = process.env['ADMINIUM_REPO'] ?? '';
/** Not from an address: beside a page's window an address is the window's. */
const HERE = import.meta.dirname;
export type Row = Record<string, unknown>;
export type Engine = 'sqlite' | 'postgres' | 'mysql';
function isFrom(floor: string): boolean {
  return REPO !== '' && (JSON.parse(readFileSync(join(REPO, 'apps', 'server', 'package.json'), 'utf8')) as { version: string }).version.localeCompare(floor, 'en', { numeric: true }) >= 0;
}
/** Whether that Adminium asks which payments are never entered, and books the gift cards an add-on sells. */
export const NEWER = isFrom(NEWER_FLOOR);
/** Whether it says what changed of a day that was left out. */
export const TELLS_CHANGED = isFrom(CHANGED_FLOOR);
/** Whether it tells of a refund that handed out another sum than it says came back. */
export const TELLS_REFUNDS = isFrom(REFUNDS_FLOOR);
const only = (process.env['CONTRACT_ENGINES'] ?? '').split(',').filter((one) => one !== '');
const SERVERS: Record<Engine, string> = { sqlite: 'here', postgres: process.env['TEST_POSTGRES_URL'] ?? '', mysql: process.env['TEST_MYSQL_URL'] ?? '' };
export const ENGINES = (['sqlite', 'postgres', 'mysql'] as const).filter((engine) => (only.length === 0 || only.includes(engine)) && SERVERS[engine] !== '');
const PERSON = { email: 'owner@corner-cafe.dev', password: `${randomUUID()}Aa1!` };

export interface Reply<T = Row> {
  status: number;
  body: T;
}
export class Caller {
  private cookie = '';
  private csrf = '';
  readonly base: string;
  readonly email: string;
  readonly password: string;
  constructor(base: string, email: string, password: string) {
    this.base = base;
    this.email = email;
    this.password = password;
  }
  async send<T = Row>(method: string, path: string, body?: unknown): Promise<Reply<T>> {
    for (let attempt = 0; ; attempt += 1) {
      const response = await fetch(`${this.base}${path}`, {
        method,
        headers: {
          origin: this.base,
          'x-adminium-locale': 'en-US',
          ...(this.cookie === '' ? {} : { cookie: this.cookie }),
          ...(this.csrf === '' || method === 'GET' ? {} : { 'x-adminium-csrf': this.csrf }),
          ...(body === undefined ? {} : { 'content-type': Buffer.isBuffer(body) ? 'application/octet-stream' : 'application/json' }),
        },
        ...(body === undefined ? {} : { body: Buffer.isBuffer(body) ? new Uint8Array(body) : JSON.stringify(body) }),
      });
      const set = response.headers.getSetCookie();
      if (set.length > 0) this.cookie = set.map((one) => one.split(';')[0]).join('; ');
      const said = await response.text();
      if (response.status === 429 && attempt < 25) {
        await new Promise((resolve) => setTimeout(resolve, 3000));
        continue;
      }
      let parsed: unknown = said;
      try {
        parsed = said === '' ? null : JSON.parse(said);
      } catch {
        // A file, not JSON.
      }
      return { status: response.status, body: parsed as T };
    }
  }
  /** A file as it is, byte for byte. */
  async bytes(path: string): Promise<Uint8Array> {
    const response = await fetch(`${this.base}${path}`, { headers: { cookie: this.cookie } });
    if (!response.ok) throw new Error(`got ${String(response.status)} for ${path}`);
    return new Uint8Array(await response.arrayBuffer());
  }
  async signIn(): Promise<void> {
    ok(await this.send('POST', '/api/v1/auth/login', { email: this.email, password: this.password }));
    this.csrf = ok(await this.send<{ data: { csrfToken: string } }>('GET', '/api/v1/bootstrap')).data.csrfToken;
  }
}
export function ok<T>(reply: Reply<T>): T {
  if (reply.status < 200 || reply.status > 299) throw new Error(`got ${String(reply.status)}: ${JSON.stringify(reply.body).slice(0, 2500)}`);
  return reply.body;
}
export async function until<T>(ask: () => Promise<T | undefined>, what: string, within = 60_000): Promise<T> {
  const giveUp = performance.now() + within;
  for (;;) {
    const found = await ask();
    if (found !== undefined) return found;
    if (performance.now() > giveUp) throw new Error(`gave up waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

const driver = async (name: string): Promise<unknown> => import(pathToFileURL(createRequire(join(REPO, 'apps', 'e2e', 'package.json')).resolve(name)).href);
/** One statement on the database's own server, outside any Adminium. */
async function sql(engine: Engine, statement: string): Promise<void> {
  if (engine === 'postgres') {
    const { default: pg } = (await driver('pg')) as { default: { Client: new (o: object) => { connect(): Promise<void>; query(s: string): Promise<unknown>; end(): Promise<void> } } };
    const client = new pg.Client({ connectionString: SERVERS.postgres });
    await client.connect();
    await client.query(statement).finally(() => client.end());
  } else {
    const mysql = (await driver('mysql2/promise')) as { createConnection(o: object): Promise<{ query(s: string): Promise<unknown>; end(): Promise<void> }> };
    const client = await mysql.createConnection({ uri: SERVERS.mysql });
    await client.query(statement).finally(() => client.end());
  }
}
/** An empty database for the business and one for Adminium's own, and what takes them away again. */
async function databases(engine: Engine, data: string, port: number): Promise<{ dsn: string; meta: string; drop: () => Promise<void> }> {
  if (engine === 'sqlite') {
    const { default: Database } = (await driver('better-sqlite3')) as { default: new (path: string) => { exec(s: string): void; close(): void } };
    const made = new Database(join(data, 'work.sqlite'));
    made.exec('PRAGMA journal_mode = WAL');
    made.close();
    return { dsn: `file:${join(data, 'work.sqlite')}`, meta: '', drop: async () => undefined };
  }
  const name = `books_contract_${String(port)}${process.env['CONTRACT_DB_SUFFIX'] ?? ''}`;
  const drop = async (): Promise<void> => {
    for (const one of [name, `${name}_meta`]) await sql(engine, `DROP DATABASE IF EXISTS ${one}`);
  };
  await drop();
  for (const one of [name, `${name}_meta`]) await sql(engine, `CREATE DATABASE ${one}`);
  const at = (database: string): string => Object.assign(new URL(SERVERS[engine]), { pathname: `/${database}` }).href;
  return { dsn: at(name), meta: at(`${name}_meta`), drop };
}

async function serve(env: Record<string, string>, trusted: readonly string[], load: readonly string[]) {
  const clockFile = join(env['CONTRACT_DATA']!, 'clock');
  const child: ChildProcess = spawn(process.execPath, [...[join(HERE, 'clock.mjs'), ...load].map((one) => `--import=${pathToFileURL(one).href}`), join(HERE, 'server.mjs')], {
    cwd: join(REPO, 'apps', 'e2e'),
    env: { ...process.env, NODE_OPTIONS: '', NODE_ENV: 'test', ADMINIUM_ADD_ON_DEV_TRUST: trusted.join(','), ADMINIUM_RATE_LIMIT_SCALE: '20', ADMINIUM_REPO: REPO, CONTRACT_CLOCK_FILE: clockFile, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let said = '';
  child.stdout?.on('data', (chunk: Buffer) => (said += chunk.toString()));
  child.stderr?.on('data', (chunk: Buffer) => (said += chunk.toString()));
  const stop = (): Promise<void> =>
    new Promise((resolve) => {
      if (child.exitCode !== null) return resolve();
      child.once('exit', () => resolve());
      child.kill('SIGTERM');
      setTimeout(() => child.kill('SIGKILL'), 5000).unref();
    });
  await until(async () => {
    if (child.exitCode !== null) throw new Error('the server went away');
    return said.includes('READY') ? true : undefined;
  }, 'the server', 180_000).catch(async (error: unknown) => {
    await stop();
    throw new Error(`${String(error)}\n${said.slice(-4000)}`);
  });
  return {
    pid: child.pid,
    log: () => said,
    stop,
    clock: async (at: number): Promise<void> => {
      const turn = randomUUID();
      writeFileSync(clockFile, `${String(at)} ${turn}`);
      child.kill('SIGUSR2');
      await until(async () => (existsSync(`${clockFile}.done`) && readFileSync(`${clockFile}.done`, 'utf8') === turn ? true : undefined), 'the clock');
    },
  };
}

export type World = Awaited<ReturnType<typeof openWorld>>;

export interface WorldOptions {
  now: number;
  port?: number;
  engine?: Engine;
  /** What is installed, in this order. Left out: the till, the shop, and the two add-ons that show the screens. */
  apps?: readonly Bundle[];
  addOns?: readonly Bundle[];
  /** Installed before the apps: an app may be built on them. */
  first?: readonly Bundle[];
  /** Loaded into the server before anything else: what stands in for a service on the internet. */
  load?: readonly string[];
}
export async function openWorld({ now, port = Number(process.env['CONTRACT_PORT'] ?? 47900), engine = 'sqlite', apps = [till(), shop()], addOns, first = [], load = [] }: WorldOptions) {
  const shown = addOns ?? (await Promise.all((['service', 'file'] as const).map((kind) => showingAddOn(kind))));
  const data = mkdtempSync(join(tmpdir(), 'books-console-'));
  const { dsn, meta, drop } = await databases(engine, data, port);
  const server = await serve({ CONTRACT_PORT: String(port), CONTRACT_ENGINE: engine, CONTRACT_DSN: dsn, CONTRACT_META: meta, CONTRACT_SECRET: randomBytes(32).toString('hex'), CONTRACT_DATA: data, CONTRACT_SEED: '1', CONTRACT_EMAIL: PERSON.email, CONTRACT_PASSWORD: PERSON.password, CONTRACT_NOW: String(now), TZ: 'UTC' }, [...first, ...shown].map((one) => one.key), load);
  const close = async (): Promise<void> => {
    await server.stop();
    await drop();
    rmSync(data, { recursive: true, force: true });
  };
  try {
    const base = `http://127.0.0.1:${String(port)}`;
    const owner = new Caller(base, PERSON.email, PERSON.password);
    await owner.signIn();
    const connection = ok(await owner.send<{ connections: { id: string }[] }>('GET', '/api/v1/connections')).connections[0]!.id;
    ok(await owner.send('PATCH', `/api/v1/connections/${connection}`, { timezone: 'UTC', currency: 'EUR' }));
    const upload = async (where: 'apps' | 'add-ons', bundle: Bundle): Promise<void> => void ok(await owner.send('POST', `/api/v1/${where}/upload?expectedSha512=${encodeURIComponent(bundle.integrity)}`, bundle.buffer));
    const addOn = async (one: Bundle): Promise<void> => {
      await upload('add-ons', one);
      const what = { key: one.key, version: one.version, attachTo: one.attachTo ?? [], ...(one.attachTo === undefined ? {} : { connectionId: connection }) };
      const { plan } = ok(await owner.send<{ plan: { checksum?: string; installable?: boolean } }>('POST', '/api/v1/add-ons/plan', what));
      if (plan.installable === false) throw new Error(`${one.key} cannot be installed: ${JSON.stringify(plan).slice(0, 3000)}`);
      ok(await owner.send('POST', '/api/v1/add-ons', { ...what, ...(plan.checksum === undefined ? {} : { planChecksum: plan.checksum }), publicAccess: true }));
    };
    for (const one of first) await addOn(one);
    for (const app of apps) {
      await upload('apps', app);
      const what = { key: app.key, version: app.version, connectionId: connection };
      const { plan } = ok(await owner.send<{ plan: { checksum?: string; installable: boolean; problems?: unknown } }>('POST', '/api/v1/apps/plan', what));
      if (!plan.installable) throw new Error(`${app.key} cannot be installed: ${JSON.stringify(plan).slice(0, 3000)}`);
      ok(await owner.send('POST', '/api/v1/apps/install', { ...what, planChecksum: plan.checksum, publicAccess: true }));
    }
    for (const one of shown) await addOn(one);
    const { model } = ok(await owner.send<{ model: { tables: { id: string; name: string }[] } }>('GET', `/api/v1/connections/${connection}/schema`));
    const at = (table: string): string => `/api/v1/data/${connection}/${encodeURIComponent(model.tables.find((one) => one.name === table)!.id)}`;
    const people: Caller[] = [owner];
    return {
      base,
      connection,
      owner,
      pid: server.pid,
      log: server.log,
      close,
      at,
      make: async (table: string, values: Row): Promise<number> => Number(ok(await owner.send<{ data: Row }>('POST', at(table), { values })).data['id']),
      change: async (table: string, id: number, values: Row): Promise<void> => void ok(await owner.send('PATCH', `${at(table)}/${String(id)}`, { values })),
      clock: async (moment: number): Promise<void> => {
        await server.clock(moment);
        // A clock that moved may have ended a session.
        for (const one of people) if ((await one.send('GET', '/api/v1/bootstrap')).status !== 200) await one.signIn();
      },
      /** Somebody with these roles. */
      hire: async (name: string, roles: readonly string[]): Promise<Caller> => {
        const all = ok(await owner.send<{ roles: { id: string; name: string }[] }>('GET', '/api/v1/roles')).roles;
        const ids = roles.map((role) => {
          const found = all.find((one) => one.name === role);
          if (found === undefined) throw new Error(`no role ${role} among ${all.map((one) => one.name).join(', ')}`);
          return found.id;
        });
        const [email, password] = [`${randomUUID().slice(0, 8)}@corner-cafe.dev`, `${randomUUID()}Aa1!`];
        const { invite } = ok(await owner.send<{ invite: { token: string } }>('POST', '/api/v1/users', { email, name, roleIds: ids }));
        const caller = new Caller(base, email, password);
        ok(await caller.send('POST', '/api/v1/auth/password/reset', { token: invite.token, newPassword: password }));
        await caller.signIn();
        people.push(caller);
        return caller;
      },
      /** The practice company, for an add-on's screens to find. */
      practice: async (): Promise<void> => {
        const { addOns } = ok(await owner.send<{ addOns: Row[] }>('GET', '/api/v1/add-ons'));
        const install = addOns.find((one) => one['key'] === SERVICE_ADD_ON || one['manifestKey'] === SERVICE_ADD_ON);
        const id = install?.['installId'] ?? install?.['id'];
        ok(await owner.send('POST', '/api/v1/books/demo', { install: id, company: 'corner-cafe', name: 'Corner Cafe Ltd' }));
      },
    };
  } catch (error) {
    await close();
    throw error;
  }
}
