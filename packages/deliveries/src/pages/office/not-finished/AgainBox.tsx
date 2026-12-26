/** Another day for what could not be delivered: a day, and a round of that day if there is one. */
import { useEffect, useState, type ReactNode } from 'react';

import { nextOpen, type Law } from '../../../shared/days.ts';
import type { AddOnTranslate } from '../../shared/host.ts';
import { roundName } from '../../shared/names.ts';
import { DayBox } from '../common/DayBox.tsx';
import type { Ports } from '../common/ports.ts';
import { Btn, Pop } from '../common/parts.tsx';
import { roundIn, type Round } from '../common/rows.ts';
import type { Say } from '../common/say.ts';

export type Target = Round | 'new' | 'day';
export function AgainBox({ t, say, law, ports, today, first, count, busy, onSave, onClose }: { t: AddOnTranslate; say: Say; law: Law; ports: Ports; today: string; first: string; count: number; busy: boolean; onSave: (day: string, to: Target) => void; onClose: () => void }): ReactNode {
  const [day, setDay] = useState(() => nextOpen(law, first) ?? first);
  const [to, setTo] = useState<string>('day');
  const [rounds, setRounds] = useState<readonly Round[]>([]);
  useEffect(() => {
    let here = true;
    setRounds([]);
    setTo('day');
    ports.list('runs', [{ column: 'day', op: 'eq', value: day }]).then(
      (rows) => here && setRounds(rows.map(roundIn).filter((one) => one.state === 'planning' || one.state === 'ready' || one.state === 'out')),
      () => undefined,
    );
    return () => {
      here = false;
    };
  }, [ports, day]);
  const choices = [...rounds.map((one) => ({ value: one.id, icon: 'truck', words: t('notFinished.on', 'On “{round}”', { round: roundName(t, one) }) })), { value: 'new', icon: 'plus', words: t('notFinished.new', 'A new round') }, { value: 'day', icon: 'inbox', words: t('notFinished.onlyDay', 'Only the day, I choose the round later') }];
  return (
    <Pop title={t('notFinished.again', 'Another day …')} up talk width={380} onClose={onClose}>
      <div className="dvo-col">
        <b>{t('notFinished.again', 'Another day …')}</b>
        <DayBox t={t} say={say} law={law} today={today} value={day} onDay={setDay} />
        <div className="dvo-col" style={{ gap: 8 }}>
          {choices.map((one) => (
            <Btn key={one.value} icon={one.icon} look={to === one.value ? 'on w' : 'w'} style={{ justifyContent: 'flex-start' }} aria-pressed={to === one.value} onClick={() => setTo(one.value)}>
              {one.words}
            </Btn>
          ))}
        </div>
        <Btn look="p" icon="check" disabled={busy} onClick={() => onSave(day, to === 'new' || to === 'day' ? to : rounds.find((one) => one.id === to)!)}>
          {t('notFinished.give', '{count, plural, one {Bring # stop on {day}} other {Bring # stops on {day}}}', { count, day: say.day(day) })}
        </Btn>
      </div>
    </Pop>
  );
}
