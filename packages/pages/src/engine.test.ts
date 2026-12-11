/**
 * ADMINIUM'S ROUTES, AS `engine.ts` CALLS AND READS THEM.
 *
 * Against a fake: the routes are the shared design's shapes. Each reader asks
 * the path it should and reads an answer leniently: what it does not know is
 * "not known", never a throw.
 */
import { describe, expect, it } from 'vitest';

import { funnelRuleOf, installIdsOf, liveFormsOf, readFunnelRule, readLiveForms, readRules, readStatus, readViews, readVisits, readVisitSteps, rulesOf, statusOf, totalOf, viewCountsOf, VIEWS_THINGS_MAX, visitCountsOf, visitStepsOf, visitTotalOf, type EngineApi } from './engine.ts';
import { scopeLanding } from './install.ts';

function fake(answer: (path: string) => unknown): EngineApi & { asked: string[] } {
  const asked: string[] = [];
  return {
    asked,
    get: async (path: string) => {
      asked.push(path);
      return answer(path);
    },
  };
}

describe('the status read', () => {
  it('asks the add-on’s own status, for one page when asked', async () => {
    const api = fake(() => ({ data: {} }));
    await readStatus(api, 'pages');
    await readStatus(api, 'pages', '12');
    expect(api.asked).toEqual(['/api/v1/landing/pages/status', '/api/v1/landing/pages/status?page=12']);
  });

  it('reads the install, the notice, the reach, the address, the zone, the keeping and the hosts', () => {
    expect(
      statusOf({
        data: {
          installId: 'i-1',
          timeZone: 'Europe/Prague',
          viewCountsMonths: 13,
          reach: { state: 'proxy-unknown', proxyUnchecked: true },
          notice: false,
          publicOrigin: 'https://crm.example',
          hosts: [{ host: 'events.example', home: '/x/pages/open-day' }, { host: 'offers.example', home: '' }, 'old.example', { host: 'x', home: true }],
          page: null,
        },
      }),
    ).toEqual({
      installId: 'i-1',
      notice: false,
      reach: { state: 'proxy-unknown', proxyUnchecked: true },
      publicOrigin: 'https://crm.example',
      timeZone: 'Europe/Prague',
      viewCountsMonths: 13,
      hosts: [
        { host: 'events.example', home: '/x/pages/open-day' },
        { host: 'offers.example', home: '' },
      ],
    });
  });

  it('reads an answer it does not know as nothing known', () => {
    expect(statusOf('nonsense')).toEqual({ installId: null, notice: null, reach: null, publicOrigin: null, timeZone: null, viewCountsMonths: null, hosts: [] });
    expect(statusOf({ data: { viewCountsMonths: -2, installId: 3 } })).toMatchObject({ viewCountsMonths: null, installId: '3' });
  });
});

describe('the views read', () => {
  it('asks for the kind, the things, the days and the place, and adds a thing’s days up', async () => {
    const api = fake(() => ({ data: { level: 'counts', countingSince: 1_752_000_000_000, things: [{ thing: '7', days: [{ day: '2026-07-01', place: '1', views: 4 }, { day: '2026-07-02', place: '1', views: 6 }] }] } }));
    const counts = await readViews(api, { installId: 'i-forms', kind: 'form-opened', things: ['7'], from: '2026-07-01', to: '2026-07-28', place: '1' });
    expect(api.asked).toEqual(['/api/v1/views?installId=i-forms&kind=form-opened&things=7&from=2026-07-01&to=2026-07-28&place=1']);
    expect(totalOf(counts, '7')).toBe(10);
    expect(totalOf(counts, '8')).toBe(0);
    expect(counts.level).toBe('counts');
    expect(counts.countingSince).toBe(1_752_000_000_000);
  });

  it('asks at most fifty things a read, and puts the reads back together', async () => {
    const api = fake((path) => {
      const things = new URL(path, 'https://x.example').searchParams.get('things')!.split(',');
      return { data: { level: 'visitor', countingSince: null, things: things.map((thing) => ({ thing, days: [{ day: '2026-07-01', place: '', views: 1 }] })) } };
    });
    const things = Array.from({ length: 120 }, (_, i) => String(i + 1));
    const counts = await readViews(api, { installId: 'i', kind: 'page', things, from: '2026-07-01', to: '2026-07-28' });
    expect(api.asked).toHaveLength(3);
    for (const path of api.asked) expect(new URL(path, 'https://x.example').searchParams.get('things')!.split(',').length).toBeLessThanOrEqual(VIEWS_THINGS_MAX);
    expect(things.every((thing) => totalOf(counts, thing) === 1)).toBe(true);
    expect(counts.level).toBe('visitor');
  });

  it('asks nothing for nothing', async () => {
    const api = fake(() => ({}));
    const counts = await readViews(api, { installId: 'i', kind: 'page', things: [], from: '2026-07-01', to: '2026-07-28' });
    expect(api.asked).toEqual([]);
    expect(counts).toEqual({ level: null, countingSince: null, days: new Map() });
  });

  it('reads a level it does not know, and days that are not days, as nothing', () => {
    const counts = viewCountsOf({ data: { level: 'everything', countingSince: '2026-07-14T00:00:00Z', things: [{ thing: 1, days: [{ day: '2026-07-01', views: 'many' }, { day: '2026-07-02', views: 3 }] }, 'x'] } });
    expect(counts.level).toBeNull();
    expect(counts.countingSince).toBe(Date.parse('2026-07-14T00:00:00Z'));
    expect(totalOf(counts, '1')).toBe(3);
  });
});

