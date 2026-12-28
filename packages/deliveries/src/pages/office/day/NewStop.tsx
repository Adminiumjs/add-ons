/** A stop typed by hand: an order that came by phone. */
import { useState, type FormEvent, type ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import { amountOf, bothWays } from '../../../import/clean.ts';
import { NOTHING_TYPED, type Typed } from '../common/acts.ts';
import { Btn, Over, Text } from '../common/parts.tsx';

export function NewStop({ t, day, windowMinutes, busy, amount, onClose, onSave }: { t: AddOnTranslate; day: string; windowMinutes: number; busy: boolean; amount: boolean; onClose: () => void; onSave: (typed: Typed) => void }): ReactNode {
  const [typed, setTyped] = useState<Typed>({ ...NOTHING_TYPED, day });
  const [missing, setMissing] = useState(false);
  const [money, setMoney] = useState<'odd' | 'either' | null>(null);
  const set = (key: keyof Typed) => (value: string) => setTyped((now) => ({ ...now, [key]: value }));
  const start = (value: string): void =>
    setTyped((now) => {
      // The end follows by the length the shop gives its windows, until somebody types another.
      const [h = 0, m = 0] = value.split(':').map(Number);
      const end = Math.min(h * 60 + m + windowMinutes, 23 * 60 + 59);
      return { ...now, from: value, to: value === '' ? '' : `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}` };
    });
  const save = (event: FormEvent): void => {
    event.preventDefault();
    if (typed.name.trim() === '' || typed.line1.trim() === '' || typed.town.trim() === '') return setMissing(true);
    // Read as the pasted lists are. "1.250" is a thousand or one and a quarter, and nobody but whoever typed it knows.
    const amount = typed.open.trim() === '' ? null : amountOf(typed.open, null);
    if (typed.open.trim() !== '' && (amount === null || amount.unsure || amount.value.length > 14)) return setMoney(amount === null || !amount.unsure ? 'odd' : 'either');
    onSave({ ...typed, open: amount?.value ?? '' });
  };
  return (
    <Over title={t('day.stop.title', 'New stop')} closeLabel={t('shared.office.close', 'Close')} onClose={onClose}>
      <form onSubmit={save} noValidate>
        <div className="body">
          <div className="dvo-two">
            <Text label={t('day.stop.name', 'Name')} value={typed.name} onText={set('name')} maxLength={120} autoFocus wide />
            <Text label={t('day.stop.street', 'Street and number')} value={typed.line1} onText={set('line1')} maxLength={200} wide />
            <Text label={t('day.stop.postcode', 'Postcode')} value={typed.postcode} onText={set('postcode')} maxLength={20} dir="ltr" />
            <Text label={t('day.stop.town', 'Town')} value={typed.town} onText={set('town')} maxLength={120} />
            <Text label={t('day.stop.phone', 'Phone')} value={typed.phone} onText={set('phone')} maxLength={40} inputMode="tel" dir="ltr" />
            <Text label={t('day.stop.mail', 'Mail')} value={typed.email} onText={set('email')} maxLength={254} inputMode="email" dir="ltr" />
            <Text label={t('day.stop.reference', 'Reference')} value={typed.reference} onText={set('reference')} maxLength={80} />
            <Text label={t('day.stop.parcels', 'Parcels')} value={typed.parcels} onText={(value) => set('parcels')(value.replace(/\D/g, ''))} inputMode="numeric" />
            <Text label={t('day.stop.day', 'Wanted on')} value={typed.day} onText={set('day')} type="date" />
            <div className="dvo-row" style={{ alignItems: 'flex-end' }}>
              <Text label={t('day.stop.from', 'From')} value={typed.from} onText={start} type="time" />
              <Text label={t('day.stop.to', 'To')} value={typed.to} onText={set('to')} type="time" />
            </div>
            {amount ? <Text label={t('day.stop.open', 'Still to collect')} value={typed.open} onText={(value) => (setMoney(null), set('open')(value.replace(/[^\d.,]/g, '')))} inputMode="decimal" /> : null}
            <Text label={t('day.stop.note', 'Note for the driver')} value={typed.note} onText={set('note')} maxLength={500} wide area />
          </div>
          {money === null ? null : (
            <p role="alert" className="dvo-in-danger">
              {money === 'odd' ? t('day.stop.open.odd', 'What is still to collect cannot be read as an amount.') : t('day.stop.open.either', '{typed} can be read in two ways. Write it with two figures at the end: {small} or {big}.', { typed: typed.open, ...bothWays(typed.open) })}
            </p>
          )}
          {missing ? (
            <p role="alert" className="dvo-in-danger">
              {t('day.stop.missing', 'A name, a street and a town are needed.')}
            </p>
          ) : null}
        </div>
        <footer>
          <Btn onClick={onClose}>{t('shared.office.cancel', 'Go back')}</Btn>
          <Btn look="p" type="submit" icon="plus" disabled={busy}>
            {t('day.stop.save', 'Add the stop')}
          </Btn>
        </footer>
      </form>
    </Over>
  );
}
