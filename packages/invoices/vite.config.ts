import { fileURLToPath } from "node:url";
import { build, type Plugin, type PluginOption } from "vite";
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

import { wordSections } from '../../scripts/words/vite-plugin.mjs';
import { readerCodePlugin } from './scripts/reader-code.mjs';

/** The host-runtime shims this add-on's React imports are aliased to, so a host loading it supplies its own React. */
const HOST_RUNTIME_REACT = fileURLToPath(
  new URL("../host/src/runtime/react.ts", import.meta.url),
);
const HOST_RUNTIME_JSX = fileURLToPath(
  new URL("../host/src/runtime/jsx-runtime.ts", import.meta.url),
);


/**
 * TWO HALVES, AND THE FILENAMES THE MANIFEST NAMES.
 *
 * This used to build ONE file, with three sentences borrowed from
 * `holiday-calendars` explaining why the second half would have been a module
 * written to satisfy a schema. Every one of those sentences is STILL TRUE and
 * none of them has been deleted — read them below before adding anything to
 * `server.ts`, because they still say what may not go in it. What changed is
 * not the reasoning; it is that a second half now has a job those sentences
 * never contemplated.
 *
 *   IT STILL HAS NO CREDENTIAL. `connect: { kind: "none" }`, no `secret: true`
 *   setting, nothing that would have to be kept out of a page.
 *
 *   IT STILL HAS NO EGRESS. No `network.allow`, no `outbound-http` capability,
 *   and nobody to call. Every symbol it draws is drawn from tables compiled
 *   into these bundles.
 *
 *   SO IT STILL HAS NO DEMO TRANSPORT. `demoTransport` exists so that an
 *   add-on which would otherwise make a real third-party call in a demo can
 *   make a stand-in one instead. There is no call here to stand in for, and
 *   the manifest still does not carry the field.
 *
 * WHAT THE SERVER HALF IS FOR, THEN: it is the entry point ADMINIUM loads when
 * a document profile names this add-on — `addOn.provides[].server`, resolved
 * in the engine's `document.render` job, which never runs in a page. A
 * provider that lived only in `client.js` could not be reached from there at
 * all. It is not a place to keep a secret; it is a place the server can import
 * from.
 *
 * WHAT WOULD CHANGE THE REST: a code allocated by somebody else. A shop that
 * wanted a real, globally unique article number buys a company prefix from a
 * numbering authority and is issued a range; an add-on that FETCHED the next
 * number from one would need a credential and an egress list, and would stop
 * being this add-on. See the README — the whole claim is that the shop types a
 * number it already owns and this draws it correctly.
 *
 * `manifest.json` points at built files, and this map is the single source of
 * truth for the name: the build writes it, `manifest.test.ts` asserts the
 * manifest uses exactly it, and `dist.test.ts` asserts it landed on disk.
 */
export const OUTPUT = {
  /** Built from `src/index.ts` — everything a browser gets. */
  client: 'dist/client.js',
  /** Built from `src/server.ts` — the `document-render@1` provider. */
  server: 'dist/server.js',
  /** Built from `src/page/index.tsx`: the dashboard page "Invoices". */
  page: 'dist/page.js',
  /** Built from `src/read-page/index.tsx`: the dashboard page "Read an e-invoice". */
  read: 'dist/read.js',
} as const;

/**
 * The runtime dependencies the host already has, matched by PREFIX rather than
 * by exact name.
 *
 * `lucide-react` is on the list even though this add-on imports no icon: the
 * externals list says what a bundle may not INLINE, and a list trimmed to
 * today's imports is a list that silently stops protecting the day somebody
 * adds one. The prefix form is what keeps `react/jsx-dev-runtime` — the
 * development element factory a non-release build resolves — from being
 * quietly inlined beside the ordinary one.
 */
const EXTERNAL: never[] = [];

/**
 * Build the server half after the client half, in the same `vite build`.
 *
 * TWO BUILDS RATHER THAN TWO LIB ENTRIES, and the reason is the single-bundle
 * rule: two entries in one Rollup run share their common modules through a
 * generated chunk, so the client would stop being a single self-contained ESM
 * bundle and would start importing a sibling file the manifest does not name.
 * `sheet.ts` and `codes.ts` are reached from BOTH entries here, so this is not
 * hypothetical — one Rollup run would certainly hoist them. Two runs give two
 * standalone files. `configFile: false` keeps this plugin out of the inner
 * build, so there is no recursion to guard against.
 *
 * NO REACT ALIAS ON THIS ONE, deliberately. The server half imports no React
 * and must not: it is loaded by Node in the engine's job runner, where the
 * host-runtime shim's global does not exist and reading it would throw at
 * module init.
 */
