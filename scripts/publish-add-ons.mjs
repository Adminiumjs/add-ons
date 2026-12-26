#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/**
 * Pack, X-ray, upload and LEDGER every add-on in this repository.
 *
 * Add-ons are not published to npm. Each packed file goes into the Adminiumjs
 * downloads bucket at `add-ons/<key>/<key>-<version>.tgz`, is read back from
 * https://downloads.adminium.dev, and only then enters the ledger. `npm pack`
 * survives as the LOCAL packer, because the server's hardened unpacker reads
 * exactly its tar shape. The bucket client is `scripts/r2.mjs`, vendored byte
 * for byte from the Adminium monorepo's
 * `workplan/tools/app-release/r2.mjs` — the same file every app repo releases with.
 *
 * ── WHY A SCRIPT ────────────────────────────────────────────────────────────
 *
 *  - The packed NAME differs from the source name: `@adminium/add-on-x` is
 *    rewritten to `@adminiumjs/add-on-x` at pack time. The name only labels
 *    the tarball's package.json and the ledger row now — nothing resolves it
 *    on a registry — but it stays so every row, old and new, reads the same.
 *  - `devDependencies` name `@adminium/add-on-host`, which is on no registry,
 *    and `scripts` name tsconfigs that `files[]` excludes. Both would ship as
 *    instructions a consumer cannot follow.
 *  - The LICENSE lives once, at the repo root, and the MIT License wants it in every
 *    copy. npm only picks up a LICENSE from the PACKAGE root, so one is staged
 *    beside each package at pack time and removed afterwards.
 *  - The release LEDGER records the integrity of the exact bytes the public
 *    address serves. The marketplace catalog carries it to every server, which
 *    keeps a download only if its bytes hash to it — the fingerprint never
 *    comes from the bucket the file came from.
 *
 * ── WHAT THIS DELIBERATELY DOES *NOT* COPY FROM THE MONOREPO ────────────────
 *
 * No alias rewriting, no topological sort, no internal-graph assertion. Those
 * exist there because its packages depend on each other. Here they do not:
 * measured across all six built bundles, the only bare imports are `react`,
 * `react/jsx-runtime` and `lucide-react`. Publish order is therefore arbitrary,
 * and machinery for edges that do not exist is machinery that rots.
 *
 * ── PACK EVERYTHING, THEN UPLOAD EVERYTHING ─────────────────────────────────
 *
 * The one structural idea worth copying wholesale. A released version is
 * IMMUTABLE — the bucket lock keeps every file for good — so a defect
 * discovered while packing package five must not leave four already in the
 * bucket. Every tarball is built and X-rayed first; nothing is uploaded until
 * all of them pass.
 *
 * ── RE-RUNNING IS THE RECOVERY ──────────────────────────────────────────────
 *
 * If an upload or a read-back fails part-way, no ledger is written and no tag
 * is cut, so the same version can be dispatched again. Files already in the
 * bucket with the same bytes are accepted (`npm pack` is reproducible from the
 * same sources); a file there with DIFFERENT bytes stops the run, and that
 * version number is burned for every add-on in the fixed group.
 *
 *   node scripts/publish-add-ons.mjs --dry-run     # pack + X-ray, upload nothing
 *   node scripts/publish-add-ons.mjs               # upload, read back, write the ledger
 *
 * A real run needs R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID and
 * R2_SECRET_ACCESS_KEY; release.yml maps them from the Adminiumjs organization.
 * Both runs first read the newest published @adminiumjs/adminium from the npm
 * registry, and refuse any manifest whose compatibility.minAdminiumVersion is
 * newer: a claim inside a released file is permanent, and one no server can
 * meet makes the file uninstallable the day a server enforces it.
 */

import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { assertMinimumReleased, newestAdminium, objectKeyFor, publishObject, r2ConfigFromEnv, sriOf } from './r2.mjs';
import { ledgerRow, publishedAtOf } from './ledger-row.mjs';
import { heldBack, mappedName as mapped, publishManifest, releasedReadme, xray } from './tarball-shape.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PACKAGES = join(ROOT, 'packages');
const OUT_DIR = join(ROOT, 'scripts/out');
const ROOT_LICENSE = join(ROOT, 'LICENSE');
const LEDGER = join(ROOT, 'RELEASES.json');

