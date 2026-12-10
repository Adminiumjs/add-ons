/**
 * THE WORDS A FUNNEL IS DRAWN WITH: a step's kind, its name, a count's unit,
 * the counting level.
 */
import type { CountingLevel, LiveForm, VisitSteps } from '../../engine.ts';
import type { AddOnTranslate } from '../shared/host.ts';
import type { PageRow, Step } from '../shared/rows.ts';
import { UNKNOWN_COUNT } from '../shared/days.ts';
import { formOf, type Card } from './count.ts';

/** A card's kind in small capitals: "Page", "Form · opened", "Form · sent", "Site page", "Product views", "Clicks". */
export function kindWords(t: AddOnTranslate, kind: Card['kind']): string {
  if (kind === 'page') return t('funnels.kind.page', 'Page');
  if (kind === 'form-opened') return t('funnels.kind.opened', 'Form · opened');
  if (kind === 'form-sent') return t('funnels.kind.sent', 'Form · sent');
  if (kind === 'site-page') return t('funnels.kind.sitePage', 'Site page');
  if (kind === 'product') return t('funnels.kind.product', 'Product views');
  return t('funnels.kind.click', 'Clicks');
}

/** A step's kind in the funnel dialog: a form step is one row there. */
export function stepKindWords(t: AddOnTranslate, step: Step): string {
  if (step.kind === 'page') return t('funnels.kind.page', 'Page');
  if (step.kind === 'form') return t('funnels.kind.form', 'Form');
  return kindWords(t, step.what === 'site-page' ? 'site-page' : step.what === 'row-view' ? 'product' : 'click');
}

/** "Any of {label}": every product of an app's counted entry together. */
export const anyRowWords = (t: AddOnTranslate, label: string): string => t('funnels.visit.any', 'Any of {label}', { label });

/** A step's name: the page's or the form's, what Adminium calls a visit step, or that it is gone. */
export function stepNameOf(t: AddOnTranslate, step: Step, pages: readonly PageRow[], forms: readonly LiveForm[], visits: VisitSteps | null = null): string {
  if (step.kind === 'page') return pages.find((page) => page.key === step.key)?.name ?? t('funnels.removedPage', 'A deleted page');
  if (step.kind === 'form') return formOf(forms, step)?.name ?? t('funnels.removedForm', 'A form that is not live');
  if (step.what === 'click') return step.key;
  if (step.what === 'site-page') return visits?.sites.find((site) => site.app === step.app)?.pages.find((page) => page.id === step.key)?.title ?? step.name;
  const entry = visits?.entries.find((one) => one.app === step.app && one.place === step.place);
  if (step.key === null) return entry === undefined ? step.name : anyRowWords(t, entry.label);
  return entry?.rows.find((row) => row.key === step.key)?.name ?? step.name;
}

export const stepNamesOf = (t: AddOnTranslate, steps: readonly Step[], pages: readonly PageRow[], forms: readonly LiveForm[], visits: VisitSteps | null = null): string[] => steps.map((step) => stepNameOf(t, step, pages, forms, visits));

/**
 * What a step counts, as the noun after its number, in the language's own
 * plural form for that number (Czech and Arabic have more than two; Chinese
 * one). A count not known yet takes the form for several.
 */
export function unitWords(t: AddOnTranslate, unit: Card['unit'], count: number | null): string {
  const n = count ?? UNKNOWN_COUNT;
  if (unit === 'sends') return t('funnels.sendCount', '{count, plural, one {send} other {sends}}', { count: n });
  if (unit === 'clicks') return t('funnels.clickCount', '{count, plural, one {click} other {clicks}}', { count: n });
  return t('funnels.viewCount', '{count, plural, one {view} other {views}}', { count: n });
}

/** The counting level as the note says it. */
export function levelWords(t: AddOnTranslate, level: CountingLevel | null): string {
  if (level === 'off') return t('funnels.level.off', 'Off');
  if (level === 'visitor') return t('funnels.level.visitor', 'Per visitor');
  return t('funnels.level.counts', 'Counts only');
}
