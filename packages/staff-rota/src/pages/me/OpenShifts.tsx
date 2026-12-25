/** Shifts nobody has yet, at the person's places and for their jobs: "I'd like this one", and what became of it. */
import { useRef, useState, type ReactNode } from 'react';

import { addDays, HOUR } from '../../shared/time.ts';
import type { AddOnTranslate } from '../shared/host.ts';
import { quoted } from '../shared/marks.ts';
import { useSaid } from '../shared/PageFrame.tsx';
import { refusal } from '../shared/refusal.ts';
import { Refusal } from '../week/ports.ts';
import { span } from '../week/say.ts';
import { hm } from '../week/when.ts';
import { answer, askFor, Moved } from './acts.ts';
import { End, Icon, Notice, Press, Screen } from './frame.tsx';
import { isMine, membershipIds, waiting, weekIn, type Shift } from './mine.ts';
import { jobAndPlace } from './parts.tsx';
import { newKey, NoAnswer } from './ports.ts';
import { ask } from './questions.ts';
import { goneToAnother, useRequests, type Asked } from './RequestList.tsx';
import { useRows } from './rows.ts';
import { useMe } from './use-me.ts';
import { useOpenShifts } from './use-open.ts';
import { useShifts } from './use-shifts.ts';

/** What a press that failed says: not sent, or not taken. Pressing again is safe either way. */
export function troubleText(t: AddOnTranslate, caught: unknown): string {
  if (caught instanceof NoAnswer) return t('me.trouble.noAnswer', 'Nothing came back. Try again: it is asked only once, however often you press.');
  if (caught instanceof Moved) return t('me.trouble.moved', 'Somebody was faster. It now shows how it stands.');
  return caught instanceof Refusal ? refusal(t, caught.said).message : t('refusal.other', 'This could not be saved. Try again.');
}