describe('the live forms read', () => {
  it('asks across the forms add-ons and reads each form by its add-on and key', async () => {
    const api = fake(() => ({ data: [{ addOn: 'forms', key: 7, name: 'Book a visit', slug: 'book', languages: ['en-US', 'de-DE', 3], ending: { kind: 'words' } }, { name: 'no key' }] }));
    expect(await readLiveForms(api, 'pages')).toEqual([{ addOn: 'forms', key: '7', name: 'Book a visit', slug: 'book', languages: ['en-US', 'de-DE'], ending: { kind: 'words' }, installId: null }]);
    expect(api.asked).toEqual(['/api/v1/landing/pages/forms']);
    expect(liveFormsOf({ data: { forms: [{ addOn: 'forms', key: '1', installId: 'i-f' }] } })[0]?.installId).toBe('i-f');
  });
});

describe('a funnel’s rule', () => {
  it('asks the funnel’s own rule read', async () => {
    const api = fake(() => ({ data: { state: 'none' } }));
    await readFunnelRule(api, 'pages', '11');
    expect(api.asked).toEqual(['/api/v1/landing/pages/funnels/11/rule']);
  });

  it('reads the name, the steps as chips by their titles and kinds, and the rule to open', () => {
    expect(
      funnelRuleOf({
        data: {
          state: 'linked',
          name: 'Brochure follow-up',
          enabled: true,
          canOpen: true,
          ruleId: 'r1',
          chips: [
            { kind: 'trigger', title: 'Form sent', on: 'record', event: 'created' },
            { kind: 'action', title: 'E-mail the brochure', action: 'email' },
            { kind: 'action', title: 'Tell the rep', action: 'notification' },
            { kind: 'action', title: 'Make a task', action: 'create-row' },
            { kind: 'condition', title: 'No deal yet' },
            { kind: 'wait', title: 'Wait 2 days', amount: 2, unit: 'days' },
            { kind: 'branch', title: 'Hot or cold' },
            { kind: 'stop', title: 'Stop' },
            { kind: 'later', title: 'A kind not known yet' },
            { kind: 'action', title: '  ' },
            4,
          ],
        },
      }),
    ).toEqual({
      state: 'linked',
      id: 'r1',
      name: 'Brochure follow-up',
      canOpen: true,
      chips: [
        { words: 'Form sent', icon: 'zap' },
        { words: 'E-mail the brochure', icon: 'mail' },
        { words: 'Tell the rep', icon: 'bell' },
        { words: 'Make a task', icon: 'play' },
        { words: 'No deal yet', icon: 'filter' },
        { words: 'Wait 2 days', icon: 'hourglass' },
        { words: 'Hot or cold', icon: 'git-branch' },
        { words: 'Stop', icon: 'circle-stop' },
        { words: 'A kind not known yet', icon: null },
      ],
    });
  });

  it('never lets someone open a rule unless Adminium says they may', () => {
    expect(funnelRuleOf({ data: { state: 'linked', name: 'R', chips: [] } })).toMatchObject({ canOpen: false, id: null });
    expect(funnelRuleOf({ data: { state: 'linked', name: 'R', canOpen: 'yes', ruleId: 'r1' } })).toMatchObject({ canOpen: false, id: null });
  });

  it('reads a rule that was deleted, and no rule', () => {
    expect(funnelRuleOf({ data: { state: 'removed' } })).toEqual({ state: 'removed' });
    expect(funnelRuleOf({ data: { state: 'none' } })).toEqual({ state: 'none' });
    expect(funnelRuleOf({ data: { name: 'R' } })).toEqual({ state: 'none' });
    expect(funnelRuleOf(null)).toEqual({ state: 'none' });
  });
});

describe('the rules to pick from', () => {
  it('are the rules, for someone who manages them', async () => {
    expect(await readRules(fake(() => ({ rules: [{ id: 'r1', name: 'A' }, { id: 2, name: 'B' }, { name: 'no id' }] })))).toEqual([
      { id: 'r1', name: 'A' },
      { id: '2', name: 'B' },
    ]);
    expect(rulesOf(undefined)).toEqual([]);
  });

  it('are nothing to pick for anyone Adminium refuses the list', async () => {
    const api: EngineApi = {
      get: async () => {
        throw Object.assign(new Error('forbidden'), { code: 'FORBIDDEN' });
      },
    };
    expect(await readRules(api)).toBeNull();
  });
});

describe('install ids', () => {
  it('are read by add-on key, the first copy of each', () => {
    expect([...installIdsOf({ addOns: [{ key: 'pages', installId: 'a' }, { key: 'pages', installId: 'b' }, { key: 'forms', installId: 'c' }, { key: 'x' }] })]).toEqual([
      ['pages', 'a'],
      ['forms', 'c'],
    ]);
  });
});

