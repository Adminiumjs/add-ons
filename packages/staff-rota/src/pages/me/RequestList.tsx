/** What somebody asked for and what was asked of them: how it stands, and who said what. */
import { useMemo, type ReactNode } from 'react';

import { useNavigate, type AddOnTranslate } from '../shared/host.ts';
import { ME, under } from '../shared/paths.ts';
import { span, type Say } from '../week/say.ts';
import { Icon } from './frame.tsx';
import { isMine, membershipIds, refusedBy, requestIn, shiftsIn, waiting, type Request, type Shift } from './mine.ts';
import { ask } from './questions.ts';
import { useRows } from './rows.ts';
import type { MeRead } from './use-me.ts';

export interface Asked {
  request: Request;
  /** Whether the person asked, or was asked. */
  side: 'from' | 'to';
  shift: Shift | null;
  other: Shift | null;
}
export interface Requests {
  all: readonly Asked[];
  loading: boolean;
  refetch: () => void;
}

export function useRequests({ me }: MeRead): Requests {
  const ids = me === null ? [] : membershipIds(me);
  const on = ids.length > 0;
  const from = useRows('asked', on ? ask.asked(ids) : null);
  const to = useRows('asked-of-me', on ? ask.askedOfMe(ids) : null);
  const found = useMemo(() => {
    if (me === null) return [];
    const seen = new Set<string>();
    return [...from.rows, ...to.rows].map(requestIn).filter((request) => !seen.has(request.id) && seen.add(request.id) !== undefined && (isMine(me, request.from) || isMine(me, request.to))).sort((a, b) => b.askedAt - a.askedAt || Number(b.id) - Number(a.id));
  }, [me, from.rows, to.rows]);
  // The newest are the ones anybody looks for; older ones are read when they are opened.
  const shiftIds = useMemo(() => [...new Set(found.slice(0, 40).flatMap((request) => [request.shiftId, ...(request.otherId === null ? [] : [request.otherId])]))].sort(), [found]);
  const shifts = useRows('asked-shifts', shiftIds.length === 0 ? null : ask.these(shiftIds));
  const all = useMemo(() => {
    const known = me === null ? [] : shiftsIn(me, shifts.rows);
    const at = (id: string | null): Shift | null => known.find((shift) => shift.id === id) ?? null;
    return found.map((request): Asked => ({ request, side: me !== null && isMine(me, request.from) ? 'from' : 'to', shift: at(request.shiftId), other: at(request.otherId) }));
  }, [me, found, shifts.rows]);
  return {
    all,
    loading: from.loading || to.loading || shifts.loading,
    refetch: () => {
      from.refetch();
      to.refetch();
      shifts.refetch();
    },
  };
}

/** Whether what was approved stands in the week by now: until it does, the shifts are whose they were. */
export function done({ request, side, shift, other }: Asked, mine: (memberId: string | null) => boolean): boolean {
  if (request.state !== 'approved') return false;
  if (request.kind === 'take') return mine(shift?.memberId ?? null);
  if (request.kind === 'drop') return shift === null || !mine(shift.memberId);
  return side === 'from' ? mine(other?.memberId ?? null) && !mine(shift?.memberId ?? null) : mine(shift?.memberId ?? null) && !mine(other?.memberId ?? null);
}
/** Taken by somebody else: the answer to everybody who asked and did not get it. */
export const goneToAnother = ({ request, shift }: Asked, mine: (memberId: string | null) => boolean): boolean => request.kind === 'take' && request.state !== 'withdrawn' && shift !== null && shift.memberId !== null && !mine(shift.memberId);

