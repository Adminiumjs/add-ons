// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { blankPage } from '../shared/site.ts';
import { Refused, resetWorld, seed, world, type Call } from '../testing/host.tsx';
import { Shell } from './Editor.tsx';
import { DOMAINS_PATH, statusPath, SURFACES_PATH } from './engine.ts';

const { default: LandingPages } = await import('../landing/index.tsx');

type Row = Record<string, string | number | boolean | null>;

const DRAFT = blankPage('Showroom open day', 'en-US');

function pageRow(more: Partial<Record<string, unknown>> = {}): Row {
  const draft = (more['draft'] as unknown) ?? DRAFT;
  return {
    id: 7,
    name: 'Showroom open day',
    slug: 'open-day',
    state: 'draft',
    language: 'en-US',
    published: null,
    published_at: null,
    updated_at: '2026-11-03T10:00:00.000Z',
    ...more,
    // Text, the way SQLite hands a JSON column back.
    draft: JSON.stringify(draft),
  } as Row;
}

interface Serve {
  notice?: boolean;
  reach?: string;
  hosts?: { host: string; home: string }[];
  homeOf?: string[];
  other?: (method: string, path: string, payload: unknown) => unknown;
}
function serve(more: Serve = {}): void {
  world.api = (method, path, payload) => {
    if (method === 'get' && path === statusPath('7')) {
      const hosts = more.hosts ?? [];
      return {
        data: {
          installId: 'install-pages',
          reach: { state: more.reach ?? 'reachable', proxyUnchecked: false },
          notice: more.notice ?? true,
          publicOrigin: 'https://crm.example.test',
          hosts,
          page: {
            key: '7',
            slug: 'open-day',
            state: 'live',
            addresses: [{ host: 'crm.example.test', url: 'https://crm.example.test/x/pages/open-day', home: false }],
            canonical: 'https://crm.example.test/x/pages/open-day',
            homeOf: more.homeOf ?? [],
          },
        },
      };
    }
    return more.other?.(method, path, payload) ?? {};
  };
}

/** What the canvas was handed: its props, as Adminium's canvas reads them. */
const canvas = (): Record<string, any> => world.canvas as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const open = async (key = '7'): Promise<void> => {
  world.splat = `pages/page/${key}`;
  render(<LandingPages />);
  await screen.findByRole('region', { name: 'Page canvas' });
  // The status read names the install the canvas asks its routes with.
  await waitFor(() => expect(canvas()['install']).toBe('install-pages'));
};
const writes = (kind: Call['kind']): Call[] => world.calls.filter((call) => call.kind === kind && call.table === 'pages');
const stored = (): Record<string, unknown> => world.tables['pages']?.[0] as Record<string, unknown>;
const toastTitles = (): string[] => world.toasts.map((toast) => String(toast.title));
const panel = (): HTMLElement => screen.getByRole('dialog', { name: 'Page' });

beforeEach(() => {
  resetWorld();
  serve();
});
afterEach(() => cleanup());

