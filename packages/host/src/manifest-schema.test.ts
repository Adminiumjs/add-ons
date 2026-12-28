/**
 * EVERY MANIFEST IN THIS REPO, PUT THROUGH THE REAL VALIDATOR.
 *
 * ── WHAT THIS EXISTS TO STOP, WHICH ALREADY HAPPENED ────────────────────────
 *
 * Each add-on carries a `manifest.test.ts` that checks the `addOn` block's
 * rules by issue code, restated by hand, because this repo is not the product's
 * repo and `@adminium/manifest` is not on a registry. Restating a schema is a
 * copy, and a copy with nothing watching it drifts — that is the same argument
 * `host-mirror.test.ts` was written for, one file over, and it came true the
 * same way.
 *
 * The personalizer's manifest declared its two dashboard mounts as bare `{
 * "table": "products" }` / `{ "table": "order_lines" }`, which is how the
 * dashboard mount reads in prose. `attachTargetSchema` REQUIRES `app` — `"*"`
 * is the value it provides for a target that is not host-specific, and a
 * dashboard mount is exactly that — so `validateManifest` returned `ok: false`
 * on two paths. Its own suite asserted `attaches` EQUALLED the invalid array,
 * so the gate was green precisely because it had written the defect down as the
 * expectation. A third issue nobody had found sat underneath: `default_finish`
 * was declared `"type": "text"`, which is not one of the six the settings union
 * carries.
 *
 * A hand-restated rule can only ever catch what its author already knew. This
 * runs the actual code the product runs.
 *
 * ── AN ORDINARY DEVDEPENDENCY NOW (changed 2026-08-15) ──────────────────────
 *
 * This used to load the validator from a SIBLING CHECKOUT by path, because
 * `@adminium/manifest` was on no registry and could not be installed from a
 * path either: its `package.json` declares `zod: "catalog:"` and
 * `@adminium/add-on-contracts: "workspace:*"`, two pnpm protocols npm does not
 * understand. The cost was that a clean clone — and CI — had no product beside
 * it, so this entire block SKIPPED. The suite written to catch a drifting
 * hand-restated schema was the one not running where drift lands.
 *
 * The fix this file asked for was taken: both packages published 2026-08-14.
 * `@adminiumjs/manifest@0.2.1` ships FULLY RESOLVED ranges — `zod: "^4.4.3"`,
 * `@adminium/add-on-contracts: "npm:@adminiumjs/add-on-contracts@0.2.1"` —
 * because the publisher rewrites both protocols on the way out. So it installs
 * like anything else, and this suite can no longer silently not run.
 *
 * NOTE THE SCOPE: the published name is `@adminiumjs/manifest`, NOT
 * `@adminium/manifest` — `npm view @adminium/…` always 404s and means nothing.
 * It is a devDependency and must stay one: `purity.test.ts` forbids a runtime
 * dependency here, because every add-on would inherit it as a runtime
 * dependency its host does not have.
 *
 * THE HOST APPS below are a different question and still skip. `print-shop` and
 * `maker-shop` are standalone repos, not published packages, so there is
 * nothing to install and a sibling checkout is still the only way to read them.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { satisfiesSemverRange, validateManifest } from '@adminiumjs/manifest';
import { describe, expect, it } from 'vitest';

/** `packages/` — this repo's own, holding one directory per add-on. */
const PACKAGES = fileURLToPath(new URL('../..', import.meta.url));

/**
 * `ValidateManifestResult` is a DISCRIMINATED UNION — `issues` exists only on
 * the `ok: false` branch. The hand-rolled `{ ok: boolean; issues?: … }` this
 * file used to declare was looser than the real thing and would have accepted
 * `result.issues` on a success, which is precisely the class of drift the suite
 * exists to stop. Narrow instead of optional-chaining.
 */
function issuesOf(result: ReturnType<typeof validateManifest>) {
  return result.ok ? [] : result.issues;
}

/**
 * The issues, spelled out, because the assertion's own diff does not.
 *
 * `toEqual([])` against a one-element array prints `expected [ { …(2) } ] to
 * deeply equal []` — the path and the message, which are the only two things
 * a reader needs, are exactly what vitest elides. This turned a two-minute
 * diagnosis into a ten-minute one on 2026-09-10, when the answer was a single
 * line the validator had already written.
 *
 * It also names the ONE failure that is expected and temporary. A contract
 * this repo has bought but npm has not published yet fails here on purpose:
 * the vendored registry knows `document-render`, the installed
 * `@adminiumjs/manifest` does not, and the gap closes when the owner releases
 * the contract packages and the lockfile is refreshed — with NO source change,
 * which is the whole point of that release order and the reason this helper
 * explains the red rather than tolerating it.
 */
function whyRejected(result: ReturnType<typeof validateManifest>, what: string, floor?: string): string {
  const issues = issuesOf(result);
  if (issues.length === 0) return what;
  const lines = issues.map((issue) => `  ${issue.path}: ${issue.message}`).join('\n');
  const pending = issues.some((issue) => issue.path.startsWith('addOn.provides'))
    ? '\n  → a `provides` refusal is EXPECTED until 34-T07 releases @adminiumjs/manifest' +
      ' with the new contract in its registry, and the lockfile is refreshed.'
    : newerThanInstalled(floor) && issues.every((issue) => issue.message.startsWith('Unrecognized key'))
      ? `\n  → EXPECTED while the installed @adminiumjs/manifest (${INSTALLED}) is older than this` +
        ` manifest's floor (${String(floor)}): it does not know the newer words yet. It closes when` +
        " this repo's pins are raised to that release and the lockfile is refreshed."
      : '';
  return `${what}:\n${lines}${pending}`;
}

/** The version of the validator this suite runs, read from the package it imported. */
const INSTALLED = (
  JSON.parse(readFileSync(join(dirname(createRequire(import.meta.url).resolve('@adminiumjs/manifest')), '..', 'package.json'), 'utf8')) as { version: string }
).version;

/** Whether a manifest's floor is a release after the installed validator's own. */
function newerThanInstalled(floor: string | undefined): boolean {
  if (floor === undefined) return false;
  const parts = (version: string) => version.split(/[.-]/).slice(0, 3).map(Number);
  const [a, b] = [parts(floor), parts(INSTALLED)];
  for (let i = 0; i < 3; i += 1) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  return false;
}

/** Every `manifest.json` this repo ships, by the package that owns it. */
function manifests(): { pkg: string; manifest: unknown }[] {
  return readdirSync(PACKAGES, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => ({ pkg: entry.name, file: join(PACKAGES, entry.name, 'manifest.json') }))
    .filter((entry) => existsSync(entry.file))
    .map((entry) => ({
      pkg: entry.pkg,
      manifest: JSON.parse(readFileSync(entry.file, 'utf8')) as unknown,
    }));
}

/** The validator of an add-on: the copy in its own folder when it names a newer release than this one, else this package's. */
async function validatorOf(pkg: string): Promise<typeof validateManifest> {
  const at = createRequire(join(PACKAGES, pkg, 'package.json')).resolve('@adminiumjs/manifest');
  return ((await import(pathToFileURL(at).href)) as { validateManifest: typeof validateManifest }).validateManifest;
}

/**
 * Add-ons with a contract or a word (`connect.accessUrl`) no released validator
 * knows yet, and the one place in their manifest it stumbles over. Such an add-on is held back.
 */
const AHEAD: Readonly<Record<string, string>> = { 'accounting-datev': 'addOn.provides.0.contract', 'accounting-quickbooks': 'addOn.connect', 'accounting-xero': 'addOn.connect' };

describe('the manifests pass @adminiumjs/manifest itself', () => {
  it.each(manifests().filter((one) => !(one.pkg in AHEAD)))('$pkg validates against the frozen v1 schema', async ({ pkg, manifest }) => {
    const result = (await validatorOf(pkg))(manifest);
    const floor = (manifest as { compatibility?: { minAdminiumVersion?: string } }).compatibility?.minAdminiumVersion;
    expect(issuesOf(result), whyRejected(result, 'the real validator rejects this manifest', floor)).toEqual(
      [],
    );
    expect(result.ok).toBe(true);
  });

  it.each(Object.entries(AHEAD))('%s waits for a release that knows its contract, and for nothing else', async (pkg, path) => {
    const { manifest } = manifests().find((one) => one.pkg === pkg)!;
    expect(issuesOf((await validatorOf(pkg))(manifest)).map((issue) => issue.path), 'once this is empty, take it out of AHEAD').toEqual([path]);
    const held = JSON.parse(readFileSync(join(PACKAGES, pkg, 'package.json'), 'utf8')) as { heldBack?: string };
    expect(held.heldBack, `${pkg} is released although no released Adminium takes it`).toBeTruthy();
  });

  /**
   * THE GATE, PROVED — because a validator nobody has watched reject something
   * is a validator that might not be wired up at all. This is the exact shape
   * the personalizer shipped: a dashboard mount naming a table and no app.
   */
  it('rejects the attach target this repo actually shipped', () => {
    const [first] = manifests();
    const broken = structuredClone(first!.manifest) as {
      addOn: { attaches: unknown[] };
    };
    broken.addOn.attaches = [{ table: 'products' }];

    const result = validateManifest(broken);
    expect(result.ok).toBe(false);
    expect(issuesOf(result).some((issue) => issue.path.startsWith('addOn.attaches'))).toBe(true);
  });
});

