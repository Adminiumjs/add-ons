/** What became of a stop, entered by the office: the driver rang, or pressed the wrong thing. */
import { useState, type FormEvent, type ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import type { Answer } from './acts.ts';
import { Btn, Over, Pick, Text } from './parts.tsx';
import type { Shop, Stop } from './rows.ts';
import { nameOf, reasonName, type Say } from './say.ts';
import { momentIn, timeAt } from './time.ts';

type How = 'customer' | 'other' | 'neighbour' | 'left' | 'counter' | 'failed';

export function AnswerBox({ t, say, shop, stop, title, day, at, busy, first = 'customer', reason = null, onSave, onClose }: { t: AddOnTranslate; say: Say; shop: Shop; stop: Stop; title: string; day: string; at: number; busy: boolean; first?: How; reason?: string | null; onSave: (given: Answer, at: number) => void; onClose: () => void }): ReactNode {
  const reasons = shop.reasons.filter((one) => one.active);
  const [kind, setKind] = useState<How>(first);
  const [words, setWords] = useState('');
  const [reasonId, setReason] = useState(reasons.find((one) => one.id === reason)?.id ?? reasons[0]?.id ?? '');
  const [note, setNote] = useState('');
  const [time, setTime] = useState(timeAt(say.zone, at));
  const kinds: { value: How; label: string }[] = [
    { value: 'customer', label: t('shared.office.answer.customer', '{name} took it', { name: nameOf(t, stop) }) },
    { value: 'other', label: t('shared.office.answer.other', 'Somebody else there took it') },
    { value: 'neighbour', label: t('shared.office.answer.neighbour', 'A neighbour took it') },
    { value: 'left', label: t('shared.office.answer.left', 'It was left there') },
    { value: 'counter', label: t('shared.office.counter', 'Collected at the counter') },
    // Of what never left the yard nobody can say that it could not be handed over.
    ...((stop.state === 'waiting' && stop.leftRunId === null) || stop.state === 'withdrawn' || stop.state === 'cancelled' ? [] : [{ value: 'failed' as const, label: t('shared.office.stop.failed', 'Not delivered') }]),
  ];
  const wants = kind === 'other' || kind === 'neighbour' || kind === 'left';
  const ready = (!wants || words.trim() !== '') && (kind !== 'failed' || reasonId !== '') && /^\d{2}:\d{2}$/.test(time);
  const save = (event: FormEvent): void => {
    event.preventDefault();
    if (!ready) return;
    const typed = momentIn(say.zone, day, time);
    onSave(
      { kind: kind === 'customer' || kind === 'other' ? 'door' : kind, byCustomer: kind === 'customer', toName: kind === 'other' || kind === 'neighbour' ? words.trim() : '', leftWhere: kind === 'left' ? words.trim() : '', reasonId: kind === 'failed' ? reasonId : null, note: note.trim() },
      Math.min(typed, Date.now()),
    );
  };
  return (
    <Over title={title} closeLabel={t('shared.office.close', 'Close')} onClose={onClose}>
      <form onSubmit={save}>
        <div className="body">
          <fieldset className="dvo-col" style={{ gap: 2 }}>
            <legend className="dvo-hide">{title}</legend>
            {kinds.map((one) => (
              <label key={one.value} className="dvo-row" style={{ minHeight: 38, cursor: 'pointer' }}>
                <input type="radio" name="kind" value={one.value} checked={kind === one.value} onChange={() => setKind(one.value)} />
                <span style={{ fontWeight: kind === one.value ? 700 : 500 }}>{one.label}</span>
              </label>
            ))}
          </fieldset>
          {wants ? <Text key={kind} label={kind === 'left' ? t('shared.office.answer.where', 'Where it stands') : t('shared.office.answer.who', 'Who took it')} value={words} onText={setWords} maxLength={120} autoFocus /> : null}
          {kind === 'failed' ? (
            <div className="dvo-field">
              <span>{t('shared.office.answer.why', 'Why not')}</span>
              <Pick label={t('shared.office.answer.why', 'Why not')} value={reasonId} onPick={setReason} options={reasons.map((one) => ({ value: one.id, label: reasonName(shop, one, say.locale) }))} />
            </div>
          ) : null}
          <div className="dvo-two">
            <Text label={t('shared.office.answer.when', 'When, on {day}', { day: say.day(day) })} value={time} onText={setTime} type="time" />
            <Text label={t('shared.office.answer.note', 'Note, if you like')} value={note} onText={setNote} maxLength={500} />
          </div>
          <p className="dvo-mut">{t('shared.office.answer.marked', 'It is marked as entered by the office. What was said before stays.')}</p>
        </div>
        <footer>
          <Btn onClick={onClose}>{t('shared.office.cancel', 'Go back')}</Btn>
          <Btn look="p" type="submit" icon="check" disabled={busy || !ready}>
            {t('shared.office.save', 'Save')}
          </Btn>
        </footer>
      </form>
    </Over>
  );
}