const SCOPE = process.env['NPM_SCOPE'] ?? 'adminiumjs';
const DRY_RUN = process.argv.includes('--dry-run');
const UNKNOWN = process.argv.slice(2).filter((arg) => arg !== '--dry-run');
if (UNKNOWN.length > 0) {
  throw new Error(`unknown argument(s): ${UNKNOWN.join(' ')} — the only flag is --dry-run`);
}

const mappedName = (key) => mapped(key, SCOPE);

/** Opens a JSON file of one package (a sample bundle the manifest names), or undefined. */
const readerFor = (dir) => (path) => {
  try {
    return JSON.parse(readFileSync(join(dir, path), 'utf8'));
  } catch {
    return undefined;
  }
};

/**
 * Discovered, never listed — the same rule `trademarks.test.ts` uses: a package
 * is an add-on when it carries a `manifest.json`. `host` and `host-kit` have
 * none and are excluded by construction rather than by a list someone has to
 * remember to update (both stay private permanently: an add-on takes no
 * runtime dependency the host does not already have).
 */
function addOns() {
  return readdirSync(PACKAGES, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => ({ name: entry.name, dir: join(PACKAGES, entry.name) }))
    .filter((pkg) => existsSync(join(pkg.dir, 'manifest.json')))
    .map((pkg) => ({
      ...pkg,
      pkgPath: join(pkg.dir, 'package.json'),
      pkg: JSON.parse(readFileSync(join(pkg.dir, 'package.json'), 'utf8')),
      manifest: JSON.parse(readFileSync(join(pkg.dir, 'manifest.json'), 'utf8')),
    }))
    .sort((a, b) => (a.name < b.name ? -1 : 1));
}

/** Stage the publish-time package.json, README and LICENSE; returns the undo. */
function stage(addOn) {
  const original = readFileSync(addOn.pkgPath, 'utf8');
  const licensePath = join(addOn.dir, 'LICENSE');
  const hadLicense = existsSync(licensePath);

  const readmePath = join(addOn.dir, 'README.md');
  const readme = readFileSync(readmePath, 'utf8');
  const staged = publishManifest(addOn, { scope: SCOPE, read: readerFor(addOn.dir) });

  writeFileSync(addOn.pkgPath, `${JSON.stringify(staged, null, 2)}\n`);
  writeFileSync(readmePath, releasedReadme(readme, { name: addOn.name, version: addOn.pkg.version, files: staged.files }));
  if (!hadLicense) copyFileSync(ROOT_LICENSE, licensePath);

  return () => {
    writeFileSync(addOn.pkgPath, original);
    writeFileSync(readmePath, readme);
    if (!hadLicense) rmSync(licensePath, { force: true });
  };
}

