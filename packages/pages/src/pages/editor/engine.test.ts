import { beforeEach, describe, expect, it } from 'vitest';

import { resetWorld, world } from '../testing/host.tsx';
import { makeHome, readDomains, statusOf, statusPath, DOMAINS_PATH } from './engine.ts';

beforeEach(() => resetWorld());

describe('the status read', () => {
  it('reads the reach, the notice, the hosts and the page’s addresses', () => {
    const read = statusOf({
      data: {
        reach: { state: 'reachable', proxyUnchecked: true },
        notice: true,
        publicOrigin: 'https://crm.example.test',
        hosts: [{ host: 'events.example.test', home: '/x/pages/open-day' }, { host: 3 }],
        page: { key: '7', slug: 'open-day', state: 'live', addresses: [{ host: 'events.example.test', url: 'https://events.example.test/x/pages/open-day', home: true }, { nope: 1 }], canonical: 'https://events.example.test/x/pages/open-day', homeOf: ['events.example.test'] },
      },
    });
    expect(read?.reach).toEqual({ state: 'reachable', proxyUnchecked: true });
    expect(read?.hosts).toEqual([{ host: 'events.example.test', home: '/x/pages/open-day' }]);
    expect(read?.page?.addresses).toEqual([{ host: 'events.example.test', url: 'https://events.example.test/x/pages/open-day', home: true }]);
    expect(read?.page?.homeOf).toEqual(['events.example.test']);
  });

  it('reads a reply that is not one as nothing: no card is shown and nothing is blocked on it', () => {
    expect(statusOf({})).toBeNull();
    expect(statusOf({ data: { reach: {}, notice: true } })).toBeNull();
    expect(statusOf({ data: { reach: { state: 'reachable' }, notice: 'yes' } })).toBeNull();
  });

  it('asks for the page by its key', () => {
    expect(statusPath('7')).toBe('/api/v1/landing/pages/status?page=7');
  });
});

describe('a pages host’s home', () => {
  it('changes only that host’s home, and saves the whole map back', async () => {
    world.api = (method, path) => (method === 'get' && path === '/api/v1/surfaces' ? { domains: { 'Events.Example.Test': { kind: 'pages', home: '/x/forms/book' }, 'shop.example.test': { kind: 'app', appKey: 'shop', side: 'customer' } } } : {});
    await makeHome('events.example.test', 'open-day');
    expect(world.calls.find((call) => call.table === `put ${DOMAINS_PATH}`)?.values).toEqual({ domains: { 'Events.Example.Test': { kind: 'pages', home: '/x/pages/open-day' }, 'shop.example.test': { kind: 'app', appKey: 'shop', side: 'customer' } } });
  });

  it('changes nothing for a host that is not a pages host', async () => {
    world.api = (method, path) => (method === 'get' && path === '/api/v1/surfaces' ? { domains: { 'shop.example.test': { kind: 'app', appKey: 'shop', side: 'customer' } } } : {});
    await expect(makeHome('shop.example.test', 'open-day')).rejects.toThrow();
    expect(world.calls.some((call) => call.table.startsWith('put '))).toBe(false);
  });

  it('reads no map for someone who may not change the hosts', async () => {
    world.api = () => {
      throw Object.assign(new Error('forbidden'), { code: 'FORBIDDEN' });
    };
    expect(await readDomains()).toBeNull();
    world.api = () => ({ domains: 'none' });
    expect(await readDomains()).toBeNull();
  });
});
