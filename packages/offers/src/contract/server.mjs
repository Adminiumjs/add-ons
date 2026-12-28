/**
 * ONE ADMINIUM FOR THE CONTRACT: the BUILT server of a checkout
 * (`ADMINIUM_REPO`), composed the way `adminium start` composes it, over an
 * empty database of its own. Two of these on one database and one store are
 * two servers of one business: what the tests of two tills at once need.
 *
 * Told by its environment and by nothing else: CONTRACT_PORT,
 * CONTRACT_ENGINE, CONTRACT_DSN, CONTRACT_META (a store's address; absent, a
 * file in CONTRACT_DATA), CONTRACT_SECRET, CONTRACT_DATA, and CONTRACT_SEED
 * for the one that makes the first person and the connection. Mails end in a
 * post box at CONTRACT_PORT + 1, read at CONTRACT_PORT + 2.
 */
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const { ADMINIUM_REPO, CONTRACT_PORT, CONTRACT_ENGINE, CONTRACT_DSN, CONTRACT_META, CONTRACT_SECRET, CONTRACT_DATA, CONTRACT_SEED, CONTRACT_EMAIL, CONTRACT_PASSWORD } = process.env;
const port = Number(CONTRACT_PORT);
const host = '127.0.0.1';
const serverRoot = join(ADMINIUM_REPO, 'apps', 'server');
const require = createRequire(join(ADMINIUM_REPO, 'apps', 'e2e', 'package.json'));
const load = (path) => import(pathToFileURL(path).href);
const dist = (path) => load(join(serverRoot, 'dist', path));

const { loadCliEnv, openRuntime, composeServer } = await load(require.resolve('@adminium/server'));
const { hashPassword } = await dist('auth/passwords.js');
const { firstRun, createFirstSuperAdmin, settingsRepo } = await load(createRequire(join(serverRoot, 'package.json')).resolve('@adminium/meta'));

const env = loadCliEnv(
  { ADMINIUM_SECRET: CONTRACT_SECRET, ADMINIUM_PUBLIC_API_ORIGINS: 'self', ADMINIUM_TRUST_PROXY: 'on', ...(CONTRACT_META ? { ADMINIUM_META_URL: CONTRACT_META } : {}) },
  { port, host, dataDir: CONTRACT_DATA },
);
const runtime = await openRuntime(env, { blockLoopback: false });
if (CONTRACT_SEED) {
  await firstRun(runtime.metaStore.meta);
  await createFirstSuperAdmin(runtime.metaStore.meta, { email: CONTRACT_EMAIL, name: 'Contract', passwordHash: await hashPassword(CONTRACT_PASSWORD) });
  // Nothing here asks adminium.dev for anything.
  for (const key of ['addOns.catalogEnabled', 'apps.catalogEnabled', 'templates.catalogEnabled']) await settingsRepo(runtime.metaStore.meta).set(key, false, { updatedBy: null, at: Date.now() });
  // A customer's own page is answered, and the links in its mails lead back here.
  await settingsRepo(runtime.metaStore.meta).set('publicApi.enabled', true, { updatedBy: null, at: Date.now() });
  await settingsRepo(runtime.metaStore.meta).set('system.publicOrigin', `http://${host}:${port}`, { updatedBy: null, at: Date.now() });
}

// ── the post box ──
const { SMTPServer } = await load(require.resolve('smtp-server')).then((m) => (m.SMTPServer ? m : m.default));
const { simpleParser } = await load(require.resolve('mailparser')).then((m) => (m.simpleParser ? m : m.default));
const messages = [];
const smtp = new SMTPServer({
  authOptional: true,
  disabledCommands: ['AUTH', 'STARTTLS'],
  disableReverseLookup: true,
  logger: false,
  onData: (stream, session, done) => {
    simpleParser(stream).then((mail) => {
      messages.push({ to: session.envelope.rcptTo.map((one) => one.address), subject: mail.subject ?? '', html: mail.html || '', text: mail.text ?? '' });
      done();
    }, done);
  },
});
smtp.on('error', () => undefined);
await new Promise((resolve) => smtp.listen(port + 1, host, resolve));
const box = createServer((_request, response) => response.setHeader('content-type', 'application/json').end(JSON.stringify(messages)));
await new Promise((resolve) => box.listen(port + 2, host, resolve));

// The database's clock moves with this server's: a server whose clock is off from its database's sends nothing.
const asked = new WeakSet();
const { meta } = runtime.metaStore;
meta.db = meta.db.withPlugin({
  transformQuery: ({ node, queryId }) => {
    if (node.kind === 'RawNode' && /clock_timestamp|unix_timestamp/.test(node.sqlFragments.join(''))) asked.add(queryId);
    return node;
  },
  transformResult: async ({ queryId, result }) => (asked.has(queryId) ? { ...result, rows: result.rows.map((row) => ({ ...row, at: Number(row.at) + globalThis.contractAhead() })) } : result),
});

const { app } = await composeServer({
  env,
  metaStore: runtime.metaStore,
  manager: runtime.manager,
  runService: runtime.runService,
  applyService: runtime.applyService,
  allowed: runtime.allowed,
  collectStats: runtime.collectStats,
  staticRoot: join(ADMINIUM_REPO, 'apps', 'dashboard', 'dist'),
  logger: false,
  telemetry: false,
});
await app.ready();

if (CONTRACT_SEED) {
  const ask = async (method, url, cookie, payload) => {
    const reply = await app.inject({ method, url, headers: { host: `${host}:${port}`, ...(cookie ? { cookie } : {}) }, ...(payload === undefined ? {} : { payload }) });
    if (reply.statusCode >= 300) throw new Error(`${method} ${url}: ${reply.statusCode} ${reply.body.slice(0, 800)}`);
    return reply;
  };
  const login = await ask('POST', '/api/v1/auth/login', '', { email: CONTRACT_EMAIL, password: CONTRACT_PASSWORD });
  const cookie = [login.headers['set-cookie']].flat()[0].split(';')[0];
  await ask('PUT', '/api/v1/settings/email', cookie, { smtp: { host, port: port + 1, user: '', from: `Contract <${CONTRACT_EMAIL}>`, secure: false } });
  const { id } = (await ask('POST', '/api/v1/connections', cookie, { name: 'shop', engine: CONTRACT_ENGINE, dsn: CONTRACT_DSN })).json();
  await ask('POST', `/api/v1/connections/${id}/introspect`, cookie);
  for (let tries = 0; (await ask('GET', `/api/v1/connections/${id}`, cookie)).json().snapshot == null; tries += 1) {
    if (tries > 240) throw new Error('the database was never read');
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}
await app.listen({ port, host });
console.log('READY');

const stop = () => app.close().then(() => runtime.close()).then(() => process.exit(0), () => process.exit(0));
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