describe('the canvas', () => {
  it('is Adminium’s, handed the page as it is kept, the add-on, its install and the person’s rights', async () => {
    seed('pages', [pageRow()]);
    await open();
    const props = canvas();
    expect(props['addOn']).toBe('pages');
    expect(props['canEdit']).toBe(true);
    expect(props['canDraft']).toBe(true);
    expect(props['page']).toEqual({ key: '7', name: 'Showroom open day', slug: 'open-day', state: 'draft', language: 'en-US', draft: JSON.stringify(DRAFT), published: null, publishedAt: null, updatedAt: '2026-11-03T10:00:00.000Z' });
    expect(props['addressOf']('open-day')).toBe('https://crm.example.test/x/pages/open-day');
    // An address just changed is read on the install's public address until the status is read again.
    expect(props['addressOf']('spring')).toBe('https://crm.example.test/x/pages/spring');
  });

  it('saves the working copy with the add-on’s own write, and answers with the row as written', async () => {
    seed('pages', [pageRow()]);
    await open();
    const next = { ...DRAFT, rev: 1 };
    let row: Record<string, unknown> = {};
    await act(async () => {
      row = await canvas()['write']({ draft: next });
    });
    expect(writes('update')).toEqual([{ kind: 'update', table: 'pages', key: '7', values: { draft: next } }]);
    expect(writes('move')).toEqual([]);
    expect(row).toMatchObject({ key: '7', state: 'draft', draft: next });
  });

  it('publishes as a move to live, with the published copy in the same write', async () => {
    seed('pages', [pageRow()]);
    await open();
    await act(async () => {
      await canvas()['write']({ state: 'live', published: DRAFT, draft: DRAFT });
    });
    expect(writes('move')).toEqual([{ kind: 'move', table: 'pages', key: '7', values: { to: 'live', values: { published: DRAFT, draft: DRAFT } } }]);
    expect(writes('update')).toEqual([]);
    expect(stored()['state']).toBe('live');
    // Live is somewhere else for visitors: the page's status is read again.
    await waitFor(() => expect(world.calls.filter((call) => call.table === `get ${statusPath('7')}`).length).toBeGreaterThan(1));
  });

  it('saves a live page’s changes without moving it', async () => {
    seed('pages', [pageRow({ state: 'live', published: JSON.stringify(DRAFT) })]);
    await open();
    await act(async () => {
      await canvas()['write']({ state: 'live', published: DRAFT, draft: DRAFT });
    });
    expect(writes('move')).toEqual([]);
    expect(writes('update')).toHaveLength(1);
  });

  it('hands on Adminium’s refusal as the dashboard threw it, so the canvas reads its reason', async () => {
    seed('pages', [pageRow()]);
    world.before = (kind) => {
      if (kind === 'move') throw new Refused('VALIDATION_ERROR', 'marked', { reason: 'landing-marked' });
    };
    await open();
    let caught: unknown = null;
    await act(async () => {
      await canvas()['write']({ state: 'live', published: DRAFT }).catch((error: unknown) => (caught = error));
    });
    expect(caught).toBeInstanceOf(Refused);
    expect((caught as Refused).details).toEqual({ reason: 'landing-marked' });
    expect(stored()['state']).toBe('draft');
  });

  it('reads the page again when asked', async () => {
    seed('pages', [pageRow()]);
    await open();
    stored()['name'] = 'Renamed elsewhere';
    let row: Record<string, unknown> = {};
    await act(async () => {
      row = await canvas()['reload']();
    });
    expect(row['name']).toBe('Renamed elsewhere');
  });

  it('goes back to the list', async () => {
    seed('pages', [pageRow()]);
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(world.navigated.at(-1)).toEqual({ to: '/add-ons/pages/pages' });
  });

  it('says so on a host with no canvas, and writes nothing', () => {
    seed('pages', [pageRow()]);
    render(<Shell t={(_key, fallback) => fallback} row={pageRow()} Canvas={undefined} />);
    expect(screen.getByText('Editing a page needs a newer Adminium. Ask whoever runs it to update.')).toBeTruthy();
    expect(world.calls.filter((call) => call.kind !== 'api')).toEqual([]);
  });

  it('says a page is not here any more', async () => {
    world.splat = 'pages/page/7';
    render(<LandingPages />);
    expect(await screen.findByText('This page is not here any more.')).toBeTruthy();
  });
});

describe('what keeps a page from working', () => {
  it('says so above the canvas when the privacy notice is unset', async () => {
    serve({ notice: false });
    seed('pages', [pageRow()]);
    await open();
    expect(await screen.findByText(/Set your privacy notice first/)).toBeTruthy();
  });

  it('says nothing when the page can be reached', async () => {
    seed('pages', [pageRow()]);
    await open();
    expect(screen.queryByText(/Set your privacy notice first/)).toBeNull();
    expect(screen.queryByText('Visitors can’t reach this server’s public pages.')).toBeNull();
  });
});