export function OpenShifts({ t }: { t: AddOnTranslate }): ReactNode {
  const read = useMe(t);
  const { me, now, today, say, placeName, phone, asOf } = read;
  const own = useShifts(read);
  const open = useOpenShifts(read, own);
  const requests = useRequests(read);
  const details = useRows('details', me === null || me.mine.length === 0 ? null : ask.details(membershipIds(me)));
  const [busy, setBusy] = useState<string | null>(null);
  const [trouble, setTrouble] = useState<{ shiftId: string; text: string } | null>(null);
  const [said, tell] = useSaid();
  // One key for each shift: a second press after an answer that never came is the first one again.
  const keys = useRef(new Map<string, string>());

  const mine = (memberId: string | null): boolean => me !== null && isMine(me, memberId);
  const takes = requests.all.filter((one) => one.request.kind === 'take' && one.side === 'from');
  const askedFor = (shift: Shift): Asked | undefined => takes.find((one) => one.request.shiftId === shift.id && waiting(one.request, now));
  /** Asked for and gone to somebody else in the last days, or said no to. */
  const gone = takes.filter((one, i) => one.shift !== null && one.shift.day >= today && (goneToAnother(one, mine) || one.request.state === 'refused') && takes.findIndex((other) => other.request.shiftId === one.request.shiftId) === i && !open.shifts.some((shift) => shift.id === one.request.shiftId && askedFor(shift) !== undefined));

  const run = async (shift: Shift, act: () => Promise<unknown>, words: string): Promise<void> => {
    if (busy !== null) return;
    setBusy(shift.id);
    setTrouble(null);
    try {
      await act();
      tell(words);
    } catch (caught) {
      setTrouble({ shiftId: shift.id, text: troubleText(t, caught) });
    } finally {
      requests.refetch();
      open.refetch();
      setBusy(null);
    }
  };
  const like = (shift: Shift): void => {
    const member = me?.mine.find((one) => one.placeId === shift.placeId);
    if (member === undefined) return;
    const key = keys.current.get(shift.id) ?? newKey();
    keys.current.set(shift.id, key);
    void run(shift, () => askFor(phone.ports, { kind: 'take', shiftId: shift.id, memberId: member.id }, key), t('me.open.asked', 'Asked.'));
  };
  const takeBack = (one: Asked, shift: Shift): void => {
    keys.current.delete(shift.id);
    void run(shift, () => answer(phone.ports, one.request, 'withdrawn'), t('me.stand.back', 'You took it back.'));
  };

  const agreed = details.rows.reduce<number | null>((sum, row) => (row['hours_week'] === null || row['hours_week'] === undefined || row['hours_week'] === '' ? sum : (sum ?? 0) + Math.round(Number(row['hours_week']) * 60)), null);
  const hoursWith = (shift: Shift): string | null => {
    if (me === null || agreed === null) return null;
    const first = weekIn(me, shift.day);
    const minutes = own.shifts.filter((one) => one.day >= first && one.day <= addDays(first, 6)).reduce((sum, one) => sum + one.minutes, 0) + shift.minutes;
    return t('me.open.hours', 'You would have {a} of {b} agreed that week.', { a: hm(minutes), b: hm(agreed) });
  };
  /** The night between: only told, never a no. Which number is set is the lead's to weigh. */
  const shortNight = (shift: Shift): string | null => {
    const gaps = own.shifts.flatMap((one) => (one.endsAt <= shift.startsAt ? [shift.startsAt - one.endsAt] : one.startsAt >= shift.endsAt ? [one.startsAt - shift.endsAt] : [])).filter((gap) => gap >= 4 * HOUR);
    const least = Math.min(...gaps);
    return least < 11 * HOUR ? t('me.open.rest', 'Only {rest} between this and your next shift, or the one before.', { rest: hm(Math.round(least / 60_000)) }) : null;
  };

  const head = (shift: Shift): ReactNode => (
    <div>
      <p style={{ fontSize: '1.1875rem', fontWeight: 800 }}>{say.long(shift.day)}</p>
      <div className="srm-mid" style={{ fontSize: 'min(2rem,11vw)' }}>
        <span className="srm-n">{span(shift)}</span>
      </div>
      <p className="srm-b">{jobAndPlace(t, shift, placeName)}</p>
    </div>
  );
  const loading = own.loading || open.loading || requests.loading;
  return (
    <Screen t={t} title={t('me.open.title', 'Open shifts')} read={read} loading={loading} error={open.error ?? own.error} onRetry={() => (own.refetch(), open.refetch())} said={said}>
      {asOf !== null ? (
        <End icon="wifi-off" title={t('me.needsLine', 'Needs a connection')}>
          {t('me.open.off', 'Open shifts change quickly. They come back with the line.')}
        </End>
      ) : (
        <>
          {gone.map((one) => (
            <section key={one.request.id} className="srm-card">
              {head(one.shift!)}
              <div style={{ marginTop: 12 }}>
                {goneToAnother(one, mine) ? (
                  <Notice icon="info" title={t('me.stand.other', 'This time somebody else has it.')}>{t('me.open.thanks', 'Thank you for asking.')}</Notice>
                ) : (
                  <Notice icon="circle-x" title={t('me.stand.leadNo', 'Your lead said no.')}>{one.request.why === '' ? null : quoted(t, one.request.why)}</Notice>
                )}
              </div>
            </section>
          ))}
          {open.shifts.length === 0 && gone.length === 0 ? (
            <End icon="megaphone" title={t('me.open.none', 'No open shifts now.')}>
              {t('me.open.noneBody', 'When one comes up at your places, it stands here.')}
            </End>
          ) : null}
          {open.shifts.map((shift) => {
            const one = askedFor(shift);
            const [hours, rest] = [hoursWith(shift), shortNight(shift)];
            return (
              <section key={shift.id} className="srm-card" aria-label={say.join(say.long(shift.day), span(shift))}>
                <div style={{ display: 'grid', gap: 12 }}>
                  {head(shift)}
                  {one !== undefined ? (
                    <>
                      <div className="srm-row" role="status">
                        <span className="srm-pos" style={{ display: 'inline-flex' }}><Icon name="circle-check" size={28} /></span>
                        <p className="srm-grow">
                          <b style={{ fontSize: '1.1875rem' }}>{t('me.open.asked', 'Asked.')}</b> {t('me.open.decides', 'Your lead decides. Until then it is not yours.')}
                          {shift.asked < 2 ? null : ` ${t('me.open.others', '{count, plural, one {One more person has asked.} other {# more have asked.}}', { count: shift.asked - 1 })}`}
                        </p>
                      </div>
                      {trouble?.shiftId === shift.id ? <Notice tone="danger" icon="circle-x" title={trouble.text} /> : null}
                      <Press icon="undo-2" off={busy !== null} onClick={() => takeBack(one, shift)}>{t('me.takeBack', 'Take it back')}</Press>
                    </>
                  ) : (
                    <>
                      {rest === null ? null : <Notice tone="warn" icon="triangle-alert" title={rest}>{t('me.open.restBody', 'You can still ask. Your lead decides.')}</Notice>}
                      {hours === null ? null : <p>{hours}</p>}
                      {shift.asked === 0 ? null : <p>{t('me.open.count', '{count, plural, one {One person has asked for it.} other {# have asked for it.}}', { count: shift.asked })}</p>}
                      {trouble?.shiftId === shift.id ? <Notice tone="danger" icon="circle-x" title={trouble.text} /> : null}
                      <Press {...(rest === null && open.shifts.length === 1 ? { look: 'main' as const } : {})} off={busy !== null} onClick={() => like(shift)}>{t('me.open.like', 'I’d like this one')}</Press>
                    </>
                  )}
                </div>
              </section>
            );
          })}
        </>
      )}
    </Screen>
  );
}
