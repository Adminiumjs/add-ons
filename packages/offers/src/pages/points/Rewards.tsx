/**
 * THE REWARDS: what each costs in points, and what it gives back for a round
 * hundred spent — the figure that tells a reward that is too cheap from the
 * others at a glance, before it is saved.
 */
import { useRef, useState, type ReactNode } from 'react';

import { AffixInput, Alert, Button, Card, Checkbox, DataTable, Dialog, DialogBody, DialogFooter, DialogHeader, EmptyState, Field, RadioCard, RadioGroup, SearchInput, Select, Stack, StatusPill, Switch, Tag, asDataError, useLocaleTag, useWrite, type AddOnTranslate, type DataValue, type TableColumn } from '../shared/host.ts';
import { appNamed } from '../shared/apps.ts';
import { cash, count, roundCash, signOf } from '../shared/cash.ts';
import { refusal } from '../shared/refusal.ts';
import { HERE, Muted, Rich, Strong } from '../shared/Rich.tsx';
import { things, type Mapped, type Thing } from '../shared/things.ts';
import { backOf, dearest, range, suggested, tooMuch, type Rate, type Reward } from './back.ts';
import { Hero } from './Hero.tsx';
import { text } from './read.ts';

interface Common {
  t: AddOnTranslate;
  rate: Rate;
  rewards: readonly Reward[];
  what: Mapped | null;
  currency: string | null | undefined;
}

export function Rewards({ t, rate, rewards, what, currency, edits, onNew, onChanged }: Common & { edits: boolean; onNew: () => void; onChanged: () => void }): ReactNode {
  const locale = useLocaleTag();
  const write = useWrite('points_rewards');
  const [editing, setEditing] = useState<Reward | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const best = dearest(rewards);
  const of = (id: unknown): Reward | undefined => rewards.find((reward) => reward.id === text(id));
  const set = async (reward: Reward, active: boolean): Promise<void> => {
    setBusy(reward.id);
    setFailed(null);
    try {
      await write.update(reward.row['id'] as string | number, { active });
      onChanged();
    } catch (caught) {
      setFailed(refusal(t, asDataError(caught)).message);
    } finally {
      setBusy(null);
    }
  };
  const columns: TableColumn[] = [
    {
      key: 'name',
      label: t('points.reward.col.name', 'Reward'),
      render: (row) => {
        const reward = of(row['id']);
        if (reward === undefined) return null;
        return (
          <Stack gap="none">
            <Strong>{reward.name}</Strong>
            <Muted>{!reward.thing ? t('points.reward.moneyOff', 'Money off') : reward.gone ? t('points.reward.goneShort', 'No longer on the menu') : reward.worth === null ? t('points.reward.thing', 'One thing at no charge') : t('points.reward.thingFor', 'No charge, {worth} on the menu', { worth: cash(reward.worth, locale, currency) })}</Muted>
          </Stack>
        );
      },
    },
    { key: 'points', label: t('points.reward.col.points', 'Points'), align: 'end', render: (row) => <Strong>{count(row['points'], locale)}</Strong> },
    {
      key: 'back',
      label: t('points.reward.col.back', 'Back for each {hundred}', { hundred: roundCash(100, locale, currency) }),
      align: 'end',
      render: (row) => {
        const reward = of(row['id']);
        const back = reward === undefined ? null : backOf(reward.worth, reward.points, rate);
        return (
          <span style={{ display: 'inline-flex', flexDirection: 'column', gap: 4, alignItems: 'flex-end' }}>
            <span>{back === null ? '—' : cash(back, locale, currency)}</span>
            {best !== null && best.id === reward?.id && rewards.length > 1 ? <Tag tone="warn">{t('points.reward.most', 'Gives back most')}</Tag> : null}
          </span>
        );
      },
    },
    { key: 'app', label: t('points.reward.col.where', 'Where'), render: (row) => (text(row['app']) === '' ? t('points.reward.everywhere', 'In every app') : t('points.reward.only', 'Only in {app}', { app: appNamed(row['app']) })) },
    { key: 'swapped', label: t('points.reward.col.swapped', 'Swapped'), align: 'end', render: (row) => count(row['swapped'], locale) },
    {
      key: 'active',
      label: t('points.reward.col.on', 'On'),
      align: 'end',
      render: (row) => {
        const reward = of(row['id']);
        if (reward === undefined) return null;
        // The switch is the row's own control: a press on it does not open the reward.
        return edits ? (
          <span onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()} role="presentation">
            <Switch label={<span className="sr-only">{t('points.reward.switch', '{reward} can be swapped for', { reward: reward.name })}</span>} checked={reward.active} disabled={busy === reward.id} onCheckedChange={(active) => void set(reward, active)} />
          </span>
        ) : (
          <StatusPill status={reward.active ? 'on' : 'off'} tone={reward.active ? 'pos' : 'neutral'}>{reward.active ? t('points.state.on', 'On') : t('points.state.off', 'Off')}</StatusPill>
        );
      },
    },
  ];
  const days = [...new Set(rewards.map((reward) => Number(reward.row['valid_days'] ?? 30)))];
  return (
    <Stack gap="md">
      {rewards.length === 0 ? null : <Hero t={t} rate={rate} rewards={rewards} currency={currency} {...(edits ? { onNew } : {})} />}
      {failed === null ? null : <Alert tone="danger" role="alert" title={failed} />}
      {rewards
        .filter((reward) => reward.gone && reward.active)
        .map((reward) => (
          <Alert key={reward.id} tone="warn" title={t('points.reward.gone', '{reward} is no longer on the menu.', { reward: reward.name })} body={t('points.reward.goneBody', 'Switch the reward off or choose another thing. Vouchers guests already have stay as they are.')} {...(edits ? { action: <Button variant="secondary" size="sm" onClick={() => setEditing(reward)}>{t('points.reward.another', 'Choose another thing')}</Button> } : {})} />
        ))}
      {rewards.length === 0 ? (
        <EmptyState title={t('points.reward.none', 'No rewards yet')} body={t('points.reward.noneBody', 'Points are only fun when there is something to get. Start with one thing from your menu.')} {...(edits ? { actions: <Button variant="primary" onClick={onNew}>{t('points.reward.new', 'New reward')}</Button> } : {})} />
      ) : (
        <Card padded={false}>
          <DataTable columns={columns} rows={rewards.map((reward) => reward.row)} cardsBelow={720} {...(edits ? { onRowClick: (row) => setEditing(of(row['id']) ?? null) } : {})} />
        </Card>
      )}
      {rewards.length === 0 ? null : <Muted>{days.length === 1 ? t('points.reward.foot', 'Swapping makes a voucher in the guest’s name, good for {n, plural, one {# day} other {# days}}.', { n: days[0] ?? 30 }) : t('points.reward.footMany', 'Swapping makes a voucher in the guest’s name, good for the days set on the reward.')}</Muted>}
      {editing === null ? null : <RewardDialog t={t} rate={rate} rewards={rewards} what={what} currency={currency} reward={editing} onClose={() => setEditing(null)} onSaved={() => (setEditing(null), onChanged())} />}
    </Stack>
  );
}

