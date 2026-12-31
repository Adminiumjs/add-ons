import type { Plugin } from 'vite';

export function readerCode(): Promise<string>;
export function readerCodePlugin(options: { readonly real: boolean }): Plugin;
