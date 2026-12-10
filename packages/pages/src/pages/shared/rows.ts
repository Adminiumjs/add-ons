/**
 * THE ROWS, AS THE SCREENS READ THEM.
 *
 * A page row and a funnel row come from the kit as loose values; these read
 * them into the shapes the screens draw, leniently: a value of the wrong kind
 * is read as empty, never thrown on. A funnel's steps are checked here, on
 * read, because nothing else can check them: a step names a row of another
 * table (or of another add-on) that may have gone since.
 *
 * Pure: no I/O.
 */
import type { DataRow, DataValue } from './host.ts';
import { isSitePage, siteHeading } from './site.ts';

export const PAGE_STATES = ['draft', 'live', 'off'] as const;
export type PageState = (typeof PAGE_STATES)[number];

/** The most steps one funnel holds: Adminium's own cap (`LANDING_FUNNEL_STEPS_MAX`). */
export const FUNNEL_STEPS_MAX = 8;

/** The columns the list reads of a page. */
export const PAGE_LIST_COLUMNS = ['id', 'name', 'slug', 'state', 'language', 'draft', 'published', 'updated_at'] as const;
/** The columns a funnel is read with. */
export const FUNNEL_COLUMNS = ['id', 'name', 'steps', 'rule_id'] as const;

export interface PageRow {
  key: string;
  name: string;
  slug: string;
  state: PageState;
  language: string;
  /** The main heading strangers see (or will see), for the card's little picture of the page. */
  heading: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const textOf = (value: DataValue | undefined): string => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '');
/** A json column as the kit hands it: parsed already, or still the text of it. */
export function jsonOf(value: unknown): unknown {
  if (typeof value !== 'string') return value ?? null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

/** A json value as a column takes it: the kit sends it as it is. */
export const asJson = (value: unknown): DataValue => value as DataValue;

/** A row's key as text, whatever its column held. */
export const rowKey = (row: DataRow): string => textOf(row['id']);

/**
 * The main heading of a page document, read without holding the whole
 * document to the vocabulary: a site document's level-1 heading
 * (`site.ts`); in a page made before the site format, the first Hero's
 * heading, else the first Heading, else the title. The list only shows it;
 * Adminium checks it.
 */
export function headingOf(document: unknown): string {
  if (isSitePage(document)) return siteHeading(document);
  const doc = isRecord(document) ? document : {};
  const blocks = Array.isArray(doc['blocks']) ? doc['blocks'].filter(isRecord) : [];
  const hero = blocks.find((block) => block['kind'] === 'hero' && typeof block['heading'] === 'string');
  if (hero !== undefined) return hero['heading'] as string;
  const heading = blocks.find((block) => block['kind'] === 'heading' && typeof block['text'] === 'string');
  if (heading !== undefined) return heading['text'] as string;
  return typeof doc['title'] === 'string' ? doc['title'] : '';
}

export function pageRowOf(row: DataRow): PageRow {
  const state = PAGE_STATES.find((one) => one === row['state']) ?? 'draft';
  // What strangers see is the published copy; a draft is what it will be.
  const shown = state === 'draft' ? jsonOf(row['draft']) : (jsonOf(row['published']) ?? jsonOf(row['draft']));
  return { key: rowKey(row), name: textOf(row['name']), slug: textOf(row['slug']), state, language: textOf(row['language']), heading: headingOf(shown) };
}

/** A page's path on any host: `/x/pages/<slug>`. */
export const pagePath = (slug: string): string => `/x/pages/${slug}`;

/** A page's full address, on the install's public address when Adminium says what it is. */
export const pageAddress = (origin: string | null, slug: string): string => `${origin === null ? '' : origin.replace(/\/+$/, '')}${pagePath(slug)}`;

/* ── funnels ────────────────────────────────────────────────────────────── */

/**
 * A step of what else Adminium counts (from 0.3.97): a page of an app's site
 * (by its id), a look at one of an app's products (by its row key at its
 * table, or any of them: `key` null), or a click on a button or link marked
 * "Count clicks" (by its name, on an app's site or, `app` null, on this
 * add-on's own pages). `name` is what the step was called when it was
 * added, shown when Adminium no longer names it to the reader.
 */
export type VisitStep =
  | { kind: 'visit'; what: 'site-page'; app: string; key: string; name: string }
  | { kind: 'visit'; what: 'row-view'; app: string; place: string; key: string | null; name: string }
  | { kind: 'visit'; what: 'click'; app: string | null; key: string; name: string };

/** One step: a landing page of this add-on, a form of a forms add-on (by its key there), or a visit Adminium counts. */
export type Step = { kind: 'page'; key: string } | { kind: 'form'; key: string; addOn: string | null } | VisitStep;

export interface FunnelRow {
  key: string;
  name: string;
  steps: Step[];
  ruleId: string | null;
}

const keyText = (value: unknown): string | null => (typeof value === 'number' && Number.isInteger(value) ? String(value) : typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value) ? value : null);

