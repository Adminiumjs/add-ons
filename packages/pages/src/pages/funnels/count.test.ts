/**
 * A FUNNEL'S CARDS AND THEIR COUNTS (comp 5; states 2d–2f).
 */
import { describe, expect, it } from 'vitest';

import { visitStepsOf, type EngineApi, type LiveForm } from '../../engine.ts';
import { pageRowOf, stepsOf, type PageRow, type Step } from '../shared/rows.ts';
import { adminium, FORMS, FUNNEL, PAGES, VISIT_STEPS } from '../testing/fixtures.ts';
import { barOf, cardsOf, countCards, percentOf } from './count.ts';

const pages = new Map<string, PageRow>(PAGES.map((row) => [String(row.id), pageRowOf(row as never)]));
const forms = FORMS as unknown as LiveForm[];
const range = { from: '2026-07-01', to: '2026-07-28' };

describe('the cards', () => {
  it('draw a page step as one card and a form step as two, counted on the page before it', () => {
    const cards = cardsOf(stepsOf(FUNNEL.steps), pages, forms);
    expect(cards.map((card) => [card.n, card.kind, card.title, card.unit])).toEqual([
      [1, 'page', 'Showroom open day', 'views'],
      [2, 'form-opened', 'Book a showroom visit', 'views'],
      [3, 'form-sent', 'Book a showroom visit', 'sends'],
      [4, 'page', 'Thanks, see you there', 'views'],
    ]);
    expect(cards[0]?.sub).toEqual({ kind: 'address', path: '/x/pages/open-day' });
    expect(cards[1]?.sub).toEqual({ kind: 'on', page: 'Showroom open day' });
    expect(cards.map((card) => card.ask && [card.ask.kind, card.ask.thing, card.ask.place ?? ''])).toEqual([
      ['page', '1', ''],
      ['form-opened', '7', '1'],
      ['form-sent', '7', '1'],
      ['page', '5', ''],
    ]);
  });

  it('count a form with no page before it on its own page, and every send', () => {
    const cards = cardsOf([{ kind: 'form', key: '7', addOn: 'forms' }], pages, forms);
    expect(cards.map((card) => card.ask && [card.ask.kind, card.ask.place ?? null])).toEqual([
      ['form-page', null],
      ['form-sent', null],
    ]);
    expect(cards[0]?.sub).toEqual({ kind: 'own' });
  });

  it('draw a deleted page and a form that is no longer live as removed, counting nothing', () => {
    const cards = cardsOf([{ kind: 'page', key: '99' }, { kind: 'form', key: '8', addOn: 'forms' }], pages, forms);
    expect(cards.map((card) => [card.kind, card.removed, card.ask])).toEqual([
      ['page', true, null],
      ['form-opened', true, null],
      ['form-sent', true, null],
    ]);
  });

  it('mark a page that is off, and still count what it had', () => {
    const [card] = cardsOf([{ kind: 'page', key: '4' }], pages, forms);
    expect(card).toMatchObject({ off: true, removed: false, ask: { kind: 'page', thing: '4' } });
  });

  it('find a form by its add-on when the step names one', () => {
    const other = [...forms, { ...forms[0]!, addOn: 'surveys', name: 'Another form, same key' }];
    expect(cardsOf([{ kind: 'form', key: '7', addOn: 'surveys' }], pages, other)[0]?.title).toBe('Another form, same key');
  });
});

describe('what went on', () => {
  it('is this step over the one before, rounded, as the comp: 25%, 31%, 98%', () => {
    expect([percentOf(310, 1240), percentOf(96, 310), percentOf(94, 96)]).toEqual(['25%', '31%', '98%']);
  });

  it('is “—”, never 0%, when the step before counted nothing or a step counts nothing', () => {
    expect(percentOf(0, 0)).toBeNull();
    expect(percentOf(5, null)).toBeNull();
    expect(percentOf(null, 5)).toBeNull();
    expect(percentOf(0, 5)).toBe('0%');
  });

  it('draws a bar against the largest count, at least a sliver for a count above 0', () => {
    expect([barOf(1240, 1240), barOf(310, 1240), barOf(1, 1240), barOf(0, 1240), barOf(null, 1240), barOf(5, 0)]).toEqual([100, 25, 2, 0, 0, 0]);
  });
});

