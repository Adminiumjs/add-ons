/** A screen as a person sees it who is signed in at the contract's server: the parts are the tests' plain ones, every answer is the server's. */
import { cleanup, render, screen, within } from '@testing-library/react';
import { vi } from 'vitest';

import { DocumentsPage, FilesPage, MatchingPage, StartPage, SwitchesPage, type BooksPage, type BooksService } from '../index.ts';
import { Refused, resetWorld, world as host } from '../testing/host.tsx';
import type { Caller, World } from './harness.ts';
import { FILE_ADD_ON, SERVICE_ADD_ON } from './practice.ts';

export const SERVICE: BooksService = { key: SERVICE_ADD_ON, name: 'Practice books', kind: 'service' };
export const FILE: BooksService = { key: FILE_ADD_ON, name: 'Practice file', kind: 'file' };
const PAGES = { start: StartPage, documents: DocumentsPage, matching: MatchingPage, switches: SwitchesPage, files: FilesPage } as const;

export function visit(who: Caller, service: BooksService, page: BooksPage, ...rest: string[]): void {
  cleanup();
  resetWorld();
  host.key = service.key;
  host.splat = [`${service.key}-${page}`, ...rest].join('/');
  host.api = async (method, path, payload) => {
    const said = await who.send<{ error?: { message?: string; details?: { reason?: string } } }>(method.toUpperCase(), path, payload);
    if (said.status >= 400) throw new Refused(said.status, said.body.error?.message, said.body.error?.details?.reason);
    return said.body;
  };
  const Screen = PAGES[page];
  render(<Screen service={service} />);
}
export const text = (): string => (document.body.textContent ?? '').replace(/\s+/g, ' ');
export const dialog = () => within(screen.getByRole('dialog'));
/** The last address a screen went to, without the add-on's part. */
export const wentTo = (): string => (host.went.at(-1) ?? '').split('/').slice(3).join('/');

/** The browser's clock goes with the server's. */
export async function clock(world: World, at: number): Promise<void> {
  vi.setSystemTime(at);
  await world.clock(at);
}
