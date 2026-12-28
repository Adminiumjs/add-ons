/** WHAT STAFF DO FOR A MEMBER: take a guest in, give or take points, undo a reward, let them leave, join two. */
import { useState, type ReactNode } from 'react';

import { AffixInput, Alert, Checkbox, Field, Input, RadioCard, RadioGroup, SegmentedControl, Stack, Textarea, asDataError, useLocaleTag, useRead, useRecords, useWrite, type AddOnTranslate, type DataRow } from '../shared/host.ts';
import { count, dayOf, today } from '../shared/cash.ts';
import { MEMBERS_NOW } from '../shared/paths.ts';
import { HERE, Muted, Rich, Strong } from '../shared/Rich.tsx';
import { useRole } from '../shared/role.ts';
import { endOf } from '../points/back.ts';
import { searched } from './List.tsx';
import { Ask, isMobile, mobileOf, nameOf, numberOf, saidOf, text } from './words.tsx';

/** One save of a dialog: busy while it runs, its refusal in words. */
function useDoing(t: AddOnTranslate): { saving: boolean; failed: string | null; run: (work: () => Promise<void>) => Promise<void>; refuse: (words: string | null) => void } {
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const run = async (work: () => Promise<void>): Promise<void> => {
    if (saving) return;
    setSaving(true);
    setFailed(null);
    try {
      await work();
    } catch (caught) {
      setFailed(saidOf(t, asDataError(caught)));
    }
    setSaving(false);
  };
  return { saving, failed, run, refuse: setFailed };
}
interface Common {
  t: AddOnTranslate;
  onClose: () => void;
}

export function Enroll({ t, onClose, onSaved }: Common & { onSaved: (id: string | null) => void }): ReactNode {
  const locale = useLocaleTag();
  const role = useRole();
  const read = useRead();
  const actions = useWrite('points_actions');
  const doing = useDoing(t);
  const settings = useRecords('settings', { pageSize: 1, columns: ['id', 'points_state', 'points_terms'] });
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [yes, setYes] = useState(false);
  const row = settings.rows[0];
  const off = row !== undefined && row['points_state'] !== 'on';
  const terms = text(row?.['points_terms']);
  const save = (): Promise<void> => {
    const [address, number] = [email.trim().toLowerCase(), mobileOf(mobile)];
    if (address === '' && number === '') return Promise.resolve(doing.refuse(t('members.no.who', 'Give an email or a mobile number.')));
    if (number !== '' && !isMobile(number)) return Promise.resolve(doing.refuse(t('members.no.mobile', 'Check the mobile number: digits only, with a plus in front of a country code.')));
    return doing.run(async () => {
      await actions.create({ kind: 'join', name: name.replace(/\d/g, '').trim() || null, mobile: number || null, email: address || null, language: locale, app: 'offers' });
      // The one just taken in is opened, for whoever may look an address up.
      const found = role.readsMemberAddress ? await read.list('points_members', { filter: [address === '' ? { column: 'mobile', op: 'eq', value: number } : { column: 'email', op: 'eq', value: address }], pageSize: 1, columns: ['id'] }) : { rows: [] };
      onSaved(found.rows[0] === undefined ? null : text(found.rows[0]['id']));
    });
  };
  return (
    <Ask t={t} title={t('members.enroll', 'Enroll a guest')} yes={t('members.enroll.yes', 'They said yes')} disabled={!yes || off} saving={doing.saving} failed={doing.failed} onClose={onClose} onYes={() => void save()}>
      {off ? <Alert tone="warn" title={t('members.no.off', 'The program is not on. Switch points on first.')} /> : null}
      <Input label={t('members.enroll.name', 'Name')} value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />
      <Input label={t('members.enroll.mobile', 'Mobile')} value={mobile} maxLength={24} dir="ltr" onChange={(event) => setMobile(event.target.value)} />
      <Input label={t('members.enroll.email', 'Email')} hint={t('members.enroll.emailHint', 'One of the two is enough. A member price and the mails need the email.')} value={email} maxLength={254} dir="ltr" onChange={(event) => setEmail(event.target.value)} />
      {terms === '' ? null : <span className="text-body-sm text-fg-muted" style={{ whiteSpace: 'pre-line', maxHeight: 140, overflowY: 'auto' }}>{terms}</span>}
      <Stack direction="row" gap="sm" align="center">
        <Checkbox id="members-said-yes" checked={yes} onCheckedChange={setYes} />
        <label htmlFor="members-said-yes" className="text-body-sm">{t('members.enroll.said', 'The guest knows the terms and said yes.')}</label>
      </Stack>
    </Ask>
  );
}

