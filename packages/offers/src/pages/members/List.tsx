/**
 * THE MEMBERS, last visit first: who they are, their level, their points, and
 * the four things a manager looks for. The server searches, filters and pages.
 */
import { useDeferredValue, useState, type ReactNode } from 'react';

import { Alert, Button, Card, DataTable, EmptyState, Pagination, SearchInput, Stack, Tag, ToggleChip, lucideByName, useLocaleTag, useNavigate, useRecords, type AddOnTranslate, type DataFilter, type DataRow, type TableColumn } from '../shared/host.ts';
import { appNamed } from '../shared/apps.ts';
import { count, dayOf, momentOf, today } from '../shared/cash.ts';
import { useFigures } from '../shared/figures.ts';
import { PageFrame } from '../shared/PageFrame.tsx';
import { MEMBERS } from '../shared/paths.ts';
import { Muted, Strong } from '../shared/Rich.tsx';
import { useRole } from '../shared/role.ts';
import { levelTone } from '../points/Levels.tsx';
import { Enroll } from './Dialogs.tsx';
import { FIRST, Face, mobileOf, nameOf, numberOf, text } from './words.tsx';

const SIZE = 10;
/** The days a round of many orders is shown for. */
const MANY_DAYS = 30;
type Only = 'all' | 'many' | 'below' | 'mobile' | 'reward';

