// SPDX-License-Identifier: MIT
/**
 * The packaging invariants, guarded.
 *
 * WHY THIS FILE EXISTS AT ALL. Before it, **no test in this repository read a
 * single `package.json`** — so `private: true`, a missing `files[]`, a name
 * that no longer matched its manifest key, and a version skew between
 * `package.json` and `manifest.json` were all invisible to the whole suite.
 * That is fine while nothing is released and catastrophic the moment something
 * is, because a released file is immutable — the downloads bucket's lock keeps
 * it for good: the first release is also the last chance to notice.
 *
 * THE ONE THAT WOULD HAVE SHIPPED. Without `files[]`, `npm pack` here produces
 * an INVERTED tarball — all of `src/` including every `.test.ts`, and no `dist/`
 * at all, because the root `.gitignore`'s `dist` entry applies to packing. It
 * was measured at 45 files, 11 of them tests, zero product. Nothing said so.
 *
 * DISCOVERED, NEVER LISTED, exactly like `trademarks.test.ts`: a package is an
 * add-on when it carries a `manifest.json`. A seventh add-on is covered the day
 * it lands, and the floor below refuses a discovery that silently finds
 * nothing — a green run over zero packages is the failure mode this whole file
 * is arguing against.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { describe, expect, it } from 'vitest';

// @ts-expect-error a plain script of the repo, read as the release runs it
import { CARRIED_LICENCE, declaredEntryPoints, filesFor, heldBack } from '../../../scripts/tarball-shape.mjs';

/** `packages/host/src/` → the repo's `packages/`. */
const PACKAGES = join(new URL('../..', import.meta.url).pathname);
const REPO = join(PACKAGES, '..');

/** The `files[]` allow-list every add-on declares, in order. */
const FILES_FIELD = ['dist', 'manifest.json', 'TRADEMARKS.md', 'README.md', 'LICENSE'];

/**
 * Packages that are deliberately never published: TypeScript sources the
 * add-ons build against, never something an add-on ships.
 */
const NEVER_PUBLISHED = ['books-console', 'calendar-console', 'host', 'host-kit', 'shipping-kit'];

interface AddOn {
  dir: string;
  name: string;
  pkg: Record<string, unknown>;
  manifest: Record<string, unknown>;
}

function addOns(): AddOn[] {
  return readdirSync(PACKAGES, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => ({ name: entry.name, dir: join(PACKAGES, entry.name) }))
    .filter((pkg) => existsSync(join(pkg.dir, 'manifest.json')))
    .map((pkg) => ({
      ...pkg,
      pkg: JSON.parse(readFileSync(join(pkg.dir, 'package.json'), 'utf8')) as Record<string, unknown>,
      manifest: JSON.parse(readFileSync(join(pkg.dir, 'manifest.json'), 'utf8')) as Record<
        string,
        unknown
      >,
    }))
    .sort((a, b) => (a.name < b.name ? -1 : 1));
}

const found = addOns();

