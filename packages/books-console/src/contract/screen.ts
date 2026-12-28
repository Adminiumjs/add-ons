import { fileURLToPath } from 'node:url';

import { build } from 'vite';

/** `node screen.ts <what>`: one of the screens, built as an add-on builds it: one file, with the host's React and parts left to the shims. */
async function screen(service: Record<string, unknown>, exported: string, sample: boolean): Promise<string> {
  const own = fileURLToPath(new URL('../index.ts', import.meta.url));
  const shim = (name: string): string => fileURLToPath(new URL(`../../../../node_modules/@adminium/add-on-contracts/dist/runtime/${name}.js`, import.meta.url));
  const ENTRY = 'virtual:screen';
  const guide = service['kind'] === 'service' ? ', guide: XERO_GUIDE' : '';
  const said = await build({
    configFile: false,
    logLevel: 'error',
    json: { namedExports: false },
    esbuild: { jsx: 'automatic' },
    resolve: { alias: [{ find: /^react\/jsx-(dev-)?runtime$/, replacement: shim('jsx-runtime') }, { find: /^react-dom$/, replacement: shim('react-dom') }, { find: /^react$/, replacement: shim('react') }] },
    plugins: [
      {
        name: 'a-screen',
        resolveId: (id) => (id.endsWith(ENTRY) ? `\0${ENTRY}` : undefined),
        load: (id) => (id === `\0${ENTRY}` ? `import { createElement } from 'react'; import { ${exported}, XERO_GUIDE } from ${JSON.stringify(own)}; ${sample ? `import { WithSample } from ${JSON.stringify(fileURLToPath(new URL('../sample/index.tsx', import.meta.url)))};` : ''} const service = { ...${JSON.stringify(service)}${guide} }; const page = () => createElement(${exported}, { service }); export default ${sample ? `() => createElement(WithSample, { kind: service.kind, at: new URLSearchParams(location.search).get('at') ?? 'open', newer: new URLSearchParams(location.search).has('newer') }, page())` : 'page'};` : undefined),
      },
    ],
    build: { write: false, lib: { entry: ENTRY, formats: ['es'], fileName: () => 'page.js' }, rollupOptions: { output: { inlineDynamicImports: true } }, target: 'es2022', sourcemap: false },
  });
  const [{ output }] = [said].flat() as unknown as [{ output: { type: string; code?: string }[] }];
  return output.find((one) => one.type === 'chunk')!.code!;
}

process.stdout.write(await screen(...(JSON.parse(process.argv[2]!) as Parameters<typeof screen>)));
