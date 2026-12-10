/**
 * THE ROWS, AS THE SCREENS READ THEM: leniently, and a funnel's steps checked
 * on read, at most eight.
 */
import { describe, expect, it } from 'vitest';

import { blankPage } from './site.ts';
import { FUNNEL_STEPS_MAX, funnelRowOf, headingOf, pageAddress, pageRowOf, sameStep, stepId, stepsOf, storedSteps, type Step } from './rows.ts';

describe('a page row', () => {
  it('shows strangers’ heading for a live page, and the draft’s for a draft', () => {
    const live = pageRowOf({ id: 1, name: 'Open day', slug: 'open-day', state: 'live', language: 'en-US', draft: JSON.stringify({ blocks: [{ kind: 'hero', heading: 'Being written' }] }), published: JSON.stringify({ blocks: [{ kind: 'hero', heading: 'Seen now' }] }) });
    expect(live).toEqual({ key: '1', name: 'Open day', slug: 'open-day', state: 'live', language: 'en-US', heading: 'Seen now' });
    const draft = pageRowOf({ id: 2, name: 'Spring', slug: 'spring', state: 'draft', draft: { blocks: [{ kind: 'heading', text: 'Spring' }] } as never, published: null });
    expect(draft.heading).toBe('Spring');
    expect(pageRowOf({ id: 3, state: 'gone' }).state).toBe('draft');
  });

  it('reads a site page’s main heading in its own language', () => {
    const site = blankPage('Spring open day', 'de-DE');
    expect(pageRowOf({ id: 4, state: 'draft', draft: JSON.stringify(site), published: null }).heading).toBe('Spring open day');
  });

  it('in a page made before the site format, takes the first Hero, else the first Heading, else the title', () => {
    expect(headingOf({ title: 'T', blocks: [{ kind: 'text', text: 'x' }, { kind: 'heading', text: 'H' }, { kind: 'hero', heading: 'Hero' }] })).toBe('Hero');
    expect(headingOf({ title: 'T', blocks: [{ kind: 'heading', text: 'H' }] })).toBe('H');
    expect(headingOf({ title: 'T', blocks: [] })).toBe('T');
    expect(headingOf('nonsense')).toBe('');
  });

  it('is at its address on the install’s public address, or at the path alone', () => {
    expect(pageAddress('https://crm.example/', 'open-day')).toBe('https://crm.example/x/pages/open-day');
    expect(pageAddress(null, 'open-day')).toBe('/x/pages/open-day');
  });
});

describe('a funnel’s steps', () => {
  it('are pages and forms by their keys; anything else is left out', () => {
    expect(stepsOf([{ kind: 'page', key: '1' }, { kind: 'form', key: 7, addOn: 'forms' }, { kind: 'form', key: '8' }, { kind: 'rule', key: '1' }, { kind: 'page', key: { '@ref': 'x' } }, { kind: 'page', key: '../x' }, 'page'])).toEqual([
      { kind: 'page', key: '1' },
      { kind: 'form', key: '7', addOn: 'forms' },
      { kind: 'form', key: '8', addOn: null },
    ]);
    expect(stepsOf(JSON.stringify([{ kind: 'page', key: '2' }]))).toEqual([{ kind: 'page', key: '2' }]);
    expect(stepsOf('{broken')).toEqual([]);
    expect(stepsOf(null)).toEqual([]);
  });

  it('are at most eight, read or stored', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ kind: 'page' as const, key: String(i + 1) }));
    expect(FUNNEL_STEPS_MAX).toBe(8);
    expect(stepsOf(many)).toHaveLength(8);
    expect(storedSteps(many)).toHaveLength(8);
  });

  it('are stored as the shared shape, a form’s add-on only where it is known', () => {
    expect(storedSteps([{ kind: 'page', key: '1' }, { kind: 'form', key: '7', addOn: 'forms' }, { kind: 'form', key: '8', addOn: null }])).toEqual([
      { kind: 'page', key: '1' },
      { kind: 'form', key: '7', addOn: 'forms' },
      { kind: 'form', key: '8' },
    ]);
  });

  it('come with the funnel’s name and its rule, none when empty', () => {
    expect(funnelRowOf({ id: 11, name: 'Open day', steps: null, rule_id: '' })).toEqual({ key: '11', name: 'Open day', steps: [], ruleId: null });
    expect(funnelRowOf({ id: 11, name: 'Open day', steps: null, rule_id: 'r1' }).ruleId).toBe('r1');
  });
});

