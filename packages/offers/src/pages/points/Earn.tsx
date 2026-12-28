/**
 * THE FIRST TAB: how guests earn, how long points last, what members say yes
 * to, and beside it how it stands. Every figure here is one the owner may
 * change; the sentence on top moves with them.
 */
import { Fragment, type ReactNode } from 'react';

import { AffixInput, Alert, Button, Card, Divider, Field, Grid, KeyValueList, SegmentedControl, Stack, StatusPill, lucideByName, useLocaleTag, type AddOnTranslate, type DataRow } from '../shared/host.ts';
import { appNamed } from '../shared/apps.ts';
import { cash, count, dayOf, roundCash, signOf, today } from '../shared/cash.ts';
import { Before, HERE, Muted, Rich, Roomy, Strong } from '../shared/Rich.tsx';
import { backOf, dearest, endOf, type Rate, type Reward } from './back.ts';
import { Hero } from './Hero.tsx';
import { text, type Earning, type Settings } from './read.ts';

export interface Draft {
  by: 'money' | 'order';
  each: string;
  from: string;
  months: string;
  warn: string;
}
/** `1.00` as `1`: a rate is read, not counted. */
const trimmed = (value: unknown): string => {
  const figure = text(value);
  return figure.includes('.') ? figure.replace(/0+$/, '').replace(/\.$/, '') : figure;
};
export function draftOf(row: DataRow): Draft {
  const from = Number(row['points_from'] ?? 0) || 0;
  return { by: row['points_by'] === 'order' ? 'order' : 'money', each: trimmed(row['points_each']) || '1', from: from.toFixed(2), months: text(row['points_months'] ?? 36), warn: text(row['points_warn_days'] ?? 30) };
}
export function wrongIn(t: AddOnTranslate, draft: Draft): Partial<Record<keyof Draft, string>> {
  const wrong: Partial<Record<keyof Draft, string>> = {};
  if (!/^\d+(\.\d{1,2})?$/.test(draft.each) || !(Number(draft.each) > 0)) wrong.each = t('points.wrong.each', 'Enter a number above zero.');
  if (draft.from !== '' && !/^\d+(\.\d{1,2})?$/.test(draft.from)) wrong.from = t('points.wrong.from', 'Enter an amount, or 0.');
  if (!/^\d{1,2}$/.test(draft.warn || '0') || Number(draft.warn || '0') > 90) wrong.warn = t('points.wrong.warn', 'From 0 to 90 days. 0 sends no mail.');
  return wrong;
}

const ICONS: Readonly<Record<string, string>> = { pos: 'monitor', ordering: 'utensils', 'ecommerce-shop': 'shopping-bag', bookings: 'calendar' };

export interface Figures {
  members: number | null;
  out: number | null;
  open: number | null;
  brought: number | null;
  earned: number | null;
  returned: number | null;
  swapped: number | null;
  byHand: number | null;
  ended: number | null;
}

interface EarnProps {
  t: AddOnTranslate;
  draft: Draft;
  wrong: Partial<Record<keyof Draft, string>>;
  onChange: (change: Partial<Draft>) => void;
  rate: Rate;
  rewards: readonly Reward[];
  earning: readonly Earning[] | null;
  figures: Figures | null;
  settings: Settings;
  currency: string | null | undefined;
  edits: boolean;
  onTerms: () => void;
  onEnd: () => void;
  onNewReward: () => void;
}

/** "36 months", and on a phone the number alone: the four of them side by side would not fit, and the sentence below says it in full. */
function Months({ t, n }: { t: AddOnTranslate; n: string }): ReactNode {
  const words = t('points.last.months', '{n} months', { n: HERE[0] }).split(HERE[0]);
  return (
    <span>
      {words.map((part, at) => (
        <Fragment key={at}>{at === 0 ? null : n}{part === '' ? null : <Roomy>{part}</Roomy>}</Fragment>
      ))}
    </span>
  );
}

