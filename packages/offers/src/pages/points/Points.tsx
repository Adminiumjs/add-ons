/**
 * POINTS: what guests earn and what it costs, the rewards they swap points
 * for, and the levels. One screen with three tabs; what is typed on the first
 * is kept while the others are looked at.
 */
import { useState, type ReactNode } from 'react';

import { Alert, Button, EmptyState, Stack, Tabs, TabsContent, TabsList, TabsTrigger, asDataError, lucideByName, useAccess, useAppToasts, useLocaleTag, useNavigate, useRecords, useSearch, useWrite, type AddOnTranslate, type DataValue } from '../shared/host.ts';
import { count, dayOf, today } from '../shared/cash.ts';
import { useFigures } from '../shared/figures.ts';
import { PageFrame, useSaid } from '../shared/PageFrame.tsx';
import { MEMBERS_NOW, POINTS } from '../shared/paths.ts';
import { refusal } from '../shared/refusal.ts';
import { useRole } from '../shared/role.ts';
import { nextMonth, type Rate } from './back.ts';
import { Asks, EndDialog, Terms } from './Dialogs.tsx';
import { Earn, draftOf, wrongIn, type Draft } from './Earn.tsx';
import { Levels } from './Levels.tsx';
import { settingsOf, text, useEarning, useRewards } from './read.ts';
import { RewardDialog, Rewards } from './Rewards.tsx';

const TABS = ['points', 'rewards', 'levels'] as const;
type Tab = (typeof TABS)[number];
type Open = null | 'on' | 'end' | 'terms' | 'reward' | 'level';