function serverHalf(): Plugin {
  return {
    name: "add-on-invoices:server-half",
    apply: "build",
    async closeBundle() {
      await build({
        configFile: false,
        logLevel: "warn",
        build: {
          // The client build has already emptied `dist/`; emptying it again
          // here would delete the bundle this one is meant to sit beside.
          emptyOutDir: false,
          lib: {
            entry: "src/server.ts",
            formats: ["es"],
            fileName: () => "server.js",
          },
          rollupOptions: { external: EXTERNAL },
          target: "es2022",
          // NO SOURCEMAP — see the note above `export default`.
          sourcemap: false,
        },
      });
    },
  };
}


/**
 * "Read an e-invoice" is a page and a file of its own, and its words come with
 * it. The page "Invoices" takes the staff's words whole, language by language,
 * so the reader's are left out of its build: nobody could see them there.
 */
function withoutTheReadersWords(): Plugin {
  return {
    name: 'add-on-invoices:without-the-readers-words',
    enforce: 'pre',
    transform(code, id) {
      if (!/\/translations\/staff\/[^/]+\.json$/.test(id)) return null;
      const words = JSON.parse(code) as Record<string, string>;
      return { code: JSON.stringify(Object.fromEntries(Object.entries(words).filter(([key]) => !key.startsWith('read.')))), map: null };
    },
  };
}

/** The same sections for the test run, which reads this config and no inner build. */
const testWords = (): Plugin[] => [{ ...wordSections(), apply: 'serve' }, { ...readerCodePlugin({ real: false }), apply: 'serve' }];

/**
 * THE DASHBOARD PAGES — a third half, and the only one that runs inside
 * Adminium's own shell rather than an app's.
 *
 * It is built apart from `client.js` because what it may not inline is a
 * different list. The slot fills borrow only React from their host; a page
 * borrows the UI kit, the router, the query client and the host's own helpers
 * as well, because it renders INSIDE the dashboard and every one of those has
 * to be the single running copy. Two react-query caches behind one provider is
 * a screen that hangs with nothing in the console.
 *
 * TWO HALVES OF THE RECIPE, BOTH LOAD-BEARING. `resolve.alias` points each real
 * specifier at the published shim, and `external` keeps the shims themselves
 * out of the bundle so the HOST's copy is what runs. Alias without external
 * inlines the shim and it reads the host global at the wrong time; external
 * without alias leaves a bare `react` import no browser can resolve.
 */
function dashboardPage(name: 'page' | 'read', entry: string): Plugin {
  /*
   * The shim's FILE, not its package specifier — and this is the whole
   * difference between a page that loads and one that 404s.
   *
   * A bundle is served from `/api/v1/add-ons/<key>/bundle/…` and imported by
   * URL. A bare `import … from "@adminium/add-on-contracts/runtime/ui"` left in
   * it would be resolved by the BROWSER, relative to that URL, against a path
   * that does not exist — and no import map is in play. Node resolves it fine,
   * which is exactly how a test can pass while the real thing is broken.
   *
   * So the shims are INLINED. They are a few lines each that read the host's
   * global, so inlining costs nothing and the bundle ends up importing
   * nothing at all — the rule every other add-on here already follows, and
   * which `release-shape.test.ts` enforces across the repository.
   */
  const shim = (name: string): string =>
    fileURLToPath(
      new URL(`../../node_modules/@adminium/add-on-contracts/dist/runtime/${name}.js`, import.meta.url),
    );
  return {
    name: `add-on-invoices:dashboard-${name}`,
    apply: "build",
    async closeBundle() {
      await build({
        configFile: false,
        logLevel: "warn",
        plugins: [react(), ...(name === 'read' ? [wordSections(), readerCodePlugin({ real: true })] : [withoutTheReadersWords()])],
        resolve: {
          alias: [
            { find: /^react\/jsx-dev-runtime$/, replacement: shim("jsx-runtime") },
            { find: /^react\/jsx-runtime$/, replacement: shim("jsx-runtime") },
            { find: /^react-dom$/, replacement: shim("react-dom") },
            { find: /^react$/, replacement: shim("react") },
            { find: /^@adminium\/ui$/, replacement: shim("ui") },
            { find: /^@adminium\/i18n$/, replacement: shim("i18n") },
            { find: /^@tanstack\/react-router$/, replacement: shim("router") },
            { find: /^@tanstack\/react-query$/, replacement: shim("query") },
          ],
        },
        build: {
          emptyOutDir: false,
          lib: {
            entry,
            formats: ["es"],
            fileName: () => `${name}.js`,
          },
          rollupOptions: {
            // NOTHING is external: see the note on `shim` above. What the host
            // provides arrives through the global the shims read, not through
            // an import the browser would have to resolve.
            external: [],
            // ONE FILE, its languages inside it. The host serves an add-on's
            // bundle only at the paths its manifest names, so a language split
            // into a chunk of its own answers 404 and the page stays English.
            // Every other page add-on here builds the same way.
            output: { inlineDynamicImports: true },
          },
          target: "es2022",
          sourcemap: false,
        },
      });
    },
  };
}

