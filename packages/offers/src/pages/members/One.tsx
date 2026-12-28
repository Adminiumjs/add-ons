/** ONE MEMBER: what they have, every point that came and went, when points end, their rewards, and the yes they gave. */
import { useState, type ReactNode } from 'react';

import { Alert, Button, Card, DataTable, EmptyState, Grid, KeyValueList, Pagination, ProgressBar, Stack, StatusPill, Tag, lucideByName, useAccess, useAppToasts, useLocaleTag, useNavigate, useRecord, useRecords, api, asDataError, type AddOnTranslate, type DataRow, type TableColumn } from '../shared/host.ts';
import { appNamed } from '../shared/apps.ts';
import { cash, change, count, dayOf, momentOf, today } from '../shared/cash.ts';
import { useFigures } from '../shared/figures.ts';
import { PageFrame, useSaid } from '../shared/PageFrame.tsx';
import { MEMBERS } from '../shared/paths.ts';
import { connectionOf } from '../shared/things.ts';
import { Muted, Strong, Roomy, Yielding } from '../shared/Rich.tsx';
import { useRole } from '../shared/role.ts';
import { levelTone } from '../points/Levels.tsx';
import { Adjust, Join, Leave, Undo } from './Dialogs.tsx';
import { Face, happened, nameOf, numberOf, rowOf, saidOf, text, whereOf } from './words.tsx';

const SIZE = 25;
type Open = null | 'adjust' | 'leave' | 'join' | { undo: DataRow };

