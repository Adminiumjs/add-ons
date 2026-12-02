/**
 * A PRINTED CARD SOLD AT THE COUNTER: the code on the card is typed or
 * scanned, and the card is loaded with the value printed on it and made
 * active. The person at the counter holds the card, so they need not read
 * any code in Adminium: Adminium finds the card by the code typed, and the
 * ledger checks it again.
 */
import { useState, type ReactNode } from 'react';

import { Alert, Button, Field, Input, KeyValueList, SegmentedControl, SheetFooter, Stack, Textarea, asDataError, money, useLocaleTag, useWrite, type AddOnTranslate, type DataError } from '../shared/host.ts';
import { SheetPane } from '../shared/SheetPane.tsx';
import { Fixes, blankToNull, wrongOf, type Wrong } from './form.tsx';

const NOTE_MAX = 200;

/** What a refused activation says, on the field it belongs to. */
export function activationRefused(t: AddOnTranslate, error: DataError): Wrong {
  const fields = error.details?.['fields'] as Readonly<Record<string, { code?: unknown }>> | undefined;
  if (error.code === 'VALIDATION_FAILED' && fields?.['card_code']?.code === 'unknown') return { card_code: t('issue.activate.unknown', 'No card has this code. Check it and try again.') };
  if (error.code !== 'POSTING_REFUSED') return wrongOf(t, error);
  switch (error.details?.['reason']) {
    case 'used-up':
      return { card_code: t('issue.activate.already', 'This card is already active.') };
    case 'void':
      return { card_code: t('issue.activate.void', 'This card was cancelled. It cannot be sold.') };
    case 'expired':
      return { card_code: t('issue.activate.expired', 'This card has expired. It cannot be sold.') };
    case 'not-valid':
      return { card_code: t('issue.activate.noFace', 'This card has no printed amount. Load it by hand under Gift card.') };
    case 'not-allowed':
      return { '': t('issue.activate.notNow', 'Cards cannot be activated right now, or its amount is outside what a card may hold. Ask a manager.') };
    default:
      return wrongOf(t, error);
  }
}

interface Done {
  label: string;
  amount: string;
}

export function ActivateTab({ t, onDone }: { t: AddOnTranslate; onDone: () => void }): ReactNode {
  const locale = useLocaleTag();
  const activations = useWrite('card_activations');
  const [code, setCode] = useState('');
  const [paidBy, setPaidBy] = useState('cash');
  const [note, setNote] = useState('');
  const [wrong, setWrong] = useState<Wrong>({});
  const [done, setDone] = useState<Done | null>(null);

  const save = async (): Promise<void> => {
    if (activations.saving) return;
    if (code.trim() === '') {
      setWrong({ card_code: t('issue.activate.codeNeeded', 'Type or scan the code on the card.') });
      return;
    }
    setWrong({});
    try {
      const reply = await activations.create({ card_code: code.trim(), paid_by: paidBy, note: blankToNull(note) });
      setDone({ label: String(reply.row['label'] ?? ''), amount: String(reply.row['amount'] ?? '') });
      setCode('');
      setNote('');
    } catch (caught) {
      setWrong(activationRefused(t, asDataError(caught)));
    }
  };

  if (done !== null) {
    return (
      <>
        <SheetPane>
          <Stack gap="md">
            <Alert tone="pos" role="status" title={t('issue.activate.done', 'Card activated')} body={t('issue.activate.doneBody', 'It can be spent from now on.')} />
            <KeyValueList
              items={[
                ...(done.label === '' ? [] : [{ label: t('issue.activate.card', 'Card'), value: <span dir="ltr">{`•••• ${done.label}`}</span> }]),
                ...(done.amount === '' ? [] : [{ label: t('issue.activate.holds', 'Holds'), value: <span dir="ltr">{money(done.amount, locale)}</span> }]),
              ]}
            />
          </Stack>
        </SheetPane>
        <SheetFooter>
          <Button variant="secondary" onClick={() => setDone(null)}>
            {t('issue.activate.another', 'Activate another')}
          </Button>
          <Button variant="primary" onClick={() => onDone()}>
            {t('issue.done', 'Done')}
          </Button>
        </SheetFooter>
      </>
    );
  }

  const on = (field: string): { error?: string } => (wrong[field] === undefined ? {} : { error: wrong[field] });
  return (
    <>
      <SheetPane>
        <Stack gap="md">
          <Fixes t={t} wrong={wrong} />
          <Input
            label={t('issue.activate.code', 'Code on the card')}
            hint={t('issue.activate.codeHint', 'Scan its QR code, or type the code under it.')}
            value={code}
            maxLength={64}
            dir="ltr"
            required
            onChange={(event) => setCode(event.target.value)}
            // A scanner types the code and presses Enter.
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void save();
              }
            }}
            {...on('card_code')}
          />
          <Field label={t('issue.card.paidBy', 'Paid by')} hint={t('issue.card.paidHint', 'Recorded as sold at the counter · Nothing is charged here')}>
            <SegmentedControl
              value={paidBy}
              onValueChange={setPaidBy}
              options={[
                { value: 'cash', label: t('issue.card.cash', 'Cash') },
                { value: 'card', label: t('issue.card.byCard', 'Card') },
                { value: 'other', label: t('issue.card.other', 'Other') },
              ]}
            />
          </Field>
          <Field label={t('issue.cards.note', 'Note')} hint={t('issue.noteHint', 'For staff only.')} {...on('note')}>
            <Textarea value={note} maxLength={NOTE_MAX} rows={2} onChange={(event) => setNote(event.target.value)} />
          </Field>
        </Stack>
      </SheetPane>
      <SheetFooter>
        <Button variant="primary" loading={activations.saving} onClick={() => void save()}>
          {t('issue.activate.save', 'Activate the card')}
        </Button>
      </SheetFooter>
    </>
  );
}
