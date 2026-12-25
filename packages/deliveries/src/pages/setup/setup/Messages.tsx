/** What a customer hears, and when. */
import { useEffect, useMemo, useState, type ReactNode } from 'react';

import { Cards, Note, Text, Toggle } from '../../vans/common/parts.tsx';
import { TELLS, type Tell } from '../../vans/common/rows.ts';
import { addDays } from '../../../import/time.ts';
import type { BodyProps } from './props.ts';

const NEXT = [10, 15, 30];

export function Messages({ t, say, now, data, save, foot }: BodyProps): ReactNode {
  const { settings } = data;
  const [reply, setReply] = useState(settings.replyTo);
  const [odd, setOdd] = useState(false);
  useEffect(() => setReply(settings.replyTo), [settings.replyTo]);
  const half = settings.windowMinutes / 2;
  const clock = (minutes: number): string => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  // Said with the shop's own length of a window, so that it reads as its customers will read it.
  const such = useMemo(() => ({ day: say.weekday(addDays(now, 1)), span: say.span(clock(Math.max(0, 15 * 60 - half)), clock(Math.min(1439, 15 * 60 + half))) }), [say, now, half]);
  const words: Record<Tell, [string, string]> = {
    planned: [t('setup.tell.planned', 'The day is fixed'), t('setup.tell.planned.such', '“Your delivery comes on {day}, {window}.”', { day: such.day, window: such.span })],
    left: [t('setup.tell.left', 'The van has left'), t('setup.tell.left.such', '“See how many stops come before yours.”')],
    next: [t('setup.tell.next', 'On its way'), t('setup.tell.next.such', '“Expected in the next {n} minutes.”', { n: say.number(settings.nextMinutes) })],
    done: [t('setup.tell.done', 'Delivered'), t('setup.tell.done.such', '“Delivered at {time}.” Also to whom, or where it lies.', { time: say.time('14:32') })],
    missed: [t('setup.tell.missed', 'We missed you today'), t('setup.tell.missed.such', '“We come again on {day}.”', { day: such.day })],
  };
  const none = TELLS.every((one) => !settings.tell[one]);
  const commit = async (): Promise<boolean> => {
    const typed = reply.trim();
    if (typed === settings.replyTo) return true;
    if (typed !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed)) {
      setOdd(true);
      return false;
    }
    setOdd(false);
    return save({ reply_to: typed === '' ? null : typed });
  };
  return (
    <>
      {data.mail === false ? (
        <Note tone="warn" icon="mail-x" title={t('setup.mail.none', 'Adminium sends no mail yet.')} action={data.maySettings ? <a className="dvv-btn" href="/settings/email">{t('setup.mail.set', 'Set it up')}</a> : undefined}>
          {data.maySettings ? t('setup.mail.none.body', 'Customers hear nothing until a mail server is entered. Everything else works.') : t('setup.mail.none.owner', 'Customers hear nothing until the owner enters a mail server. Everything else works.')}
        </Note>
      ) : null}
      <div className="dvv-part">
        <h3>{t('setup.tell', 'Five messages by mail')}</h3>
        <ul className="dvv-list">
          {TELLS.map((one) => (
            <li key={one} style={{ display: 'block' }}>
              <Toggle label={words[one][0]} more={words[one][1]} checked={settings.tell[one]} onSwitch={(on) => void save({ [`tell_${one}`]: on })} />
            </li>
          ))}
        </ul>
        <p>{none ? t('setup.tell.none', 'Nobody hears anything. Whoever is not at home finds out when they come home.') : t('setup.tell.why', 'They go to whoever left a mail address with the order. Each one has a link on which a customer sees their delivery, and nobody else’s.')}</p>
      </div>
      <div className="dvv-part">
        <h3>{t('setup.early', 'How early does “On its way” go out?')}</h3>
        <Cards label={t('setup.early', 'How early does “On its way” go out?')} name="next" value={String(settings.nextMinutes)} options={[...new Set([...NEXT, settings.nextMinutes])].sort((a, b) => a - b).map((one) => ({ value: String(one), title: t('setup.minutes', '{n, plural, one {# minute} other {# minutes}}', { n: one }) }))} disabled={!settings.tell.next} onPick={(value) => void save({ next_minutes: Number(value) })} />
        <p>{t('setup.early.why', 'This is what the customer is told when the driver taps “Drive there” at their stop.')}</p>
      </div>
      <div className="dvv-two">
        <Text wide label={t('setup.reply', 'Replies go to')} type="email" hint={t('setup.reply.why', 'Empty: whoever answers a mail reaches the address it was sent from.')} value={reply} onText={setReply} onBlur={() => void commit()} maxLength={254} inputMode="email" autoComplete="email" />
      </div>
      {odd ? (
        <p role="alert" className="dvv-in-danger">
          {t('setup.reply.odd', 'This is not a whole mail address.')}
        </p>
      ) : null}
      <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
        <Toggle label={t('setup.ahead', 'Show “3 stops before yours”')} more={t('setup.ahead.why', 'On the customer’s page. Above ten it only says “more than 10”.')} checked={settings.ahead} onSwitch={(on) => void save({ show_ahead: on })} />
      </div>
      {foot(commit)}
    </>
  );
}