describe('a funnel step of what else Adminium counts', () => {
  const SITE_PAGE: Step = { kind: 'visit', what: 'site-page', app: 'bakery', key: 'home', name: 'Welcome' };
  const ANY_BREAD: Step = { kind: 'visit', what: 'row-view', app: 'bakery', place: 'p1', key: null, name: 'Any of Bread' };
  const SOURDOUGH: Step = { kind: 'visit', what: 'row-view', app: 'bakery', place: 'p1', key: 'sku:1', name: 'Sourdough' };
  const OWN_CLICK: Step = { kind: 'visit', what: 'click', app: null, key: 'Book a visit, today', name: 'Book a visit, today' };
  const SITE_CLICK: Step = { kind: 'visit', what: 'click', app: 'bakery', key: 'Order now', name: 'Order now' };

  it('is stored whole and read back the same', () => {
    const steps = [{ kind: 'page', key: '1' } as Step, SITE_PAGE, ANY_BREAD, SOURDOUGH, OWN_CLICK, SITE_CLICK];
    const stored = storedSteps(steps);
    expect(stored.slice(1)).toEqual([
      { kind: 'visit', what: 'site-page', app: 'bakery', key: 'home', name: 'Welcome' },
      { kind: 'visit', what: 'row-view', app: 'bakery', place: 'p1', key: null, name: 'Any of Bread' },
      { kind: 'visit', what: 'row-view', app: 'bakery', place: 'p1', key: 'sku:1', name: 'Sourdough' },
      { kind: 'visit', what: 'click', app: null, key: 'Book a visit, today', name: 'Book a visit, today' },
      { kind: 'visit', what: 'click', app: 'bakery', key: 'Order now', name: 'Order now' },
    ]);
    expect(stepsOf(JSON.stringify(stored))).toEqual(steps);
  });

  it('is left out when it is not whole: no app, an app key that is not one, a click name too long or on two lines', () => {
    expect(
      stepsOf([
        { kind: 'visit', what: 'site-page', key: 'home' },
        { kind: 'visit', what: 'site-page', app: 'Bakery!', key: 'home' },
        { kind: 'visit', what: 'row-view', app: 'bakery', key: '1' },
        { kind: 'visit', what: 'row-view', app: 'bakery', place: 'p1', key: { id: 1 } },
        { kind: 'visit', what: 'click', app: 'bakery', key: 'x'.repeat(41) },
        { kind: 'visit', what: 'click', app: null, key: 'two\nlines' },
        { kind: 'visit', what: 'click', app: 7, key: 'Order now' },
        { kind: 'visit', what: 'app-screen', app: 'bakery', key: 'home' },
      ]),
    ).toEqual([]);
    // A name it was added with that is not one line reads as none: the step itself stays.
    expect(stepsOf([{ kind: 'visit', what: 'row-view', app: 'bakery', place: 'p1', key: 5, name: 12 }])).toEqual([{ kind: 'visit', what: 'row-view', app: 'bakery', place: 'p1', key: '5', name: '' }]);
  });

  it('is the same step only for the same kind, app, table and key', () => {
    expect(sameStep(SITE_PAGE, { ...SITE_PAGE, name: 'Renamed' })).toBe(true);
    expect(sameStep(ANY_BREAD, SOURDOUGH)).toBe(false);
    expect(sameStep(SOURDOUGH, { ...SOURDOUGH, place: 'p2' })).toBe(false);
    expect(sameStep(OWN_CLICK, { ...OWN_CLICK, app: 'bakery' })).toBe(false);
    expect(sameStep(SITE_PAGE, { kind: 'page', key: 'home' })).toBe(false);
    expect(sameStep({ kind: 'page', key: 'home' }, SITE_PAGE)).toBe(false);
    expect(new Set([SITE_PAGE, ANY_BREAD, SOURDOUGH, OWN_CLICK, SITE_CLICK, { kind: 'page', key: 'home' } as Step].map(stepId)).size).toBe(6);
  });
});