describe('the counts', () => {
  const answer = (path: string) => {
    const url = new URL(path, 'https://x.example');
    const kind = url.searchParams.get('kind');
    const views: Record<string, number> = kind === 'page' ? { '1': 1240, '5': 94 } : kind === 'form-opened' ? { '7': 310 } : { '7': 96 };
    return { data: { level: 'counts', countingSince: null, things: (url.searchParams.get('things') ?? '').split(',').map((thing) => ({ thing, days: [{ day: '2026-07-02', place: url.searchParams.get('place') ?? '', views: views[thing] ?? 0 }] })) } };
  };

  it('ask the pages in one read, and each form card in its own, under each add-on’s install', async () => {
    const asked: string[] = [];
    const api: EngineApi = { get: async (path) => (asked.push(path), answer(path)) };
    const cards = cardsOf(stepsOf(FUNNEL.steps), pages, forms);
    const counted = await countCards(api, cards, range, 'install-pages', (form) => form.installId);
    expect(counted.counts).toEqual([1240, 310, 96, 94]);
    expect(counted.level).toBe('counts');
    expect(asked.map((path) => new URL(path, 'https://x.example').searchParams.toString()).sort()).toEqual(
      [
        'installId=install-pages&kind=page&things=1%2C5&from=2026-07-01&to=2026-07-28',
        'installId=install-forms&kind=form-opened&things=7&from=2026-07-01&to=2026-07-28&place=1',
        'installId=install-forms&kind=form-sent&things=7&from=2026-07-01&to=2026-07-28&place=1',
      ].sort(),
    );
  });

  it('count nothing where an install is not known, or a read fails', async () => {
    const api: EngineApi = {
      get: async (path) => {
        if (path.includes('form-sent')) throw new Error('refused');
        return answer(path);
      },
    };
    const cards = cardsOf(stepsOf(FUNNEL.steps), pages, forms);
    expect((await countCards(api, cards, range, null, (form) => form.installId)).counts).toEqual([null, 310, null, null]);
  });
});

describe('a step of what else Adminium counts', () => {
  const visits = visitStepsOf(VISIT_STEPS);
  const steps: Step[] = [
    { kind: 'visit', what: 'site-page', app: 'bakery', key: 'home', name: 'Home, as added' },
    { kind: 'visit', what: 'row-view', app: 'bakery', place: 'p-products', key: null, name: 'Any of Bread' },
    { kind: 'visit', what: 'row-view', app: 'bakery', place: 'p-products', key: '1', name: 'Sourdough' },
    { kind: 'visit', what: 'click', app: null, key: 'Book a visit', name: 'Book a visit' },
    { kind: 'visit', what: 'click', app: 'bakery', key: 'Order now', name: 'Order now' },
  ];

  it('is one card each, named and placed as Adminium names it, counting views or clicks', () => {
    const cards = cardsOf(steps, pages, forms, visits);
    expect(cards.map((card) => [card.n, card.kind, card.title, card.sub, card.unit])).toEqual([
      [1, 'site-page', 'Welcome', { kind: 'on', page: 'Forno bakery' }, 'views'],
      [2, 'product', 'Bread', { kind: 'on', page: 'Forno bakery' }, 'views'],
      [3, 'product', 'Sourdough', { kind: 'on', page: 'Forno bakery' }, 'views'],
      [4, 'click', 'Book a visit', { kind: 'pages' }, 'clicks'],
      [5, 'click', 'Order now', { kind: 'on', page: 'Forno bakery' }, 'clicks'],
    ]);
    expect(cards.map((card) => card.visit)).toEqual([
      { kind: 'site-page', installId: 'install-bakery', things: ['home'] },
      { kind: 'row-view', installId: 'install-bakery', things: [], place: 'p-products' },
      { kind: 'row-view', installId: 'install-bakery', things: ['1'], place: 'p-products' },
      { kind: 'click', installId: null, things: ['Book a visit'] },
      { kind: 'click', installId: 'install-bakery', things: ['Order now'] },
    ]);
  });

  it('keeps the name it was added with, and counts nothing, where Adminium does not name it to the reader', () => {
    const cards = cardsOf(steps, pages, forms, { sites: [], entries: [], own: { counting: false, clicks: [] } });
    expect(cards.map((card) => [card.title, card.sub, card.visit])).toEqual([
      ['Home, as added', { kind: 'hidden' }, null],
      ['Any of Bread', { kind: 'hidden' }, null],
      ['Sourdough', { kind: 'hidden' }, null],
      // Clicks on these pages are this add-on's own: they are asked, and Adminium says whether the reader may.
      ['Book a visit', { kind: 'pages' }, { kind: 'click', installId: null, things: ['Book a visit'] }],
      ['Order now', { kind: 'hidden' }, null],
    ]);
    expect(cardsOf(steps, pages, forms, null).every((card) => card.visit === null && card.sub?.kind === 'hidden')).toBe(true);
  });

  it('draws a page the site no longer has as removed', () => {
    const [card] = cardsOf([{ kind: 'visit', what: 'site-page', app: 'bakery', key: 'gone', name: 'Gone' }], pages, forms, visits);
    expect(card).toMatchObject({ kind: 'site-page', removed: true, visit: null });
  });

  it('counts each over the range, and says which Adminium does not count now', async () => {
    const api: EngineApi = { get: async (path) => adminium({ notCounted: ['click'] })('get', path) };
    const counted = await countCards(api, cardsOf(steps, pages, forms, visits), range, 'install-pages', () => null);
    expect(counted.counts).toEqual([800, 300, 120, 90, 60]);
    expect(counted.notCounted).toEqual([false, false, false, true, true]);
  });

  it('counts nothing for one whose read fails', async () => {
    const api: EngineApi = {
      get: async () => {
        throw new Error('refused');
      },
    };
    const counted = await countCards(api, cardsOf(steps, pages, forms, visits), range, 'install-pages', () => null);
    expect(counted.counts).toEqual([null, null, null, null, null]);
    expect(counted.notCounted).toEqual([false, false, false, false, false]);
  });
});
