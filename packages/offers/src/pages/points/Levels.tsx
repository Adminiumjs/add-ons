/**
 * THE LEVELS: reached by every point ever earned, and what each gives. A
 * member price is a discount for a group: it is set where discounts are, and
 * a level only puts its members into the group.
 */
import { useState, type ReactNode } from 'react';

import { AffixInput, Alert, Button, Card, Dialog, DialogBody, DialogFooter, DialogHeader, Divider, EmptyState, Field, Grid, IconButton, Input, Select, Stack, Tag, asDataError, lucideByName, useLocaleTag, useRecords, useWrite, type AddOnTranslate, type DataRow, type DataValue } from '../shared/host.ts';
import { count } from '../shared/cash.ts';
import { MEMBERS_NOW } from '../shared/paths.ts';
import { refusal } from '../shared/refusal.ts';
import { Before, Yielding, Muted, Strong } from '../shared/Rich.tsx';
import { text } from './read.ts';

/** The colours a level's name is shown in, from the first up. */
export const levelTone = (at: number): 'neutral' | 'warn' | 'accent' => (at <= 0 ? 'neutral' : at === 1 ? 'warn' : 'accent');

export function Levels({ t, edits, adding, onAdded }: { t: AddOnTranslate; edits: boolean; adding: boolean; onAdded: () => void }): ReactNode {
  const locale = useLocaleTag();
  const [editing, setEditing] = useState<DataRow | null>(null);
  const levels = useRecords('points_levels', { filter: [{ column: 'from_points', op: 'notEmpty' }], sort: [{ column: 'from_points', direction: 'asc' }], pageSize: 100 });
  const groups = useRecords('groups', { sort: [{ column: 'name', direction: 'asc' }], pageSize: 199, columns: ['id', 'name'] });
  const ids = levels.rows.flatMap((level) => (level['group_id'] === null || level['group_id'] === undefined ? [] : [level['group_id']]));
  const offers = useRecords('offers', { filter: [{ column: 'group_id', op: 'in', value: ids }, { column: 'status', op: 'eq', value: 'active' }], pageSize: 100, columns: ['id', 'group_id', 'gives', 'value', 'applies_to'], enabled: ids.length > 0 });
  const Pencil = lucideByName('pencil');

  const price = (level: DataRow): string => {
    if (level['group_id'] === null || level['group_id'] === undefined) return t('points.level.noPrice', 'No member price');
    const group = text(groups.rows.find((one) => text(one['id']) === text(level['group_id']))?.['name']);
    const offer = offers.rows.find((one) => text(one['group_id']) === text(level['group_id']));
    if (offer !== undefined && offer['gives'] === 'percent') return t('points.level.percent', 'Member price: {n}% off, group “{group}”', { n: new Intl.NumberFormat(locale).format(Number(offer['value'])), group });
    if (offer !== undefined) return t('points.level.group', 'Member price: group “{group}”', { group });
    return t('points.level.noOffer', 'Group “{group}”, with no discount set for it yet', { group });
  };
  const rows = levels.rows.map((level, at) => {
    const next = levels.rows[at + 1];
    const least = Number(level['from_points'] ?? 0);
    return { level, at, span: next === undefined ? t('points.level.open', 'from {from} points', { from: count(least, locale) }) : t('points.level.span', '{from} to {to} points', { from: count(least, locale), to: count(Number(next['from_points']) - 1, locale) }) };
  });
  const reload = (): void => {
    setEditing(null);
    onAdded();
    levels.refetch();
  };
  const facts = [
    { icon: 'plus', words: t('points.level.fact.every', 'Every point a guest ever earned.') },
    { icon: 'repeat', words: t('points.level.fact.swap', 'Swapping points never lowers a level.') },
    { icon: 'undo-2', words: t('points.level.fact.refund', 'A refund can: it takes back what was earned.') },
    { icon: 'mail', words: t('points.level.fact.email', 'A member price needs an email. A guest known only by mobile does not get it.') },
  ];
  return (
    <>
      <Grid
        columns={1}
        aside={
          <Card title={t('points.level.facts', 'What counts for a level')}>
            <Stack gap="sm">
              {facts.map(({ icon, words }) => {
                const Icon = lucideByName(icon);
                return (
                  <Stack key={icon} direction="row" gap="sm" align="start">
                    {Icon === undefined ? null : <Before><Icon className="size-4" /></Before>}
                    <span className="text-body-sm">{words}</span>
                  </Stack>
                );
              })}
            </Stack>
          </Card>
        }
      >
        {levels.error !== null ? (
          <Alert tone="danger" role="alert" title={refusal(t, levels.error).message} />
        ) : rows.length === 0 ? (
          levels.loading ? null : <EmptyState title={t('points.level.none', 'No levels yet')} body={t('points.level.noneBody', 'Points work without them. A level says thank you to whoever comes back often.')} />
        ) : (
          <Card>
            <Stack gap="md">
              {rows.map(({ level, at, span }) => (
                <Stack key={text(level['id'])} gap="md">
                  {at === 0 ? null : <Divider />}
                  <Stack direction="row" gap="md" align="center" justify="between">
                    <Yielding>
                      <Stack direction="row" gap="md" align="center" wrap>
                        <span style={{ minWidth: 90 }}><Tag tone={levelTone(at)}>{text(level['name'])}</Tag></span>
                        <Stack gap="none">
                          <Strong>{span}</Strong>
                          <Muted>{price(level)}</Muted>
                        </Stack>
                      </Stack>
                    </Yielding>
                    <Stack direction="row" gap="md" align="center">
                      <span className="text-body-sm text-fg-muted" style={{ whiteSpace: 'nowrap' }}>{t('points.level.members', '{n, plural, one {# member} other {# members}}', { n: Number(level['members'] ?? 0) })}</span>
                      {edits ? <IconButton label={t('points.level.change', 'Change {level}', { level: text(level['name']) })} variant="ghost" onClick={() => setEditing(level)}>{Pencil === undefined ? null : <Pencil className="size-4" />}</IconButton> : null}
                    </Stack>
                  </Stack>
                </Stack>
              ))}
            </Stack>
          </Card>
        )}
      </Grid>
      {adding || editing !== null ? <LevelDialog key={text(editing?.['id'])} t={t} level={editing} levels={levels.rows} groups={groups.rows} onClose={() => (setEditing(null), onAdded())} onSaved={reload} /> : null}
    </>
  );
}

