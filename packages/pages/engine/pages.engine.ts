/**
 * PAGES AS IT IS BUILT, ON A REAL ADMINIUM, IN THE SITE FORMAT.
 *
 * Pages hands each page to Adminium's canvas, and writes every page as a
 * one-page site document (`landing` profile). On each database this run can
 * reach, with the sites switch on:
 *
 *  - the built package installs, and ships its sample file;
 *  - every page of that file is a site document Adminium's own checker takes
 *    for publishing, and adding the sample writes both pages and the funnel;
 *  - someone who may change pages, and nothing more, saves a site-format
 *    working copy through the data routes the canvas writes with (the
 *    add-on's kit), and reads the page's status, with the install the canvas
 *    names on Adminium's landing routes;
 *  - an Adminium whose landing block takes `format` publishes a site-format
 *    page and keeps an AI-marked one back; one that does not yet skips those
 *    two, by name.
 *
 * Run by `vitest.config.mjs` beside it, inside a built Adminium checkout
 * (`ADMINIUM_ENGINE`) with this repository built (`ADMINIUM_ADD_ONS_REPO`).
 */
/* global describe, it, expect, beforeAll, afterAll */

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

const ENGINE = process.env['ADMINIUM_ENGINE']!;
const helpers = await import(`${ENGINE}/apps/server/test/app-add-ons.helpers.ts`);
const auth = await import(`${ENGINE}/apps/server/test/auth-helpers.ts`);
const testing = await import(`${ENGINE}/apps/server/test/helpers.ts`);
const legs = await import(`${ENGINE}/apps/server/test/invoicing-install.helpers.ts`);
const kit = await import(`${ENGINE}/apps/server/test/add-ons/harness.ts`);
const compose = await import(`${ENGINE}/apps/server/src/compose.ts`);
const llmRuns = await import(`${ENGINE}/apps/server/src/llm/run-service.ts`);
const llmApply = await import(`${ENGINE}/apps/server/src/llm/apply-service.ts`);
const views = await import(`${ENGINE}/apps/server/src/public-api/runtime.ts`);
const rbac = await import(`${ENGINE}/apps/server/src/rbac/permissions.ts`);
const samples = await import(`${ENGINE}/apps/server/src/apps/sample-data.ts`);
const meta = await import(`${ENGINE}/packages/meta/dist/index.js`);
const site = await import(`${ENGINE}/packages/site/dist/index.js`);
const manifests = await import(`${ENGINE}/packages/manifest/dist/index.js`);

const built = kit.builtAddOn('pages') as { version: string; manifest: Doc; files: Record<string, string> } | null;
const sampleFile = (built?.manifest['sampleData'] as { file?: string } | undefined)?.file;
/** Whether this Adminium's landing block takes `format`: the site format for a landing add-on's pages. */
const takesSiteFormat = manifests.addOnLandingSchema.safeParse({ pages: 'pages', funnels: 'funnels', format: 2 }).success as boolean;

/** A one-page site document, as the canvas writes one: one heading, its words in English; marked as AI's work when asked. */
function page(heading: string, ai = false): Doc {
  return {
    v: 2,
    rev: 1,
    defaultLanguage: 'en-US',
    languages: ['en-US'],
    pages: [{ id: 'page', title: 'page.title', description: 'page.description', sections: [{ id: 'hero', kind: 'section', children: [{ id: 'hero-1', kind: 'text', as: 'heading', level: 1, text: 'hero.heading', ...(ai ? { ai: true } : {}) }] }] }],
    words: { 'en-US': { 'page.title': heading, 'page.description': `About ${heading}.`, 'hero.heading': heading } },
  };
}
const json = (value: unknown): unknown => (typeof value === 'string' ? JSON.parse(value) : value);

describe.skipIf(built === null)('Pages, as it is built', () => {
  it('ships the sample file its manifest names', () => {
    expect(sampleFile).toBe('seeds/pages.sample.json');
    expect(Object.keys(built?.files ?? {})).toContain(sampleFile);
  });

  it('writes every sample page as a site document Adminium takes for publishing', () => {
    const file = JSON.parse(built!.files[sampleFile!]!) as { tables: { ref: string; rows: Doc[] }[] };
    const rows = file.tables.find((table) => table.ref === 'pages')!.rows;
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      for (const copy of [row['draft'], row['published']].filter((one) => one !== null)) {
        const parsed = site.parseSite(copy, { profile: 'landing', mode: 'publish' });
        expect(parsed.ok ? [] : parsed.issues ?? parsed, String(row['slug'])).toEqual([]);
      }
    }
  });
});