export function Adjust({ t, member, onClose, onSaved }: Common & { member: DataRow; onSaved: (words: string) => void }): ReactNode {
  const locale = useLocaleTag();
  const write = useWrite('points_adjustments');
  const doing = useDoing(t);
  const settings = useRecords('settings', { pageSize: 1, columns: ['id', 'points_months', 'points_months_before', 'points_months_since'] });
  const [give, setGive] = useState(true);
  const [points, setPoints] = useState('');
  const [reason, setReason] = useState('');
  const [wrong, setWrong] = useState<{ points?: string; reason?: string }>({});
  const now = Number(member['balance'] ?? 0);
  const n = /^\d{1,7}$/.test(points) ? Number(points) : 0;
  const after = now + (give ? n : -n);
  const set = settings.rows[0];
  const months = set === undefined ? 0 : text(set['points_months_since']).slice(0, 10) > today() ? Number(set['points_months_before'] ?? 36) : Number(set['points_months'] ?? 36);
  const ends = endOf(today(), months);
  const save = (): void => {
    const bad = { ...(n > 0 && n <= 1_000_000 ? {} : { points: t('members.adjust.wrongPoints', 'Enter a whole number above zero.') }), ...(!give && n > 0 && after < 0 ? { points: t('members.no.points', 'The member does not have that many points.') } : {}), ...(reason.trim() === '' ? { reason: t('members.adjust.wrongReason', 'Say why.') } : {}) };
    setWrong(bad);
    if (Object.keys(bad).length > 0) return;
    void doing.run(async () => {
      await write.create({ member_id: member['id'] ?? null, points: give ? n : -n, reason: reason.trim() });
      onSaved(give ? t('members.adjust.gave', '{n} points given', { n: count(n, locale) }) : t('members.adjust.took', '{n} points taken', { n: count(n, locale) }));
    });
  };
  const yes = give ? (n > 0 ? t('members.adjust.giveN', 'Give {n} points', { n: count(n, locale) }) : t('members.adjust.give', 'Give')) : n > 0 ? t('members.adjust.takeN', 'Take {n} points', { n: count(n, locale) }) : t('members.adjust.take', 'Take');
  return (
    <Ask t={t} title={t('members.adjust', 'Give or take points')} yes={yes} saving={doing.saving} failed={doing.failed} onClose={onClose} onYes={save}>
      <span className="text-body-sm"><Rich text={t('members.adjust.has', '{name} has {n} points', { name: HERE[0], n: HERE[1] })} parts={[<Strong key="name">{nameOf(t, member)}</Strong>, <Strong key="n">{count(now, locale)}</Strong>]} /></span>
      <SegmentedControl value={give ? 'give' : 'take'} onValueChange={(value) => setGive(value === 'give')} aria-label={t('members.adjust', 'Give or take points')} options={[{ value: 'give', label: t('members.adjust.give', 'Give') }, { value: 'take', label: t('members.adjust.take', 'Take') }]} />
      <Field label={t('members.col.points', 'Points')} required {...(wrong.points === undefined ? {} : { error: wrong.points })}>
        <AffixInput value={points} inputMode="numeric" dir="ltr" error={wrong.points !== undefined} onChange={(event) => setPoints(event.target.value.trim())} />
      </Field>
      <Field label={t('members.adjust.reason', 'Reason')} required hint={t('members.adjust.reasonHint', 'The guest reads it beside these points. Managers see your name with it.')} {...(wrong.reason === undefined ? {} : { error: wrong.reason })}>
        <Textarea value={reason} maxLength={200} rows={2} error={wrong.reason !== undefined} onChange={(event) => setReason(event.target.value)} />
      </Field>
      {n > 0 && (give || after >= 0) ? <Muted>{give && ends !== null ? t('members.adjust.thenEnds', 'Then {n} points. The new ones end on {day}.', { n: count(after, locale), day: dayOf(ends, locale) }) : t('members.adjust.then', 'Then {n} points.', { n: count(after, locale) })}</Muted> : null}
    </Ask>
  );
}