/**
 * ── A MANIFEST IS ONLY VALID *SOMEWHERE* ────────────────────────────────────
 *
 * The block above validates each manifest ALONE, and alone is not how the
 * installer calls it. Two of the v1 rules — ATTACH_TARGET_UNKNOWN and
 * SCOPE_OUT_OF_RANGE — are questions about the app the add-on is being
 * installed INTO, and `validateManifest` skips both when it is not told which
 * app that is. So a manifest can pass here and be rejected on the way in.
 *
 * IT ALREADY WAS. The Live Personalizer's `attaches` names two apps, and it
 * asked for `records:order_lines:read`. `maker` has an `order_lines` table;
 * `printing` does not — its line is a `job` — so installing it into the Print
 * Shop returned SCOPE_OUT_OF_RANGE on `addOn.scopes.1`. Everything in this repo
 * was green: the add-on's own suite asserted the scope list it shipped, and the
 * gate one block up asked the validator a question that could not see the app.
 * An add-on that declares it runs in two apps and cannot install in one of them
 * is the same failure as the contract defect this wave opened with — a claim
 * about portability that nothing had ever tried.
 *
 * So this block asks the question the installer asks: for EVERY app an add-on
 * attaches to, is this manifest installable THERE. The host app's table list
 * comes from the host's own `manifest.json` in its sibling checkout — the app
 * is authoritative about its own schema, the same direction `host-mirror.test.ts`
 * reads in — and `knownAppKeys` is the set of apps actually checked out, so an
 * `attaches` entry naming an app nobody has is reported rather than skipped.
 *
 * `app: "*"` targets are not validated against a host: they are the generated
 * dashboard, whose tables are whatever the shop's own schema turned out to be.
 *
 * It skips cleanly, like every other cross-repo guard here: a clean clone with
 * no hosts beside it says what it looked for and passes.
 */
interface HostApp {
  name: string;
  key: string;
  /** The app's own `version`, as its checked-out manifest declares it (`null` when it declares none). */
  version?: string | null;
  tables: readonly string[];
  /**
   * The slots this app's build actually mounts — its own `HOSTED_SLOTS` — or
   * `undefined` for an app that HAS NO ADD-ON SEAM AT ALL.
   *
   * ── WHY THE THIRD STATE EXISTS (added 2026-08-28, wave 6) ────────────────
   *
   * This was `readonly string[]`, and the two states it could express were "the
   * slots this host mounts" and "we could not parse them" — both spelled `[]`.
   * That was true of every app anybody had put in `HOST_ROOTS`, because the two
   * demo shops were built as add-on hosts from the first day.
   *
   * `holiday-calendars` attaches to `hr` (people-ops) and `clinic` (clinic-desk).
   * Both are real apps with real manifests and real tables; neither has a
   * `src/add-ons/` directory, because nothing has retrofitted the host seam into
   * them yet — the add-on RUNTIME does not exist, and that retrofit is its
   * own task. So there are now three genuinely different things to say:
   *
   *   a list        — this app mounts these slots;
   *   `[]`          — it has a `slots.ts` and nothing came out of it, which is a
   *                   PARSE FAILURE and must fail loudly, because a guard that
   *                   silently read zero slots passes everything below it;
   *   `undefined`   — it has no add-on seam, so "which slots does it mount" is
   *                   not a question with an answer yet.
   *
   * Collapsing the last two would have meant either a false red (an app failing
   * for not having a file it was never given) or a false green (a parse failure
   * excused as an absence). The third state is what keeps both honest, and the
   * apps in it are NAMED by their own case below rather than skipped in silence.
   */
  hostedSlots: readonly string[] | undefined;
  /**
   * THE ADD-ON KEYS THIS HOST READS DATA FROM, which is the SECOND way an
   * add-on can draw something in an app (see `emptyAttachClaims`).
   *
   * An add-on that fills a working surface proves its presence by the slot it
   * fills. A DATA PACK has no working surface to fill: it hands the host an
   * array through a plain exported function and the HOST renders it, at the
   * mount site, into the host's own records. `holiday-calendars` is the first
   * of those, and it is why this field exists — its entire slot footprint is
   * `settings.add-on.panel`, and by slots alone it is indistinguishable from
   * the defect the gate below was written to catch.
   *
   * The evidence is an IMPORT, and it is deliberately narrow: a host module
   * outside `vendor/` importing a binding OTHER THAN `register` from an
   * add-on's vendored entry. `register` is excluded because every host imports
   * it for every add-on — counting it would make this field true of everything
   * and prove nothing at all.
   */
  readsDataFrom: readonly string[];
  /**
   * THE ADD-ON KEYS THIS APP'S OWN TABLES LINK INTO (`rules.addOnLink`), the
   * THIRD way an add-on is used in an app. The app's rows name the add-on's
   * rows and Adminium reads them across: Maker Shop's closures link to
   * Holiday Calendars' holidays, and "Add as a closure" is the app's own
   * action. Read from the app's manifest, which is where that link is declared.
   */
  linksInto?: readonly string[];
  /**
   * THE ADD-ON KEYS THIS APP'S MANIFEST NAMES AS DRAWING ONE OF ITS DOCUMENTS
   * (`documents[].addOn`), the FOURTH way an add-on is used in an app. The app
   * declares the document (a label sheet over its `order_lines`, a receipt over
   * its `orders`) and asks Adminium to draw it; Adminium has it drawn by that
   * add-on while the add-on is attached to the app and switched on. No slot is
   * involved at either end, so by slots alone this is indistinguishable from an
   * empty claim. Read from the app's manifest, which is where it is declared.
   */
  documentsBy?: readonly string[];
  /** The add-on keys this app's manifest REQUIRES (`addOns.requires[].key`). */
  requires?: readonly string[];
}

/**
 * The string literals of a top-level `export const NAME = [ … ] as const`,
 * comments stripped first so a slot id quoted in prose is never read as code.
 *
 * The same shape `host-mirror.test.ts` uses, and for the same reason: reading a
 * sibling repo's declarations with the TypeScript compiler API would make this
 * suite depend on being able to typecheck a different repo.
 */
function constArrayIn(path: string, name: string): string[] | undefined {
  // A MISSING FILE IS NOT AN EMPTY LIST. See `HostApp.hostedSlots`: an app with
  // no add-on seam and an app whose seam this cannot read need different
  // answers, and this is the only place that can tell them apart.
  if (!existsSync(path)) return undefined;
  const source = readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '\n')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
  const match = new RegExp(`export const ${name} = \\[([\\s\\S]*?)\\]`).exec(source);
  if (match === null) return [];
  return [...match[1]!.matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]!);
}

/**
 * Which add-ons a host READS, as opposed to which it mounts.
 *
 * Reads every `.ts`/`.tsx` under the host's own `src/add-ons/` EXCEPT the
 * vendored tree — a vendored file importing its own sibling says nothing about
 * the host — and returns the add-on keys it pulls a non-`register` binding from.
 *
 * Text, not types, for the same reason `constArrayIn` is: this suite must not
 * depend on being able to typecheck a different repo. Comments are stripped
 * first, so the sentence in a host's `registry.ts` EXPLAINING that it imports
 * `nonWorkingDays` does not itself count as importing it — which it otherwise
 * would, and that is exactly the kind of false green this file exists to refuse.
 */
function dataReadersIn(root: string): string[] {
  const dir = join(root, 'src', 'add-ons');
  if (!existsSync(dir)) return [];
  const walk = (at: string): string[] =>
    readdirSync(at, { withFileTypes: true }).flatMap((entry) => {
      if (entry.name === 'vendor') return [];
      const full = join(at, entry.name);
      if (entry.isDirectory()) return walk(full);
      return /\.(ts|tsx)$/.test(entry.name) && !entry.name.includes('.test.') ? [full] : [];
    });
  const keys = new Set<string>();
  for (const file of walk(dir)) {
    const code = readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '\n')
      .replace(/(^|[^:])\/\/.*$/gm, '$1');
    for (const m of code.matchAll(
      /import\s*\{([^}]*)\}\s*from\s*['"][^'"]*vendor\/([a-z][a-z0-9-]*)\/[^'"]*['"]/g,
    )) {
      const key = m[2]!;
      if (key === 'host') continue;
      const bound = m[1]!
        .split(',')
        .map((part) => part.replace(/\btype\b/g, '').split(/\bas\b/)[0]!.trim())
        .filter((part) => part.length > 0);
      if (bound.some((name) => name !== 'register')) keys.add(key);
    }
  }
  return [...keys].sort();
}