export function Earn(props: EarnProps): ReactNode {
  const { t, draft, wrong, onChange, rate, rewards, earning, settings, currency, edits, onTerms, onNewReward } = props;
  const locale = useLocaleTag();
  const on = settings.state === 'on';
  const get = Math.floor(50 * rate.each);
  /** When an app's order counts, as that app says it. */
  const counts = (app: string | null): string =>
    app === 'pos'
      ? t('points.counts.pos', 'Counts when the ticket is paid.')
      : app === 'ordering'
        ? t('points.counts.ordering', 'Counts when the order is picked up.')
        : app === 'ecommerce-shop'
          ? t('points.counts.shop', 'Counts when the parcel leaves. Delivery does not count.')
          : app === 'bookings'
            ? t('points.counts.bookings', 'Counts when the visit is done.')
            : t('points.counts.other', 'Counts when the order is finished.');
  const version = text(settings.row['points_terms_version']);
  const File = lucideByName('file-text');
  const ends = endOf(today(), Number(draft.months));
  const running = settings.state !== 'off';

  return (
    <Grid columns={1} aside={<Beside {...props} />}>
      <Stack gap="md">
        <Hero t={t} rate={rate} rewards={rewards} currency={currency} {...(edits ? { onNew: onNewReward } : {})} />
        <Card title={t('points.earn.title', 'How guests earn')}>
          <Stack gap="md">
            <Stack direction="row" gap="md" wrap align="start">
              <div style={{ flex: '0 1 auto', minWidth: 0 }}>
                <Field label={t('points.earn.by', 'Points come')}>
                  <SegmentedControl value={draft.by} onValueChange={(value) => onChange({ by: value === 'order' ? 'order' : 'money' })} disabled={!edits} aria-label={t('points.earn.by', 'Points come')} options={[{ value: 'money', label: t('points.earn.byMoney', 'By money') }, { value: 'order', label: t('points.earn.byOrder', 'By order') }]} />
                </Field>
              </div>
              <div style={{ flex: '1 1 150px', minWidth: 0, maxWidth: 220 }}>
                <Field label={draft.by === 'money' ? t('points.earn.each', 'Points for each {one}', { one: roundCash(1, locale, currency) }) : t('points.earn.eachOrder', 'Points for each order')} {...(wrong.each === undefined ? {} : { error: wrong.each })}>
                  <AffixInput value={draft.each} inputMode="decimal" dir="ltr" disabled={!edits} error={wrong.each !== undefined} onChange={(event) => onChange({ each: event.target.value.replace(',', '.') })} />
                </Field>
              </div>
              <div style={{ flex: '1 1 150px', minWidth: 0, maxWidth: 220 }}>
                <Field label={t('points.earn.from', 'Smallest order that earns')} {...(wrong.from === undefined ? {} : { error: wrong.from })}>
                  <AffixInput value={draft.from} inputMode="decimal" dir="ltr" disabled={!edits} error={wrong.from !== undefined} trailing={<Muted>{signOf(locale, currency)}</Muted>} onChange={(event) => onChange({ from: event.target.value.replace(',', '.') })} />
                </Field>
              </div>
            </Stack>
            {earning !== null && earning.length === 0 ? <Alert tone="info" title={t('points.earn.noApp', 'No app here gives points yet.')} body={t('points.earn.noAppBody', 'Point of Sale, Online Ordering, Online Shop and Bookings each bring it with one of their next updates. You can set everything up now. If one already does, your role does not see its orders.')} /> : null}
            {(earning ?? []).map((app) => {
              const Icon = lucideByName(ICONS[app.app ?? ''] ?? 'receipt');
              return (
                <Stack key={app.table} gap="md">
                  <Divider />
                  <Stack direction="row" gap="sm" justify="between" align="start">
                    <Stack direction="row" gap="sm" align="start">
                      {Icon === undefined ? null : <Before><Icon className="size-4" /></Before>}
                      <Stack gap="none">
                        <Strong>{app.app === null ? app.label : appNamed(app.app)}</Strong>
                        <span className="text-body-sm">
                          {draft.by === 'order'
                            ? t('points.earn.getOrder', 'Each finished order gives {n} points.', { n: count(rate.each, locale) })
                            : app.app === 'pos'
                              ? t('points.earn.getTill', 'Spend {spent} before tax at the till, get {n} points.', { spent: roundCash(50, locale, currency), n: count(get, locale) })
                              : t('points.earn.get', 'Spend {spent}, get {n} points.', { spent: roundCash(50, locale, currency), n: count(get, locale) })}
                        </span>
                        <Muted>{counts(app.app)}</Muted>
                      </Stack>
                    </Stack>
                    {!app.enabled ? <StatusPill status="off" tone="neutral">{t('points.earn.off', 'Switched off')}</StatusPill> : on ? <StatusPill status="on" tone="pos">{t('points.earn.on', 'Earning')}</StatusPill> : null}
                  </Stack>
                </Stack>
              );
            })}
            <Muted>{t('points.earn.never', 'Never counts: tips, delivery, tax added on top, gift cards. A refund takes its points back by itself.')}</Muted>
          </Stack>
        </Card>
        <Card title={t('points.last.title', 'How long points last')}>
          <Stack gap="md">
            <Stack direction="row" gap="md" wrap align="start">
              <div style={{ flex: '0 1 auto', minWidth: 0 }}>
                <Field label={t('points.last.after', 'Points end after')}>
                  <SegmentedControl value={draft.months} onValueChange={(months) => onChange({ months })} disabled={!edits} aria-label={t('points.last.after', 'Points end after')} options={[...(['12', '24', '36', '0'].includes(draft.months) ? ['12', '24', '36'] : ['12', '24', '36', draft.months]).map((months) => ({ value: months, label: <Months t={t} n={count(months, locale)} /> })), { value: '0', label: t('points.last.never', 'Never') }]} />
                </Field>
              </div>
                {draft.months === '0' ? null : (
                <div style={{ flex: '1 1 150px', minWidth: 0, maxWidth: 220 }}>
                  <Field label={t('points.last.warn', 'Mail the guest before')} {...(wrong.warn === undefined ? {} : { error: wrong.warn })}>
                    <AffixInput value={draft.warn} inputMode="numeric" dir="ltr" disabled={!edits} error={wrong.warn !== undefined} trailing={<Muted>{t('points.last.days', 'days')}</Muted>} onChange={(event) => onChange({ warn: event.target.value })} />
                  </Field>
                </div>
                )}
            </Stack>
            <span className="text-body-sm">
              {ends === null ? t('points.last.noEnd', 'Points never end.') : <Rich text={t('points.last.example', 'Points earned in {month} end on {day}.', { month: HERE[0], day: HERE[1] })} parts={[<Strong key="month">{dayOf(today(), locale, 'month')}</Strong>, <Strong key="day">{dayOf(ends, locale)}</Strong>]} />} {running ? <Muted>{t('points.last.next', 'A change counts for points earned from next month on.')}</Muted> : null}
            </span>
            {Number(draft.months) > 0 && Number(draft.months) <= 12 ? <Alert tone="warn" title={t('points.last.short', '12 months is short.')} body={t('points.last.shortBody', 'In some countries so short a time can be unfair to guests, and then no end date holds at all. 36 months is the safe choice.')} /> : null}
          </Stack>
        </Card>
        <Card title={t('points.terms.title', 'What members say yes to')} actions={<Button variant="secondary" {...(File === undefined ? {} : { iconLeft: <File className="size-4" /> })} onClick={onTerms}>{t('points.terms.open', 'Open the terms')}</Button>}>
          <Stack gap="md">
            <Muted>{version === '' ? t('points.terms.none', 'Written into each member’s record with the day and who heard it.') : <Rich text={t('points.terms.of', 'Terms of {month}. Written into each member’s record with the day and who heard it.', { month: HERE[0] })} parts={[<Strong key="month">{dayOf(version, locale, 'month') || version}</Strong>]} />}</Muted>
            <Alert tone="info" title={t('points.terms.check', 'This is our sample text. Have it checked.')} body={t('points.terms.leaveOut', 'Leave out books with a fixed price, medicine and tobacco.')} />
            <Muted>{t('points.terms.leaving', 'When somebody leaves, their email and mobile are kept until 60 days after their last swap, or for one year if points are missing after a refund. If you write your own terms, say so in them.')}</Muted>
          </Stack>
        </Card>
      </Stack>
    </Grid>
  );
}