export function One({ t, id }: { t: AddOnTranslate; id: string }): ReactNode {
  const locale = useLocaleTag();
  const role = useRole();
  const { currency } = useAccess();
  const toasts = useAppToasts();
  const navigate = useNavigate();
  const [said, say] = useSaid();
  const [open, setOpen] = useState<Open>(null);
  const [lifting, setLifting] = useState(false);
  const [page, setPage] = useState(1);
  const key = rowOf(id);
  const mine = { column: 'member_id', op: 'eq' as const, value: key };
  const member = useRecord('points_members', key);
  const entries = useRecords('points_entries', { filter: [mine], sort: [{ column: 'id', direction: 'desc' }], page, pageSize: SIZE });
  const lots = useRecords('points_lots', { filter: [mine, { column: 'state', op: 'eq', value: 'open' }, { column: 'points_left', op: 'gt', value: 0 }], sort: [{ column: 'ends_on', direction: 'asc' }], pageSize: 199, columns: ['id', 'ends_on', 'points_left', 'month'] });
  const vouchers = useRecords('vouchers', { filter: [{ column: 'points_member_id', op: 'eq', value: key }], sort: [{ column: 'id', direction: 'desc' }], pageSize: 50, ...(role.readsCode ? {} : { columns: ['id', 'public_name', 'status', 'expires_on', 'points_spent', 'uses_left', 'issued_at'] }) });
  const levels = useRecords('points_levels', { filter: [{ column: 'from_points', op: 'notEmpty' }], sort: [{ column: 'from_points', direction: 'asc' }], pageSize: 100 });
  // Points of the pages before this one: what the balance was when the first row of this page was written.
  const newest = entries.rows[0];
  const { figures } = useFigures({ entries: { table: 'points_entries', where: [mine] }, later: { table: 'points_entries', sum: 'points', where: [mine, { column: 'id', op: 'gt', value: newest?.['id'] ?? 0 }] } }, newest !== undefined);
  const row = member.row;
  const back = MEMBERS;

  const into = text(row?.['merged_into']);
  if (row !== null && into !== '' && into !== text(row['id'])) {
    return (
      <PageFrame t={t} title={t('members.title', 'Members')} backTo={back} loading={member.loading} error={member.error} onRetry={member.refetch} testId="offers-member">
        <EmptyState title={t('members.joined', 'Joined into another member')} body={t('members.joinedBody', 'Points, rewards and orders are with the member who stays.')} actions={<Button variant="secondary" onClick={() => void navigate({ to: `${back}/${into}` })}>{t('members.joinedOpen', 'Open that member')}</Button>} />
      </PageFrame>
    );
  }
  if (row === null || row['state'] === 'left' || row['forgotten'] === true || row['forgotten'] === 1) {
    return (
      <PageFrame t={t} title={t('members.title', 'Members')} backTo={back} loading={member.loading} error={member.error} onRetry={member.refetch} testId="offers-member">
        <EmptyState title={t('members.gone', 'Nobody is here any more')} body={row !== null && text(row['kept_until']) !== '' ? t('members.goneKept', 'This member left. Mobile and email are kept until {day}, because of points a refund took back or may still take back. Then they are deleted.', { day: dayOf(row['kept_until'], locale) }) : t('members.goneBody', 'This member left, or asked to be forgotten. Name, mobile and email are deleted.')} actions={<Button variant="secondary" onClick={() => void navigate({ to: back })}>{t('members.all', 'All members')}</Button>} />
      </PageFrame>
    );
  }
  const name = nameOf(t, row);
  const balance = Number(row['balance'] ?? 0);
  const ever = Number(row['ever'] ?? 0);
  const at = levels.rows.findIndex((level) => text(level['id']) === text(row['level_id']));
  const level = at === -1 ? undefined : levels.rows[at];
  const next = levels.rows.find((one) => Number(one['from_points']) > Math.max(0, ever));
  const joined = momentOf(row['joined_at'], locale);
  const unused = vouchers.rows.filter((voucher) => voucher['status'] === 'issued' && !(text(voucher['expires_on']) !== '' && text(voucher['expires_on']).slice(0, 10) < today()));

  const done = (words: string): void => {
    setOpen(null);
    setPage(1);
    for (const read of [member, entries, lots, vouchers]) read.refetch();
    toasts.push({ variant: 'success', title: words });
    say(words);
  };
  // Too many wrong digits at the till, and Adminium takes no more for this member: whoever reads their details lets them try again.
  const lift = async (): Promise<void> => {
    if (lifting) return;
    setLifting(true);
    try {
      const { lifted } = await api.post<{ lifted: boolean }>('/api/v1/ledgers/offers/points/proofs/lift', { connectionId: await connectionOf(), action: 'points-swap', person: { member: Number(row['id']) } });
      const words = lifted ? t('members.again.done', 'They can try again now') : t('members.again.none', 'There were no wrong tries');
      toasts.push({ variant: lifted ? 'success' : 'info', title: words });
      say(words);
    } catch (caught) {
      const words = saidOf(t, asDataError(caught));
      toasts.push({ variant: 'error', title: words });
      say(words);
    }
    setLifting(false);
  };
  // Each row's "then" is what was left once it was written: counted back from the balance of now.
  let running = page === 1 ? balance : figures === null || figures.later === null ? null : balance - figures.later;
  const then = entries.rows.map((entry) => {
    const left = running;
    if (running !== null) running -= Number(entry['points'] ?? 0);
    return left;
  });
  const columns: TableColumn[] = [
    { key: 'at', label: t('members.one.day', 'Day'), render: (entry) => { const when = momentOf(entry['at'], locale); return when === null ? null : <Stack gap="none"><span className="text-body-sm">{when.day}</span><Muted>{when.time}</Muted></Stack>; } },
    { key: 'kind', label: t('members.one.what', 'What'), render: (entry) => <Stack gap="none"><Strong>{happened(t, entry['kind'])}</Strong><Muted>{whereOf(entry)}</Muted></Stack> },
    { key: 'base', label: t('members.one.paid', 'Paid'), align: 'end', render: (entry) => <Muted>{entry['base'] === null || entry['base'] === undefined ? '' : cash(entry['base'] as string, locale, currency)}</Muted> },
    { key: 'points', label: t('members.col.points', 'Points'), align: 'end', render: (entry) => { const points = Number(entry['points'] ?? 0); return <span style={{ color: points > 0 ? 'var(--pos)' : points < 0 ? 'var(--danger)' : 'inherit' }}>{change(points, locale)}</span>; } },
    { key: 'then', label: t('members.one.then', 'Then'), align: 'end', render: (entry) => { const left = then[entries.rows.indexOf(entry)]; return left === null || left === undefined ? '' : count(left, locale); } },
  ];
  const by = text(row['joined_by']);
  const where = appNamed(row['joined_in']);
  const day = joined?.long ?? '';
  const pages = figures?.entries === null || figures === null ? page + (entries.hasMore ? 1 : 0) : Math.max(1, Math.ceil(figures.entries / SIZE));
  const Pencil = lucideByName('pencil');

  return (
    <PageFrame
      t={t}
      title={name}
      subtitle={t('members.one.since', 'Member since {day}', { day })}
      backTo={back}
      status={said}
      testId="offers-member"
      actions={role.adjustPoints ? <Button variant="primary" {...(Pencil === undefined ? {} : { iconLeft: <Pencil className="size-4" /> })} onClick={() => setOpen('adjust')}><Roomy>{t('members.adjust', 'Give or take points')}</Roomy></Button> : undefined}
    >
      <Grid
        columns={1}
        aside={
          <Stack gap="md">
            <Card title={t('members.ends.title', 'When they end')}>
              {balance <= 0 || lots.rows.length === 0 ? <Muted>{t('members.ends.none', 'Nothing to end.')}</Muted> : <KeyValueList items={lots.rows.map((lot) => ({ label: text(lot['ends_on']) === '' ? t('members.ends.never', 'Never') : dayOf(lot['ends_on'], locale), value: <Strong>{count(lot['points_left'], locale)}</Strong> }))} />}
            </Card>
            <Card title={t('members.rewards.title', 'Rewards')}>
              {vouchers.rows.length === 0 ? (
                <Muted>{t('members.rewards.none', 'No reward yet.')}</Muted>
              ) : (
                <Stack gap="md">
                  {vouchers.rows.map((voucher) => {
                    const waits = unused.includes(voucher);
                    return (
                      <Stack key={text(voucher['id'])} direction="row" gap="sm" justify="between" align="center">
                        <Stack gap="none">
                          <Strong>{text(voucher['public_name'])}</Strong>
                          {role.readsCode && text(voucher['code']) !== '' ? <span className="text-body-sm" dir="ltr">{text(voucher['code'])}</span> : null}
                          {waits && text(voucher['expires_on']) !== '' ? <Muted>{t('members.rewards.until', 'good until {day}', { day: dayOf(voucher['expires_on'], locale) })}</Muted> : null}
                        </Stack>
                        {waits && role.serveMembers ? (
                          <Button variant="secondary" size="sm" aria-label={t('members.undo.label', 'Undo {reward}', { reward: text(voucher['public_name']) })} onClick={() => setOpen({ undo: voucher })}>{t('members.undo', 'Undo')}</Button>
                        ) : (
                          <StatusPill status={text(voucher['status'])} tone={waits ? 'info' : 'neutral'}>{voucher['status'] === 'used' ? t('members.rewards.used', 'Used') : voucher['status'] === 'voided' ? t('members.rewards.undone', 'Undone') : waits ? t('members.mark.reward', 'Reward not used yet') : t('members.rewards.over', 'Expired')}</StatusPill>
                        )}
                      </Stack>
                    );
                  })}
                </Stack>
              )}
              {role.adjustPoints && role.readsMemberAddress ? (
                <Stack gap="xs" align="start">
                  <Muted>{t('members.again.hint', 'After ten wrong numbers or emails in a day, no more are taken for this member.')}</Muted>
                  <Button variant="link" size="sm" loading={lifting} onClick={() => void lift()}>{t('members.again', 'Let them try again')}</Button>
                </Stack>
              ) : null}
            </Card>
            <Card title={t('members.yes.title', 'The yes')}>
              <Stack gap="md" align="start">
                <span className="text-body-sm">
                  {by === 'customer' ? t('members.yes.self', 'Joined by themselves on {day} in {app}.', { day, app: where }) : t('members.yes.staff', 'Said yes to {who} on {day} in {app}.', { who: by, day, app: where })} <Muted>{t('members.yes.terms', 'Terms of {month}.', { month: dayOf(text(row['terms_version']), locale, 'month') || text(row['terms_version']) })}</Muted>
                </span>
                {role.serveMembers ? <Button variant="secondary" onClick={() => setOpen('leave')}>{t('members.leave', 'Let them leave')}</Button> : null}
                {role.adjustPoints ? <Button variant="link" size="sm" onClick={() => setOpen('join')}>{t('members.join', 'Join two members')}</Button> : null}
              </Stack>
            </Card>
          </Stack>
        }
      >
        <Stack gap="md">
          <Card>
            <Stack gap="md">
              <Stack direction="row" gap="md" justify="between" align="start">
                <Yielding>
                  <Stack direction="row" gap="md" align="center">
                    <Face name={name} seed={Number(row['id'] ?? 0)} size={42} />
                    <Stack gap="xs">
                      <Stack direction="row" gap="sm" align="center" wrap>
                        <span style={{ fontSize: 17, fontWeight: 700 }}>{name}</span>
                        {level === undefined ? null : <Tag tone={levelTone(at)}>{text(level['name'])}</Tag>}
                      </Stack>
                      <span className="text-body-sm text-fg-muted" style={{ overflowWrap: 'anywhere' }}><bdi>{[numberOf(row), text(row['email']), text(row['mobile'])].filter((part) => part !== '').join(' · ')}</bdi></span>
                    </Stack>
                  </Stack>
                </Yielding>
                <Stack gap="none" align="end">
                  <span style={{ fontSize: 26, lineHeight: 1.1, fontWeight: 800, ...(balance < 0 ? { color: 'var(--danger)' } : {}) }}>{count(balance, locale)}</span>
                  <Muted>{t('members.one.points', 'points')}</Muted>
                </Stack>
              </Stack>
              <Stack gap="xs">
                <Stack direction="row" gap="md" justify="between" wrap>
                  <span className="text-body-sm">{next === undefined ? (level === undefined ? '' : t('members.one.top', 'The highest level')) : t('members.one.more', '{n} more to {level}', { n: count(Number(next['from_points']) - Math.max(0, ever), locale), level: text(next['name']) })}</span>
                  <Muted>{t('members.one.ever', '{n} ever earned', { n: count(ever, locale) })}</Muted>
                </Stack>
                {next === undefined ? null : <ProgressBar value={Math.max(0, ever)} max={Number(next['from_points'])} label={t('members.one.way', 'On the way to {level}', { level: text(next['name']) })} />}
              </Stack>
            </Stack>
          </Card>
          {balance < 0 ? <Alert tone="warn" title={t('members.below.title', '{n} points are open from a refund.', { n: count(-balance, locale) })} body={t('members.below.body', 'The guest sees 0. The next order fills it first. Nobody is ever asked to pay this with money.')} /> : null}
          <Card title={t('members.one.every', 'Every point')} description={t('members.one.everyHint', 'What was bought is not kept here, only the order’s number.')} padded={false}>
            <DataTable columns={columns} rows={entries.rows} loading={entries.loading && entries.rows.length === 0} empty={t('members.nothing', 'Nothing yet')} cardsBelow={560} />
          </Card>
          {pages > 1 ? <Pagination page={page} pageCount={pages} onPageChange={setPage} label={t('members.one.pages', 'Pages of points')} previousLabel={t('members.prev', 'Previous')} nextLabel={t('members.next', 'Next')} pageLabel={(n) => t('members.page', 'Page {n}', { n })} /> : null}
        </Stack>
      </Grid>
      {open === 'adjust' ? <Adjust t={t} member={row} onClose={() => setOpen(null)} onSaved={done} /> : null}
      {open === 'leave' ? <Leave t={t} member={row} vouchers={unused} onClose={() => setOpen(null)} onSaved={() => { toasts.push({ variant: 'success', title: t('members.leave.done', 'They have left') }); void navigate({ to: back }); }} /> : null}
      {open === 'join' ? <Join t={t} member={row} onClose={() => setOpen(null)} onSaved={() => done(t('members.join.done', 'The two are one member now'))} /> : null}
      {open !== null && typeof open === 'object' ? <Undo t={t} member={row} voucher={open.undo} onClose={() => setOpen(null)} onSaved={done} /> : null}
    </PageFrame>
  );
}
