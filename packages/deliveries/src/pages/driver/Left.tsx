/** Left somewhere: where, and a photo of the parcel there, or a note where the shop asks for that. */
import { useEffect, useState, type ReactNode } from 'react';

import { useNavigate } from '../shared/host.ts';
import { Icon, Own, Press, Say, Screen, Typed } from './parts.tsx';
import { to } from './paths.ts';
import { TakePhoto } from './Photo.tsx';
import { useSave } from './save.ts';
import type { StepProps } from './Stop.tsx';
import type { Stop } from './round.ts';

export function LeftSomewhere(props: StepProps & { stop: Stop }): ReactNode {
  const { t, driver, round, stop, step, over } = props;
  const go = useNavigate();
  const save = useSave(props, stop);
  const { drafts } = driver.phone;
  const [where, setWhere] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [note, setNote] = useState('');
  const path = (...more: string[]): string => to.stop(round.id, stop.id, 'left', ...more);
  useEffect(() => {
    void drafts.read<{ where: string }>(`left:${stop.id}`).then((found) => setWhere((had) => had ?? found?.where ?? ''));
  }, [drafts, stop.id]);
  const chosen = (place: string): void => {
    if (place.trim() === '') return;
    setWhere(place.trim());
    void drafts.write(`left:${stop.id}`, { where: place.trim() });
    void go({ to: path(driver.shop.left === 'note' ? 'note' : 'photo') });
  };
  const frame = { t, driver, title: t('myRound.who.left', 'Left somewhere'), sub: [stop.line1, stop.town].filter(Boolean).join(', '), over };
  const about = (
    <p className="drv-row drv-b" style={{ fontSize: '1.1875rem' }}>
      <Icon name="map-pin" size={23} />
      <span className="drv-grow">
        <Own>{where}</Own>
      </span>
      <Press look="q s" onClick={() => void go({ to: path() })}>
        {t('myRound.left.change', 'Change')}
      </Press>
    </p>
  );

  if (step[0] === 'photo' && where !== '' && where !== null) {
    return (
      <TakePhoto
        t={t}
        driver={driver}
        stop={stop}
        frame={{ ...frame, back: path() }}
        about={about}
        title={t('myRound.left.photo', 'Now a photo')}
        onSave={(blob) => save.hand({ kind: 'left', where }, { picture: { kind: 'photo', blob } })}
        onWithout={(reason) => save.hand({ kind: 'left', where, note: reason })}
      />
    );
  }
  if (step[0] === 'note' && where !== '' && where !== null) {
    const done = (): void => void save.hand({ kind: 'left', where: note.trim() === '' ? where : `${where}, ${note.trim()}` });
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
        <Typed big autoFocus label={t('myRound.left.where', 'Where?')} maxLength={80} value={typed} onChange={setTyped} onKeyDown={(event) => (event.key === 'Enter' ? chosen(typed) : undefined)} />
        <Press look="p w" icon="arrow-right" off={typed.trim() === ''} onClick={() => chosen(typed)}>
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
        {[t('myRound.left.garage', 'Garage door'), t('myRound.left.terrace', 'Terrace'), t('myRound.left.shed', 'Shed')].map((place) => (
          <Press key={place} look="w h" onClick={() => chosen(place)}>
            {place}
          </Press>
        ))}
        <Press look="w" icon="pencil" onClick={() => void go({ to: path('type') })}>
          {t('myRound.left.type', 'Somewhere else: type it')}
        </Press>
      </div>
    </Screen>
  );
}