describe('release shape: discovery', () => {
  it('finds every add-on, and refuses to pass over none', () => {
    // The floor is the anti-empty-discovery guard `trademarks.test.ts` uses for
    // the same reason: a walk that finds nothing asserts nothing, loudly green.
    expect(found.length).toBeGreaterThan(3);
    expect(found.map((a) => a.name)).toEqual([
      'barcode-labels',
      // The first two that keep one sign-in per person (`connect.accounts`), and the only `calendar-provider@1` implementers.
      'calendar-google',
      'calendar-microsoft',
      // The add-on that keeps customers' designs and the shop's ready-made designs, and the first with an entry shop apps import into their own pages.
      'customiser',
      'design-studio',
      // The first with a page of its own in a sandbox: an outside script that must never run in an app's page.
      'google-reviews',
      'holiday-calendars',
      // The seventh, added 2026-09-10. It is the first add-on here that
      // attaches to `*` rather than to a named host app, and the first to
      // provide `document-render@1`.
      'invoices',
      'import-canva',
      // The first that keeps tables of its own and decides what a posting writes.
      'inventory',
      // The first that answers what an order's reductions come to (`price-adjust@1`), from the same file as its postings.
      'offers',
      // The ledger of money owed to people who are not the business (instructors, affiliates): posted, never sent.
      'earnings',
      // The first add-on whose pages a stranger fills, drawn and checked by the engine.
      'forms',
      // The second door a stranger uses: a website chat whose every conversation and message Adminium writes.
      'live-chat',
      // A library of the business's own pictures, videos and PDFs, uploaded through the data kit into a file column of its own.
      'media',
      // The first that provides `lead-source@1`: one server half the engine calls per source, each with only its own key and hosts.
      'lead-finder',
      // The third door a stranger uses: landing pages Adminium draws, publishes under its own seal and counts the views of.
      'pages',
      // The first that moves money: a `payment-provider@1` half the engine loads, and no screen of its own.
      'payments-stripe',
      // The second payment provider, and the first server half that imports Node's own modules (webhook certificates).
      'payments-paypal',
      // The first that provides `card-terminal@1` alone: card readers at the counter, asked by the server, no pay page.
      'payments-square',
      // Bank debits, the third pay service: held back until it is proved on a real sandbox account (below).
      'payments-gocardless',
      // Files a tax adviser reads in: the first that provides `accounting-file@1`.
      'accounting-datev',
      // The first that provides `accounting-provider@1`.
      'accounting-xero',
      // The second service for the books.
      'accounting-quickbooks',
      'personalizer',
      'shipping-dhl',
      // The second carrier: a real one, on the shop's own account, with no demo.
      'shipping-shippo',
      // The hours of people at work.
      'staff-rota',
      // Rounds for a business's own vans.
      'deliveries',
    ].sort());
  });

  it('keeps the two never-published packages out of the add-on set', () => {
    // They carry no manifest, which is what excludes them — asserted here so
    // that adding one to either would fail loudly rather than publish raw
    // TypeScript sources (both `build` scripts are literally an `echo`).
    for (const name of NEVER_PUBLISHED) {
      expect(existsSync(join(PACKAGES, name)), `${name} should exist`).toBe(true);
      expect(existsSync(join(PACKAGES, name, 'manifest.json')), `${name} must have no manifest`).toBe(
        false,
      );
      const pkg = JSON.parse(readFileSync(join(PACKAGES, name, 'package.json'), 'utf8')) as {
        private?: boolean;
      };
      expect(pkg.private, `${name} must stay private (24 D7)`).toBe(true);
    }
  });
});

describe('release shape: what a release leaves out', () => {
  it('names every add-on held back, with why, and no other', () => {
    const held = found.flatMap((addOn) => (heldBack(addOn.pkg) === null ? [] : [addOn.name]));
    expect(held).toEqual([]);
  });

  it('refuses one held back without a reason, or not private', () => {
    expect(heldBack({ name: 'a' })).toBeNull();
    expect(() => heldBack({ name: 'a', private: true, heldBack: ' ' })).toThrow(/says why/);
    expect(() => heldBack({ name: 'a', heldBack: 'Not proved yet.' })).toThrow(/private/);
  });
});

