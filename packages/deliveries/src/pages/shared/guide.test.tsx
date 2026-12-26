// @vitest-environment jsdom
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { version } from '../../../package.json';
import { guideAt, GuideLink, GUIDES, type Guide } from './guide.tsx';
import type { AddOnTranslate } from './host.ts';

/** The tests run from the package's own folder. */
const ROOT = resolve(process.cwd(), '../..');
const LANGUAGES = ['en-US', 'de-DE', 'da-DK', 'fr-FR', 'cs-CZ', 'ar-EG', 'zh-CN', 'zh-TW'];
const t: AddOnTranslate = (_key, fallback) => fallback;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('the way to the guides', () => {
  it.each((Object.keys(GUIDES) as Guide[]).flatMap((guide) => LANGUAGES.map((language) => ({ guide, language }))))('$guide in $language is a file of this version', ({ guide, language }) => {
    const base = `https://github.com/Adminiumjs/add-ons/blob/v${version}/`;
    const { href } = guideAt(guide, language);
    expect(href.startsWith(base)).toBe(true);
    expect(existsSync(join(ROOT, href.slice(base.length))), href).toBe(true);
  });

  it('offers every language a guide is written in, and no other', () => {
    const docs = join(ROOT, 'packages/deliveries/docs');
    for (const { file, languages } of Object.values(GUIDES)) {
      const there = readdirSync(docs).filter((one) => /^[a-z]{2}-[A-Z]{2}$/.test(one) && existsSync(join(docs, one, file)));
      expect([...languages].sort()).toEqual(there.sort());
    }
  });

  it('reads the language however the page says it', () => {
    expect(guideAt('driver', 'ar-EG-u-nu-latn').language).toBe('ar-EG');
    expect(guideAt('driver', 'zh-TW').language).toBe('zh-TW');
    expect(guideAt('office', 'fr-FR').language).toBe('en-US');
  });

  it('opens beside the page', () => {
    render(<GuideLink t={t} guide="driver" />);
    const link = screen.getByRole('link', { name: /How this works/ });
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('is not there without a signal, nor while something waits on the phone', () => {
    const signal = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    const { rerender } = render(<GuideLink t={t} guide="driver" />);
    expect(screen.queryByRole('link')).not.toBeNull();
    signal.mockReturnValue(false);
    act(() => void window.dispatchEvent(new Event('offline')));
    expect(screen.queryByRole('link')).toBeNull();
    signal.mockReturnValue(true);
    act(() => void window.dispatchEvent(new Event('online')));
    expect(screen.queryByRole('link')).not.toBeNull();
    rerender(<GuideLink t={t} guide="driver" held />);
    expect(screen.queryByRole('link')).toBeNull();
  });
});