describe('a reader who may not change pages', () => {
  it('has the canvas read-only, and no control that writes', async () => {
    world.cannot.add('update:pages');
    world.cannot.add('create:pages');
    world.cannot.add('move:pages:live');
    world.cannot.add('move:pages:off');
    seed('pages', [pageRow({ state: 'live', published: JSON.stringify(DRAFT) })]);
    await open();
    expect(canvas()['canEdit']).toBe(false);
    expect(canvas()['canDraft']).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Page' }));
    expect(within(panel()).queryByRole('button', { name: 'Make a copy' })).toBeNull();
    expect((within(panel()).getByRole('switch', { name: 'Show this page' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('the Page panel', () => {
  it('switches a live page off, and on again', async () => {
    seed('pages', [pageRow({ state: 'live', published: JSON.stringify(DRAFT) })]);
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Page' }));
    fireEvent.click(within(panel()).getByRole('switch', { name: 'Show this page' }));
    await waitFor(() => expect(stored()['state']).toBe('off'));
    expect(toastTitles()).toContain('The page is off. Visitors see “This page isn’t available.”');
    fireEvent.click(within(panel()).getByRole('switch', { name: 'Show this page' }));
    await waitFor(() => expect(stored()['state']).toBe('live'));
    expect(toastTitles()).toContain('The page is live again.');
  });

  it('asks before switching off a page that is a host’s home: keeping it on leaves it live', async () => {
    serve({ hosts: [{ host: 'events.example.test', home: '/x/pages/open-day' }], homeOf: ['events.example.test'] });
    seed('pages', [pageRow({ state: 'live', published: JSON.stringify(DRAFT) })]);
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Page' }));
    await waitFor(() => expect(within(panel()).getByText('events.example.test opens this page.')).toBeTruthy());
    fireEvent.click(within(panel()).getByRole('switch', { name: 'Show this page' }));
    expect(within(panel()).getByRole('alertdialog')).toBeTruthy();
    fireEvent.click(within(panel()).getByRole('button', { name: 'Keep it on' }));
    expect(writes('move')).toEqual([]);
    fireEvent.click(within(panel()).getByRole('switch', { name: 'Show this page' }));
    fireEvent.click(within(panel()).getByRole('button', { name: 'Switch it off' }));
    await waitFor(() => expect(stored()['state']).toBe('off'));
  });

  it('has no switch for a page never published', async () => {
    seed('pages', [pageRow()]);
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Page' }));
    expect(within(panel()).queryByRole('switch')).toBeNull();
  });

  it('makes the page a host’s home for someone who may change the hosts', async () => {
    serve({
      hosts: [{ host: 'events.example.test', home: '/x/forms/book' }],
      other: (method, path) => {
        if (method === 'get' && path === SURFACES_PATH) return { domains: { 'events.example.test': { kind: 'pages', home: '/x/forms/book' }, 'shop.example.test': { kind: 'app', appKey: 'shop', side: 'customer' } } };
        return undefined;
      },
    });
    seed('pages', [pageRow({ state: 'live', published: JSON.stringify(DRAFT) })]);
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Page' }));
    fireEvent.click(await within(panel()).findByRole('button', { name: 'Make this the home of events.example.test' }));
    await waitFor(() => expect(world.calls.find((call) => call.table === `put ${DOMAINS_PATH}`)?.values).toEqual({ domains: { 'events.example.test': { kind: 'pages', home: '/x/pages/open-day' }, 'shop.example.test': { kind: 'app', appKey: 'shop', side: 'customer' } } }));
    expect(toastTitles()).toContain('This page is now the home of events.example.test.');
  });

  it('offers no home to someone who may not change the hosts', async () => {
    serve({
      hosts: [{ host: 'events.example.test', home: '/x/forms/book' }],
      other: (method, path) => {
        if (method === 'get' && path === SURFACES_PATH) throw new Refused('FORBIDDEN');
        return undefined;
      },
    });
    seed('pages', [pageRow()]);
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Page' }));
    await waitFor(() => expect(world.calls.some((call) => call.table === `get ${SURFACES_PATH}`)).toBe(true));
    expect(within(panel()).queryByRole('button', { name: /Make this the home/ })).toBeNull();
  });

  it('makes a copy in another language, at an address nobody holds, and opens it', async () => {
    seed('pages', [pageRow(), pageRow({ id: 9, slug: 'open-day-copy', name: 'Other' })]);
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Page' }));
    fireEvent.change(within(panel()).getByLabelText('Language'), { target: { value: 'de-DE' } });
    fireEvent.click(within(panel()).getByRole('button', { name: 'Make a copy' }));
    await waitFor(() => expect(writes('create')).toHaveLength(1));
    const made = writes('create')[0]?.values as Record<string, unknown>;
    expect(made).toMatchObject({ name: 'Showroom open day (copy)', slug: 'open-day-copy-2', language: 'de-DE' });
    expect(made['draft']).toMatchObject({ v: 2, defaultLanguage: 'de-DE', languages: ['de-DE'], words: { 'de-DE': { 'page.title': 'Showroom open day' } } });
    await waitFor(() => expect(world.navigated.at(-1)?.to).toMatch(/^\/add-ons\/pages\/pages\/page\/\d+$/));
  });
});

describe('a new page', () => {
  it('is made at once as an empty site page at an address nobody holds, and opened, still asking for Milo when asked', async () => {
    seed('pages', [pageRow({ slug: 'new-page' })]);
    world.splat = 'pages/new';
    world.search = { milo: '1' };
    render(<LandingPages />);
    await waitFor(() => expect(world.navigated).toHaveLength(1));
    const made = writes('create')[0]?.values as Record<string, unknown>;
    expect(made).toEqual({ name: 'New page', slug: 'new-page-2', language: 'en-US', draft: blankPage('New page', 'en-US') });
    expect(world.navigated[0]).toMatchObject({ search: { milo: '1' }, replace: true });
  });

  it('is made in the person’s own language', async () => {
    world.locale = 'de-DE';
    world.splat = 'pages/new';
    render(<LandingPages />);
    await waitFor(() => expect(writes('create')).toHaveLength(1));
    expect(writes('create')[0]?.values).toMatchObject({ language: 'de-DE', draft: { defaultLanguage: 'de-DE' } });
  });

  it('is not made for someone who may not make pages', async () => {
    world.cannot.add('create:pages');
    world.splat = 'pages/new';
    render(<LandingPages />);
    expect(await screen.findByText('You may not make pages here.')).toBeTruthy();
    expect(writes('create')).toEqual([]);
  });
});