/** How it stands, in one line. `name`: the colleague of a swap, where their name can be read. */
export function standText(t: AddOnTranslate, asked: Asked, now: number, mine: (memberId: string | null) => boolean, name: string | null): string {
  const { request, side } = asked;
  if (goneToAnother(asked, mine)) return t('me.stand.other', 'This time somebody else has it.');
  if (request.state === 'withdrawn') return side === 'from' ? t('me.stand.back', 'You took it back.') : t('me.stand.backOther', 'Taken back.');
  if (request.state === 'over' || ((request.state === 'asked' || request.state === 'agreed') && !waiting(request, now))) return t('me.stand.over', 'It is over: nobody had decided.');
  if (request.state === 'approved') return done(asked, mine) ? (request.kind === 'swap' ? t('me.stand.swapped', 'The swap is done.') : request.kind === 'take' ? t('me.stand.yours', 'You have it.') : t('me.stand.notYours', 'It is not yours any more.')) : t('me.stand.soon', 'Your lead said yes. Your week changes in a moment.');
  if (request.state === 'refused') {
    if (refusedBy(request) === 'lead') return t('me.stand.leadNo', 'Your lead said no.');
    if (side === 'to') return t('me.stand.youNo', 'You said no.');
    return name === null ? t('me.stand.no', 'The answer was no.') : t('me.stand.saidNo', '{name} said no.', { name });
  }
  if (request.kind !== 'swap' || request.state === 'agreed') return t('me.stand.lead', 'Waits for your lead.');
  if (side === 'to') return t('me.stand.you', 'Waits for your answer.');
  return name === null ? t('me.stand.colleague', 'Waits for your colleague.') : t('me.stand.name', 'Waits for {name}.', { name });
}

const ICONS = { take: 'megaphone', drop: 'megaphone', swap: 'arrow-right-left' } as const;

export const shiftLine = (say: Say, shift: Shift): string => say.join(say.day(shift.day), span(shift));

export function RequestRows({ t, read, requests, which }: { t: AddOnTranslate; read: MeRead; requests: Requests; which: (request: Request) => boolean }): ReactNode {
  const go = useNavigate();
  const { me, say, now } = read;
  const all = requests.all.filter((one) => which(one.request)).slice(0, 6);
  const people = useRows('people', all.some((one) => one.request.kind === 'swap') ? ask.people() : null);
  if (me === null || all.length === 0) return null;
  const mine = (memberId: string | null): boolean => isMine(me, memberId);
  const nameOf = ({ side, shift, other }: Asked): string | null => {
    const personId = (side === 'from' ? other : shift)?.personId ?? null;
    return personId === null ? null : (people.rows.map((row) => [String(row['id']), String(row['short_name'])] as const).find(([id]) => id === personId)?.[1] ?? null);
  };
  // What waits for the person themselves stands first.
  const order = [...all].sort((a, b) => Number(toAnswer(b, now)) - Number(toAnswer(a, now)));
  return (
    <section className="srm-tight">
      <h2>{t('me.requests', 'Asked')}</h2>
      <ul className="srm-card list srm-lines">
        {order.map((one) => (
          <li key={one.request.id} {...(toAnswer(one, now) ? { style: { background: 'var(--accent-soft)' } } : {})}>
            <button type="button" className="srm-bare srm-link" onClick={() => void go({ to: under(ME, 'swap', 'request', one.request.id) })}>
              <span className="srm-mut" style={{ display: 'inline-flex' }}><Icon name={ICONS[one.request.kind]} size={21} /></span>
              <span className="srm-grow">
                <b style={{ display: 'block' }}>{toAnswer(one, now) ? (nameOf(one) === null ? t('me.asksSwap.some', 'A colleague asks you to swap.') : t('me.asksSwap', '{name} asks you to swap.', { name: nameOf(one)! })) : one.shift === null ? t('me.request.some', 'A shift') : shiftLine(say, one.shift)}</b>
                <span className="srm-small">{toAnswer(one, now) ? (one.other === null ? '' : t('me.request.for', 'For your shift {shift}', { shift: shiftLine(say, one.other) })) : standText(t, one, now, mine, nameOf(one))}</span>
              </span>
              <Icon name="chevron-right" size={21} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
export const toAnswer = ({ request, side }: Asked, now: number): boolean => side === 'to' && request.state === 'asked' && waiting(request, now);