export function Undo({ t, member, voucher, onClose, onSaved }: Common & { member: DataRow; voucher: DataRow; onSaved: (words: string) => void }): ReactNode {
  const locale = useLocaleTag();
  const write = useWrite('points_actions');
  const doing = useDoing(t);
  const n = count(voucher['points_spent'], locale);
  return (
    <Ask t={t} title={t('members.undo.title', 'Undo this reward?')} yes={t('members.undo', 'Undo')} saving={doing.saving} failed={doing.failed} onClose={onClose} onYes={() => void doing.run(async () => {
      await write.create({ kind: 'undo', member_id: member['id'] ?? null, voucher_id: voucher['id'] ?? null, app: 'offers' });
      onSaved(t('members.undo.done', '{n} points are back', { n }));
    })}>
      <span className="text-body-sm"><Rich text={t('members.undo.body', 'The voucher for {reward} stops working, and {n} points go back.', { reward: HERE[0], n })} parts={[<Strong key="reward">{text(voucher['public_name'])}</Strong>]} /></span>
    </Ask>
  );
}

export function Leave({ t, member, vouchers, onClose, onSaved }: Common & { member: DataRow; vouchers: readonly DataRow[]; onSaved: () => void }): ReactNode {
  const locale = useLocaleTag();
  const write = useWrite('points_actions');
  const doing = useDoing(t);
  const now = Number(member['balance'] ?? 0);
  // The newest rewards are undone until nothing is owed; all of them where that is not enough.
  const undone = new Set<DataRow>();
  let left = now;
  for (const voucher of [...vouchers].sort((a, b) => Number(b['id']) - Number(a['id']))) {
    if (left >= 0) break;
    undone.add(voucher);
    left += Number(voucher['points_spent'] ?? 0);
  }
  const named = (list: readonly DataRow[]): string => list.map((voucher) => (text(voucher['expires_on']) === '' ? text(voucher['public_name']) : t('members.leave.until', '{reward}, good until {day}', { reward: text(voucher['public_name']), day: dayOf(voucher['expires_on'], locale, 'short') }))).join('; ');
  const [stop, kept] = [vouchers.filter((voucher) => undone.has(voucher)), vouchers.filter((voucher) => !undone.has(voucher))];
  return (
    <Ask t={t} danger title={t('members.leave.title', 'Let {name} leave?', { name: nameOf(t, member) })} yes={t('members.leave', 'Let them leave')} saving={doing.saving} failed={doing.failed} onClose={onClose} onYes={() => void doing.run(async () => {
      await write.create({ kind: 'leave', member_id: member['id'] ?? null, app: 'offers' });
      onSaved();
    })}>
      <Stack gap="sm">
        {now > 0 ? <span className="text-body-sm">{t('members.leave.lost', '{n} points are lost, today.', { n: count(now, locale) })}</span> : null}
        {stop.length === 0 ? null : <span className="text-body-sm">{t('members.leave.voided', 'Points are open from a refund, so rewards not used yet stop working: {list}.', { list: named(stop) })}</span>}
        {kept.length === 0 ? null : <span className="text-body-sm">{t('members.leave.kept', 'Vouchers from points stay: {list}.', { list: named(kept) })}</span>}
        <span className="text-body-sm">{left < 0 ? t('members.leave.owes', 'The name goes from the program. Mobile and email stay for one year with the open points: joining again starts with them. Orders stay as they are.') : t('members.leave.gone', 'Name, mobile and email go from the program. After a swap in the last 60 days, mobile and email stay until 60 days after it, because an order may still be refunded. Orders stay as they are.')}</span>
        <Muted>{left < 0 ? t('members.leave.asked', 'Only when the guest asks for it.') : t('members.leave.only', 'Only when the guest asks for it. Joining again starts at 0.')}</Muted>
      </Stack>
    </Ask>
  );
}

