/**
 * A BATCH OF PRINTED GIFT CARDS: so many cards of one amount, for a counter
 * that sells them in person. One save makes the batch and every card of it,
 * or nothing. The cards are either active at once (paid for already) or
 * inactive until each is sold, when the counter activates it by its code.
 *
 * NO CODE IS SHOWN HERE. The codes are on the printed sheet only, which
 * Adminium draws: the save hands its maker one print of the sheet, whatever
 * their role reads; after that, a role that reads codes prints it again.
 */
import { useState, type ReactNode } from 'react';

import { toUnits } from '../../units.ts';
import { Alert, Button, Field, KeyValueList, NumberInput, SegmentedControl, SheetFooter, Stack, Textarea, asDataError, money, useDocument, useLocaleTag, useRecords, useWrite, type AddOnTranslate, type OnceValue } from '../shared/host.ts';
import { refusal } from '../shared/refusal.ts';
import { useRole } from '../shared/role.ts';
import { SheetPane } from '../shared/SheetPane.tsx';
import { Fixes, blankToNull, positive, wrongOf, type Wrong } from './form.tsx';
import { onceOf } from './Result.tsx';

/** The most cards one batch makes (the ledger's own limit). */
export const CARD_BATCH_MAX = 200;
/** Cards to a printed sheet. */
export const PER_SHEET = 10;
const PICKS = ['10', '25', '50'];
const NOTE_MAX = 200;

interface Made {
  batch: string;
  count: number;
  amount: string;
  active: boolean;
  /** The one print the save handed its maker; spent by the first print. */
  once: OnceValue | null;
}