function LevelDialog({ t, level, levels, groups, onClose, onSaved }: { t: AddOnTranslate; level: DataRow | null; levels: readonly DataRow[]; groups: readonly DataRow[]; onClose: () => void; onSaved: () => void }): ReactNode {
  const locale = useLocaleTag();
  const write = useWrite('points_levels');
  const [name, setName] = useState(text(level?.['name']));
  const [from, setFrom] = useState(level === null ? (levels.length === 0 ? '0' : '') : text(level['from_points']));
  const [group, setGroup] = useState(text(level?.['group_id']));
  const [wrong, setWrong] = useState<Readonly<Record<string, string>>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState<'save' | 'remove' | null>(null);
  const [removing, setRemoving] = useState(false);
  const least = Number(level?.['from_points'] ?? 0);
  const raised = level !== null && /^\d+$/.test(from) && Number(from) > least;
  const others = levels.filter((one) => text(one['id']) !== text(level?.['id']));
  /** Who has this level and would not reach it any more. */
  const falling = useRecords('points_members', { filter: [{ column: 'level_id', op: 'eq', value: level?.['id'] ?? null }, ...MEMBERS_NOW, { column: 'ever', op: 'lt', value: raised ? Number(from) : 0 }], sort: [{ column: 'ever', direction: 'desc' }], pageSize: 100, columns: ['id', 'name', 'ever'], enabled: raised });
  const below = [...others].filter((one) => Number(one['from_points']) < (raised ? Number(from) : least)).sort((a, b) => Number(b['from_points']) - Number(a['from_points']))[0];

  const put = async (kind: 'save' | 'remove', values: Record<string, DataValue>): Promise<void> => {
    setBusy(kind);
    setFailed(null);
    try {
      if (level === null) await write.create(values);
      else await write.update(level['id'] as string | number, values);
      onSaved();
    } catch (caught) {
      const error = asDataError(caught);
      if (error.code === 'UNIQUE_VIOLATION') setWrong({ from: t('points.level.wrong.taken', 'Another level starts at this figure.') });
      else setFailed(refusal(t, error).message);
      setBusy(null);
    }
  };
  const save = (): void => {
    const bad: Record<string, string> = {};
    if (name.trim() === '') bad['name'] = t('points.level.wrong.name', 'Give the level a name.');
    if (!/^\d{1,9}$/.test(from)) bad['from'] = t('points.level.wrong.from', 'Enter a whole number, or 0.');
    else if (others.some((one) => Number(one['from_points']) === Number(from))) bad['from'] = t('points.level.wrong.taken', 'Another level starts at this figure.');
    setWrong(bad);
    if (Object.keys(bad).length > 0) return;
    const picked = groups.find((one) => text(one['id']) === group);
    void put('save', { name: name.trim(), from_points: Number(from), group_id: picked?.['id'] ?? null, ...(level === null ? { position: levels.length + 1 } : {}) });
  };
  const title = level === null ? t('points.level.add', 'Add a level') : t('points.level.change', 'Change {level}', { level: text(level['name']) });
  const count_ = falling.hasMore ? 100 : falling.rows.length;
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())} size="md">
      <DialogHeader title={title} closeLabel={t('shared.close', 'Close')} />
      <DialogBody>
        <Stack gap="md">
          {failed === null ? null : <Alert tone="danger" role="alert" title={failed} />}
          <Input label={t('points.level.name', 'Name')} value={name} maxLength={40} required onChange={(event) => setName(event.target.value)} {...(wrong['name'] === undefined ? {} : { error: wrong['name'] })} />
          <Field label={t('points.level.from', 'From points ever earned')} required {...(wrong['from'] === undefined ? {} : { error: wrong['from'] })}>
            <AffixInput value={from} inputMode="numeric" dir="ltr" error={wrong['from'] !== undefined} onChange={(event) => setFrom(event.target.value.trim())} />
          </Field>
          <Select label={t('points.level.price', 'Member price')} hint={t('points.level.priceHint', 'A group from “Groups”. Its discount is set there.')} value={group} options={[{ value: '', label: t('points.level.noPrice', 'No member price') }, ...groups.map((one) => ({ value: text(one['id']), label: text(one['name']) }))]} onChange={(event) => setGroup(event.target.value)} />
          {raised && count_ > 0 ? (
            <Alert
              tone="warn"
              role="status"
              title={below === undefined ? t('points.level.fallOut', '{n, plural, one {# member would have no level.} other {# members would have no level.}}', { n: count_ }) : t('points.level.fall', '{n, plural, one {# member would fall back to {level}.} other {# members would fall back to {level}.}}', { n: count_, level: text(below['name']) })}
              body={t('points.level.fallBody', '{names}. They lose the member price with their next order.', { names: new Intl.ListFormat(locale, { type: 'conjunction' }).format(falling.rows.slice(0, 3).map((row) => text(row['name']) || String(10_000 + Number(row['id']))).concat(count_ > 3 ? ['…'] : [])) })}
            />
          ) : null}
          {removing ? <Alert tone="warn" role="alert" title={t('points.level.removeAsk', 'Remove this level?')} body={t('points.level.removeBody', 'Members move to the level below with their next order, and lose its member price.')} action={<Button variant="destructive" size="sm" loading={busy === 'remove'} onClick={() => void put('remove', { from_points: null })}>{t('points.level.removeYes', 'Remove it')}</Button>} /> : null}
        </Stack>
      </DialogBody>
      <DialogFooter>
        {level === null || removing ? null : <Button variant="ghost" onClick={() => setRemoving(true)}>{t('points.level.remove', 'Remove level')}</Button>}
        <Button variant="secondary" onClick={onClose}>{t('points.cancel', 'Cancel')}</Button>
        <Button variant="primary" loading={busy === 'save'} onClick={save}>{t('points.save', 'Save')}</Button>
      </DialogFooter>
    </Dialog>
  );
}
