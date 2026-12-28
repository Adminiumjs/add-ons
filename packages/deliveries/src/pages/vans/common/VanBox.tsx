/** A van: its name is enough. What else is asked says what it is for. */
import { useState, type FormEvent, type ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import { depotName } from '../../shared/names.ts';
import { NEW_VAN, typedVan, type TypedVan } from './acts.ts';
import { Btn, Check, Over, Pick, Refused, Text } from './parts.tsx';
import type { Depot, Van } from './rows.ts';

export function VanBox({ t, van, depots, busy, trouble, onClose, onSave, onUnused }: { t: AddOnTranslate; van: Van | null; depots: readonly Depot[]; busy: boolean; trouble: string | null; onClose: () => void; onSave: (typed: TypedVan) => void; onUnused?: () => void }): ReactNode {
  const [typed, setTyped] = useState<TypedVan>(van === null ? NEW_VAN : typedVan(van));
  const [missing, setMissing] = useState(false);
  const set = <K extends keyof TypedVan>(key: K, value: TypedVan[K]): void => setTyped((now) => ({ ...now, [key]: value }));
  const save = (event: FormEvent): void => {
    event.preventDefault();
    if (typed.name.trim() === '') return setMissing(true);
    onSave(typed);
  };
  const usable = depots.filter((one) => one.active || one.id === typed.depotId);
  return (
    <Over title={van === null ? t('shared.setup.van.new', 'New van') : t('shared.setup.van.change', 'Change {name}', { name: van.name })} closeLabel={t('shared.setup.close', 'Close')} onClose={onClose}>
      <form onSubmit={save} noValidate>
        <div className="body">
          <div className="dvv-two">
            <Text label={t('shared.setup.van.name', 'Name')} value={typed.name} onText={(value) => set('name', value)} maxLength={80} placeholder={t('shared.setup.van.nameSuch', 'White van')} autoFocus />
            <Text label={t('shared.setup.van.plate', 'Number plate')} value={typed.plate} onText={(value) => set('plate', value)} maxLength={20} dir="ltr" />
            <Text label={t('shared.setup.van.most', 'How many stops fit into it?')} hint={t('shared.setup.van.mostWhy', 'With one stop more, the round says so. Empty: no limit.')} value={typed.maxStops} onText={(value) => set('maxStops', value.replace(/\D/g, '').slice(0, 3))} inputMode="numeric" placeholder="25" />
            {usable.length < 2 ? null : (
              <label className="dvv-field">
                <span>{t('shared.setup.van.depot', 'Starts at')}</span>
                <Pick label={t('shared.setup.van.depot', 'Starts at')} value={typed.depotId} options={[{ value: '', label: t('shared.setup.van.anyDepot', 'Any depot') }, ...usable.map((one) => ({ value: one.id, label: depotName(t, one) }))]} onPick={(value) => set('depotId', value)} />
              </label>
            )}
          </div>
          <Check label={t('shared.setup.van.heavy', 'It may weigh more than 2.8 t when full')} checked={typed.heavy} onCheck={(on) => set('heavy', on)} />
          {missing && typed.name.trim() === '' ? (
            <p role="alert" className="dvv-in-danger">
              {t('shared.setup.van.missing', 'It needs a name, so that everybody knows which one is meant.')}
            </p>
          ) : null}
          {trouble === null ? null : <Refused title={trouble} />}
        </div>
        <footer>
          {onUnused === undefined ? null : (
            <Btn look="g" icon="archive" disabled={busy} onClick={onUnused} style={{ marginInlineEnd: 'auto' }}>
              {t('shared.setup.van.unused', 'No longer in use')}
            </Btn>
          )}
          <Btn onClick={onClose}>{t('shared.setup.leave', 'Go back')}</Btn>
          <Btn look="p" type="submit" icon="check" disabled={busy}>
            {t('shared.setup.save', 'Save')}
          </Btn>
        </footer>
      </form>
    </Over>
  );
}
