/** Left somewhere: where, and a photo of the parcel there, or a note where the shop asks for that. */
import { LEFT_AT, type LeftAt } from '../../shared/doorstep.ts';
import { addressed } from '../shared/marks.ts';
import { leftPlace, placeName } from '../shared/names.ts';
import { useEffect, useState, type ReactNode } from 'react';

import { useNavigate } from '../shared/host.ts';
import { Icon, Own, Press, Say, Screen, Typed } from './parts.tsx';
import { to } from './paths.ts';
import { TakePhoto } from './Photo.tsx';
import { useSave } from './save.ts';
import type { StepProps } from './Stop.tsx';
import type { Stop } from './round.ts';

/** One of the places at hand, or one that was typed. */
interface Where {
  at: LeftAt | null;
  text: string;
}
const NOWHERE: Where = { at: null, text: '' };

export function LeftSomewhere(props: StepProps & { stop: Stop }): ReactNode {
  const { t, driver, round, stop, step, over } = props;
  const go = useNavigate();
  const save = useSave(props, stop);
  const { drafts } = driver.phone;
  const [where, setWhere] = useState<Where | null>(null);
  const [typed, setTyped] = useState('');
  const [note, setNote] = useState('');
  const path = (...more: string[]): string => to.stop(round.id, stop.id, 'left', ...more);
  useEffect(() => {
    void drafts.read<Where>(`left:${stop.id}`).then((found) => setWhere((had) => had ?? found ?? NOWHERE));
  }, [drafts, stop.id]);
  const chosen = (place: Where): void => {
    if (place.at === null && place.text === '') return;
    setWhere(place);
    void drafts.write(`left:${stop.id}`, place);
    void go({ to: path(driver.shop.left === 'note' ? 'note' : 'photo') });
  };
  const frame = { t, driver, title: t('myRound.who.left', 'Left somewhere'), sub: addressed(stop.line1, stop.town), over };
  const about = (
    <p className="drv-row drv-b" style={{ fontSize: '1.1875rem' }}>
      <Icon name="map-pin" size={23} />
      <span className="drv-grow">
        <Own>{where === null ? '' : leftPlace(t, { leftAt: where.at, leftWhere: where.text })}</Own>
      </span>
      <Press look="q s" onClick={() => void go({ to: path() })}>
        {t('myRound.left.change', 'Change')}
      </Press>
    </p>
  );

  const there = where !== null && (where.at !== null || where.text !== '');
  if (step[0] === 'photo' && there) {
    return (
      <TakePhoto
        t={t}
        driver={driver}
        stop={stop}
        frame={{ ...frame, back: path() }}
        about={about}
        title={t('myRound.left.photo', 'Now a photo')}
        onSave={(blob) => save.left({ kind: 'left', leftAt: where.at, where: where.text }, { kind: 'photo', blob })}
        onWithout={(noProof) => save.left({ kind: 'left', leftAt: where.at, where: where.text, noProof })}
      />
    );
  }
  if (step[0] === 'note' && there) {
    const done = (): void => void save.left({ kind: 'left', leftAt: where.at, where: [where.text, note.trim()].filter(Boolean).join(' · ') });
    return (
      <Screen {...frame} back={path()}>
        {about}
        <Typed big autoFocus label={t('myRound.left.exactly', 'Where exactly?')} hint={t('myRound.left.noteAsked', 'This shop asks for a note instead of a photo.')} maxLength={120} value={note} onChange={setNote} onKeyDown={(event) => (event.key === 'Enter' ? done() : undefined)} />
        <Press look="p w" icon="check" off={note.trim() === ''} onClick={done}>
          {t('myRound.save', 'Save')}
        </Press>
      </Screen>
    );
  }
  if (step[0] === 'type') {
    return (
      <Screen {...frame} back={path()}>
        <Typed big autoFocus label={t('myRound.left.where', 'Where?')} maxLength={80} value={typed} onChange={setTyped} onKeyDown={(event) => (event.key === 'Enter' ? chosen({ at: null, text: typed.trim() }) : undefined)} />
        <Press look="p w" icon="arrow-right" off={typed.trim() === ''} onClick={() => chosen({ at: null, text: typed.trim() })}>
          {t('myRound.photo.goOn', 'Go on')}
        </Press>
      </Screen>
    );
  }
  return (
    <Screen {...frame} back={to.stop(round.id, stop.id, 'hand', ...(stop.now === 'delivered' ? ['fix'] : []))}>
      <h2 className="drv-huge">{t('myRound.left.where', 'Where?')}</h2>
      {stop.note === '' ? (
        <Say icon="info">{t('myRound.left.noNote', 'There is no note that it may be left here.')}</Say>
      ) : (
        <div className="drv-note">
          <span className="drv-mut drv-small">{t('myRound.left.shopNote', 'Note from the shop')}</span>
          <p className="drv-b">
            <Own>{stop.note}</Own>
          </p>
        </div>
      )}
      <div className="drv-col drv-down">
        {(Object.keys(LEFT_AT) as LeftAt[]).map((at) => (
          <Press key={at} look="w h" onClick={() => chosen({ at, text: '' })}>
            <Own>{placeName(t, at)}</Own>
          </Press>
        ))}
        <Press look="w" icon="pencil" onClick={() => void go({ to: path('type') })}>
          {t('myRound.left.type', 'Somewhere else: type it')}
        </Press>
      </div>
    </Screen>
  );
}