describe('what else a funnel may count', () => {
  const STEPS = {
    data: {
      sites: [{ installId: 'i-bakery', app: 'bakery', name: 'Forno bakery', counting: { pages: true, clicks: false }, pages: [{ id: 'home', title: 'Welcome' }, { id: 7 }], clicks: ['Order now', '', 3] }, { app: 'no-install' }],
      entries: [{ installId: 'i-bakery', app: 'bakery', place: 'p1', label: 'Bread', counting: true, rows: [{ key: '1', name: 'Sourdough' }, { key: 2, name: null }, { name: 'no key' }] }, { installId: 'i', app: 'x', place: '' }],
      own: { counting: true, clicks: ['Book a visit'] },
    },
  };

  it('asks the add-on’s own steps read, on its copy’s database when one is named', async () => {
    const api = fake(() => STEPS);
    await readVisitSteps(api, 'pages');
    scopeLanding('conn-crm');
    try {
      await readVisitSteps(api, 'pages');
    } finally {
      scopeLanding(null);
    }
    expect(api.asked).toEqual(['/api/v1/landing/pages/visits/steps', '/api/v1/landing/pages/visits/steps?connectionId=conn-crm']);
  });

  it('reads sites, entries and the own pages’ clicks, leaving out what it cannot use', () => {
    expect(visitStepsOf(STEPS)).toEqual({
      sites: [{ installId: 'i-bakery', app: 'bakery', name: 'Forno bakery', counting: { pages: true, clicks: false }, pages: [{ id: 'home', title: 'Welcome' }], clicks: ['Order now'] }],
      entries: [{ installId: 'i-bakery', app: 'bakery', place: 'p1', label: 'Bread', counting: true, rows: [{ key: '1', name: 'Sourdough' }, { key: '2', name: null }] }],
      own: { counting: true, clicks: ['Book a visit'] },
    });
    expect(visitStepsOf(null)).toEqual({ sites: [], entries: [], own: { counting: false, clicks: [] } });
  });

  it('is nothing to offer where Adminium does not answer it (one older than 0.3.98) or refuses it', async () => {
    const api: EngineApi = {
      get: async () => {
        throw Object.assign(new Error('not found'), { code: 'NOT_FOUND', status: 404 });
      },
    };
    expect(await readVisitSteps(api, 'pages')).toBeNull();
  });

  it('asks one kind’s counts, click names one a line, and adds a thing’s days up', async () => {
    const api = fake(() => ({ data: { counting: true, since: 1, things: [{ thing: 'Book a visit, today', days: [{ day: '2026-07-01', views: 2 }, { day: '2026-07-02', views: 3 }] }, { thing: 'Our map', days: [] }] } }));
    const counts = await readVisits(api, 'pages', { kind: 'click', installId: null, things: ['Book a visit, today', 'Our map'], from: '2026-07-01', to: '2026-07-28' });
    expect(api.asked).toHaveLength(1);
    const asked = new URL(api.asked[0]!, 'https://x.example');
    expect(asked.pathname).toBe('/api/v1/landing/pages/visits');
    expect(Object.fromEntries(asked.searchParams)).toEqual({ kind: 'click', from: '2026-07-01', to: '2026-07-28', things: 'Book a visit, today\nOur map' });
    expect(visitTotalOf(counts, 'Book a visit, today')).toBe(5);
    expect(visitTotalOf(counts, 'Our map')).toBe(0);
    expect(counts.counting).toBe(true);
  });

  it('asks every row of a table with no things, under the app’s install, and site pages by comma', async () => {
    const api = fake(() => ({ data: { counting: false, since: null, things: [{ thing: '', days: [{ day: '2026-07-01', views: 4 }] }] } }));
    const all = await readVisits(api, 'pages', { kind: 'row-view', installId: 'i-bakery', things: [], place: 'p1', from: '2026-07-01', to: '2026-07-28' });
    await readVisits(api, 'pages', { kind: 'site-page', installId: 'i-bakery', things: ['home', 'menu'], from: '2026-07-01', to: '2026-07-28' });
    expect(api.asked.map((path) => Object.fromEntries(new URL(path, 'https://x.example').searchParams))).toEqual([
      { kind: 'row-view', from: '2026-07-01', to: '2026-07-28', installId: 'i-bakery', place: 'p1' },
      { kind: 'site-page', from: '2026-07-01', to: '2026-07-28', installId: 'i-bakery', things: 'home,menu' },
    ]);
    expect(visitTotalOf(all, '')).toBe(4);
    // Not counted now: the days it had stay.
    expect(all.counting).toBe(false);
  });

  it('reads days that are not days as nothing, and a counting it is not told as counted', () => {
    const counts = visitCountsOf({ data: { things: [{ thing: 'a', days: [{ day: '2026-07-01', views: 'many' }, { day: '2026-07-02', views: 3 }] }, { thing: 1 }] } });
    expect(visitTotalOf(counts, 'a')).toBe(3);
    expect(counts.counting).toBe(true);
  });
});