function packOne(addOn) {
  const undo = stage(addOn);
  try {
    const raw = execFileSync(
      'npm',
      ['pack', '--json', '--pack-destination', OUT_DIR, '--ignore-scripts'],
      { cwd: addOn.dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
    );
    const [result] = JSON.parse(raw);
    const tarball = join(OUT_DIR, result.filename);
    xray(`${mappedName(addOn.manifest.key)}@${addOn.pkg.version}`, result.files.map((f) => f.path), { manifest: addOn.manifest, read: readerFor(addOn.dir) });
    // `npm pack --json` reports the sha512 SRI of the bytes it just wrote.
    // Asserted equal to a hash of the file on disk rather than trusted: the
    // ledger must name the bytes that are uploaded, and the upload reads the file.
    const onDisk = sriOf(readFileSync(tarball));
    if (onDisk !== result.integrity) {
      throw new Error(`${result.filename}: npm pack reported ${result.integrity}, the file hashes to ${onDisk}`);
    }
    return {
      name: mappedName(addOn.manifest.key),
      key: addOn.manifest.key,
      version: addOn.pkg.version,
      objectKey: objectKeyFor({ kind: 'add-on', key: addOn.manifest.key, version: addOn.pkg.version }),
      integrity: result.integrity,
      shasum: result.shasum,
      filename: result.filename,
      tarball,
      unpackedSize: result.unpackedSize,
      fileCount: result.entryCount ?? result.files.length,
    };
  } finally {
    undo();
  }
}

/** Into the bucket and served back with the same sha512 — or a thrown error. */
async function uploadOne(packed, config) {
  const released = await publishObject({
    config,
    kind: 'add-on',
    key: packed.key,
    version: packed.version,
    bytes: readFileSync(packed.tarball),
    log: (line) => console.log(`    ${line}`),
  });
  if (released.integrity !== packed.integrity) {
    throw new Error(`${packed.objectKey}: uploaded ${released.integrity}, packed ${packed.integrity}`);
  }
  return released;
}

async function main() {
  if (!existsSync(ROOT_LICENSE)) {
    throw new Error(`no LICENSE at ${ROOT_LICENSE}; every tarball needs one staged from it`);
  }
  // Before packing: a missing credential should cost nothing.
  const config = DRY_RUN ? undefined : r2ConfigFromEnv(process.env);
  if (config?.test) console.log(`TEST ENDPOINTS — bucket ${config.endpoint}, read-back ${config.publicBase}`);
  const every = addOns();
  // Built, tested and not proved yet: named here on every run, and left out of it.
  for (const addOn of every) {
    const why = heldBack(addOn.pkg);
    if (why !== null) console.log(`HELD BACK  ${addOn.manifest.key}: ${why}`);
  }
  const found = every.filter((addOn) => heldBack(addOn.pkg) === null);
  if (found.length < 6) {
    // An empty or short discovery is the worst outcome: a release that silently
    // ships nothing looks exactly like a release that succeeded.
    throw new Error(`only ${found.length} add-on(s) discovered under packages/; expected at least 6`);
  }

  // Version parity, before anything is packed. `changeset version` bumps
  // package.json and leaves manifest.json behind; the two must agree because
  // the manifest's version is what a deployment installs by.
  const skewed = found.filter((a) => a.pkg.version !== a.manifest.version);
  if (skewed.length > 0) {
    throw new Error(
      'package.json and manifest.json versions disagree — run `node scripts/sync-manifest-versions.mjs`:\n' +
        skewed.map((a) => `  ${a.name}: package ${a.pkg.version}, manifest ${a.manifest.version}`).join('\n'),
    );
  }

  // A minimum no published Adminium meets would sit in every released file
  // forever, so it is refused before anything is packed.
  const newest = await newestAdminium();
  for (const addOn of found) {
    const minimum = assertMinimumReleased(addOn.manifest, newest);
    console.log(`  ${addOn.manifest.key}@${addOn.manifest.version} needs Adminium ${minimum}`);
  }
  console.log(`Every minimum is met by a published Adminium (newest: ${newest}).`);

  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(OUT_DIR, { recursive: true });

  console.log(`Packing ${found.length} add-on(s)…`);
  const packed = found.map((addOn) => {
    const result = packOne(addOn);
    console.log(
      `  ok  ${result.name}@${result.version}  ${result.fileCount} files, ` +
        `${(result.unpackedSize / 1024).toFixed(0)} KB unpacked`,
    );
    return result;
  });

  if (DRY_RUN) {
    console.log(`\nDry run: ${packed.length} tarball(s) in ${relative(ROOT, OUT_DIR)}, nothing uploaded.`);
    for (const p of packed) console.log(`  ${p.objectKey}  ${p.integrity}`);
    return;
  }

  console.log(`\nUploading ${packed.length} add-on(s)…`);
  const publishedAt = new Map();
  for (const result of packed) {
    console.log(`  ${result.name}@${result.version}`);
    const released = await uploadOne(result, config);
    publishedAt.set(result.key, publishedAtOf(released.lastModified));
    console.log(`    written ${publishedAt.get(result.key)}`);
  }

  // The ledger last, and only over what the public address serves: the host
  // is the receipt, not the upload's 200.
  // Each row carries `publishedAt`, the host's own Last-Modified for the file
  // (see ledger-row.mjs).
  // Written atomically so an interrupted release cannot leave a half-file that
  // the website would read as the catalog's source of truth.
  const ledger = {
    schemaVersion: 1,
    releases: packed
      .map((result) => ledgerRow(result, publishedAt.get(result.key)))
      .sort((a, b) => (a.name < b.name ? -1 : 1)),
  };
  const partial = `${LEDGER}.partial`;
  writeFileSync(partial, `${JSON.stringify(ledger, null, 2)}\n`);
  renameSync(partial, LEDGER);
  console.log(`\nWrote ${relative(ROOT, LEDGER)} with ${ledger.releases.length} release(s).`);
}

await main();