const amount = (value: string): boolean => /^\d+(\.\d{1,2})?$/.test(value) && Number(value) > 0;
const wholeNumber = (value: string): boolean => /^\d+$/.test(value) && Number(value) > 0;

export function RewardDialog({ t, rate, reward, rewards, what, currency, onClose, onSaved }: Common & { reward: Reward | null; onClose: () => void; onSaved: () => void }): ReactNode {
  const locale = useLocaleTag();
  const write = useWrite('points_rewards');
  const tables = (what?.what ?? []).filter((one) => one.as === 'item');
  const had = reward?.row;
  const [thing, setThing] = useState(reward?.thing === true);
  const [table, setTable] = useState(() => (had === undefined ? '' : text(had['source_table'])));
  const [picked, setPicked] = useState<Thing | null>(reward?.thing === true && !reward.gone ? { key: text(had?.['source_row']), label: reward.name, ...(reward.worth === null ? {} : { price: String(reward.worth) }) } : null);
  const [value, setValue] = useState(had === undefined || had['value'] === null || had['value'] === undefined ? '' : Number(had['value']).toFixed(2));
  /** Null until a figure is typed: until then the reward costs about what the others do. */
  const [points, setPoints] = useState<string | null>(reward === null ? null : String(reward.points));
  const [days, setDays] = useState(text(had?.['valid_days'] ?? 30));
  const least = Number(had?.['min_spend'] ?? 0) || 0;
  const [asks, setAsks] = useState(reward === null ? true : least > 0 || had?.['not_alone'] === true || had?.['not_alone'] === 1);
  const [from, setFrom] = useState(!(least > 0) || reward?.thing === true ? '' : least.toFixed(2));
  const [search, setSearch] = useState('');
  const [found, setFound] = useState<readonly Thing[] | null>(null);
  const [wrong, setWrong] = useState<Readonly<Record<string, string>>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const turn = useRef(0);
  const at = tables.find((one) => one.ref === table) ?? (tables.length === 1 ? tables[0] : undefined);

  const priced = picked?.price;
  const worth = thing ? (priced !== undefined ? Number(priced) : amount(value) ? Number(value) : null) : amount(value) ? Number(value) : null;
  const others = range(rewards, rate, reward?.id);
  const proposed = suggested(worth, rate, others);
  const costs = points ?? (proposed === null ? '' : String(proposed));
  const back = wholeNumber(costs) ? backOf(worth, Number(costs), rate) : null;
  const over = tooMuch(back, others);
  const hundred = roundCash(100, locale, currency);

  const find = async (typed: string): Promise<void> => {
    if (what === null || at === undefined) return;
    const mine = (turn.current += 1);
    try {
      const rows = await things(what.connectionId, at.table, typed);
      if (mine === turn.current) setFound(rows);
    } catch (caught) {
      if (mine === turn.current) setFailed(refusal(t, asDataError(caught)).message);
    }
  };
  const save = async (): Promise<void> => {
    const bad: Record<string, string> = {};
    if (thing && picked === null) bad['thing'] = t('points.reward.wrong.thing', 'Choose what it is.');
    if (!thing && !amount(value)) bad['value'] = t('points.wrong.amount', 'Enter an amount above zero.');
    if (!wholeNumber(costs)) bad['points'] = t('points.wrong.points', 'Enter a whole number above zero.');
    if (!wholeNumber(days) || Number(days) > 365) bad['days'] = t('points.reward.wrong.days', 'From 1 to 365 days.');
    if (!thing && asks && from !== '' && !amount(from)) bad['from'] = t('points.wrong.amount', 'Enter an amount above zero.');
    setWrong(bad);
    if (Object.keys(bad).length > 0 || saving) return;
    setSaving(true);
    setFailed(null);
    const minimum = !asks || thing || from === '' ? '0' : from;
    const values: Record<string, DataValue> = {
      name: thing ? (picked?.label ?? '').slice(0, 80) : t('points.reward.amountOff', '{amount} off', { amount: cash(value, locale, currency) }),
      points: Number(costs),
      worth: thing ? 'thing' : 'amount',
      // For a thing: its price of today, for whoever may not look it up.
      value: worth === null ? null : worth.toFixed(2),
      what: thing ? 'item' : null,
      source_table: thing ? (at?.ref ?? table) : '',
      source_row: thing ? (picked?.key ?? '') : '',
      app: thing ? (at?.app ?? (text(had?.['app']) || null)) : null,
      min_spend: minimum,
      // A thing "only with something else": whatever else is on the order comes to more than nothing.
      not_alone: thing && asks,
      valid_days: Number(days),
    };
    try {
      if (had === undefined) await write.create({ ...values, active: true, position: rewards.length + 1 });
      else await write.update(had['id'] as string | number, values);
      onSaved();
    } catch (caught) {
      setFailed(refusal(t, asDataError(caught)).message);
      setSaving(false);
    }
  };
  const on = (field: string): { error?: string } => (wrong[field] === undefined ? {} : { error: wrong[field] });
  const sentence =
    back === null ? null : over ? (
      <Alert
        tone="warn"
        role="status"
        title={t('points.reward.over', 'This gives back {back} for every {hundred}.', { back: cash(back, locale, currency), hundred })}
        body={others === null || proposed === null ? t('points.reward.overFirst', 'That is a lot. Two or three for every hundred is usual.') : t('points.reward.overBody', 'That is about {n} times your next dearest reward. With {points} points it would be {back}, like the others.', { n: count(Math.round(back / others.most), locale), points: count(proposed, locale), back: cash(backOf(worth, proposed, rate), locale, currency) })}
      />
    ) : (
      <span className="text-body-sm" role="status">
        <Rich text={t('points.reward.gives', 'For every {hundred} guests spend, this one gives back {back}.', { hundred, back: HERE[0] })} parts={[<Strong key="back">{cash(back, locale, currency)}</Strong>]} />{' '}
        {others === null ? null : others.least === others.most ? <Muted>{t('points.reward.other', 'Your other reward gives back {back}.', { back: cash(others.most, locale, currency) })}</Muted> : <Muted>{t('points.reward.others', 'Your other rewards give back between {least} and {most}.', { least: cash(others.least, locale, currency), most: cash(others.most, locale, currency) })}</Muted>}
      </span>
    );

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())} size="md">
      <DialogHeader title={reward === null ? t('points.reward.new', 'New reward') : t('points.reward.change', 'Change {reward}', { reward: reward.name })} closeLabel={t('shared.close', 'Close')} />
      <DialogBody>
        <Stack gap="md">
          {failed === null ? null : <Alert tone="danger" role="alert" title={failed} />}
          <RadioGroup value={thing ? 'thing' : 'amount'} onValueChange={(next) => (setThing(next === 'thing'), setPoints(null), setFrom(''))} aria-label={t('points.reward.kind', 'What it gives')}>
            <RadioCard value="amount" title={t('points.reward.moneyOff', 'Money off')} description={t('points.reward.moneyOffHint', 'Works in every app')} />
            <RadioCard value="thing" title={t('points.reward.thing', 'One thing at no charge')} description={t('points.reward.thingHint', 'Works in one app')} />
          </RadioGroup>
          {!thing ? (
            <Field label={t('points.reward.moneyOff', 'Money off')} required {...on('value')}>
              <AffixInput value={value} inputMode="decimal" dir="ltr" error={wrong['value'] !== undefined} trailing={<Muted>{signOf(locale, currency)}</Muted>} onChange={(event) => setValue(event.target.value.replace(',', '.'))} />
            </Field>
          ) : what !== null && tables.length === 0 ? (
            <Alert tone="warn" title={t('points.reward.noTables', 'No app here says what it sells yet.')} body={t('points.reward.noTablesBody', 'A reward in money works without it.')} />
          ) : (
            <>
              {tables.length > 1 ? <Select label={t('points.reward.from', 'From the menu of')} value={at?.ref ?? ''} options={[...(at === undefined ? [{ value: '', label: t('points.reward.choose', 'Choose…') }] : []), ...tables.map((one) => ({ value: one.ref, label: !one.app ? one.label : `${appNamed(one.app)} · ${one.label}` }))]} onChange={(event) => (setTable(event.target.value), setPicked(null), setFound(null), setSearch(''))} /> : null}
              {at === undefined ? null : picked === null ? (
                <Field label={t('points.reward.pick', 'Thing')} required {...on('thing')} {...(found !== null && found.length === 0 ? { hint: t('points.reward.notFound', 'Nothing found.') } : {})}>
                  <SearchInput
                    value={search}
                    placeholder={t('points.reward.search', 'Search by name')}
                    options={(found ?? []).map((one) => ({ value: one.key, label: one.price === undefined ? one.label : `${one.label} · ${cash(one.price, locale, currency)}` }))}
                    onChange={(event) => (setSearch(event.target.value), void find(event.target.value))}
                    onSubmit={(next) => {
                      const one = found?.find((candidate) => candidate.key === next);
                      if (one === undefined) return void find(next);
                      setPicked(one);
                      setSearch('');
                      setFound(null);
                    }}
                  />
                </Field>
              ) : (
                <Stack direction="row" gap="sm" align="center">
                  <Tag tone="accent">{picked.price === undefined ? picked.label : `${picked.label} · ${cash(picked.price, locale, currency)}`}</Tag>
                  <Button variant="link" size="sm" onClick={() => setPicked(null)}>{t('points.reward.another', 'Choose another thing')}</Button>
                </Stack>
              )}
              {picked !== null && picked.price === undefined ? (
                <Field label={t('points.reward.price', 'What it costs on your menu')}>
                  <AffixInput value={value} inputMode="decimal" dir="ltr" trailing={<Muted>{signOf(locale, currency)}</Muted>} onChange={(event) => setValue(event.target.value.replace(',', '.'))} />
                </Field>
              ) : null}
            </>
          )}
          <Stack direction="row" gap="md" wrap align="start">
            <Field label={t('points.reward.col.points', 'Points')} required {...on('points')}>
              <AffixInput value={costs} inputMode="numeric" dir="ltr" error={wrong['points'] !== undefined} onChange={(event) => setPoints(event.target.value)} />
            </Field>
            <Field label={t('points.reward.days', 'Voucher is good for')} {...on('days')}>
              <AffixInput value={days} inputMode="numeric" dir="ltr" error={wrong['days'] !== undefined} trailing={<Muted>{t('points.last.days', 'days')}</Muted>} onChange={(event) => setDays(event.target.value)} />
            </Field>
          </Stack>
          {sentence}
          <Stack direction="row" gap="sm" align="center">
            <Checkbox id="points-reward-asks" checked={asks} onCheckedChange={setAsks} />
            <label htmlFor="points-reward-asks" className="text-body-sm">{thing ? t('points.reward.withMore', 'Only with something else that is paid for') : t('points.reward.fromOrder', 'Only from a smallest order')}</label>
          </Stack>
          {!thing && asks ? (
            <Field label={t('points.reward.smallest', 'Smallest order')} {...on('from')}>
              <AffixInput value={from} inputMode="decimal" dir="ltr" error={wrong['from'] !== undefined} trailing={<Muted>{signOf(locale, currency)}</Muted>} onChange={(event) => setFrom(event.target.value.replace(',', '.'))} />
            </Field>
          ) : null}
        </Stack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>{t('points.cancel', 'Cancel')}</Button>
        <Button variant="primary" loading={saving} onClick={() => void save()}>{over ? t('points.reward.anyway', 'Save anyway') : t('points.save', 'Save')}</Button>
      </DialogFooter>
    </Dialog>
  );
}