describe.each(found.filter((addOn) => heldBack(addOn.pkg) === null))('release shape: $name', (addOn) => {
  it('is publishable — not private', () => {
    expect(addOn.pkg['private']).toBeUndefined();
  });

  it('declares the exact files[] allow-list, the one the release packs with', () => {
    // Exact, not a superset: an extra entry is how `src/` creeps back in, and
    // npm SILENTLY DROPS an entry whose file does not exist, so a missing one
    // is invisible at pack time. The release stages `filesFor(manifest)` over
    // this field, so the two agree and the package's own pack suite packs
    // what ships: `dist/`, each file the manifest names outside it (sample
    // data, the starting rows of a table) by its own path, and the papers.
    const read = (path: string): unknown => {
      try {
        return JSON.parse(readFileSync(join(addOn.dir, path), 'utf8'));
      } catch {
        return undefined;
      }
    };
    expect(addOn.pkg['files']).toEqual(filesFor(addOn.manifest, { read, files: addOn.pkg['files'] }));
    expect((addOn.pkg['files'] as string[]).slice(0, 1)).toEqual(FILES_FIELD.slice(0, 1));
    expect((addOn.pkg['files'] as string[]).slice(-4)).toEqual(FILES_FIELD.slice(1));
    for (const file of (addOn.pkg['files'] as string[]).filter((path) => CARRIED_LICENCE.test(path))) {
      expect(existsSync(join(addOn.dir, file)), `${addOn.name} names ${file}`).toBe(true);
    }
    for (const file of (declaredEntryPoints(addOn.manifest, { read }) as string[]).filter((path) => !path.startsWith('dist/'))) {
      expect(existsSync(join(addOn.dir, file)), `${addOn.name} names ${file}`).toBe(true);
    }
  });

  it('has a name the published name is derivable from', () => {
    // The source keeps the internal `@adminium` scope; the publish script maps
    // it to `@adminiumjs` at pack time. That mapping is only sound while the
    // source name is exactly `@adminium/add-on-<manifest key>`.
    expect(addOn.pkg['name']).toBe(`@adminium/add-on-${String(addOn.manifest['key'])}`);
    expect(addOn.manifest['key']).toBe(addOn.name);
  });

  it('carries the same version in package.json and manifest.json', () => {
    // `changeset version` bumps only the first. The manifest's version is what
    // a deployment installs by, so a skew means the installed thing is not the
    // thing the catalog named.
    expect(addOn.pkg['version']).toBe(addOn.manifest['version']);
  });

  it('pins its @adminiumjs dependencies exactly, with no range', () => {
    const groups = ['dependencies', 'devDependencies', 'peerDependencies'] as const;
    for (const group of groups) {
      const deps = (addOn.pkg[group] ?? {}) as Record<string, string>;
      for (const [dep, range] of Object.entries(deps)) {
        if (!dep.startsWith('@adminiumjs/')) continue;
        expect(range, `${addOn.name} ${group}.${dep} must be an exact version`).toMatch(
          /^\d+\.\d+\.\d+/,
        );
      }
    }
  });

  it('ships the two documents the tarball is required to carry', () => {
    // The LICENSE is staged from the repo root at pack time (the MIT License wants its notice in every copy), so it is
    // deliberately absent here; these two are committed per package.
    expect(existsSync(join(addOn.dir, 'README.md'))).toBe(true);
    expect(existsSync(join(addOn.dir, 'TRADEMARKS.md'))).toBe(true);
  });

  it('peer-declares React, and bundles everything else', () => {
    const dist = join(addOn.dir, 'dist');
    if (!existsSync(dist)) return; // dist is gitignored; typecheck → test → build

    const imported = new Set<string>();
    for (const file of readdirSync(dist).filter((f) => f.endsWith('.js'))) {
      const source = readFileSync(join(dist, file), 'utf8');
      // Anchored to a real specifier shape rather than `[^"]*`: the bundles are
      // minified, `from` occurs inside them in other roles, and a permissive
      // class happily matches across a newline into whatever follows.
      for (const match of source.matchAll(/\bfrom\s*"([@a-zA-Z][^"\n]*)"/g)) {
        const specifier = match[1]!;
        const parts = specifier.split('/');
        imported.add(specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]!);
      }
    }

    /*
     * THE RULE CHANGED WITH THE ABI, AND THE OLD ONE WAS "PEER == IMPORT".
     *
     * That held while React was a Rollup external: an add-on peer-declared
     * exactly what its bundle imported. Making the bundle loadable by a browser
     * broke the equation deliberately — a browser cannot resolve a bare
     * specifier, so React now arrives through the host's runtime global and
     * `lucide-react` is bundled outright.
     *
     * So the two halves are now asserted separately, because they became
     * different facts:
     *
     *   `react` IS a peer — the add-on genuinely requires the host to have one,
     *   and exactly one — and is NOT imported, which is the whole point.
     *
     *   everything else is bundled, so it is a build-time dependency and
     *   peer-declaring it would be an install a consumer does not need (npm 7+
     *   auto-installs peers, so that is a real cost).
     */
    const addOnBlock = (addOn.manifest['addOn'] ?? {}) as { slots?: unknown[]; pages?: unknown[] };
    /*
     * A BROWSER HALF IS ALSO ONE A SHOP APP IMPORTS. The Customiser's editor is
     * no slot and no page: an app's customer pages import it from the
     * package's `./browser` entry into their own bundle, where React is the
     * app's. So it peer-declares React like any add-on with screens.
     */
    const exported = Object.keys((addOn.pkg['exports'] ?? {}) as object);
    const hasClient = (addOnBlock.slots ?? []).length > 0 || (addOnBlock.pages ?? []).length > 0 || exported.includes('./browser');
    /*
     * A SERVER-ONLY BUNDLE MAY ASK FOR NODE'S OWN MODULES, AND NOTHING ELSE.
     * With no slot and no page, no byte of it reaches a browser: the engine
     * imports it on Node, which already has `node:crypto` (the PayPal add-on
     * checks a webhook's certificate chain with it). A `node:` specifier is
     * never an install, so the rule "import nothing" still means it.
     */
    const outside = hasClient ? [...imported] : [...imported].filter((specifier) => !specifier.startsWith('node:'));
    expect(new Set(outside), `${addOn.name}'s bundle must import nothing at all`).toEqual(new Set());

    const declared = new Set(Object.keys((addOn.pkg['peerDependencies'] ?? {}) as object));
    /*
     * AN ADD-ON WITH NO BROWSER HALF NEEDS NO REACT. A payment provider is a
     * server half the engine imports and nothing else (no slot, no page), so
     * peer-declaring React would make npm install a library no line of it
     * loads. Such an add-on declares no peer at all.
     */
    if (!hasClient) {
      expect([...declared], `${addOn.name} has no browser half, so it peer-declares nothing`).toEqual([]);
      return;
    }
    expect(declared.has('react'), `${addOn.name} must peer-declare react`).toBe(true);
    for (const specifier of declared) {
      expect(
        specifier === 'react' || specifier === 'react-dom',
        `${addOn.name} peer-declares ${specifier}, which is now bundled rather than shared`,
      ).toBe(true);
    }
  });
});