export function CardBatchTab({ t, head, onDone }: { t: AddOnTranslate; head?: ReactNode; onDone: () => void }): ReactNode {
  const locale = useLocaleTag();
  const role = useRole();
  const batches = useWrite('card_batches');
  const documents = useDocument();
  const settings = useRecords('settings', { pageSize: 1, columns: ['card_min', 'card_max', 'cards_paused'] });
  const [count, setCount] = useState('');
  const [amount, setAmount] = useState('');
  const [when, setWhen] = useState('later');
  const [paidBy, setPaidBy] = useState('cash');
  const [note, setNote] = useState('');
  const [wrong, setWrong] = useState<Wrong>({});
  const [made, setMade] = useState<Made | null>(null);
  const [printed, setPrinted] = useState(false);
  const [said, setSaid] = useState<string | null>(null);

  const limits = settings.rows[0];
  const [low, high] = [limits?.['card_min'] ?? null, limits?.['card_max'] ?? null];
  const paused = [true, 1, '1', 'true'].includes(limits?.['cards_paused'] as never);
  const many = /^\d+$/.test(count) ? Number(count) : 0;
  const now = when === 'now';

  const check = (): Wrong => {
    const found: Record<string, string> = {};
    if (!/^\d+$/.test(count) || many < 1 || many > CARD_BATCH_MAX) found['count'] = t('issue.cards.countRange', 'From 1 to {max}', { max: CARD_BATCH_MAX });
    const units = toUnits(amount, 4);
    if (!positive(amount) || units === null) found['amount'] = t('issue.card.amountNeeded', 'Enter an amount above zero.');
    else if ((low !== null && units < (toUnits(low, 4) ?? 0n)) || (high !== null && units > (toUnits(high, 4) ?? units))) found['amount'] = t('issue.card.amountRange', 'From {min} to {max}', { min: money(low, locale), max: money(high, locale) });
    return found;
  };

  const save = async (): Promise<void> => {
    if (batches.saving || made !== null) return;
    const found = check();
    setWrong(found);
    if (Object.keys(found).length > 0) return;
    try {
      const reply = await batches.create({ count: many, amount, active: now, paid_by: now ? paidBy : null, note: blankToNull(note) });
      setMade({ batch: String(reply.row['id'] ?? ''), count: many, amount, active: now, once: onceOf(reply.once, 'card_batches') });
    } catch (caught) {
      const error = asDataError(caught);
      // While the till's cards are being brought in, no card is made.
      setWrong(error.code === 'POSTING_REFUSED' && error.details?.['reason'] === 'not-allowed' && paused ? { '': t('issue.card.paused', 'Gift cards are being brought in from the till. Try again when that has finished.') } : wrongOf(t, error));
    }
  };

  const print = async (): Promise<void> => {
    if (made === null) return;
    setSaid(null);
    // The save's own print, once; after it, the reader's role decides.
    const once = printed ? null : made.once;
    try {
      await documents.open('gift-card-sheet', 'card_batches', made.batch, { print: true, ...(once === null ? {} : { once: once.print }) });
      setPrinted(true);
    } catch (caught) {
      setSaid(refusal(t, asDataError(caught), 'print').message);
    }
  };

  if (made !== null) {
    const sheets = Math.ceil(made.count / PER_SHEET);
    // A reader who reads no code has the one print the save handed them, and no other.
    const last = !role.readsCode && (printed || made.once === null);
    return (
      <>
        <SheetPane>
          <Stack gap="md">
            <Alert
              tone="pos"
              role="status"
              title={t('issue.cards.made', '{count, plural, one {# gift card made} other {# gift cards made}}', { count: made.count })}
              body={made.active ? t('issue.cards.madeActive', 'Each is active and holds its amount.') : t('issue.cards.madeLater', 'Each stays inactive until it is sold. Activate a card when you sell it.')}
            />
            <KeyValueList
              items={[
                { label: t('issue.cards.each', 'Each worth'), value: <span dir="ltr">{money(made.amount, locale)}</span> },
                { label: t('issue.cards.sheets', 'Sheets to print'), value: t('issue.cards.sheetCount', '{n, plural, one {# sheet of A4} other {# sheets of A4}}', { n: sheets }) },
              ]}
            />
            {last ? (
              <Alert tone="warn" role="status" title={printed ? t('issue.cards.printedOnce', 'Printed. Only a manager can print these cards again.') : t('issue.cards.askToPrint', 'Ask a manager to print these cards.')} />
            ) : (
              <Alert tone="info" title={t('issue.cards.printHint', 'The codes are on the printed sheet only. Print on A4 at 100%, then cut along the marks.')} />
            )}
            {said === null ? null : <Alert tone="danger" role="alert" title={said} />}
          </Stack>
        </SheetPane>
        <SheetFooter>
          <Button variant="secondary" loading={documents.opening} disabled={last} onClick={() => void print()}>
            {t('issue.cards.print', 'Print the cards')}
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
          {head}
          <Fixes t={t} wrong={wrong} />
          <NumberInput label={t('issue.batch.count', 'How many')} value={count} onChange={setCount} whole required hint={t('issue.cards.countRange', 'From 1 to {max}', { max: CARD_BATCH_MAX })} {...on('count')} />
          <Stack direction="row" gap="sm" wrap>
            {PICKS.map((pick) => (
              <Button key={pick} variant={amount === pick ? 'primary' : 'secondary'} size="sm" onClick={() => setAmount(pick)}>
                <span dir="ltr">{money(pick, locale)}</span>
              </Button>
            ))}
          </Stack>
          <NumberInput label={t('issue.cards.amount', 'Amount on each card')} value={amount} onChange={setAmount} decimals={2} required {...on('amount')} {...(low === null || high === null ? {} : { hint: t('issue.card.amountRange', 'From {min} to {max}', { min: money(low, locale), max: money(high, locale) }) })} />
          <Field label={t('issue.cards.when', 'Paid for')}>
            <SegmentedControl
              value={when}
              onValueChange={setWhen}
              options={[
                { value: 'later', label: t('issue.cards.later', 'When each is sold') },
                { value: 'now', label: t('issue.cards.now', 'Already, active now') },
              ]}
            />
          </Field>
          {now ? (
            <Field label={t('issue.card.paidBy', 'Paid by')} hint={t('issue.card.paidHint', 'Recorded as sold at the counter · Nothing is charged here')} {...on('paid_by')}>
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
          ) : null}
          <Field label={t('issue.cards.note', 'Note')} hint={t('issue.noteHint', 'For staff only.')} {...on('note')}>
            <Textarea value={note} maxLength={NOTE_MAX} rows={2} onChange={(event) => setNote(event.target.value)} />
          </Field>
          {many > 0 && positive(amount) ? (
            <Alert
              tone="info"
              title={
                now
                  ? t('issue.cards.readBackNow', '{count, plural, one {# card} other {# cards}} of {amount}, active now', { count: many, amount: money(amount, locale) })
                  : t('issue.cards.readBackLater', '{count, plural, one {# card} other {# cards}} of {amount}, inactive until sold', { count: many, amount: money(amount, locale) })
              }
            />
          ) : null}
        </Stack>
      </SheetPane>
      <SheetFooter>
        <Button variant="primary" loading={batches.saving} onClick={() => void save()}>
          {t('issue.cards.save', 'Make the cards')}
        </Button>
      </SheetFooter>
    </>
  );
}