/**
 * The React aliases, applied to the BUILD ONLY.
 *
 * A top-level `resolve.alias` would apply to vitest as well, because vitest
 * reads this same config — and then the add-on's own source would resolve
 * `react` to the shim during tests, which throws at module init because no HOST
 * provided a runtime. Tests must render against the real React; only the
 * artefact a browser loads needs the shim.
 *
 * `apply: "build"` is what draws that line, and it is the whole reason this is
 * a plugin rather than three lines of config.
 */
function hostRuntimeAlias(): PluginOption {
  return {
    name: "adminium:host-runtime-alias",
    apply: "build",
    config: () => ({
      resolve: {
        /*
         * ANCHORED REGEXES IN THE ARRAY FORM. Vite's object aliases match by
         * PREFIX, so a `react` key also swallows `react/jsx-runtime` and
         * resolves it to `<…>/react.ts/jsx-runtime` — an ENOTDIR nobody would
         * read as "your alias was too greedy".
         */
        alias: [
          { find: /^react\/jsx-dev-runtime$/, replacement: HOST_RUNTIME_JSX },
          { find: /^react\/jsx-runtime$/, replacement: HOST_RUNTIME_JSX },
          { find: /^react$/, replacement: HOST_RUNTIME_REACT },
        ],
      },
    }),
  };
}


/**
 * An add-on's client half builds to a SINGLE ESM bundle.
 *
 * React is external because the host already has it: an add-on shipping its own
 * would put two copies of the reconciler in one page, and hooks called across
 * the seam would throw.
 *
 * NO SOURCEMAPS IN THE PUBLISHED ARTEFACT. A sourcemap's `sourcesContent` is a
 * VERBATIM COPY of every source file, comments included — so the largest file
 * in the artefact would be the one most likely to carry a word the release
 * sweep bans, and the one a grep over `dist/` is most tempted to skip by
 * extension. That is not hypothetical: it is what `packages/shipping-dhl`
 * shipped until somebody grepped the built output by hand. `dist.test.ts` here
 * asserts no `.map` exists, so flipping this flag back on turns the suite red
 * rather than quietly re-opening the hole.
 */
export default defineConfig({
  plugins: [hostRuntimeAlias(), react(), serverHalf(), dashboardPage('page', 'src/page/index.tsx'), dashboardPage('read', 'src/read-page/index.tsx'), testWords()],
  build: {
    lib: {
      entry: 'src/index.ts',
      formats: ['es'],
      fileName: () => 'client.js',
    },
    rollupOptions: {
      external: EXTERNAL,
    },
    target: 'es2022',
    sourcemap: false,
  },
  test: {
    // Every engine here is pure and every suite runs headless: both surfaces
    // are rendered with `renderToStaticMarkup`, which needs no DOM.
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    /*
     * THE MOVED PAGE'S OWN TESTS ARE HERE AND ARE NOT RUN YET.
     *
     * All ten came across with the surface and they are worth keeping — they
     * are the coverage that screen had in the engine. They cannot run in this
     * package yet: every one of them renders through the DASHBOARD's harness
     * (`@testing-library/react`, its `app/query.js`, `app/router.js`,
     * `i18n/testing.js` and `test/fixtures.js`), and this suite is headless
     * `node` with none of that. Building that harness here is the next step of
     * the move; excluding them says so out loud rather than deleting the files
     * and quietly losing what they check.
     */
    /*
     * The page's MODEL tests run here; its component tests do not, yet.
     *
     * The five model suites are pure — the money law, the envelope, the block
     * list, the ops, the languages — and they need no DOM and no host. The five
     * component suites mount the engine's whole app router and navigate to
     * `/invoices`, a shell that does not exist in this package; they are being
     * ported onto the harness in `src/page/testing/`.
     */
    // The contract needs a built Adminium and databases: `vitest.contract.ts`.
    exclude: ['**/node_modules/**', 'src/contract/**'],
    /*
     * The page's component suites need a DOM and a HOST. `host.tsx` publishes
     * the runtime their imports read — before any test file is imported, which
     * is the ordering the shims require — and each of those files carries its
     * own `@vitest-environment happy-dom`, because everything else in this
     * package is headless and should stay that way.
     */
    setupFiles: ['src/page/testing/host.tsx'],
    // `dist.test.ts` builds the bundle before it greps it.
    testTimeout: 120_000,
    // TWO SUITES NEED `dist/` ON DISK — `dist.test.ts` greps it and
    // `manifest.test.ts` checks the entry points the manifest declares are
    // really there. Each builds it if it is missing, and two `vite build` runs
    // against one `dist/` in parallel would race: the second empties the
    // directory the first is still writing.
    fileParallelism: false,
  },
});