const HOST_ROOTS: readonly { name: string; root: string }[] = [
  {
    name: 'print-shop',
    root:
      process.env.ADMINIUM_PRINT_SHOP ??
      fileURLToPath(new URL('../../../../print-shop', import.meta.url)),
  },
  {
    name: 'maker-shop',
    root:
      process.env.ADMINIUM_MAKER_SHOP ??
      fileURLToPath(new URL('../../../../maker-shop', import.meta.url)),
  },
  /*
   * ── THE TWO APPS THAT ARE TARGETS WITHOUT BEING HOSTS ────────────────────
   *
   * [Added 2026-08-28, wave 6.] `holiday-calendars` attaches to `hr` and
   * `clinic`, and until these two lines existed the stray case below reported
   * that claim as unverifiable — correctly, since neither app was checked out
   * as far as this suite knew, and an `attaches` entry naming an app nobody has
   * is a claim nothing can test.
   *
   * They ARE checked out; nobody had told this file about them. Adding them buys
   * the check that matters for a manifest: `validateManifest` runs against each
   * app's OWN declared tables, so a scope naming a table people-ops has not got
   * is refused here rather than by an installer. What it does NOT buy is the
   * attach-surface gate, because neither app mounts add-on slots yet — see
   * `HostApp.hostedSlots`.
   */
  {
    name: 'people-ops',
    root:
      process.env.ADMINIUM_PEOPLE_OPS ??
      fileURLToPath(new URL('../../../../people-ops', import.meta.url)),
  },
  {
    name: 'clinic-desk',
    root:
      process.env.ADMINIUM_CLINIC_DESK ??
      fileURLToPath(new URL('../../../../clinic-desk', import.meta.url)),
  },
  /*
   * ── THE FIRST HOST THAT MOUNTS A STRICT SUBSET ───────────────────────────
   *
   * [Added 2026-08-28, wave 6.] `factory-ops` — app key `factory` — hosts
   * `order.dispatch.actions` and `settings.add-on.panel` and nothing else: its
   * manifest declares one frontend, `side: "staff"`, so the carrier's two
   * customer-facing fills have nowhere to draw and never render there.
   *
   * That is worth a line of its own because it is the case the attach-surface
   * gate below was written for and had never met. `print-shop` and `maker-shop`
   * both mount a superset of what the carrier fills, so "attaches to an app it
   * can work in" and "attaches to an app that mounts everything it fills" gave
   * the same answer in both. Here they diverge, and the gate's own rule — an
   * add-on must fill at least one slot the host mounts BEYOND the add-on's own
   * management surface — is the one that turns out to be right.
   */
  {
    name: 'factory-ops',
    root:
      process.env.ADMINIUM_FACTORY_OPS ??
      fileURLToPath(new URL('../../../../factory-ops', import.meta.url)),
  },
  /*
   * ── AND THE OTHER HALF OF THAT SUBSET ────────────────────────────────────
   *
   * [Added 2026-08-28, wave 6.] `ecommerce-storefront` — app key
   * `ecommerce-shop` — is `factory-ops`'s mirror image. Its manifest declares
   * one frontend, `side: "customer"`, so it hosts `checkout.delivery.methods`
   * and `order.dispatch.panel` and CANNOT host `order.dispatch.actions`: that
   * is somebody standing in a warehouse, and this app has no screen where that
   * person works.
   *
   * The two together are what makes the attach-surface gate below worth having
   * rather than merely true. One host mounting a strict subset could be a host
   * that had not finished; two hosts mounting COMPLEMENTARY subsets of one
   * add-on's four fills, with no change to a line of that add-on, is
   * app-neutrality demonstrated from both ends.
   */
  {
    name: 'ecommerce-storefront',
    root:
      process.env.ADMINIUM_ECOMMERCE_STOREFRONT ??
      fileURLToPath(new URL('../../../../ecommerce-storefront', import.meta.url)),
  },
  /*
   * ── THE HELP DESK ────────────────────────────────────────────────────────
   *
   * [Added 2026-09-01; changed 2026-12-13.] `support-desk` — app key
   * `helpdesk`. Its 0.1 line was the carrier's first host of the inbound
   * direction (a returns wizard mounting `record.actions`). Its 0.2.0 line
   * moves returns out of the app, so the carrier no longer attaches to it.
   * Holiday Calendars does instead: the desk's `closed_days` rows link to the
   * add-on's holiday rows, and its reply-time clock skips them.
   *
   * THE CI WORKFLOW GAINS ITS CHECKOUT IN THE SAME CHANGE AS THIS ENTRY. The
   * two hosts above were registered here and nobody came back to `ci.yml` the
   * same day; the omission is written up at length in that file, and this
   * entry is the first to apply its own lesson.
   */
  {
    name: 'support-desk',
    root:
      process.env.ADMINIUM_SUPPORT_DESK ??
      fileURLToPath(new URL('../../../../support-desk', import.meta.url)),
  },
  /*
   * ── TWO MORE TARGETS, BOTH READING AN ADD-ON WITHOUT A SEAM ──────────────
   *
   * `holiday-calendars` attaches to the Client Portal (app key `clients`),
   * which reads the add-on's public `days` setting from the config Adminium
   * gives its staff screens; `barcode-labels` attaches to Point of Sale (app
   * key `pos`), which maps its own `menu_items.barcode` column onto the label
   * sheet through a document profile. Neither app mounts add-on slots, so both
   * are checked for installability and named by the case below — and both are
   * checked out in CI in the same change as these two entries.
   */
  {
    name: 'client-portal',
    root:
      process.env.ADMINIUM_CLIENT_PORTAL ??
      fileURLToPath(new URL('../../../../client-portal', import.meta.url)),
  },
  {
    name: 'point-of-sale',
    root:
      process.env.ADMINIUM_POINT_OF_SALE ??
      fileURLToPath(new URL('../../../../point-of-sale', import.meta.url)),
  },
  /*
   * AND A THIRD. `holiday-calendars` attaches to online ordering (app key
   * `ordering`), which reads the same public `days` setting as the portal and
   * writes a closure row through the data API on a staff click. It mounts no
   * add-on slots either, so it is checked for installability and named by the
   * case below — and it is checked out in CI in the same change as this entry.
   */
  {
    name: 'online-ordering',
    root:
      process.env.ADMINIUM_ONLINE_ORDERING ??
      fileURLToPath(new URL('../../../../online-ordering', import.meta.url)),
  },
  /*
   * Hotel takes Inventory (the linen a check-out sends to the laundry) and
   * Offers & gift cards (a code on a stay, a gift card at the desk). Both
   * attach to every app, so no range names it — it is here so that an add-on
   * whose shapes or roles stop fitting a real app that leans on them is told
   * by that app's own manifest.
   */
  {
    name: 'hotel-reservations',
    root:
      process.env.ADMINIUM_HOTEL_RESERVATIONS ??
      fileURLToPath(new URL('../../../../hotel-reservations', import.meta.url)),
  },
  /*
   * Bookings (`bookings`, Lumen Studio) links its closures to Holiday
   * Calendars' rows from its 0.2.0 line: a forward claim until that line is on
   * its `main` (see `FORWARD_ATTACHES`).
   */
  {
    name: 'booking-scheduler',
    root:
      process.env.ADMINIUM_BOOKING_SCHEDULER ??
      fileURLToPath(new URL('../../../../booking-scheduler', import.meta.url)),
  },
  /*
   * Fitness Studio (`fitness`) copies the days its staff pick from Holiday
   * Calendars into its own closures, and leans on Offers for its packs. It
   * mounts no add-on slots, so it is checked for installability.
   */
  {
    name: 'fitness-studio',
    root:
      process.env.ADMINIUM_FITNESS_STUDIO ??
      fileURLToPath(new URL('../../../../fitness-studio', import.meta.url)),
  },
  /*
   * Tours (`tours`) and Clubs (`clubs`) link their closures to Holiday
   * Calendars' rows from their first release. Neither mounts add-on slots.
   */
  {
    name: 'tours',
    root:
      process.env.ADMINIUM_TOURS ??
      fileURLToPath(new URL('../../../../tours', import.meta.url)),
  },
  {
    name: 'clubs-associations',
    root:
      process.env.ADMINIUM_CLUBS_ASSOCIATIONS ??
      fileURLToPath(new URL('../../../../clubs-associations', import.meta.url)),
  },
];

