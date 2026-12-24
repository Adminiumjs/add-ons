/** THE SENTENCE: what a round hundred spent gives back at most, and by which reward. It moves while a figure is typed. */
import type { ReactNode } from 'react';

import { Alert, Button, useLocaleTag, type AddOnTranslate } from '../shared/host.ts';
import { cash, count, roundCash } from '../shared/cash.ts';
import { HERE, Rich, Strong } from '../shared/Rich.tsx';
import { backOf, dearest, type Rate, type Reward } from './back.ts';

const BOX = { background: 'var(--accent-soft)', border: '1px solid color-mix(in srgb, var(--accent) 35%, transparent)', borderRadius: 14, padding: '16px 18px', display: 'grid', gap: 6 } as const;
const BIG = { fontSize: 20, lineHeight: 1.3, fontWeight: 700, margin: 0 } as const;

export function Hero({ t, rate, rewards, currency, onNew }: { t: AddOnTranslate; rate: Rate; rewards: readonly Reward[]; currency: string | null | undefined; onNew?: () => void }): ReactNode {
  const locale = useLocaleTag();
  const best = dearest(rewards);
  if (best === null) {
    return (
      <Alert
        tone="warn"
        title={t('points.hero.none', 'No reward yet')}
        body={t('points.hero.noneBody', 'Guests earn points but have nothing to swap them for.')}
        {...(onNew === undefined ? {} : { action: <Button variant="secondary" size="sm" onClick={onNew}>{t('points.reward.new', 'New reward')}</Button> })}
      />
    );
  }
  const back = backOf(best.worth, best.points, rate);
  const worth = cash(best.worth, locale, currency);
  const strong = (words: string): ReactNode => <span style={{ color: 'var(--accent)' }}>{words}</span>;
  if (rate.by === 'order') {
    const orders = rate.each > 0 ? Math.ceil(best.points / rate.each) : 0;
    return (
      <section style={BOX} data-part="give-back">
        <p style={BIG}>
          <Rich text={t('points.hero.orders', '{reward} after {n} orders.', { reward: HERE[0], n: HERE[1] })} parts={[best.name, strong(count(orders, locale))]} />
        </p>
        <span className="text-body-sm text-fg-muted">
          {back === null
            ? t('points.hero.ordersOpen', 'Set the smallest order that earns: without one, five small orders are five times the points.')
            : t('points.hero.ordersBody', 'At the smallest order that earns, {from}, that is {worth} back for {spent} spent. Raise the smallest order if that is too much.', { from: cash(rate.from, locale, currency), worth, spent: cash(orders * rate.from, locale, currency) })}
        </span>
      </section>
    );
  }
  return (
    <section style={BOX} data-part="give-back">
      <p style={BIG}>
        <Rich text={t('points.hero.money', 'For every {spent} guests spend, you give back up to {back}.', { spent: roundCash(100, locale, currency), back: HERE[0] })} parts={[strong(cash(back ?? 0, locale, currency))]} />
      </p>
      <span className="text-body-sm text-fg-muted">
        <Rich text={best.thing ? t('points.hero.moneyThing', 'That is if every point is used, and all of them for {reward} ({n} points, {worth} on your menu). What it costs you to make is less.', { reward: HERE[0], n: count(best.points, locale), worth }) : t('points.hero.moneyOff', 'That is if every point is used, and all of them for {reward} ({n} points).', { reward: HERE[0], n: count(best.points, locale) })} parts={[<Strong key="reward">{best.name}</Strong>]} />
      </span>
    </section>
  );
}
