/** The types of `vite-plugin.mjs`, for the packages' `vite.config.ts`. */
import type { Plugin } from 'vite';

export function sectionWords(partDir: string, section: string): Record<string, Record<string, string>>;
export function wordSections(): Plugin;
