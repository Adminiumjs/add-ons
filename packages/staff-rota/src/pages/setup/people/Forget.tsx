/** What stands about somebody who has left and is needed for nothing any more: said, and cleared with one press. */
import { useEffect, useState, type ReactNode } from 'react';

import { Dialog, DialogBody, DialogFooter, DialogHeader, type AddOnTranslate } from '../../shared/host.ts';
import { Btn } from '../../hours/parts.tsx';
import { forget, personalOf, type Person, type Personal } from '../crew.ts';
import type { CrewRead } from '../use-crew.ts';

export function Forget({ t, read, person }: { t: AddOnTranslate; read: CrewRead; person: Person }): ReactNode {
  const { ports } = read;
  const [kept, setKept] = useState<Personal | null>(null);
  const [asking, setAsking] = useState(false);
  const [bad, setBad] = useState<string | null>(null);
  useEffect(() => {
    let there = true;
    personalOf(ports, person).then((found) => there && setKept(found), () => undefined);
    return () => {
      there = false;
    };
  }, [ports, person]);
  if (kept === null || kept.what.length === 0) return null;
  const words = { phone: t('setup.forget.phone', 'phone number'), email: t('setup.forget.email', 'e-mail address'), note: t('setup.forget.note', 'note'), birthday: t('setup.forget.birthday', '18th birthday'), cannot: t('setup.forget.cannot', 'the days this person can’t work') };
  return (
    <section className="srh-card pad srs-stack" data-part="forget">
      <h3 className="srh-h2">{t('setup.forget.title', 'Not needed any more')}</h3>
      <p>{t('setup.forget.kept', 'These still stand here:')}</p>
      <ul style={{ margin: 0, paddingInlineStart: 20 }}>
        {kept.what.map((one) => (
          <li key={one}>{words[one]}</li>
        ))}
      </ul>
      <div>
        <Btn icon="trash-2" disabled={read.busy} onClick={() => setAsking(true)}>
          {t('setup.forget.do', 'Clear them …')}
        </Btn>
      </div>
      {bad === null ? null : (
        <small role="alert" className="srw-bad">
          {bad}
        </small>
      )}
      {asking ? (
        <Dialog open size="sm" onOpenChange={(still) => (still ? undefined : setAsking(false))}>
          <DialogHeader title={t('setup.forget.ask', 'Clear what is not needed of {name}?', { name: person.short })} closeLabel={t('setup.close', 'Close')} />
          <DialogBody>
            <div className="srh srs-stack">
              <p>{t('setup.forget.what', 'Phone, e-mail, note, 18th birthday, the days this person can’t work and the list of mails to them are gone then. This cannot be taken back.')}</p>
              <p className="srh-mut">{t('setup.forget.stays', 'The name, the payroll number and the hours stay.')}</p>
            </div>
          </DialogBody>
          <DialogFooter>
            <Btn onClick={() => setAsking(false)}>{t('setup.cancel', 'Cancel')}</Btn>
            <Btn main disabled={read.busy} onClick={() => void read.run(() => forget(ports, person)).then((refused) => (setBad(refused), setAsking(false)))}>
              {t('setup.forget.yes', 'Clear them')}
            </Btn>
          </DialogFooter>
        </Dialog>
      ) : null}
    </section>
  );
}