describe('release shape: the repo-level pieces the pipeline needs', () => {
  it('has a LICENSE at the root for the publish script to stage', () => {
    expect(existsSync(join(REPO, 'LICENSE'))).toBe(true);
  });

  it('has the publish and version-sync scripts', () => {
    expect(existsSync(join(REPO, 'scripts/publish-add-ons.mjs'))).toBe(true);
    expect(existsSync(join(REPO, 'scripts/sync-manifest-versions.mjs'))).toBe(true);
  });

  it('still stages the LICENSE into every package at pack time (the MIT License wants its notice in every copy)', () => {
    // The one release property NO pack-shape test can catch, and it is worth
    // saying why. No package commits a LICENSE; the publish script copies the
    // root one in before packing. `pack-shape.test.ts` stages it the same way
    // in order to reproduce the release's tarball, so if the script ever
    // stopped copying it, that suite would go on passing while every published
    // tarball shipped without a licence. npm's force-include does not save it
    // either — that only applies to a LICENSE that is already on disk.
    //
    // A grep, deliberately: asserting the copy happens for real would mean
    // running the publish script from a unit test. This checks the step is
    // still named, which is what a deletion would remove.
    const script = readFileSync(join(REPO, 'scripts/publish-add-ons.mjs'), 'utf8');
    expect(script).toMatch(/ROOT_LICENSE/);
    expect(script).toMatch(/copyFileSync\(/);
  });

  it('wires the manifest-version sync into the version script, not into memory', () => {
    const root = JSON.parse(readFileSync(join(REPO, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(root.scripts['version']).toContain('changeset version');
    expect(root.scripts['version']).toContain('sync-manifest-versions.mjs');
  });

  it('keeps the changesets fixed group off the never-published packages', () => {
    const config = JSON.parse(readFileSync(join(REPO, '.changeset/config.json'), 'utf8')) as {
      fixed: string[][];
    };
    // `@adminium/*` would sweep in `host` and `host-kit`, and claim to release
    // two packages no registry will ever see.
    expect(config.fixed).toEqual([['@adminium/add-on-*']]);
  });

  it('has the release workflow', () => {
    expect(existsSync(join(REPO, '.github/workflows/release.yml'))).toBe(true);
  });

  /*
   * Add-ons are released into the downloads bucket and read back from
   * downloads.adminium.dev — never published to npm.
   * Greps, deliberately, like the LICENSE check above: these are tripwires for
   * the npm pipeline creeping back in, and each names the exact spelling that
   * pipeline used (`execFileSync('npm', ['publish', …])`, `id-token: write`,
   * `registry-url`).
   */
  it('releases into the downloads bucket, never to npm', () => {
    const workflow = readFileSync(join(REPO, '.github/workflows/release.yml'), 'utf8');
    const script = readFileSync(join(REPO, 'scripts/publish-add-ons.mjs'), 'utf8');
    expect(workflow).not.toMatch(/id-token\s*:/);
    expect(workflow).not.toMatch(/registry-url/);
    expect(workflow).not.toMatch(/npm\s+publish/);
    expect(script).not.toMatch(/['"]publish['"]/);
    expect(script).not.toMatch(/npm\s+publish/);
    expect(script).toMatch(/from '\.\/r2\.mjs'/);
    expect(script).toMatch(/publishObject\(/);
  });

  it('hands the bucket secret to exactly one step', () => {
    // The upload step is the only one that needs it. Every earlier step runs
    // third-party code (`npm ci`, the whole verify), so an extra mapping is an
    // exposure, not a convenience. The credential guard reads only whether the
    // secret is set (`!= ''`), which yields a boolean, never the value.
    const workflow = readFileSync(join(REPO, '.github/workflows/release.yml'), 'utf8');
    expect(workflow.match(/\$\{\{\s*secrets\.R2_SECRET_ACCESS_KEY\s*\}\}/g)).toHaveLength(1);
    expect(workflow.match(/\$\{\{\s*secrets\.R2_ACCESS_KEY_ID\s*\}\}/g)).toHaveLength(1);
  });

  it('vendors the bucket client from the Adminium monorepo', () => {
    // Byte-identity with the canonical copy is checked from the monorepo
    // (`app-release.sh check`), which is where that copy lives. What this repo
    // can check is that the file is the vendored one. That it still WORKS is
    // proven each time the release script imports it: r2.mjs re-derives an AWS
    // SigV4 vector at import and throws before signing anything if it cannot.
    const client = readFileSync(join(REPO, 'scripts/r2.mjs'), 'utf8');
    expect(client).toContain('VENDORED. The canonical copy is `workplan/tools/app-release/r2.mjs`');
  });
});

/*
 * The ledger row, held by running the module that builds it rather than by a
 * grep: the row is what the marketplace reads, and a date in the wrong shape
 * would sit in a committed ledger for good. The specifier is built at run time,
 * so the plain `.mjs` needs no declaration file.
 */
interface LedgerRowModule {
  publishedAtOf(lastModified: string | null, now?: () => Date): string;
  ledgerRow(
    packed: Record<string, unknown>,
    publishedAt: string,
  ): Record<string, unknown>;
}

const ledgerModule = (): Promise<LedgerRowModule> =>
  import(pathToFileURL(join(REPO, 'scripts/ledger-row.mjs')).href) as Promise<LedgerRowModule>;

describe('release shape: every ledger row says when its file was written', () => {
  it('reads publishedAt from the host’s Last-Modified, as an ISO instant', async () => {
    const { publishedAtOf } = await ledgerModule();
    const never = () => {
      throw new Error('the local clock was read although the host sent a date');
    };
    expect(publishedAtOf('Mon, 28 Sep 2026 19:04:05 GMT', never)).toBe('2026-09-28T19:04:05.000Z');
  });

  it('falls back to now only when the host sends no readable date', async () => {
    const { publishedAtOf } = await ledgerModule();
    const now = () => new Date('2026-09-28T20:00:00.000Z');
    expect(publishedAtOf(null, now)).toBe('2026-09-28T20:00:00.000Z');
    expect(publishedAtOf('not a date', now)).toBe('2026-09-28T20:00:00.000Z');
  });

  it('writes the six install facts and the date, and nothing else', async () => {
    const { ledgerRow } = await ledgerModule();
    const packed = {
      name: '@adminiumjs/add-on-invoices',
      key: 'invoices',
      version: '1.0.6',
      objectKey: 'add-ons/invoices/invoices-1.0.6.tgz',
      integrity: 'sha512-AAAA',
      shasum: '0123abcd',
      filename: 'adminiumjs-add-on-invoices-1.0.6.tgz',
      tarball: '/tmp/x.tgz',
      unpackedSize: 1,
      fileCount: 15,
    };
    const row = ledgerRow(packed, '2026-09-28T19:04:05.000Z');
    // Key order is the file's order, so a JSON diff of the ledger stays readable.
    expect(Object.keys(row)).toEqual(['name', 'key', 'version', 'integrity', 'shasum', 'fileCount', 'publishedAt']);
    expect(row).toEqual({
      name: '@adminiumjs/add-on-invoices',
      key: 'invoices',
      version: '1.0.6',
      integrity: 'sha512-AAAA',
      shasum: '0123abcd',
      fileCount: 15,
      publishedAt: '2026-09-28T19:04:05.000Z',
    });
  });

  it('is the row the publish script writes', () => {
    const script = readFileSync(join(REPO, 'scripts/publish-add-ons.mjs'), 'utf8');
    expect(script).toMatch(/from '\.\/ledger-row\.mjs'/);
    expect(script).toMatch(/ledgerRow\(result, publishedAt\.get\(result\.key\)\)/);
    expect(script).toMatch(/publishedAtOf\(released\.lastModified\)/);
  });
});
