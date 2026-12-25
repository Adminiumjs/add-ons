/** Start codes: one shown once, or many made at once for the printer. A code kills the PIN there was, so that is said before. */
import { useState, type ReactNode } from 'react';

import { Dialog, DialogBody, DialogFooter, DialogHeader, type AddOnTranslate } from '../shared/host.ts';
import { listed } from '../shared/marks.ts';
import { startCode, threes, type PinOf } from '../shared/pin-door.ts';
import { Btn } from '../hours/parts.tsx';
import { first } from '../hours/say.ts';
import { said } from '../hours/use-ports.ts';
import { Banner } from '../week/parts.tsx';
import type { Slip } from './Slips.tsx';

export interface CodesProps {
  t: AddOnTranslate;
  /** A moment in words, on the clock of the place. */
  when: (at: number) => string;
  wrong: (caught: unknown) => string;
  onMade: () => void;
  onPrint: (slips: readonly Slip[]) => void;
  onClose: () => void;
}
/** Somebody has a PIN that would stop. */
const alive = (one: PinOf): boolean => one.state === 'set' || one.state === 'locked' || one.state === 'stopped';

export function NewCode({ t, when, wrong, person, onMade, onPrint, onClose }: CodesProps & { person: PinOf }): ReactNode {
  const [made, setMade] = useState<(Slip & { told: boolean }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState<string | null>(null);
  const make = async (): Promise<void> => {
    setBusy(true);
    setBad(null);
    try {
      const code = await said(() => startCode(person.memberId));
      setMade({ memberId: person.memberId, name: person.name, code: code.code, until: when(code.until), told: code.told });
      onMade();
    } catch (caught) {
      setBad(wrong(caught));
    }
    setBusy(false);
  };
  return (
    <Dialog open size="sm" onOpenChange={(still) => (still ? undefined : onClose())}>
      <DialogHeader title={t('tablets.code.title', 'Start code for {who}', { who: person.name })} closeLabel={t('tablets.close', 'Close')} />
      <DialogBody>
        <div className="srh srs-stack srs-mid" data-part="code">
          {made === null ? (
            <p>{alive(person) ? t('tablets.code.kills', 'The PIN {who} has now stops working at once. With the code they choose a new one on the tablet.', { who: first(person.name) }) : t('tablets.code.what', 'With this code {who} chooses a PIN on the tablet. It can be used once, within a day.', { who: first(person.name) })}</p>
          ) : (
            <>
              <div className="srs-digits" dir="ltr">
                {threes(made.code)}
              </div>
              <p>{t('tablets.code.once', 'Until {moment}. Shown only this once.', { moment: made.until })}</p>
              <p className="srh-mut">{made.told ? t('tablets.code.told', 'The old PIN is dead from now on. {who} is told who made the code.', { who: first(person.name) }) : t('tablets.code.tells', 'The old PIN is dead from now on. The tablet tells {who} who made the code.', { who: first(person.name) })}</p>
            </>
          )}
          {bad === null ? null : (
            <Banner tone="danger" icon="triangle-alert" alert>
              {bad}
            </Banner>
          )}
        </div>
      </DialogBody>
      <DialogFooter>
        {made === null ? (
          <>
            <Btn onClick={onClose}>{t('tablets.cancel', 'Cancel')}</Btn>
            <Btn main icon="key-round" disabled={busy} onClick={() => void make()}>
              {t('tablets.code.make', 'Make the code')}
            </Btn>
          </>
        ) : (
          <>
            <Btn icon="printer" onClick={() => onPrint([made])}>
              {t('tablets.print', 'Print a slip')}
            </Btn>
            <Btn main onClick={onClose}>
              {t('tablets.done', 'Done')}
            </Btn>
          </>
        )}
      </DialogFooter>
    </Dialog>
  );
}

export function SeveralCodes({ t, when, wrong, people, onMade, onPrint, onClose }: CodesProps & { people: readonly PinOf[] }): ReactNode {
  // Whoever has no PIN yet needs one; nobody else's is taken without a tick.
  const [chosen, setChosen] = useState<readonly string[]>(people.filter((one) => one.state === 'none').map((one) => one.memberId));
  const [made, setMade] = useState<readonly Slip[] | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [bad, setBad] = useState<string | null>(null);
  const make = async (): Promise<void> => {
    const out: Slip[] = [];
    setBad(null);
    for (const one of people.filter((each) => chosen.includes(each.memberId))) {
      setProgress(out.length);
      try {
        const code = await said(() => startCode(one.memberId));
        out.push({ memberId: one.memberId, name: one.name, code: code.code, until: when(code.until) });
      } catch (caught) {
        // The codes made so far count: they are shown, and so is where it stopped.
        setBad(t('tablets.several.stopped', 'It stopped at {who}: {why}', { who: one.name, why: wrong(caught) }));
        break;
      }
    }
    setProgress(null);
    if (out.length === 0) return;
    setMade(out);
    onMade();
  };
  const lose = people.filter((one) => chosen.includes(one.memberId) && alive(one)).map((one) => one.name);
  return (
    <Dialog open size="md" onOpenChange={(still) => (still || progress !== null ? undefined : onClose())}>
      <DialogHeader title={t('tablets.several.title', 'Slips for several')} closeLabel={t('tablets.close', 'Close')} />
      <DialogBody>
        <div className="srh srs-stack" data-part="several">
          {made === null ? (
            <>
              <p>{t('tablets.several.what', 'Each person gets a code for a day and a slip of paper to cut off.')}</p>
              <div role="group" aria-label={t('tablets.name', 'Name')}>
                {people.map((one) => (
                  <label key={one.memberId} className="srw-check" style={{ minHeight: 36 }}>
                    <input type="checkbox" disabled={progress !== null} checked={chosen.includes(one.memberId)} onChange={(event) => setChosen((now) => (event.target.checked ? [...now, one.memberId] : now.filter((id) => id !== one.memberId)))} />
                    <span className="srh-grow"><bdi>{one.name}</bdi></span>
                    {alive(one) ? <span className="srh-mut">{t('tablets.pin.set', 'PIN set')}</span> : null}
                  </label>
                ))}
              </div>
              {lose.length === 0 ? null : <p>{t('tablets.several.kills', 'The PINs they have now stop working at once: {names}', { names: listed(t, lose) })}</p>}
            </>
          ) : (
            <>
              <p>{t('tablets.several.once', 'Shown only this once. Print them now, or write them down.')}</p>
              <table>
                <tbody>
                  {made.map((one) => (
                    <tr key={one.memberId}>
                      <th scope="row"><bdi>{one.name}</bdi></th>
                      <td className="srh-end">
                        <b className="srw-n" dir="ltr" style={{ fontSize: 16 }}>
                          {threes(one.code)}
                        </b>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          {bad === null ? null : (
            <Banner tone="danger" icon="triangle-alert" alert>
              {bad}
            </Banner>
          )}
        </div>
      </DialogBody>
      <DialogFooter>
        {made === null ? (
          <>
            <Btn disabled={progress !== null} onClick={onClose}>
              {t('tablets.cancel', 'Cancel')}
            </Btn>
            <Btn main icon="key-round" disabled={progress !== null || chosen.length === 0} onClick={() => void make()}>
              {progress === null ? t('tablets.several.make', '{count, plural, one {Make # code} other {Make # codes}}', { count: chosen.length }) : t('tablets.several.progress', '{done} of {of}', { done: progress, of: chosen.length })}
            </Btn>
          </>
        ) : (
          <>
            <Btn icon="printer" onClick={() => onPrint(made)}>
              {t('tablets.several.print', 'Print the slips')}
            </Btn>
            <Btn main onClick={onClose}>
              {t('tablets.done', 'Done')}
            </Btn>
          </>
        )}
      </DialogFooter>
    </Dialog>
  );
}