const daysAgo = (days: number): string => new Date(Date.parse(`${today()}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);

/** What was typed, as the one column it can only be: an address, a member's number, a mobile, else a name. */
export function searched(typed: string, addresses: boolean): DataFilter[] {
  const plain = typed.trim();
  if (plain === '') return [];
  if (plain.includes('@')) return addresses ? [{ column: 'email', op: 'contains', value: plain.toLowerCase() }] : [];
  if (/^\d{5}$/.test(plain) && Number(plain) > FIRST) return [{ column: 'id', op: 'eq', value: Number(plain) - FIRST }];
  if (/^\+?[\d\s()/.-]{3,}$/.test(plain)) return addresses ? [{ column: 'mobile', op: 'contains', value: mobileOf(plain) }] : [{ column: 'id', op: 'eq', value: Math.max(0, Number(plain.replace(/\D/g, '').slice(0, 9)) - FIRST) }];
  return [{ column: 'name', op: 'contains', value: plain }];
}

export function List({ t }: { t: AddOnTranslate }): ReactNode {
  const locale = useLocaleTag();
  const role = useRole();
  const navigate = useNavigate();
  const [typed, setTyped] = useState('');
  const [only, setOnly] = useState<Only>('all');
  const [page, setPage] = useState(1);
  const [enrolling, setEnrolling] = useState(false);
  const looked = useDeferredValue(typed);
  const addresses = role.readsMemberAddress;
  const since = daysAgo(MANY_DAYS);
  // Whoever has a reward they have not used yet: told by the vouchers, which name their member.
  const unused = useRecords('vouchers', { filter: [{ column: 'points_member_id', op: 'notEmpty' }, { column: 'status', op: 'eq', value: 'issued' }], sort: [{ column: 'id', direction: 'desc' }], pageSize: 199, columns: ['id', 'points_member_id'] });
  const holders = [...new Set(unused.rows.map((row) => row['points_member_id'] ?? null))];
  const { figures, refetch } = useFigures({
    members: { table: 'points_members', where: [{ column: 'state', op: 'eq', value: 'active' }] },
    out: { table: 'points_members', sum: 'balance', where: [{ column: 'balance', op: 'gt', value: 0 }] },
    many: { table: 'points_members', where: [{ column: 'state', op: 'eq', value: 'active' }, { column: 'many_on', op: 'gte', value: since }] },
    below: { table: 'points_members', where: [{ column: 'state', op: 'eq', value: 'active' }, { column: 'balance', op: 'lt', value: 0 }] },
    mobile: { table: 'points_members', where: [{ column: 'state', op: 'eq', value: 'active' }, { column: 'email', op: 'is_null' }] },
  });
  const extra: DataFilter[] = only === 'many' ? [{ column: 'many_on', op: 'gte', value: since }] : only === 'below' ? [{ column: 'balance', op: 'lt', value: 0 }] : only === 'mobile' ? [{ column: 'email', op: 'empty' }] : only === 'reward' ? [{ column: 'id', op: 'in', value: holders }] : [];
  const members = useRecords('points_members', { filter: [{ column: 'state', op: 'eq', value: 'active' }, ...extra, ...searched(looked, addresses)], sort: [{ column: 'last_at', direction: 'desc' }, { column: 'id', direction: 'desc' }], page, pageSize: SIZE, enabled: role.ready && !(only === 'reward' && holders.length === 0) });
  const levels = useRecords('points_levels', { sort: [{ column: 'from_points', direction: 'asc' }], pageSize: 100, columns: ['id', 'name', 'from_points'] });
  const standing = levels.rows.filter((level) => text(level['from_points']) !== '');
  const total = figures?.members ?? null;
  const all = only === 'all' && looked.trim() === '';
  const pick = (next: Only): void => {
    setOnly(next);
    setPage(1);
  };

  const mark = (row: DataRow): ReactNode => {
    const joined = momentOf(row['joined_at'], locale);
    if (Number(row['balance'] ?? 0) < 0) return <Tag tone="danger">{t('members.mark.below', 'Below zero after a refund')}</Tag>;
    if (text(row['many_on']).slice(0, 10) >= since) return <Tag tone="warn">{t('members.mark.many', '{n} orders on {day}', { n: count(row['many_orders'], locale), day: dayOf(text(row['many_on']), locale, 'short') })}</Tag>;
    if (holders.some((id) => text(id) === text(row['id']))) return <Tag tone="info">{t('members.mark.reward', 'Reward not used yet')}</Tag>;
    if (addresses && text(row['email']) === '') return <Tag>{t('members.mark.mobile', 'Mobile only')}</Tag>;
    if (joined !== null && joined.date.toDateString() === new Date().toDateString()) return <Tag tone="pos">{t('members.mark.new', 'New today')}</Tag>;
    return null;
  };
  const columns: TableColumn[] = [
    {
      key: 'name',
      label: t('members.col.member', 'Member'),
      render: (row) => (
        <Stack direction="row" gap="sm" align="center">
          <Face name={nameOf(t, row)} seed={Number(row['id'] ?? 0)} />
          <Stack gap="none">
            <Strong>{nameOf(t, row)}</Strong>
            <span className="text-body-sm text-fg-muted" dir="ltr">{numberOf(row)}</span>
          </Stack>
        </Stack>
      ),
    },
    ...(addresses ? [{ key: 'email', label: t('members.col.known', 'Known by'), render: (row: DataRow) => <span dir="ltr">{text(row['email']) || text(row['mobile'])}</span> }] : []),
    { key: 'level_id', label: t('members.col.level', 'Level'), render: (row) => { const level = levels.rows.find((one) => text(one['id']) === text(row['level_id'])); return level === undefined ? null : <Tag tone={levelTone(standing.indexOf(level))}>{text(level['name'])}</Tag>; } },
    { key: 'balance', label: t('members.col.points', 'Points'), align: 'end', render: (row) => <Strong>{Number(row['balance'] ?? 0) < 0 ? <span style={{ color: 'var(--danger)' }}>{count(row['balance'], locale)}</span> : count(row['balance'], locale)}</Strong> },
    { key: 'last_at', label: t('members.col.last', 'Last'), render: (row) => { const last = momentOf(row['last_at'], locale); return last === null ? <Muted>{t('members.nothing', 'Nothing yet')}</Muted> : <Stack gap="none"><span className="text-body-sm">{last.day}</span><Muted>{appNamed(row['last_app'])}</Muted></Stack>; } },
    { key: 'mark', label: t('members.col.note', 'Note'), render: mark },
  ];
  const UserPlus = lucideByName('user-plus');
  const enroll = role.serveMembers ? <Button variant="secondary" {...(UserPlus === undefined ? {} : { iconLeft: <UserPlus className="size-4" /> })} onClick={() => setEnrolling(true)}>{t('members.enroll', 'Enroll a guest')}</Button> : undefined;
  const chips: { only: Only; label: string; n: number | null }[] = [
    { only: 'all', label: t('members.only.all', 'All'), n: total },
    { only: 'many', label: t('members.only.many', 'Many orders in a day'), n: figures?.many ?? null },
    { only: 'below', label: t('members.only.below', 'Below zero'), n: figures?.below ?? null },
    ...(addresses ? [{ only: 'mobile' as const, label: t('members.mark.mobile', 'Mobile only'), n: figures?.mobile ?? null }] : []),
    { only: 'reward', label: t('members.mark.reward', 'Reward not used yet'), n: holders.length },
  ];
  const rows = only === 'reward' && holders.length === 0 ? [] : members.rows;
  // The number of pages is known for the whole list and for a choice counted above; a search says only whether there is more.
  const of = looked.trim() === '' ? (chips.find((chip) => chip.only === only)?.n ?? null) : null;
  const pages = of === null ? page + (members.hasMore ? 1 : 0) : Math.max(1, Math.ceil(of / SIZE));
  const first = (page - 1) * SIZE + 1;

  return (
    <PageFrame t={t} title={t('members.title', 'Members')} {...(total === null ? {} : { subtitle: t('members.sub', '{n, plural, one {# member} other {# members}}, {points} points out there', { n: total, points: count(figures?.out, locale) }) })} loading={!role.ready} error={members.error} onRetry={members.refetch} actions={enroll} testId="offers-members">
      {all && !members.loading && rows.length === 0 && page === 1 ? (
        <EmptyState title={t('members.none', 'No members yet')} body={t('members.noneBody', 'Guests join at the till or on their account page. Nobody is a member without saying yes.')} {...(enroll === undefined ? {} : { actions: enroll })} />
      ) : (
        <Stack gap="md">
          <Stack direction="row" gap="sm" align="center" wrap>
            <div style={{ flex: '1 1 260px', maxWidth: 340 }}>
              <SearchInput value={typed} aria-label={t('members.search', 'Find a member')} placeholder={addresses ? t('members.searchHint', 'Name, number, mobile or email') : t('members.searchHintDesk', 'Name or number')} onChange={(event) => (setTyped(event.target.value), setPage(1))} />
            </div>
            {chips.map((chip) => (
              <ToggleChip key={chip.only} pressed={only === chip.only} onPressedChange={() => pick(chip.only)}>
                {chip.n === null ? chip.label : `${chip.label} ${count(chip.n, locale)}`}
              </ToggleChip>
            ))}
          </Stack>
          {only === 'many' ? <Alert tone="info" title={t('members.many.title', 'More than five orders for one member on one day, in the last 30 days.')} body={t('members.many.body', 'Often a colleague’s coffee round. Sometimes points for a friend. The orders say who was at the till.')} /> : null}
          {rows.length === 0 && !members.loading ? (
            <EmptyState compact preset="no-matches" title={looked.trim() === '' ? t('members.nobody', 'Nobody here') : t('members.notFound', 'Nobody with “{typed}”', { typed: looked.trim() })} body={looked.trim() === '' ? t('members.nobodyBody', 'No member is in this list right now.') : t('members.notFoundBody', 'Not a member. Whoever left cannot be found.')} />
          ) : (
            <>
              <Card padded={false}>
                <DataTable columns={columns} rows={rows} loading={members.loading && rows.length === 0} onRowClick={(row) => void navigate({ to: `${MEMBERS}/${encodeURIComponent(text(row['id']))}` })} cardsBelow={760} />
              </Card>
              <Stack direction="row" gap="md" justify="between" align="center" wrap>
                <Muted>{of === null ? t('members.shown', '{from} to {to}, last visit first', { from: count(first, locale), to: count(first + rows.length - 1, locale) }) : t('members.shownOf', '{from} to {to} of {n}, last visit first', { from: count(first, locale), to: count(first + rows.length - 1, locale), n: count(of, locale) })}</Muted>
                {pages > 1 ? <Pagination page={page} pageCount={pages} onPageChange={setPage} label={t('members.pages', 'Pages of members')} previousLabel={t('members.prev', 'Previous')} nextLabel={t('members.next', 'Next')} pageLabel={(n) => t('members.page', 'Page {n}', { n })} /> : null}
              </Stack>
            </>
          )}
        </Stack>
      )}
      {enrolling ? <Enroll t={t} onClose={() => setEnrolling(false)} onSaved={(id) => (setEnrolling(false), refetch(), id === null ? members.refetch() : void navigate({ to: `${MEMBERS}/${encodeURIComponent(id)}` }))} /> : null}
    </PageFrame>
  );
}
