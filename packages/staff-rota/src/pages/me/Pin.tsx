/** One's own PIN for the tablet at the door: typed twice, never shown, and never kept on the phone. */
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { api as hostApi, asDataError, useNavigate, type AddOnTranslate } from '../shared/host.ts';
import { DOOR, doorQuery } from '../shared/pin-door.ts';
import { End, Icon, Press, Screen } from './frame.tsx';
import type { MeRead } from './use-me.ts';

type Api = typeof hostApi;
interface Mine {
  data: { state: 'none' | 'set'; digits: number };
}

/** Whether this Adminium keeps PINs and the person can have one. Null: no, or nothing came back. */
export async function hasPins(api: Api): Promise<{ set: boolean; digits: number } | null> {
  try {
    const { data } = (await api.get(`/api/v1/pin-codes/mine?${doorQuery()}`)) as Mine;
    return { set: data.state === 'set', digits: data.digits };
  } catch {
    return null;
  }
}

export function SetPin({ t, read, digits, back, onSet }: { t: AddOnTranslate; read: MeRead; digits: number; back: string; onSet: () => void }): ReactNode {
  const go = useNavigate();
  const [typed, setTyped] = useState('');
  const [first, setFirst] = useState<string | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const busy = useRef(false);

  const full = async (pin: string): Promise<void> => {
    if (first === null) {
      setFirst(pin);
      setTyped('');
      return;
    }
    setTyped('');
    setFirst(null);
    if (first !== pin) return setTrouble(t('me.pin.differ', 'These were two different ones. Begin again.'));
    busy.current = true;
    try {
      await hostApi.post('/api/v1/pin-codes/mine', { ...DOOR, pin });
      onSet();
      setDone(true);
    } catch (caught) {
      const { code } = asDataError(caught);
      setTrouble(code === 'VALIDATION_FAILED' ? t('me.pin.easy', 'This one is easy to guess. Take another one.') : code === 'RATE_LIMITED' ? t('refusal.rate', 'Too many tries. Wait a minute.') : t('me.pin.not', 'It could not be set. Your PIN is as it was. Try again.'));
    } finally {
      busy.current = false;
    }
  };
  const press = (key: string): void => {
    if (busy.current) return;
    if (key === 'x') return setTyped((had) => had.slice(0, -1));
    setTrouble(null);
    const next = `${typed}${key}`.slice(0, digits);
    setTyped(next);
    if (next.length === digits) void full(next);
  };
  const latest = useRef(press);
  latest.current = press;
  useEffect(() => {
    const keys = (event: KeyboardEvent): void => {
      if (/^\d$/.test(event.key)) latest.current(event.key);
      if (event.key === 'Backspace') latest.current('x');
    };
    document.addEventListener('keydown', keys);
    return () => document.removeEventListener('keydown', keys);
  }, []);

  if (done)
    return (
      <Screen t={t} title={t('me.pin.title', 'Set my PIN')} read={read} back={back} foot={<Press look="main" onClick={() => void go({ to: back })}>{t('me.ok', 'Good')}</Press>}>
        <End icon="circle-check" tone="pos" title={t('me.pin.set', 'Your PIN is set.')}>{t('me.pin.works', 'It works on every tablet of your places from now on.')}</End>
      </Screen>
    );
  return (
    <Screen t={t} title={t('me.pin.title', 'Set my PIN')} read={read} back={back}>
      <div style={{ textAlign: 'center', paddingTop: 14, display: 'grid', gap: 6, minHeight: '6.5rem', alignContent: 'start' }}>
        <div className="srm-next" aria-live="polite">{first === null ? t('me.pin.digits', '{count} digits', { count: digits }) : t('me.pin.again', 'Once more, the same')}</div>
        {trouble === null ? <p className="srm-mut">{t('me.pin.only', 'For the tablet at the door. Only you know it.')}</p> : <p role="alert" style={{ color: 'var(--danger)', fontWeight: 700 }}>{trouble}</p>}
      </div>
      <div className="srm-row" role="img" aria-label={t('me.pin.typed', '{count} of {all} digits typed', { count: typed.length, all: digits })} style={{ gap: 12, justifyContent: 'center' }}>
        {Array.from({ length: digits }, (_, i) => (
          <span key={i} style={{ width: 52, height: 60, borderRadius: 14, border: i === typed.length ? '3px solid var(--accent)' : '1.5px solid var(--fg-subtle)', background: 'var(--surface)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {i < typed.length ? <i style={{ width: 16, height: 16, borderRadius: '50%', background: 'var(--fg)' }} /> : null}
          </span>
        ))}
      </div>
      <div dir="ltr" style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12 }}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'x'].map((key, i) =>
          key === '' ? (
            <span key={i} />
          ) : (
            <button key={i} type="button" className={`srm-btn ${key === 'x' ? 'quiet' : ''}`} style={{ minHeight: 68, fontSize: '1.625rem' }} {...(key === 'x' ? { 'aria-label': t('me.pin.delete', 'Delete') } : {})} onClick={() => press(key)}>
              {key === 'x' ? <Icon name="delete" size={26} /> : <span className="srm-n">{key}</span>}
            </button>
          ),
        )}
      </div>
    </Screen>
  );
}