/** The checked-out directory a host name stands for. */
function rootOf(name: string): string {
  return HOST_ROOTS.find((entry) => entry.name === name)!.root;
}

/** Each host app that is actually checked out, read from its own manifest. */
function hostApps(): HostApp[] {
  const out: HostApp[] = [];
  for (const { name, root } of HOST_ROOTS) {
    const file = join(root, 'manifest.json');
    if (!existsSync(file)) continue;
    const doc = JSON.parse(readFileSync(file, 'utf8')) as {
      kind?: string;
      key?: string;
      version?: string;
      requiredSchema?: {
        tables?: { ref: string; columns?: { rules?: { addOnLink?: { addOn?: string } } }[] }[];
      };
      documents?: { addOn?: string }[];
      addOns?: { requires?: { key?: string }[] };
    };
    if (doc.kind !== 'app' || typeof doc.key !== 'string') continue;
    out.push({
      name,
      key: doc.key,
      version: typeof doc.version === 'string' ? doc.version : null,
      tables: (doc.requiredSchema?.tables ?? []).map((table) => table.ref),
      hostedSlots: constArrayIn(join(root, 'src', 'add-ons', 'slots.ts'), 'HOSTED_SLOTS'),
      readsDataFrom: dataReadersIn(root),
      linksInto: [
        ...new Set(
          (doc.requiredSchema?.tables ?? []).flatMap((table) =>
            (table.columns ?? []).flatMap((column) => column.rules?.addOnLink?.addOn ?? []),
          ),
        ),
      ].sort(),
      requires: (doc.addOns?.requires ?? []).flatMap((entry) => (typeof entry.key === 'string' ? [entry.key] : [])).sort(),
      documentsBy: [
        ...new Set((doc.documents ?? []).flatMap((entry) => (typeof entry.addOn === 'string' ? [entry.addOn] : []))),
      ].sort(),
    });
  }
  return out;
}

const HOSTS = hostApps();

if (HOSTS.length === 0) {
  console.info(
    '[add-on-host] no add-on was validated against a host app: none of ' +
      `${HOST_ROOTS.map((h) => h.root).join(', ')} holds an app manifest. ` +
      'Check the hosts out beside this repo (or point ADMINIUM_PRINT_SHOP / ' +
      'ADMINIUM_MAKER_SHOP at them) and every add-on is checked for the two rules ' +
      'that only make sense against an app: ATTACH_TARGET_UNKNOWN and SCOPE_OUT_OF_RANGE.',
  );
}

/** One row per (add-on, app it attaches to), which is one row per install. */
function installs(): { pkg: string; app: string; range: string; manifest: unknown }[] {
  const known = new Map(HOSTS.map((host) => [host.key, host]));
  return manifests().flatMap(({ pkg, manifest }) => {
    const doc = manifest as { addOn?: { attaches?: { app?: string; range?: string }[] } };
    return (doc.addOn?.attaches ?? [])
      .filter((target) => target.app !== '*' && known.has(target.app ?? ''))
      .map((target) => ({ pkg, app: target.app!, range: target.range ?? '*', manifest }));
  });
}

/**
 * ── THE RANGE, AND NOT ONLY THE KEY ──────────────────────────────────────────
 *
 * `validateManifest` is given the host's app KEYS and TABLES, never its
 * version, so on its own it proves that an attach entry names an app that
 * exists — `^9.0.0` would pass it as happily as `^0.2.0`. A server refuses an
 * add-on whose range the installed app's version is outside (`ADD_ON_RANGE`),
 * so a range this repo never compares is a claim only a customer tests. Each
 * install row therefore also holds the checked-out app's version to the range,
 * with the product's own range reader.
 *
 * FORWARD CLAIMS, NAMED. An add-on can be released for an app's NEXT line
 * before that line is on the app's `main` — the add-on has to be out first so
 * the app can require it. Such a claim is listed here, with why; it is excused
 * only while the checked-out app is BELOW the range (the line has not shipped
 * yet), never when it is above it or anywhere else, and every run says which
 * were excused. To prove one, point its host root at a checkout of the app's
 * unreleased branch: the claim is then held like any other. Remove the entry
 * once the app's line is on its `main`.
 */
const FORWARD_ATTACHES: readonly { pkg: string; app: string; range: string; why: string }[] = [
  {
    pkg: 'holiday-calendars',
    app: 'hr',
    range: '^0.2.0',
    why: 'People 0.2.0, the line that reads its holidays rows, is released after this add-on; 0.1.x was never released',
  },
  {
    pkg: 'holiday-calendars',
    app: 'maker',
    range: '^0.2.0',
    why: 'Maker Shop 0.2.0, the line whose closures link to its holidays, is released after this add-on; 0.1.x has none',
  },
  {
    pkg: 'holiday-calendars',
    app: 'printing',
    range: '^0.2.0',
    why: 'Print Shop 0.2.0, the line whose closures link to its holidays, is released after this add-on; 0.1.x has none',
  },
  {
    pkg: 'holiday-calendars',
    app: 'bookings',
    range: '^0.2.0',
    why: 'Bookings 0.2.0 (Lumen Studio), the line whose closures link to its holidays, is released after this add-on; 0.1.x has none',
  },
  {
    pkg: 'google-reviews',
    app: 'bookings',
    range: '^0.2.0',
    why: 'Bookings 0.2.0 (Lumen Studio), the first app to show the box, is released after this add-on',
  },
  {
    pkg: 'barcode-labels',
    app: 'ecommerce-shop',
    range: '^0.2.0',
    why: 'The online shop 0.2.0 (Northline), whose variants print their SKU on a label sheet, is released after this add-on; 0.1.x has no variants',
  },
];

/** Whether a claim is a named forward one the checked-out app has not reached yet. */
function forwardExcused(pkg: string, app: string, range: string, version: string | null): boolean {
  return version !== null && !satisfiesSemverRange(version, range) && attachRangeIssue(pkg, app, range, version) === null;
}

/** Why the installer would refuse this app's version for this range, or `null` when it would not (or the claim is a named forward one). */
function attachRangeIssue(pkg: string, app: string, range: string, version: string | null): string | null {
  if (version === null) return `${app} declares no version, so ${pkg}'s range ${range} cannot be checked`;
  if (satisfiesSemverRange(version, range)) return null;
  const forward = FORWARD_ATTACHES.find((entry) => entry.pkg === pkg && entry.app === app && entry.range === range);
  const floor = /^[\^~]?(\d+\.\d+\.\d+)$/.exec(range)?.[1];
  if (forward !== undefined && floor !== undefined && satisfiesSemverRange(version, `<${floor}`)) {
    return null;
  }
  return `${app} ${version} is outside ${pkg}'s range ${range}: the installer would refuse it (ADD_ON_RANGE)`;
}

/**
 * THE NEXT LINE OF AN APP AN ADD-ON IS ATTACHED TO.
 *
 * While an add-on is attached, the installer refuses an app version outside the
 * add-on's range (`ADD_ON_RANGE`). Maker and Print go from 0.1 to 0.2, so an
 * add-on that said only `^0.1.0` would stop every shop that has it attached
 * from updating the app. Each range on those two apps therefore takes both
 * lines, the installed shops' and the next one. Read from the manifests, so it
 * runs with no host checked out.
 */
const NEXT_LINES: readonly { app: string; lines: readonly string[] }[] = [
  { app: 'maker', lines: ['0.2.0', '0.2.9'] },
  { app: 'printing', lines: ['0.2.0', '0.2.9'] },
  { app: 'ecommerce-shop', lines: ['0.2.0', '0.2.9'] },
];

/**
 * Add-ons a shop may already have attached on an app's 0.1 line: they keep taking it too. Per app: an add-on
 * first attached to the next line (Barcode labels on the online shop) never had a shop on the old one.
 */
const ATTACHED_ON_THE_OLD_LINE: Readonly<Record<string, readonly string[]>> = {
  maker: ['barcode-labels', 'personalizer', 'shipping-dhl'],
  printing: ['design-studio', 'import-canva', 'shipping-dhl'],
  'ecommerce-shop': ['shipping-dhl'],
};