function Beside({ t, figures, rewards, settings, currency, edits, onEnd }: EarnProps): ReactNode {
  const locale = useLocaleTag();
  const best = dearest(rewards);
  const out = figures?.out ?? null;
  // What a point is worth at most: what a hundred of them give back at one point for each 1 spent.
  const worth = best === null || out === null ? null : ((backOf(best.worth, best.points, { by: 'money', each: 1, from: 0 }) ?? 0) / 100) * out;
  const since = text(settings.row['points_since']);
  const lines = (
    [
      ['brought', t('points.out.brought', 'Brought from the till')],
      ['earned', t('points.out.earned', 'Earned since')],
      ['returned', t('points.out.returned', 'Taken back after refunds')],
      ['swapped', t('points.out.swapped', 'Swapped for rewards')],
      ['byHand', t('points.out.byHand', 'Given or taken by hand')],
      ['ended', t('points.out.ended', 'Ended, or lost by leaving')],
    ] as const
  ).filter(([name]) => name === 'earned' || (figures?.[name] ?? 0) !== 0);
  return (
    <Stack gap="md">
      <Card>
        <Stack gap="sm" align="start">
          {settings.state === 'off' ? <StatusPill status="off" tone="neutral">{t('points.state.off', 'Off')}</StatusPill> : settings.state === 'ending' ? <StatusPill status="ending" tone="warn">{t('points.state.ending', 'Ending')}</StatusPill> : <StatusPill status="on" tone="pos">{since === '' ? t('points.state.on', 'On') : t('points.state.since', 'On since {day}', { day: dayOf(since, locale) })}</StatusPill>}
          {settings.state === 'off' ? (
            <>
              <span className="text-body-sm">{t('points.off.nobody', 'Nobody earns yet.')}</span>
              {edits ? <Muted>{t('points.off.how', 'Everything here is filled in with usual values. Read the sentence at the top, change what you like, then switch on.')}</Muted> : null}
            </>
          ) : figures === null || figures.members === null ? null : (
            <Muted>{t('points.state.members', '{n, plural, one {# member.} other {# members.}}', { n: figures.members })}</Muted>
          )}
        </Stack>
      </Card>
      {figures === null || out === null ? null : (
        <Card title={t('points.out.title', 'Points out there')}>
          <Stack gap="sm">
            <span style={{ fontSize: 26, lineHeight: 1.2, fontWeight: 800 }}>{count(out, locale)}</span>
            <Muted>{worth === null || worth === 0 ? t('points.out.with', '{n, plural, one {with # member} other {with # members}}', { n: figures.members ?? 0 }) : t('points.out.worth', '{n, plural, one {with # member, worth at most {amount}} other {with # members, worth at most {amount}}}', { n: figures.members ?? 0, amount: cash(worth, locale, currency) })}</Muted>
            <KeyValueList items={[...lines.map(([name, label]) => ({ label, value: <Strong>{count(figures[name], locale)}</Strong> })), ...((figures.open ?? 0) === 0 ? [] : [{ label: t('points.out.open', 'Still open from refunds'), value: <Strong>{count(-(figures.open ?? 0), locale)}</Strong> }])]} />
          </Stack>
        </Card>
      )}
      {edits && settings.state === 'on' ? (
        <Card title={t('points.end.title', 'End the program')}>
          <Stack gap="md" align="start">
            <Muted>{t('points.end.body', 'Guests stop earning at once. Points they have stay good until their own end.')}</Muted>
            <Button variant="secondary" onClick={onEnd}>{t('points.end.do', 'End the program')}</Button>
          </Stack>
        </Card>
      ) : null}
    </Stack>
  );
}