export function Points({ t }: { t: AddOnTranslate }): ReactNode {
  const locale = useLocaleTag();
  const role = useRole();
  const { currency } = useAccess();
  const toasts = useAppToasts();
  const navigate = useNavigate();
  const search = useSearch({ strict: false });
  const tab: Tab = TABS.find((one) => one === search['tab']) ?? 'points';
  const settings = useRecords('settings', { pageSize: 1 });
  const write = useWrite('settings');
  const rates = useWrite('points_rate_changes');
  const rewards = useRewards();
  const earning = useEarning();
  const [typed, setTyped] = useState<Partial<Draft>>({});
  const [open, setOpen] = useState<Open>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [said, say] = useSaid();
  const lots = useRecords('points_lots', { filter: [{ column: 'state', op: 'eq', value: 'open' }, { column: 'points_left', op: 'gt', value: 0 }], sort: [{ column: 'ends_on', direction: 'desc' }], pageSize: 1, columns: ['id', 'ends_on'] });
  const { figures, refetch } = useFigures({
    members: { table: 'points_members', where: MEMBERS_NOW },
    out: { table: 'points_members', sum: 'balance', where: [...MEMBERS_NOW, { column: 'balance', op: 'gt', value: 0 }] },
    open: { table: 'points_members', sum: 'balance', where: [...MEMBERS_NOW, { column: 'balance', op: 'lt', value: 0 }] },
    brought: { table: 'points_entries', sum: 'points', where: [{ column: 'kind', op: 'eq', value: 'bring' }] },
    earned: { table: 'points_entries', sum: 'points', where: [{ column: 'kind', op: 'eq', value: 'earn' }] },
    returned: { table: 'points_entries', sum: 'points', where: [{ column: 'kind', op: 'eq', value: 'return' }] },
    swapped: { table: 'points_entries', sum: 'points', where: [{ column: 'kind', op: 'in', value: ['swap', 'undo'] }] },
    byHand: { table: 'points_entries', sum: 'points', where: [{ column: 'kind', op: 'eq', value: 'adjust' }] },
    ended: { table: 'points_entries', sum: 'points', where: [{ column: 'kind', op: 'in', value: ['end', 'leave'] }] },
  });

  const now = settingsOf(settings.rows);
  const title = t('points.title', 'Points');
  if (now === null) {
    return (
      <PageFrame t={t} title={title} loading={settings.loading} error={settings.error} onRetry={settings.refetch} testId="offers-points">
        <EmptyState title={t('points.noSettings', 'Offers has no settings here yet. Open its settings once, then come back.')} />
      </PageFrame>
    );
  }
  const kept = draftOf(now.row);
  const draft: Draft = { ...kept, ...typed };
  const wrong = wrongIn(t, draft);
  const dirty = (Object.keys(kept) as (keyof Draft)[]).some((name) => kept[name] !== draft[name]);
  const rate: Rate = { by: draft.by, each: Number(draft.each) || 0, from: Number(draft.from) || 0 };
  const edits = role.editPoints;

  /** The rate, where its figures are others than before: a row of its own, so that an order made earlier keeps the one it was promised. */
  const changedRate = (): Record<string, DataValue> | null => {
    const same = kept.by === draft.by && Number(kept.each) === Number(draft.each) && Number(kept.from || '0') === Number(draft.from || '0');
    return same ? null : { settings_id: now.id, points_by: draft.by, points_each: draft.each, points_from: draft.from || '0' };
  };
  /** What else changed on the first tab, as the settings keep it. A new end counts from next month: what was earned keeps its own. */
  const valuesOf = (): Record<string, DataValue> => {
    const values: Record<string, DataValue> = Number(kept.warn || '0') === Number(draft.warn || '0') ? {} : { points_warn_days: Number(draft.warn || '0') };
    if (Number(kept.months) !== Number(draft.months)) {
      values['points_months'] = Number(draft.months);
      if (now.state !== 'off') {
        const pending = text(now.row['points_months_since']).slice(0, 10);
        // A change that has not begun yet is written over; the end that counts today stays the one before it.
        if (pending === '' || pending <= today()) values['points_months_before'] = Number(kept.months);
        values['points_months_since'] = nextMonth(today());
      }
    }
    return values;
  };
  const save = async (values: Record<string, DataValue>, words: string, rate: Record<string, DataValue> | null = null): Promise<boolean> => {
    setSaving(true);
    setFailed(null);
    try {
      if (rate !== null) await rates.create(rate);
      if (Object.keys(values).length > 0) await write.update(now.id, values);
      setTyped({});
      settings.refetch();
      toasts.push({ variant: 'success', title: words });
      say(words);
      setOpen(null);
      return true;
    } catch (caught) {
      setFailed(refusal(t, asDataError(caught)).message);
      // The rate may be saved already.
      if (rate !== null) settings.refetch();
      return false;
    } finally {
      setSaving(false);
    }
  };
  const sample = t(
    'points.terms.sample',
    'You take part in our points program by your own choice. You earn points on finished orders and can swap them for the rewards we show. A refund takes back the points of what was refunded. Points have no money value, cannot be paid out and cannot be handed on. Each point ends on the date shown in your account, and we tell you before it does. We keep your name, your email or mobile number, and how many points each order gave, only to run the program. You can leave at any time: your points are then lost, and your name, email and number are deleted from the program. If you swapped points in the 60 days before, we keep your email and number until 60 days after that swap; if points are missing after a refund, we keep them for one year, and whoever joins again starts with what is missing. We may change or end the program with notice; points you already have stay good until their own end.',
  );
  const terms = text(now.row['points_terms']) || sample;
  const switchOn = (): Promise<boolean> =>
    save(
      {
        ...valuesOf(),
        points_state: 'on',
        ...(text(now.row['points_since']) === '' ? { points_since: today() } : {}),
        ...(text(now.row['points_terms']) === '' ? { points_terms: sample } : {}),
        ...(text(now.row['points_terms_version']) === '' ? { points_terms_version: today() } : {}),
      },
      t('points.nowOn', 'Points are on'),
      changedRate(),
    );

  const Plus = lucideByName('plus');
  const plus = Plus === undefined ? undefined : <Plus className="size-4" />;
  const badEntry = Object.keys(wrong).length > 0;
  const actions = !edits ? undefined : tab === 'rewards' ? (
    <Button variant="primary" iconLeft={plus} onClick={() => setOpen('reward')}>{t('points.reward.new', 'New reward')}</Button>
  ) : tab === 'levels' ? (
    <Button variant="secondary" iconLeft={plus} onClick={() => setOpen('level')}>{t('points.level.add', 'Add a level')}</Button>
  ) : now.state === 'off' ? (
    <Button variant="primary" disabled={badEntry} onClick={() => setOpen('on')}>{t('points.switchOn', 'Switch on')}</Button>
  ) : (
    <Button variant={dirty ? 'primary' : 'secondary'} disabled={!dirty || badEntry} loading={saving} onClick={() => void save(valuesOf(), t('points.saved', 'Saved'), changedRate())}>{t('points.save', 'Save')}</Button>
  );
  const subtitle = tab === 'rewards' ? t('points.sub.rewards', 'What guests can swap their points for') : tab === 'levels' ? t('points.sub.levels', 'What regulars get for coming back') : t('points.sub.points', 'What guests earn and what it costs you');
  const last = lots.rows[0] === undefined ? null : dayOf(lots.rows[0]['ends_on'], locale);

  return (
    <PageFrame t={t} title={title} subtitle={subtitle} loading={rewards.loading || !role.ready} error={rewards.error} onRetry={rewards.refetch} actions={actions} status={said} testId="offers-points">
      <Tabs value={tab} onValueChange={(value) => void navigate({ to: POINTS, search: value === 'points' ? {} : { tab: value }, replace: true })}>
        <TabsList aria-label={title}>
          <TabsTrigger value="points">{title}</TabsTrigger>
          <TabsTrigger value="rewards">{t('points.tab.rewards', 'Rewards')}</TabsTrigger>
          <TabsTrigger value="levels">{t('points.tab.levels', 'Levels')}</TabsTrigger>
        </TabsList>
        <TabsContent value={tab}>
          <Stack gap="md">
            {failed === null || open !== null ? null : <Alert tone="danger" role="alert" title={failed} />}
            {now.state === 'ending' ? (
              <Alert
                tone="warn"
                title={t('points.ending.title', 'The program is ending.')}
                body={last === null ? t('points.ending.bodyOpen', 'Nobody earns any more. {n} points are still good.', { n: count(figures?.out, locale) }) : t('points.ending.body', 'Nobody earns any more. {n} points are still good, the last until {date}.', { n: count(figures?.out, locale), date: last })}
                {...(edits ? { action: <Button variant="secondary" size="sm" loading={saving} onClick={() => void save({ points_state: 'on' }, t('points.nowOn', 'Points are on'))}>{t('points.ending.undo', 'Switch it on again')}</Button> } : {})}
              />
            ) : null}
            {tab === 'rewards' ? (
              <Rewards t={t} rate={rate} rewards={rewards.rewards} what={rewards.what} currency={currency} edits={edits} onNew={() => setOpen('reward')} onChanged={rewards.refetch} />
            ) : tab === 'levels' ? (
              <Levels t={t} edits={edits} adding={open === 'level'} onAdded={() => setOpen(null)} />
            ) : (
              <Earn
                t={t}
                draft={draft}
                wrong={wrong}
                onChange={(change) => setTyped((had) => ({ ...had, ...change }))}
                rate={rate}
                rewards={rewards.rewards}
                earning={earning}
                figures={figures}
                settings={now}
                currency={currency}
                edits={edits}
                onTerms={() => setOpen('terms')}
                onEnd={() => setOpen('end')}
                onNewReward={() => setOpen('reward')}
              />
            )}
          </Stack>
        </TabsContent>
      </Tabs>
      {open === 'reward' ? <RewardDialog t={t} rate={rate} reward={null} rewards={rewards.rewards} what={rewards.what} currency={currency} onClose={() => setOpen(null)} onSaved={() => (setOpen(null), rewards.refetch())} /> : null}
      {open === 'on' ? <Asks t={t} rate={rate} rewards={rewards.rewards} apps={(earning ?? []).filter((one) => one.enabled)} currency={currency} saving={saving} failed={failed} terms={terms} onClose={() => (setOpen(null), setFailed(null))} onYes={() => void switchOn().then((done) => (done ? refetch() : undefined))} /> : null}
      {open === 'end' ? <EndDialog t={t} out={figures?.out ?? null} last={last} saving={saving} failed={failed} onClose={() => (setOpen(null), setFailed(null))} onYes={() => void save({ points_state: 'ending' }, t('points.nowEnding', 'The program is ending'))} /> : null}
      {open === 'terms' ? <Terms t={t} terms={terms} edits={edits} saving={saving} failed={failed} onClose={() => (setOpen(null), setFailed(null))} onSave={(next) => void save({ points_terms: next, points_terms_version: today() }, t('points.terms.saved', 'Terms saved'))} /> : null}
    </PageFrame>
  );
}