describe('an add-on attached to an app never blocks its next line', () => {
  const rows = manifests().flatMap(({ pkg, manifest }) => {
    const doc = manifest as { addOn?: { attaches?: { app?: string; range?: string }[] } };
    return (doc.addOn?.attaches ?? []).flatMap((target) => {
      const next = NEXT_LINES.find((entry) => entry.app === target.app);
      return next === undefined ? [] : [{ pkg, app: next.app, range: target.range ?? '*', lines: next.lines }];
    });
  });

  it.each(rows)('$pkg takes every line of $app it must ($range)', ({ pkg, app, range, lines }) => {
    const must = (ATTACHED_ON_THE_OLD_LINE[app] ?? []).includes(pkg) ? ['0.1.0', ...lines] : lines;
    for (const version of must) expect(satisfiesSemverRange(version, range), version).toBe(true);
  });

  it('finds the add-ons that attach to those apps', () => {
    const pairs = new Set(rows.map((row) => `${row.pkg}@${row.app}`));
    for (const [app, pkgs] of Object.entries(ATTACHED_ON_THE_OLD_LINE)) {
      for (const pkg of pkgs) expect(pairs.has(`${pkg}@${app}`), `${pkg}@${app}`).toBe(true);
    }
    expect([...pairs].some((pair) => pair.startsWith('holiday-calendars@')), 'holiday-calendars').toBe(true);
  });

  it('would catch a range that names only the old line', () => {
    expect(satisfiesSemverRange('0.2.0', '^0.1.0')).toBe(false);
    expect(satisfiesSemverRange('0.2.0', '^0.1.0 || ^0.2.0')).toBe(true);
    expect(satisfiesSemverRange('0.3.0', '^0.1.0 || ^0.2.0')).toBe(false);
  });
});