/** The longest name a click is counted under (Adminium's own). */
export const CLICK_NAME_MAX = 40;
/** An app's key, as a manifest spells one. */
const APP_KEY = /^[a-z][a-z0-9-]{1,79}$/;
/** One line of text, at most `max` characters, with no space at either end. */
const lineOf = (value: unknown, max: number): string | null => (typeof value === 'string' && value !== '' && value.length <= max && value.trim() === value && !/[\u0000-\u001f\u007f]/.test(value) ? value : null);
const appOf = (value: unknown): string | null => (typeof value === 'string' && APP_KEY.test(value) ? value : null);

/** A visit step as stored, read whole or not at all. */
function visitStepOf(one: Record<string, unknown>): VisitStep | null {
  const name = lineOf(one['name'], 200) ?? '';
  if (one['what'] === 'site-page') {
    const app = appOf(one['app']);
    const key = lineOf(one['key'], 64);
    return app === null || key === null ? null : { kind: 'visit', what: 'site-page', app, key, name };
  }
  if (one['what'] === 'row-view') {
    const app = appOf(one['app']);
    const place = lineOf(one['place'], 64);
    const key = one['key'] === null || one['key'] === undefined ? null : typeof one['key'] === 'number' && Number.isInteger(one['key']) ? String(one['key']) : lineOf(one['key'], 64);
    if (app === null || place === null || (key === null && one['key'] !== null && one['key'] !== undefined)) return null;
    return { kind: 'visit', what: 'row-view', app, place, key, name };
  }
  if (one['what'] === 'click') {
    const app = one['app'] === null || one['app'] === undefined ? null : appOf(one['app']);
    const key = lineOf(one['key'], CLICK_NAME_MAX);
    if (key === null || (app === null && one['app'] !== null && one['app'] !== undefined)) return null;
    return { kind: 'visit', what: 'click', app, key, name };
  }
  return null;
}

/** A funnel's steps, as stored: anything that is not a step is left out, and no more than eight are read. */
export function stepsOf(value: unknown): Step[] {
  const list = jsonOf(value);
  if (!Array.isArray(list)) return [];
  return list
    .flatMap((one): Step[] => {
      if (!isRecord(one)) return [];
      if (one['kind'] === 'visit') {
        const visit = visitStepOf(one);
        return visit === null ? [] : [visit];
      }
      const key = keyText(one['key']);
      if (key === null) return [];
      if (one['kind'] === 'page') return [{ kind: 'page', key }];
      if (one['kind'] === 'form') return [{ kind: 'form', key, addOn: typeof one['addOn'] === 'string' && one['addOn'] !== '' ? one['addOn'] : null }];
      return [];
    })
    .slice(0, FUNNEL_STEPS_MAX);
}

/** A funnel's steps as they are stored: a form's add-on only where it is known; a visit step whole. */
export const storedSteps = (steps: readonly Step[]): Record<string, string | null>[] =>
  steps.slice(0, FUNNEL_STEPS_MAX).map((step): Record<string, string | null> => {
    if (step.kind === 'page') return { kind: 'page', key: step.key };
    if (step.kind === 'form') return step.addOn === null ? { kind: 'form', key: step.key } : { kind: 'form', key: step.key, addOn: step.addOn };
    if (step.what === 'row-view') return { kind: 'visit', what: step.what, app: step.app, place: step.place, key: step.key, name: step.name };
    return { kind: 'visit', what: step.what, app: step.app, key: step.key, name: step.name };
  });

export function funnelRowOf(row: DataRow): FunnelRow {
  const rule = row['rule_id'];
  return { key: rowKey(row), name: textOf(row['name']), steps: stepsOf(row['steps']), ruleId: typeof rule === 'string' && rule !== '' ? rule : null };
}

/** Whether two steps name the same row, the same page of a site, the same products or the same click. */
export function sameStep(a: Step, b: Step): boolean {
  if (a.kind === 'visit' || b.kind === 'visit') {
    if (a.kind !== 'visit' || b.kind !== 'visit' || a.what !== b.what || a.app !== b.app || a.key !== b.key) return false;
    return a.what !== 'row-view' || (b.what === 'row-view' && a.place === b.place);
  }
  return a.kind === b.kind && a.key === b.key && (a.kind === 'page' || b.kind === 'page' || a.addOn === null || b.addOn === null || a.addOn === b.addOn);
}

/** A step's own key in a list: unique among a funnel's steps. */
export const stepId = (step: Step): string =>
  step.kind === 'visit' ? JSON.stringify([step.kind, step.what, step.app, step.what === 'row-view' ? step.place : null, step.key]) : `${step.kind}:${step.kind === 'form' ? (step.addOn ?? '') : ''}:${step.key}`;
