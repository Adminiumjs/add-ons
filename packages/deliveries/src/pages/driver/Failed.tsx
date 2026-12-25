/** Could not deliver: one of the shop's own reasons, and a photo where that reason asks for one. */
import { useEffect, useState, type ReactNode } from 'react';

import { useNavigate } from '../shared/host.ts';
import { Choices, Icon, Press, Screen, Typed } from './parts.tsx';
import { to } from './paths.ts';
import { TakePhoto } from './Photo.tsx';
import { useSave } from './save.ts';
import { Was, type StepProps } from './Stop.tsx';
import type { Stop } from './round.ts';

export function CouldNotDeliver(props: StepProps & { stop: Stop }): ReactNode {
  const { t, driver, round, stop, step, over } = props;
  const go = useNavigate();
  const save = useSave(props, stop);
  const { drafts } = driver.phone;
  const [held, setHeld] = useState<{ reason: string | null; note: string }>({ reason: null, note: '' });
  const [noting, setNoting] = useState(false);
  useEffect(() => {
    void drafts.read<{ reason: string | null; note: string }>(`fail:${stop.id}`).then((found) => (found === null ? undefined : setHeld(found)));
  }, [drafts, stop.id]);
  const keep = (next: Partial<typeof held>): void => {
    const all = { ...held, ...next };
    setHeld(all);
    void drafts.write(`fail:${stop.id}`, all);
  };
  const reason = driver.reasons.find((one) => one.id === held.reason) ?? null;
  const fix = stop.now === 'failed';
  const path = (...more: string[]): string => to.stop(round.id, stop.id, 'fail', ...more);
  const frame = { t, driver, title: t('myRound.fail', 'Could not deliver'), sub: stop.name, over };

  if (step[0] === 'photo' && reason !== null) {
    return (
      <TakePhoto
        t={t}
        driver={driver}
        stop={stop}
        frame={{ ...frame, back: path() }}
        about={
          <p className="drv-row drv-b" style={{ fontSize: '1.1875rem' }}>
            <Icon name="package-x" size={24} />
            <span className="drv-grow">{reason.name}</span>
          </p>
        }
        title={t('myRound.fail.photo', 'A photo of the damage')}
        onSave={(blob) => save.fail(reason.id, reason.name, held.note, { kind: 'photo', blob })}
        onWithout={(why) => save.fail(reason.id, reason.name, [held.note, why].filter(Boolean).join('. '), null)}
      />
    );
  }
  return (
    <Screen
      {...frame}
      back={to.stop(round.id, stop.id)}
      foot={
        <>
          <p className={reason === null ? '' : 'drv-b'} style={{ lineHeight: 1.35 }}>
            {reason === null ? t('myRound.fail.choose', 'Choose a reason first.') : reason.again ? t('myRound.fail.again', 'It will be put on another day.') : t('myRound.fail.office', 'The office decides what happens next.')}
          </p>
          <Press look={reason === null ? 'w' : 'p w'} icon={reason?.needsPhoto === true ? 'camera' : 'check'} off={reason === null} onClick={() => (reason === null ? undefined : reason.needsPhoto ? void go({ to: path('photo') }) : void save.fail(reason.id, reason.name, held.note, null))}>
            {reason?.needsPhoto === true ? t('myRound.fail.toPhoto', 'Go on: a photo') : t('myRound.save', 'Save')}
          </Press>
        </>
      }
    >
      {fix ? <Was {...props} struck /> : null}
      <h2 className="drv-huge">{fix ? t('myRound.fail.whyInstead', 'What was it instead?') : t('myRound.fail.why', 'Why?')}</h2>
      <Choices label={t('myRound.fail.why', 'Why?')} gap={9} value={held.reason} options={driver.reasons.map((one) => ({ value: one.id, label: one.name }))} onPick={(id) => keep({ reason: id })} />
      {noting || held.note !== '' ? (
        <Typed label={t('myRound.note', 'Note')} maxLength={400} value={held.note} onChange={(note) => keep({ note })} />
      ) : (
        <div>
          <Press look="q s" icon="pencil" size={20} onClick={() => setNoting(true)}>
            {t('myRound.fail.note', 'Add a note')}
          </Press>
        </div>
      )}
    </Screen>
  );
}
