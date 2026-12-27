/**
 * THE CONTRACT'S ADMINIUM: a built checkout (`ADMINIUM_REPO`) on SQLite with
 * the practice apps and the add-ons that show the screens, uploaded as an
 * operator uploads them. Everything is said over HTTP, as the dashboard says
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
import { FILE_ADD_ON, SAMPLES, SERVICE_ADD_ON, shop, showingAddOn, till } from './practice.ts';

export const REPO = process.env['ADMINIUM_REPO'] ?? '';
/** Not from an address: beside a page's window an address is the window's. */
const HERE = import.meta.dirname;
export type Row = Record<string, unknown>;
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

async function serve(env: Record<string, string>) {
  const clockFile = join(env['CONTRACT_DATA']!, 'clock');
  const child: ChildProcess = spawn(process.execPath, [`--import=${pathToFileURL(join(HERE, 'clock.mjs')).href}`, join(HERE, 'server.mjs')], {
    cwd: join(REPO, 'apps', 'e2e'),
    env: { ...process.env, NODE_OPTIONS: '', NODE_ENV: 'test', ADMINIUM_ADD_ON_DEV_TRUST: [SERVICE_ADD_ON, FILE_ADD_ON, ...SAMPLES].join(','), ADMINIUM_RATE_LIMIT_SCALE: '20', ADMINIUM_REPO: REPO, CONTRACT_CLOCK_FILE: clockFile, ...env },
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

export async function openWorld({ now, port = Number(process.env['CONTRACT_PORT'] ?? 47900), samples = false }: { now: number; port?: number; samples?: boolean }) {
  const data = mkdtempSync(join(tmpdir(), 'books-console-'));
  const e2e = createRequire(join(REPO, 'apps', 'e2e', 'package.json'));
  const { default: Database } = (await import(pathToFileURL(e2e.resolve('better-sqlite3')).href)) as { default: new (path: string) => { exec(s: string): void; close(): void } };
  const made = new Database(join(data, 'work.sqlite'));
  made.exec('PRAGMA journal_mode = WAL');
  made.close();
  const server = await serve({ CONTRACT_PORT: String(port), CONTRACT_ENGINE: 'sqlite', CONTRACT_DSN: `file:${join(data, 'work.sqlite')}`, CONTRACT_META: '', CONTRACT_SECRET: randomBytes(32).toString('hex'), CONTRACT_DATA: data, CONTRACT_SEED: '1', CONTRACT_EMAIL: PERSON.email, CONTRACT_PASSWORD: PERSON.password, CONTRACT_NOW: String(now), TZ: 'UTC' });
  const close = async (): Promise<void> => {
    await server.stop();
    rmSync(data, { recursive: true, force: true });
  };
  try {
    const base = `http://127.0.0.1:${String(port)}`;
    const owner = new Caller(base, PERSON.email, PERSON.password);
    await owner.signIn();
    const connection = ok(await owner.send<{ connections: { id: string }[] }>('GET', '/api/v1/connections')).connections[0]!.id;
    ok(await owner.send('PATCH', `/api/v1/connections/${connection}`, { timezone: 'UTC', currency: 'EUR' }));
    const upload = async (where: 'apps' | 'add-ons', bundle: Bundle): Promise<void> => void ok(await owner.send('POST', `/api/v1/${where}/upload?expectedSha512=${encodeURIComponent(bundle.integrity)}`, bundle.buffer));
    for (const app of [till(), shop()]) {
      await upload('apps', app);
      const what = { key: app.key, version: app.version, connectionId: connection };
      const { plan } = ok(await owner.send<{ plan: { checksum?: string; installable: boolean; problems?: unknown } }>('POST', '/api/v1/apps/plan', what));
      if (!plan.installable) throw new Error(`${app.key} cannot be installed: ${JSON.stringify(plan).slice(0, 3000)}`);
      ok(await owner.send('POST', '/api/v1/apps/install', { ...what, planChecksum: plan.checksum, publicAccess: true }));
    }
    for (const kind of ['service', 'file', ...(samples ? SAMPLES : [])] as const) {
      const addOn = await showingAddOn(kind);
      await upload('add-ons', addOn);
      const what = { key: addOn.key, version: addOn.version, attachTo: [] };
      const { plan } = ok(await owner.send<{ plan: { checksum?: string; installable?: boolean } }>('POST', '/api/v1/add-ons/plan', what));
      if (plan.installable === false) throw new Error(`${addOn.key} cannot be installed: ${JSON.stringify(plan).slice(0, 3000)}`);
      ok(await owner.send('POST', '/api/v1/add-ons', { ...what, ...(plan.checksum === undefined ? {} : { planChecksum: plan.checksum }), publicAccess: true }));
    }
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
      make: async (table: string, values: Row): Promise<number> => Number(ok(await owner.send<{ data: Row }>('POST', at(table), { values })).data['id']),
      change: async (table: string, id: number, values: Row): Promise<void> => void ok(await owner.send('PATCH', `${at(table)}/${String(id)}`, { values })),
      clock: async (moment: number): Promise<void> => {
        await server.clock(moment);
        // A clock that moved may have ended a session.
        for (const one of people) if ((await one.send('GET', '/api/v1/bootstrap')).status !== 200) await one.signIn();
      },
      /** Somebody with these roles, and with the add-ons' pages where they may open them. */
      hire: async (name: string, roles: readonly string[], pages = false): Promise<Caller> => {
        const all = ok(await owner.send<{ roles: { id: string; name: string }[] }>('GET', '/api/v1/roles')).roles;
        const ids = roles.map((role) => {
          const found = all.find((one) => one.name === role);
          if (found === undefined) throw new Error(`no role ${role} among ${all.map((one) => one.name).join(', ')}`);
          return found.id;
        });
        if (pages) {
          const role = ok(await owner.send<{ id: string }>('POST', '/api/v1/roles', { name: `${name} opens the pages` }));
          const grants = ['start', 'documents', 'matching', 'switches'].map((page) => `page:${SERVICE_ADD_ON}-${page}:view`);
          ok(await owner.send('PUT', `/api/v1/roles/${role.id}/permissions`, { grants }));
          ids.push(role.id);
        }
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
