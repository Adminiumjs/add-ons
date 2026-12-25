/** A photo of the parcel or of the damage: taken with the phone's own camera, looked at, and only then said. */
import type { NoProof } from '../../shared/doorstep.ts';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { Bad, Choices, Icon, Press, Screen, type ScreenProps } from './parts.tsx';
import { shrink } from './picture.ts';
import type { StepProps } from './Stop.tsx';
import type { Stop } from './round.ts';

interface PhotoProps extends Pick<StepProps, 't' | 'driver'> {
  stop: Stop;
  frame: Omit<ScreenProps, 'children' | 'foot'>;
  /** What it is a photo of, above it. */
  about: ReactNode;
  title: string;
  onSave: (photo: Blob) => Promise<void> | void;
  /** Without one, and why. */
  onWithout: (why: NoProof) => Promise<void> | void;
}

export function TakePhoto({ t, driver, stop, frame, about, title, onSave, onWithout }: PhotoProps): ReactNode {
  const { drafts } = driver.phone;
  const key = `photo:${stop.id}`;
  const input = useRef<HTMLInputElement | null>(null);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string; found: boolean } | null>(null);
  const [state, setState] = useState<'ready' | 'busy' | 'bad' | 'why'>('ready');
  const [reason, setReason] = useState<NoProof | null>(null);
  const show = (blob: Blob, found: boolean): void => {
    setPhoto((had) => {
      if (had !== null) URL.revokeObjectURL(had.url);
      return { blob, url: URL.createObjectURL(blob), found };
    });
  };
  useEffect(() => {
    let on = true;
    void drafts.photo(key).then((blob) => (blob === null || !on ? undefined : show(blob, true)));
    return () => {
      on = false;
    };
  }, [drafts, key]);
  const take = (): void => input.current?.click();
  const taken = async (file: File | undefined): Promise<void> => {
    if (file === undefined) return;
    setState('busy');
    try {
      const blob = await shrink(file);
      await drafts.keepPhoto(key, blob);
      show(blob, false);
      setState('ready');
    } catch {
      setState('bad');
    }
  };
  const camera = (
    <input
      ref={input}
      type="file"
      accept="image/*"
      capture="environment"
      hidden
      aria-label={t('myRound.photo.take', 'Take the photo')}
      onChange={(event) => {
        void taken(event.target.files?.[0]);
        // The same picture chosen again is a choice, too.
        event.target.value = '';
      }}
    />
  );
  const without = (
    <Press look="q w" onClick={() => setState('why')}>
      {t('myRound.photo.without', 'Go on without a photo')}
    </Press>
  );

  if (state === 'why') {
    const reasons: { value: NoProof; label: string }[] = [
      { value: 'no_camera', label: t('myRound.photo.why.camera', 'The camera does not work') },
      { value: 'dark', label: t('myRound.photo.why.dark', 'It is too dark') },
      { value: 'people', label: t('myRound.photo.why.people', 'Somebody stood in the picture') },
    ];
    return (
      <Screen
        {...frame}
        foot={
          <>
            <p className="drv-mut drv-small">{t('myRound.photo.why.office', 'The office sees the reason.')}</p>
            <Press look="p w" icon="check" off={reason === null} onClick={() => (reason === null ? undefined : void onWithout(reason))}>
              {t('myRound.save', 'Save')}
            </Press>
            <Press look="q w" icon="camera" size={20} onClick={() => setState('ready')}>
              {t('myRound.photo.again', 'Try the camera again')}
            </Press>
          </>
        }
      >
        <h2 className="drv-big">{t('myRound.photo.why', 'Why is there no photo?')}</h2>
        <Choices label={t('myRound.photo.why', 'Why is there no photo?')} value={reason} options={reasons} onPick={setReason} />
      </Screen>
    );
  }

  if (photo !== null) {
    return (
      <Screen
        {...frame}
        foot={
          <div className="drv-aside">
            <Press look="h" icon="camera" onClick={take}>
              {t('myRound.photo.anew', 'Again')}
            </Press>
            <Press look="p h" icon={photo.found ? 'arrow-right' : 'check'} size={28} busy={state === 'busy'} onClick={() => void onSave(photo.blob)}>
              {photo.found ? t('myRound.photo.goOn', 'Go on') : t('myRound.save', 'Save')}
            </Press>
          </div>
        }
      >
        {photo.found ? <h2 className="drv-big">{t('myRound.photo.back', 'Your photo is here. Go on?')}</h2> : about}
        <figure>
          <img className="drv-photo" src={photo.url} alt={t('myRound.photo.alt', 'The photo you took')} />
        </figure>
        {photo.found ? <p>{t('myRound.photo.closed', 'The page was closed before it was saved. Nothing is lost.')}</p> : <p className="drv-mut drv-small">{t('myRound.photo.kept', 'The customer does not see the photo. It is removed after 90 days.')}</p>}
        {camera}
      </Screen>
    );
  }

  return (
    <Screen
      {...frame}
      foot={
        <>
          <Press look="p w h" icon="camera" size={28} busy={state === 'busy'} onClick={take}>
            {t('myRound.photo.take', 'Take the photo')}
          </Press>
          {without}
        </>
      }
    >
      {about}
      <h2 className="drv-huge">{title}</h2>
      <div className="drv-row top" style={{ border: '2px solid var(--fg)', borderRadius: 14, padding: 16, gap: 12, background: 'var(--surface)' }}>
        <Icon name="package" size={32} />
        <div>
          <p className="drv-big">{t('myRound.photo.rule', 'The parcel only.')}</p>
          <p style={{ fontSize: '1.25rem', fontWeight: 700, lineHeight: 1.35, marginTop: 4 }}>{t('myRound.photo.noPeople', 'No people, no name plates.')}</p>
        </div>
      </div>
      {state === 'bad' ? <Bad>{t('myRound.photo.bad', 'This picture cannot be read. Take it again.')}</Bad> : null}
      {camera}
    </Screen>
  );
}