describe.each(legs.LEGS as [string, boolean][])('Pages on Adminium’s canvas — %s', (dialect, available) => {
  const runs = available && built !== null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let h: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let composed: any;
  let pages = '';
  let pagesId = '';
  let cookie = '';
  let counts: Record<string, number> = {};

  const as = (method: 'GET' | 'POST' | 'PATCH', url: string, payload?: unknown) => composed.app.inject({ method, url, headers: { cookie }, ...(payload === undefined ? {} : { payload: payload as Doc }) });
  const make = (values: Doc) => as('POST', `/api/v1/data/${h.connectionId as string}/${pagesId}`, { values });
  const change = (key: unknown, values: Doc) => as('PATCH', `/api/v1/data/${h.connectionId as string}/${pagesId}/${String(key)}`, { values });
  const row = async (key: unknown): Promise<Doc> => (await h.rows(`SELECT * FROM ${pages} WHERE id = ${String(key)}`))[0] as Doc;
  /** A new page as a draft, as the add-on makes one; answers its key. */
  const draft = async (slug: string, copy: Doc): Promise<number> => {
    const made = await make({ name: `Page ${slug}`, slug, state: 'draft', language: 'en-US', draft: copy });
    expect(made.statusCode, made.body).toBeLessThan(300);
    return Number((made.json() as Doc).data.id);
  };

  beforeAll(async () => {
    if (!runs) return;
    h = await helpers.addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageAddOn(built!.manifest, { bundled: true, files: built!.files });
    const installed = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'pages', version: built!.version, attachTo: ['dashboard'] } });
    expect(installed.statusCode, installed.body).toBe(200);
    for (const record of await h.meta.db.selectFrom('adminium_app_tables').select(['appKey', 'ref', 'tableName']).execute()) if (record.appKey === 'pages' && record.ref === 'pages') pages = record.tableName;
    const runService = llmRuns.createRunService({ meta: h.meta });
    composed = await compose.composeServer({
      env: testing.makeEnv({ ADMINIUM_DATA_DIR: h.dataDir, HOST: '127.0.0.1', ADMINIUM_SECRET: testing.TEST_SECRET, ADMINIUM_EXPERIMENTAL_SITES: 'on' }),
      metaStore: { meta: h.meta, url: 'sqlite::memory:', engine: 'sqlite', source: 'embedded', close: async () => Promise.resolve() },
      manager: h.manager,
      runService,
      applyService: llmApply.createApplyService({ meta: h.meta, runService }),
      allowed: null,
      logger: false,
      telemetry: false,
    });
    await composed.app.ready();
    await composed.addOnsLoaded;
    await composed.jobs.worker.stop();
    composed.jobs.scheduler.stop();
    pagesId = (await views.createPublicViews(h.meta).viewFor(h.connectionId))!.table(pages).id;
    // Pat writes pages, as the add-on's editor role does; the role reaches nothing else.
    const user = await meta.usersRepo(h.meta).create({ email: 'pat@pages.example', name: 'Pat', passwordHash: await auth.adminPasswordHash() });
    const role = await meta.rolesRepo(h.meta).create({ slug: 'pages-pat', name: 'Pages Pat' });
    const grants = ['read', 'create', 'update'].map((action) => `table:${h.connectionId as string}:${pagesId}:${action}`);
    for (const one of rbac.matrixRowsFromGrants(grants).rows) await meta.permissionsRepo(h.meta).grant(role.id, one.resourceKind, one.resourceRef, one.actions as never);
    await meta.rolesRepo(h.meta).assignToUser(user.id, role.id);
    const login = await composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: '10.9.1.1', payload: { email: 'pat@pages.example', password: auth.ADMIN_PASSWORD } });
    expect(login.statusCode, login.body).toBe(200);
    cookie = auth.sessionCookie(login.headers['set-cookie']);
    counts = (await samples.createSampleDataService(h.sampleData).add((await samples.findSampleOwner(h.meta, 'pages', 'add-on'))!, { locale: 'en-US', userId: h.owner.id, userLabel: 'owner@test' })).counts;
  }, 600_000);

  afterAll(async () => {
    if (!runs) return;
    await composed?.app.close();
    await h?.close();
  });

  it.skipIf(!runs)('adds the sample: two pages in the site format, and the funnel', async () => {
    expect(counts).toEqual({ pages: 2, funnels: 1 });
    const stored = await h.rows(`SELECT slug, state, draft, published FROM ${pages} ORDER BY id`);
    expect(stored.map((one: Doc) => [one['slug'], one['state']])).toEqual([
      ['open-day', 'live'],
      ['fruehlingsangebot', 'draft'],
    ]);
    for (const one of stored) expect((json(one['draft']) as Doc)['v'], String(one['slug'])).toBe(2);
  });

  it.skipIf(!runs)('keeps a site-format working copy the canvas saves, as it was written', async () => {
    const key = await draft('canvas-draft', page('Open day'));
    const next = page('Open day at our Leeds showroom');
    const saved = await change(key, { draft: next });
    expect(saved.statusCode, saved.body).toBe(200);
    expect(json((await row(key))['draft'])).toEqual(next);
    // A working copy is never checked: AI's marks stay in it until a person has looked.
    const marked = await change(key, { draft: page('Open day', true) });
    expect(marked.statusCode, marked.body).toBe(200);
  });

  it.skipIf(!runs)('says where a page answers, with the install the canvas names on the landing routes', async () => {
    const key = await draft('status-page', page('Status'));
    const status = await as('GET', `/api/v1/landing/pages/status?page=${String(key)}&connectionId=${encodeURIComponent(h.connectionId as string)}`);
    expect(status.statusCode, status.body).toBe(200);
    const data = (status.json() as Doc).data;
    expect(typeof data.installId).toBe('string');
    expect(data.installId).not.toBe('');
    expect(data.page).toMatchObject({ key: String(key), slug: 'status-page', state: 'draft' });
  });

  it.skipIf(!runs || !takesSiteFormat)('publishes a site-format page (needs an Adminium whose landing block takes `format`)', async () => {
    const copy = page('Spring open day');
    const key = await draft('spring-open-day', copy);
    const live = await change(key, { state: 'live', published: copy });
    expect(live.statusCode, live.body).toBe(200);
    expect((await row(key))['state']).toBe('live');
    expect(json((await row(key))['published'])).toEqual(copy);
  });

  it.skipIf(!runs || !takesSiteFormat)('keeps back a page AI marked until a person has looked (needs an Adminium whose landing block takes `format`)', async () => {
    const copy = page('Marked', true);
    const key = await draft('marked-page', copy);
    const refused = await change(key, { state: 'live', published: copy });
    expect(refused.statusCode).toBeGreaterThanOrEqual(400);
    expect((JSON.parse(refused.body as string) as Doc).error?.details?.reason).toBe('landing-marked');
    expect((await row(key))['state']).toBe('draft');
  });
});
