/** Which mails they want, and in which language. What the business has to be able to prove is not theirs to switch off, and that is said. */
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { useLocaleTag, useWrite, type AddOnTranslate, type DataRow } from '../shared/host.ts';
import { EVERY_TAG } from '../../messages/kinds.ts';
import { wanted } from '../../shared/mails.ts';
import { Choice, Pick } from './frame.tsx';

/** The language somebody reads this page in is the one they get their mails in. Kept once, and again when they change it. */
export function useMailLanguage(row: DataRow | undefined): void {
  const write = useWrite('person_contact');
  const here = useLocaleTag();
  const tag = EVERY_TAG.find((one) => one === here);
  const said = useRef('');
  useEffect(() => {
    if (row === undefined || tag === undefined || said.current === tag || row['language'] === tag) return;
    said.current = tag;
    void write.update(String(row['id']), { language: tag }).catch(() => undefined);
  });
}

export function Mails({ t, row, onKept }: { t: AddOnTranslate; row: DataRow; onKept: () => void }): ReactNode {
  const write = useWrite('person_contact');
  const [wants, setWants] = useState(row['mails'] !== false && row['mails'] !== 0);
  const [failed, setFailed] = useState(false);
  const keep = (values: Record<string, string | number | boolean | null>): Promise<boolean> =>
    write.update(String(row['id']), values).then(
      () => (setFailed(false), onKept(), true),
      () => (setFailed(true), false),
    );
  const pick = (to: boolean): void => {
    setWants(to);
    void keep(wanted(to, Number(row['id']))).then((done) => (done ? undefined : setWants(!to)));
  };
  return (
    <section className="srm-card">
      <div className="srm-tight">
        <h2>{t('me.mails', 'Mails about open shifts, swaps and answers')}</h2>
        <Choice label={t('me.mails', 'Mails about open shifts, swaps and answers')} className="srm-row">
          <Pick on={wants} onClick={() => pick(true)}>{t('me.mails.yes', 'Yes')}</Pick>
          <Pick on={!wants} onClick={() => pick(false)}>{t('me.mails.no', 'No')}</Pick>
        </Choice>
        <p>{t('me.mails.always', 'When a week comes out, a shift of yours changes or something is missing in your hours, you always get one. They come in the language you use Adminium in.')}</p>
        {typeof row['email'] === 'string' && row['email'] !== '' ? null : <p className="srm-b">{t('me.mails.none', 'There is no address of yours here yet. Tell whoever makes the week.')}</p>}
        {failed ? <p role="alert">{t('me.mails.failed', 'That was not saved. Try again.')}</p> : null}
      </div>
    </section>
  );
}