export function Join({ t, member, onClose, onSaved }: Common & { member: DataRow; onSaved: () => void }): ReactNode {
  const locale = useLocaleTag();
  const read = useRead();
  const write = useWrite('points_actions');
  const doing = useDoing(t);
  const [typed, setTyped] = useState('');
  const [other, setOther] = useState<DataRow | null>(null);
  const [found, setFound] = useState<readonly DataRow[] | null>(null);
  const find = (value: string): void => {
    setTyped(value);
    const filter = searched(value, true);
    if (filter.length === 0) return setFound(null);
    void read.list('points_members', { filter: [...MEMBERS_NOW, ...filter], pageSize: 8 }).then(
      ({ rows }) => setFound(rows.filter((row) => text(row['id']) !== text(member['id']))),
      () => setFound([]),
    );
  };
  // Others were joined into that one before, and stand under it: it is the one that has to stay.
  const stands = other !== null && text(other['merged_into']) !== '' && text(other['merged_into']) === text(other['id']);
  const line = (row: DataRow): string => [nameOf(t, row), numberOf(row), text(row['mobile']), text(row['email'])].filter((part) => part !== '').join(' · ');
  return (
    <Ask t={t} title={t('members.join', 'Join two members')} yes={t('members.join.yes', 'Join them')} disabled={other === null || stands} saving={doing.saving} failed={doing.failed} onClose={onClose} onYes={() => void doing.run(async () => {
      if (other === null) return;
      await write.create({ kind: 'merge', member_id: member['id'] ?? null, other_id: other['id'] ?? null });
      onSaved();
    })}>
      <Muted>{t('members.join.body', 'The same person, once with a mobile and once with an email.')}</Muted>
      <Stack gap="none">
        <Muted>{t('members.join.stays', 'Stays')}</Muted>
        <Strong>{line(member)}</Strong>
        <span className="text-body-sm">{t('members.points', '{n} points', { n: count(member['balance'], locale) })}</span>
      </Stack>
      <Input label={t('members.join.other', 'Goes into it')} value={typed} placeholder={t('members.searchHint', 'Name, number, mobile or email')} onChange={(event) => (setOther(null), find(event.target.value))} />
      {found === null ? null : found.length === 0 ? <Muted>{t('members.join.none', 'No other member found.')}</Muted> : (
        <RadioGroup value={text(other?.['id'])} onValueChange={(value) => setOther(found.find((row) => text(row['id']) === value) ?? null)} aria-label={t('members.join.other', 'Goes into it')}>
          {found.map((row) => <RadioCard key={text(row['id'])} value={text(row['id'])} title={line(row)} description={t('members.points', '{n} points', { n: count(row['balance'], locale) })} />)}
        </RadioGroup>
      )}
      {other === null ? null : stands ? <Alert tone="warn" title={t('members.join.first', 'Somebody was joined into this member before, so it has to stay. Open it and join from there.')} /> : <Alert tone="warn" title={t('members.join.then', 'Together {n} points under number {number}.', { n: count(Number(member['balance'] ?? 0) + Number(other['balance'] ?? 0), locale), number: numberOf(member) })} body={t('members.join.final', 'Every entry and every reward moves. Both addresses go on finding the member. This cannot be undone.')} />}
    </Ask>
  );
}