describe.skipIf(HOSTS.length === 0)(
  'every add-on installs into every app it says it attaches to',
  () => {
    const known = HOSTS.map((host) => host.key);

    it.each(installs())('$pkg installs into $app', ({ pkg, app, range, manifest }) => {
      const host = HOSTS.find((entry) => entry.key === app)!;
      expect(host.tables.length, `${host.name} declares no tables`).toBeGreaterThan(0);
      expect(attachRangeIssue(pkg, app, range, host.version ?? null)).toBeNull();
      if (host.version != null && !satisfiesSemverRange(host.version, range)) {
        console.info(`[add-on-host] forward claim excused: ${pkg} attaches to ${app} ${range}, and ${app} here is ${host.version}`);
      }

      const result = validateManifest(manifest, {
        knownAppKeys: known,
        hostTables: host.tables,
      });
      expect(
        issuesOf(result),
        whyRejected(result, `the installer would refuse this add-on for the "${app}" app`),
      ).toEqual([]);
      expect(result.ok).toBe(true);
    });

    /**
     * AN `attaches` ENTRY NAMING AN APP NOBODY HAS is skipped by `installs()`
     * — it has no host to be checked against — and a skipped row reads exactly
     * like a passing one. So the app keys are named here as well: every app an
     * add-on attaches to is one of the hosts this repo knows about, or the
     * claim is unverifiable and this is where that is said out loud.
     */
    /**
     * THE RANGE GATE, PROVED: a range no checked-out version meets fails, a
     * forward claim is excused only below its line, and never above it.
     */
    it('holds each app’s version to the add-on’s range', () => {
      expect(attachRangeIssue('holiday-calendars', 'maker', '^9.0.0', '0.1.3')).toMatch(/0\.1\.3 is outside holiday-calendars's range \^9\.0\.0/);
      expect(attachRangeIssue('holiday-calendars', 'maker', '^0.2.0', '0.2.0')).toBeNull();
      expect(attachRangeIssue('holiday-calendars', 'maker', '^0.2.0', '0.2.7')).toBeNull();
      // Below its line, the named forward claim is excused …
      expect(attachRangeIssue('holiday-calendars', 'maker', '^0.2.0', '0.1.3')).toBeNull();
      expect(forwardExcused('holiday-calendars', 'maker', '^0.2.0', '0.1.3')).toBe(true);
      // … above it, never; and nothing else is excused at all.
      expect(attachRangeIssue('holiday-calendars', 'maker', '^0.2.0', '0.3.0')).not.toBeNull();
      expect(attachRangeIssue('holiday-calendars', 'clinic', '^0.2.0', '0.1.9')).not.toBeNull();
      expect(attachRangeIssue('holiday-calendars', 'maker', '^0.2.0', null)).not.toBeNull();
      expect(forwardExcused('holiday-calendars', 'maker', '^0.2.0', '0.2.1')).toBe(false);
      expect(forwardExcused('holiday-calendars', 'maker', '^0.2.0', '0.3.0')).toBe(false);
      expect(forwardExcused('holiday-calendars', 'clinic', '^0.2.0', '0.1.9')).toBe(false);
    });

    it('attaches to no app this repo cannot check it against', () => {
      const strays: string[] = [];
      for (const { pkg, manifest } of manifests()) {
        const doc = manifest as { addOn?: { attaches?: { app?: string }[] } };
        for (const target of doc.addOn?.attaches ?? []) {
          if (target.app === '*' || known.includes(target.app ?? '')) continue;
          strays.push(`${pkg} attaches to "${target.app}", which is not a host checked out here`);
        }
      }
      expect(strays, `\n${strays.join('\n')}\n`).toEqual([]);
    });

    /**
     * THE GATE, PROVED, in the exact shape that shipped: a `records:` scope on
     * a table the host app has not got. Without this, a green run cannot be
     * told apart from a run that forgot to pass `hostTables`.
     */
    it('refuses a scope on a table the host app does not have', () => {
      const host = HOSTS[0]!;
      /*
       * PINNED TO A NAMED PACKAGE, and it used to be `manifests()[0]`.
       *
       * [Fixed 2026-08-28, wave 6.] Taking whichever manifest sorts first made
       * this proof hostage to DIRECTORY ORDER, and a new package called
       * `barcode-labels` duly sorted ahead of `design-studio` and became the
       * fixture. That would be harmless if the envelope always reached the rule
       * under test — but validation SHORT-CIRCUITS, so the new manifest failed
       * on an earlier field and the scope rule never ran. The message this test
       * prints on failure ("the scope check did not run — was hostTables
       * passed?") then accused the wrong thing entirely.
       *
       * A proof must not be able to change its own subject. `shipping-dhl` is
       * named here because it is the one add-on with a real, non-empty
       * `addOn.scopes` block that every host in this repo installs — if it ever
       * loses that, this line should fail loudly rather than silently drift to
       * a neighbour.
       */
      const first = manifests().find((doc) => doc.pkg === 'shipping-dhl');
      expect(first, 'shipping-dhl is the pinned fixture for this proof').toBeDefined();
      const broken = structuredClone(first!.manifest) as { addOn: { scopes: string[] } };
      expect(broken.addOn.scopes.length, 'the fixture must carry a scope to break').toBeGreaterThan(0);
      broken.addOn.scopes = ['records:no_such_table:read'];

      const result = validateManifest(broken, {
        knownAppKeys: known,
        hostTables: host.tables,
      });
      expect(result.ok).toBe(false);
      expect(
        issuesOf(result).some((issue) => issue.path === 'addOn.scopes.0'),
        'the scope check did not run — was hostTables passed?',
      ).toBe(true);
    });
  },
);

/**
 * ── AN ATTACH CLAIM THAT RESOLVES TO NOWHERE ────────────────────────────────
 *
 * [Added 2026-08-11, wave 4b round 4.] Every rule above is about whether an
 * add-on can be INSTALLED into an app. None of them asks the next question:
 * once installed, does it DRAW anything there.
 *
 * The Live Personalizer's manifest named `printing` and the print works mounts
 * none of the six surfaces it fills. Registered in a scratch print-shop it ran
 * cleanly, validated cleanly, and personalized nothing — the two builds have
 * exactly one slot in common and it is the add-on's own settings form. A shop
 * that installed it got a page of controls for a feature with nowhere to
 * happen. Nothing anywhere could have caught that: the schema does not know
 * what a host mounts, and the host does not know what has claimed it.
 *
 * ── WHY THE SETTINGS PANEL DOES NOT COUNT ───────────────────────────────────
 *
 * The obvious rule — "the intersection must be non-empty" — is blind to the
 * exact case it was written for, because `settings.add-on.panel` is in that
 * intersection. Every host mounts it and very nearly every add-on fills it, and
 * it is the one slot that exists ONLY BECAUSE the add-on is installed: it
 * configures the add-on and does nothing in the shop. An add-on whose entire
 * presence in an app is its own settings form has not attached to that app in
 * any sense a shop owner would recognise.
 *
 * So the rule is stated over the surfaces where an add-on does WORK. That is a
 * property of the slot, not of this wave's add-ons, and it is written as a
 * named set rather than an inline `!==` so that adding a second management
 * slot to the registry is a decision somebody makes here on purpose.
 *
 * ── DIRECTION, AND WHAT IT DELIBERATELY DOES NOT SAY ────────────────────────
 *
 * It does NOT require a host to mount every slot an add-on fills. That is the
 * whole point of a slot id naming a surface rather than an app, and this repo
 * relies on it: the delivery add-on fills `artwork.sources` in one host and not
 * the other, and a fill nobody mounts is dropped in silence. What is forbidden
 * is claiming an app where the count of mounted, working surfaces is ZERO.
 *
 * `app: "*"` is not checked, for the same reason it is not checked above: it
 * names the generated dashboard and every app that does not exist yet, and the
 * only honest thing to say about a host nobody has is nothing.
 *
 * ── A `table` KEY IS NOT AN EXEMPTION, AND USED TO BE ───────────────────────
 *
 * The first version of this gate opened with
 *
 *     if (target.app === "*" || target.table !== undefined) continue;
 *
 * which skipped ANY target carrying a `table`, whatever `app` said. The reason
 * the second clause looked harmless is that the only table targets in this repo
 * are `{ app: "*", table: … }`, so it was true of every case its author had in
 * front of them — and the first clause already covered all of those.
 *
 * What it actually bought was a four-character bypass of the whole rule. The
 * mutant the gate was written for is a manifest attaching to `printing` and
 * filling nothing that works there; adding `"table": "anything"` beside it made
 * that manifest pass. A table target NAMES A TABLE INSIDE AN APP, so if the app
 * is a real host and the add-on draws nothing there, the claim is exactly as
 * empty as it would be without the key. The `table` clause is gone, and the
 * fixture below is the same false claim with the key added.
 */
const SELF_MANAGEMENT_SLOTS: readonly string[] = ['settings.add-on.panel'];

/**
 * One line per attach claim that would draw nothing in the app it names.
 *
 * Both the manifests and the hosts are ARGUMENTS. The real call passes the real
 * ones; the proof below passes a fixture through this same function, so a
 * mutation to the rule fails the proof — which is not true of a proof that
 * restates the rule beside it.
 */
/**
 * Add-ons an app's NEXT line requires, while the app's released line predates
 * them. The Customiser is required by Maker Shop and Print Shop from 0.2.0 on;
 * 0.1.x, on each app's main until 0.2.0 ships, has no seam for it.
 */
const AWAITING_HOST_LINE: readonly { pkg: string; app: string; line: string; why: string }[] = [
  { pkg: 'customiser', app: 'maker', line: '0.2.0', why: 'Maker Shop 0.2.0 requires the Customiser and links its lines into it; 0.1.x has none' },
  { pkg: 'customiser', app: 'printing', line: '0.2.0', why: 'Print Shop 0.2.0 requires the Customiser and links its jobs into it; 0.1.x has none' },
];

function awaitingHostLine(pkg: string, app: string, version: string | null): boolean {
  const entry = AWAITING_HOST_LINE.find((row) => row.pkg === pkg && row.app === app);
  return entry !== undefined && version !== null && satisfiesSemverRange(version, `<${entry.line}`);
}

/**
 * ── A RETIRED ADD-ON KEPT IN AN APP'S RANGE SO THE APP CAN STILL UPDATE ─────
 *
 * The Live Personalizer was retired into the Customiser, which Maker Shop
 * requires from 0.2.0 on, and 0.2 mounts none of the personalizer's surfaces.
 * Its `maker` range still takes 0.2 ON PURPOSE: while an add-on is attached,
 * Adminium refuses an app update to a version outside that add-on's range, so
 * a shop with the personalizer attached on 0.1 could never update to 0.2 if the
 * range said `^0.1.0`, and narrowing it in a later release does not help that
 * shop either (Adminium refuses an add-on update whose range would leave an app
 * it is attached to). The README says so in its first line: update the app,
 * then detach and remove it.
 *
 * So the claim on 0.2 is "you may keep it attached while you move", not "it
 * works here", and the gate names it rather than counting it as a surface. The
 * excuse is CHECKED, not trusted: it holds only on the named line or later,
 * only while the app requires the named successor, and only while the add-on's
 * README opens by saying it is retired. An entry that no longer excuses a real
 * claim fails its own case below.
 */
const KEPT_FOR_THE_UPDATE: readonly { pkg: string; app: string; line: string; successor: string }[] = [
  { pkg: 'personalizer', app: 'maker', line: '0.2.0', successor: 'customiser' },
];

function saysRetired(pkg: string): boolean {
  const readme = join(PACKAGES, pkg, 'README.md');
  return existsSync(readme) && /^> \*\*Retired: replaced by the /m.test(readFileSync(readme, 'utf8'));
}

function keptForTheUpdate(
  pkg: string,
  host: HostApp,
  kept: readonly { pkg: string; app: string; line: string; successor: string }[],
): boolean {
  const entry = kept.find((row) => row.pkg === pkg && row.app === host.key);
  return (
    entry !== undefined &&
    host.version != null &&
    satisfiesSemverRange(host.version, `>=${entry.line}`) &&
    (host.requires ?? []).includes(entry.successor) &&
    saysRetired(pkg)
  );
}

function emptyAttachClaims(
  docs: readonly { pkg: string; manifest: unknown }[],
  hosts: readonly HostApp[],
  kept: readonly { pkg: string; app: string; line: string; successor: string }[] = KEPT_FOR_THE_UPDATE,
): string[] {
  const byKey = new Map(hosts.map((host) => [host.key, host]));
  const out: string[] = [];
  for (const { pkg, manifest } of docs) {
    const doc = manifest as {
      key?: string;
      addOn?: {
        attaches?: { app?: string; range?: string; table?: string }[];
        slots?: { slot: string }[];
        provides?: { contract?: string }[];
      };
    };
    /*
     * The add-on's OWN key, not its package directory name. They agree for every
     * package here and are still different things — `readsDataFrom` holds what a
     * host vendored, and a host vendors by key.
     */
    const key = doc.key ?? pkg;
    const fills = (doc.addOn?.slots ?? []).map((fill) => fill.slot);
    const drawsDocuments = (doc.addOn?.provides ?? []).some((entry) => entry.contract === 'document-render');
    for (const target of doc.addOn?.attaches ?? []) {
      if (target.app === '*') continue;
      const host = byKey.get(target.app ?? '');
      if (host === undefined) continue;
      /*
       * A NAMED FORWARD CLAIM ON A LINE THE CHECKED-OUT APP HAS NOT REACHED is
       * a claim about a version that is not here, so what this version draws
       * says nothing about it. It is judged when the app's next line is checked
       * out (point the host root at that branch), like the range itself.
       */
      if (target.range !== undefined && forwardExcused(pkg, target.app ?? '', target.range, host.version ?? null)) continue;
      /*
       * AN APP WITH NO ADD-ON SEAM IS NOT AN EMPTY CLAIM, and reading it as one
       * would be this gate's own founding mistake in reverse. The question here
       * is "does the add-on draw anything in the app it names"; an app that
       * mounts no slots at all has not answered it, and reporting `undefined`
       * as zero would fail an add-on for something the APP has not done yet.
       *
       * The exemption is not silent: `appsWithNoAddOnSeam` below names every
       * app in this state, so a host that quietly LOST its `slots.ts` shows up
       * as an app that stopped hosting add-ons rather than as a gate going
       * green.
       */
      /*
       * AN ADD-ON THE APP'S NEXT LINE REQUIRES is drawn by that line, not this one:
       * the version checked out predates it and links nothing into it. Named, with
       * the line, in `AWAITING_HOST_LINE`, and judged again once the app's main
       * reaches that line (its rows then link into the add-on: the third way below).
       */
      if (awaitingHostLine(key, target.app ?? '', host.version ?? null)) continue;
      const hosted = host.hostedSlots;
      if (hosted === undefined) continue;
      const working = fills.filter(
        (slot) => hosted.includes(slot) && !SELF_MANAGEMENT_SLOTS.includes(slot),
      );
      if (working.length > 0) continue;
      /*
       * THE SECOND WAY AN ADD-ON DRAWS SOMETHING, and it is an EXTENSION of
       * this rule rather than a hole in it.
       *
       * [Added 2026-08-28, wave 6.]
       *
       * Everything above assumes an add-on reaches an app through a SLOT, which
       * was true of every add-on that existed when this gate was written.
       * `holiday-calendars` is the first that does not: it fills
       * `settings.add-on.panel` and nothing else, and does its whole job through
       * a plain exported function the HOST calls — the host merges the array it
       * returns into the host's own records, at the mount site. Installed and
       * imported, the leave form's working-day count moves and the clinic day
       * sheet shows shut. By slots alone that is indistinguishable from the
       * Live Personalizer defect above, and it is the opposite of it.
       *
       * SO THE QUESTION IS UNCHANGED — does it draw anything here — AND THE
       * EVIDENCE GAINS A SECOND SHAPE. The temptation was to exempt data packs;
       * that would have weakened the gate to make a build pass, which is the one
       * move this file exists to refuse. Reading the host's own imports instead
       * makes it STRICTER for this class: until now the gate had no opinion at
       * all about whether any host actually consumes a data pack, and now a data
       * pack nobody reads is an empty claim like any other.
       *
       * It cannot launder the case above. The Live Personalizer fills working
       * slots its host does not mount, and no host imports anything from it but
       * `register` — so this clause never fires for it, which the fixtures below
       * assert rather than assume.
       */
      if (host.readsDataFrom.includes(key)) continue;
      // The third way: the app's own rows link to the add-on's (see `HostApp.linksInto`).
      if ((host.linksInto ?? []).includes(key)) continue;
      /*
       * The fourth way: the app's manifest names this add-on as the one that
       * draws one of its documents, and the add-on really draws documents (it
       * provides `document-render`). Both halves are needed: an app naming an
       * add-on that draws nothing, or an add-on that draws documents for some
       * OTHER app, is still an empty claim here.
       */
      if (drawsDocuments && (host.documentsBy ?? []).includes(key)) continue;
      // A retired add-on the app has replaced, kept in range for the update (see above).
      if (keptForTheUpdate(pkg, host, kept)) continue;
      const shared = fills.filter((slot) => hosted.includes(slot));
      out.push(
        `${pkg} attaches to "${target.app}" (${host.name}), which mounts ` +
          (shared.length === 0
            ? 'none of the slots it fills'
            : `only ${shared.join(', ')} — the add-on's own management surface, and nothing it works in`),
      );
    }
  }
  return out;
}

/** Apps that mount add-ons at all — the only ones the surface gate can judge. */
const ADD_ON_HOSTS = HOSTS.filter((host) => host.hostedSlots !== undefined);
/** Apps an add-on can be INSTALLED into that have no seam to draw on yet. */
const TARGET_ONLY = HOSTS.filter((host) => host.hostedSlots === undefined);

const slotsReadable = ADD_ON_HOSTS.every((host) => host.hostedSlots!.length > 0);

if (ADD_ON_HOSTS.length > 0 && !slotsReadable) {
  console.info(
    '[add-on-host] the attach-surface gate was not run: HOSTED_SLOTS could not be parsed out ' +
      `of ${ADD_ON_HOSTS.filter((h) => h.hostedSlots!.length === 0)
        .map((h) => join(h.name, 'src/add-ons/slots.ts'))
        .join(', ')}. An add-on could claim an app it draws nothing in.`,
  );
}

describe.skipIf(HOSTS.length === 0)('an attach claim resolves to a surface somebody mounts', () => {
  it('parsed the hosted slots out of every host that mounts add-ons', () => {
    // A guard that silently read zero slots would pass everything below it.
    // Scoped to the apps that HAVE a seam: an app with none is a different
    // state and is named by its own case, not failed here.
    for (const host of ADD_ON_HOSTS) {
      expect(
        host.hostedSlots!.length,
        `failed to parse HOSTED_SLOTS in ${host.name}`,
      ).toBeGreaterThan(0);
    }
    expect(ADD_ON_HOSTS.length, 'no app in HOST_ROOTS mounts add-ons at all').toBeGreaterThan(0);
  });

  /**
   * ── THE EXEMPTION, SAID OUT LOUD ──────────────────────────────────────────
   *
   * `emptyAttachClaims` cannot judge an app that mounts no slots, so it skips
   * one — and a skip that nobody can see is the failure mode this whole file
   * keeps finding. This case prints them.
   *
   * It is deliberately NOT an assertion that the list is empty. Two apps are in
   * it today on purpose: people-ops and clinic-desk consume `holiday-calendars`
   * as DATA, through a read surface the host calls at its own mount site, and
   * neither has been given an add-on seam. That is a real, current state of the
   * fleet, and the honest thing for a suite to do with it is name it rather
   * than pretend either that it is fine or that it is a failure.
   *
   * WHAT IT DOES ASSERT is that the state is knowable: every such app is one
   * this repository can see, and it is missing the seam FILE rather than
   * failing to parse it — which is the difference the third state of
   * `hostedSlots` exists to carry.
   */
  it('names every app an add-on may target but cannot yet draw in', () => {
    const named = TARGET_ONLY.map((host) => `${host.name} (${host.key})`);
    if (named.length > 0) {
      console.info(
        `[add-on-host] these apps have manifests and tables but no src/add-ons/slots.ts, so an ` +
          `attach claim on them is checked for INSTALLABILITY only: ${named.join(', ')}`,
      );
    }
    for (const host of TARGET_ONLY) {
      expect(existsSync(join(rootOf(host.name), 'manifest.json')), host.name).toBe(true);
      expect(existsSync(join(rootOf(host.name), 'src', 'add-ons', 'slots.ts')), host.name).toBe(
        false,
      );
    }
  });

  it('has no add-on claiming an app whose hosted slots it cannot fill', () => {
    const empty = emptyAttachClaims(manifests(), HOSTS);
    expect(empty, `\n${empty.join('\n')}\n`).toEqual([]);
  });

  /**
   * THE GATE, PROVED — twice, because it has two ways to go blind.
   *
   * The first fixture is an add-on that shares NO slot with the host: the
   * ordinary case, and the one any version of this rule would catch.
   *
   * The second is THE SHAPE THAT SHIPPED, and it is the one worth having: an
   * add-on that shares exactly `settings.add-on.panel` and nothing else. A gate
   * written as "the intersection must be non-empty" passes it, which is why
   * `SELF_MANAGEMENT_SLOTS` exists — and this fixture is what fails if somebody
   * later decides that set looks like an over-complication and deletes it.
   *
   * Both go through `emptyAttachClaims` itself rather than through a restated
   * copy of its rule, and the third case asserts the gate still says nothing
   * about an add-on that DOES fill a working surface — a guard that reported
   * everything would pass these two and be worthless.
   */
  it.each([
    { name: 'no slot in common at all', slots: ['product.options.personalize'], reports: 1 },
    {
      name: 'nothing in common but the add-on’s own settings form',
      slots: ['product.options.personalize', 'settings.add-on.panel'],
      reports: 1,
    },
    {
      name: 'one surface the host really mounts',
      slots: ['order.dispatch.panel', 'settings.add-on.panel'],
      reports: 0,
    },
  ])('reports $reports claim(s) for an add-on filling $name', ({ slots, reports }) => {
    const pretend: HostApp = {
      name: 'a made-up host',
      key: 'fixture-app',
      tables: [],
      hostedSlots: ['order.dispatch.panel', 'settings.add-on.panel'],
      // Reads NOTHING. The data-pack clause must not fire for any case above,
      // or these three would be passing for a reason they did not intend.
      readsDataFrom: [],
    };
    const fixture = {
      pkg: 'fixture-add-on',
      manifest: {
        key: 'fixture-add-on',
        addOn: {
          attaches: [{ app: 'fixture-app', range: '^1.0.0' }],
          slots: slots.map((slot) => ({ slot })),
        },
      },
    };

    const found = emptyAttachClaims([fixture], [pretend]);
    expect(found).toHaveLength(reports);
    if (reports > 0) expect(found[0]).toContain('fixture-app');
  });

  /**
   * ── THE DATA-PACK CLAUSE, PROVED IN BOTH DIRECTIONS ─────────────────────────
   *
   * [Added 2026-08-28, wave 6.] The clause that lets a host's own IMPORT stand
   * in for a mounted working slot is the one thing in this gate that can make it
   * weaker, so it is asserted from both ends against the SAME fixture: the only
   * difference between the two cases below is whether the host reads the add-on.
   *
   * The second case is the one that matters. An add-on whose whole presence is
   * its settings form, that no host reads, is STILL an empty claim — so the
   * clause cannot be used to wave through the defect this gate was written for.
   */
  it.each([
    { name: 'a host that reads it', readsDataFrom: ['fixture-pack'], reports: 0 },
    { name: 'a host that does not', readsDataFrom: [], reports: 1 },
  ])('a data pack filling only its own settings form: $name', ({ readsDataFrom, reports }) => {
    const pretend: HostApp = {
      name: 'a made-up host',
      key: 'fixture-app',
      tables: [],
      hostedSlots: ['order.dispatch.panel', 'settings.add-on.panel'],
      readsDataFrom,
    };
    const pack = {
      pkg: 'fixture-pack',
      manifest: {
        key: 'fixture-pack',
        addOn: {
          attaches: [{ app: 'fixture-app', range: '^1.0.0' }],
          slots: [{ slot: 'settings.add-on.panel' }],
        },
      },
    };

    expect(emptyAttachClaims([pack], [pretend])).toHaveLength(reports);
  });

  /**
   * AND IT KEYS OFF THE ADD-ON'S OWN KEY, not the package directory name.
   *
   * A host vendors by key. If this ever read `pkg` instead, a host reading add-on
   * `a` would excuse an empty claim by add-on `b` whose directory happened to be
   * named `a` — a bypass nobody would find by reading the rule.
   */
  it('does not credit a read of a different add-on', () => {
    const pretend: HostApp = {
      name: 'a made-up host',
      key: 'fixture-app',
      tables: [],
      hostedSlots: ['settings.add-on.panel'],
      readsDataFrom: ['some-other-add-on'],
    };
    const pack = {
      pkg: 'fixture-pack',
      manifest: {
        key: 'fixture-pack',
        addOn: {
          attaches: [{ app: 'fixture-app', range: '^1.0.0' }],
          slots: [{ slot: 'settings.add-on.panel' }],
        },
      },
    };
    expect(emptyAttachClaims([pack], [pretend])).toHaveLength(1);
  });

  /**
   * THE LINK CLAUSE AND THE FORWARD CLAUSE, PROVED from both ends against one
   * pack that fills only its own settings form: an app whose table links into
   * the pack uses it; an app that links into another add-on does not; and a
   * named forward claim is skipped only while the checked-out app is below it.
   */
  it.each([
    { name: 'links into it', linksInto: ['fixture-pack'], reports: 0 },
    { name: 'links into another add-on', linksInto: ['some-other-add-on'], reports: 1 },
  ])('a data pack an app $name', ({ linksInto, reports }) => {
    const pretend: HostApp = {
      name: 'a made-up host',
      key: 'fixture-app',
      tables: [],
      hostedSlots: ['order.dispatch.panel', 'settings.add-on.panel'],
      readsDataFrom: [],
      linksInto,
    };
    const pack = {
      pkg: 'fixture-pack',
      manifest: {
        key: 'fixture-pack',
        addOn: { attaches: [{ app: 'fixture-app', range: '^1.0.0' }], slots: [{ slot: 'settings.add-on.panel' }] },
      },
    };
    expect(emptyAttachClaims([pack], [pretend])).toHaveLength(reports);
  });

  /**
   * THE DOCUMENT CLAUSE, PROVED from every side against one add-on that fills
   * only its own settings form: excused only when the app names it for a
   * document AND it provides `document-render`. Naming without drawing, drawing
   * without being named, and being named by a different add-on's key all stay
   * empty claims.
   */
  it.each([
    { name: 'names it and it draws documents', documentsBy: ['fixture-labels'], provides: true, reports: 0 },
    { name: 'names it but it draws none', documentsBy: ['fixture-labels'], provides: false, reports: 1 },
    { name: 'names no document by it', documentsBy: [], provides: true, reports: 1 },
    { name: 'names another add-on', documentsBy: ['some-other-add-on'], provides: true, reports: 1 },
  ])('an add-on whose documents an app $name', ({ documentsBy, provides, reports }) => {
    const pretend: HostApp = {
      name: 'a made-up host',
      key: 'fixture-app',
      tables: [],
      hostedSlots: ['order.dispatch.panel', 'settings.add-on.panel'],
      readsDataFrom: [],
      documentsBy,
    };
    const labels = {
      pkg: 'fixture-labels',
      manifest: {
        key: 'fixture-labels',
        addOn: {
          attaches: [{ app: 'fixture-app', range: '^1.0.0' }],
          slots: [{ slot: 'settings.add-on.panel' }],
          provides: provides ? [{ contract: 'document-render', version: 1 }] : [],
        },
      },
    };
    expect(emptyAttachClaims([labels], [pretend])).toHaveLength(reports);
  });

  /**
   * And the reader found something in the real tree, for the reason the data
   * reader's guard below gives: `[]` is what "names no document" looks like,
   * and a parse that stopped matching would read the same way.
   */
  it('reads at least one real app that names an add-on for a document', () => {
    const named = HOSTS.filter((host) => (host.documentsBy ?? []).length > 0);
    expect(
      named.map((host) => host.name),
      'no checked-out app manifest names an add-on in `documents[].addOn`',
    ).not.toEqual([]);
  });

  /**
   * THE RETIREMENT EXCUSE, PROVED: every entry still excuses a claim the gate
   * would otherwise report (so a stale entry goes red), and against the real
   * personalizer manifest the excuse needs all three of its conditions.
   */
  it.each(KEPT_FOR_THE_UPDATE)('$pkg on $app is still a claim only its retirement excuses', ({ pkg, app }) => {
    const host = HOSTS.find((entry) => entry.key === app);
    if (host === undefined) return;
    const doc = manifests().filter((entry) => entry.pkg === pkg);
    expect(doc, pkg).toHaveLength(1);
    expect(emptyAttachClaims(doc, [host], []).some((line) => line.includes(`"${app}"`))).toBe(true);
    expect(emptyAttachClaims(doc, [host])).toEqual([]);
  });

  it.each([
    { name: 'on the line, requiring the successor', version: '0.2.0', requires: ['customiser'], reports: 0 },
    { name: 'below the line', version: '0.1.9', requires: ['customiser'], reports: 1 },
    { name: 'not requiring the successor', version: '0.2.0', requires: [], reports: 1 },
  ])('excuses the retired personalizer on maker only $name', ({ version, requires, reports }) => {
    const maker: HostApp = {
      name: 'maker-shop',
      key: 'maker',
      version,
      tables: [],
      hostedSlots: ['order.dispatch.actions'],
      readsDataFrom: [],
      requires,
    };
    const personalizer = manifests().filter((doc) => doc.pkg === 'personalizer');
    expect(personalizer).toHaveLength(1);
    expect(emptyAttachClaims(personalizer, [maker])).toHaveLength(reports);
    // And never for an add-on that is not named, however retired the app's state.
    expect(emptyAttachClaims(personalizer, [maker], [])).toHaveLength(1);
  });

  it.each([
    { version: '0.1.0', reports: 0 },
    { version: '0.2.0', reports: 1 },
  ])('judges the forward holiday claim on maker only from its line: maker $version', ({ version, reports }) => {
    const maker: HostApp = {
      name: 'maker-shop',
      key: 'maker',
      version,
      tables: ['closures'],
      hostedSlots: ['order.dispatch.panel', 'settings.add-on.panel'],
      readsDataFrom: [],
      linksInto: [],
    };
    const holidays = manifests().filter((doc) => doc.pkg === 'holiday-calendars');
    expect(holidays).toHaveLength(1);
    const found = emptyAttachClaims(holidays, [maker]);
    expect(found).toHaveLength(reports);
  });

  /**
   * THE GUARD ON THE GUARD: the reader found something in the real tree.
   *
   * `dataReadersIn` is a regex over a sibling repo's source. A rename, a moved
   * directory or a changed import style would make it return `[]` for every
   * host — and `[]` is exactly the shape "this host reads nothing" takes, so the
   * gate would go on passing while the clause silently stopped meaning anything.
   * The real hosts are the only thing that can catch that.
   */
  it('reads at least one real host that consumes an add-on as data', () => {
    const readers = HOSTS.filter((host) => host.readsDataFrom.length > 0);
    expect(
      readers.map((host) => `${host.name} → ${host.readsDataFrom.join(', ')}`),
      'no checked-out host imports a non-`register` binding from a vendored add-on: ' +
        'either none does, or `dataReadersIn` has stopped matching how they import',
    ).not.toEqual([]);
  });

  /**
   * THE FOUR-CHARACTER BYPASS, KEPT AS THE CASE THAT WOULD REOPEN IT.
   *
   * The gate skipped every target carrying a `table`, so the false claim it was
   * written to catch passed with `"table": "anything"` written beside it. Both
   * fixtures below are the SAME empty claim and differ only by that key; a
   * `table` clause anywhere in `emptyAttachClaims` makes the second pass and
   * fails here.
   *
   * The third fixture is what the clause was mistaken for: a table target on
   * `app: "*"`, which is the shape both dashboard mounts in this repo use and
   * which is skipped by the `"*"` rule that was always there. It stays quiet,
   * so closing the hole did not close the door the personalizer walks through.
   */
  it('is not fooled by a table key beside a false app claim', () => {
    const pretend: HostApp = {
      name: 'a made-up host',
      key: 'fixture-app',
      tables: ['products'],
      hostedSlots: ['order.dispatch.panel', 'settings.add-on.panel'],
      readsDataFrom: [],
    };
    const claiming = (target: Record<string, unknown>) => ({
      pkg: 'fixture-add-on',
      manifest: {
        addOn: {
          attaches: [target],
          slots: [{ slot: 'product.options.personalize' }, { slot: 'settings.add-on.panel' }],
        },
      },
    });

    // The claim the gate was written for.
    expect(
      emptyAttachClaims([claiming({ app: 'fixture-app', range: '^1.0.0' })], [pretend]),
    ).toHaveLength(1);
    // The same claim, with the four characters that used to switch the gate off.
    expect(
      emptyAttachClaims(
        [claiming({ app: 'fixture-app', range: '^1.0.0', table: 'products' })],
        [pretend],
      ),
    ).toHaveLength(1);
    // And a dashboard mount, which names no host and is still nobody's business.
    expect(emptyAttachClaims([claiming({ app: '*', table: 'products' })], [pretend])).toEqual([]);
  });
});
