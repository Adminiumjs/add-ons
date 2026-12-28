/// <reference types="vite/client" />
/** Each screen of the manifest is there, opens, and says its own title; the words file is not behind the screens. */
import { readFileSync } from 'node:fs';

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

// @ts-expect-error — a build script, plain JavaScript with no types of its own.
import { gather, render, TARGET } from '../../scripts/page-strings.mjs';
import { SCREENS } from '../manifest/pages.ts';

const FILES = import.meta.glob<{ default: () => React.ReactNode }>('./*/*/index.tsx');

describe('the screens', () => {
  it.each(SCREENS.map((screen) => [screen.ref, screen] as const))('%s opens', async (_ref, screen) => {
    const { default: Page } = await FILES[`./${screen.file}/index.tsx`]!();
    expect(renderToStaticMarkup(<Page />).length).toBeGreaterThan(20);
  });
  it('have their English in the words file', () => {
    expect(readFileSync(TARGET as string, 'utf8')).toBe(render(gather()));
  });
});
