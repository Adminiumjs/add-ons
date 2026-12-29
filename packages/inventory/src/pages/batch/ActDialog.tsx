/**
 * STOP A BATCH, OR LET IT GO AGAIN: one sentence, and what the tap touches.
 *
 * The save is one row and needs nothing the page has worked out: while that
 * is still loading, a batch can be stopped already. A refusal leaves the
 * sentence where it is.
 */
import { useState, type ReactNode } from 'react';

import { Alert, Button, Dialog, DialogBody, DialogFooter, DialogHeader, RadioCard, RadioGroup, SegmentedControl, Select, Skeleton, Stack, Textarea, Field, asDataError, lucideByName, useAppToasts, useLocaleTag, useWrite, type AddOnTranslate } from '../shared/host.ts';
import { amount } from '../shared/amounts.ts';
import { Touch } from '../shared/look.tsx';
import { refusal } from '../shared/refusal.ts';
import { touches, type Facts, type For, type Touches } from './touches.ts';

const NOTE_MAX = 200;
/** More are counted, not named: the list is read in a hurry. */
const NAMED = 3;

export interface Before {
  note: string;
  by: string;
  when: string;
  state: string;
}

export interface ActDialogProps {
  t: AddOnTranslate;
  /** Null while no dialog is open. */
  act: 'stop' | 'go' | null;
  onClose: () => void;
  batch: { id: string; code: string; item: string };
  /** What the rows say now; null while they are read. */
  facts: Facts | null;
  /** The places the batch lies in, by key. */
  places: readonly { value: string; label: string }[];
  /** A place to begin with: only that one is stopped. */
  onlyPlace?: string;
  sold: string | null;
  mayLetGo: boolean;
  /** The sentence it was stopped with, above the one it is let go with. */
  before: Before | null;
}

export function ActDialog(props: ActDialogProps): ReactNode {
  if (props.act === null) return null;
  // A dialog opened again starts empty.
  return <Open key={`${props.act} ${props.batch.id}`} {...props} act={props.act} />;
}

function Open({ t, act, onClose, batch, facts, places, onlyPlace, sold, mayLetGo, before }: ActDialogProps & { act: 'stop' | 'go' }): ReactNode {
  const stop = act === 'stop';
  const toasts = useAppToasts();
  const locale = useLocaleTag();
  const marks = useWrite('batch_marks');
  const [note, setNote] = useState('');
  const [state, setState] = useState<'blocked' | 'waiting'>('blocked');
  const [everywhere, setEverywhere] = useState(onlyPlace === undefined);
  const [place, setPlace] = useState(onlyPlace ?? places[0]?.value ?? '');
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState(false);
  const [said, setSaid] = useState<{ title: string; body?: string } | null>(null);
  const Icon = lucideByName(stop ? 'octagon-x' : 'lock-open');
  const n = (thousandths: number): string => amount(thousandths, locale);
  const at = everywhere ? null : place;
  const what = facts === null ? null : touches(facts, { stop, place: at });

  const save = async (): Promise<void> => {
    setSaid(null);
    if (stop && note.trim() === '') {
      setMissing(true);
      return;
    }
    setBusy(true);
    try {
      await marks.create({ batch_id: batch.id, state: stop ? state : 'clear', note: note.trim() === '' ? null : note.trim(), ...(at === null ? {} : { place_id: at }) });
      toasts.push({
        variant: 'success',
        title: !stop ? t('batch.done.go', 'Batch {code} is good to use again', { code: batch.code }) : state === 'waiting' ? t('batch.done.wait', 'Batch {code} waits for a check', { code: batch.code }) : t('batch.done.stop', 'Batch {code} is stopped', { code: batch.code }),
      });
      onClose();
    } catch (caught) {
      const error = asDataError(caught);
      if (error.code === 'CLIENT_ERROR' || error.code === 'NETWORK_ERROR') {
        setSaid({ title: stop ? t('batch.stop.offline', 'Not saved. The batch is still for sale.') : t('batch.go.offline', 'Not saved. The batch is still stopped.'), body: t('batch.offlineBody', 'The server did not answer. Your sentence is still here.') });
      } else if (error.code === 'POSTING_REFUSED' && ['over-limit', 'too-large'].includes(String(error.details?.['reason']))) {
        setSaid({ title: t('batch.tooMany', 'This batch lies in too many places for one go'), body: t('batch.tooManyBody', 'Choose "Only in one place" and go place by place.') });
      } else setSaid({ title: refusal(t, error).message, body: t('batch.stillHere', 'Your sentence is still here.') });
    } finally {
      setBusy(false);
    }
  };

  const quick = [t('batch.quick.recall', 'Recall'), t('batch.quick.damaged', 'Damaged'), t('batch.quick.wrong', 'Looks or smells wrong')];
  const sentence = (
    <Stack gap="sm">
      <Field label={stop ? t('batch.stop.why', 'What is wrong?') : t('batch.go.found', 'What did you find?')} {...(missing && note.trim() === '' ? { error: t('batch.stop.whyMissing', 'Say in a sentence what is wrong.') } : stop ? { hint: t('batch.stop.whyHint', 'One sentence is enough') } : {})}>
        <Textarea value={note} rows={3} maxLength={NOTE_MAX} disabled={busy} onChange={(event) => setNote(event.target.value)} />
      </Field>
      {stop ? (
        <Stack direction="row" gap="xs" wrap>
          {quick.map((word) => (
            <Button key={word} size="sm" variant="secondary" disabled={busy} onClick={() => setNote((typed) => (typed.trim() === '' ? word : `${word}. ${typed}`).slice(0, NOTE_MAX))}>
              {word}
            </Button>
          ))}
        </Stack>
      ) : null}
    </Stack>
  );
  const where = (
    <Stack gap="sm">
      <Field label={t('batch.where', 'Where')}>
        <RadioGroup value={everywhere ? 'all' : 'one'} onValueChange={(value) => setEverywhere(value === 'all')} aria-label={t('batch.where', 'Where')}>
          <RadioCard value="all" title={t('batch.where.all', 'Everywhere')} />
          <RadioCard value="one" title={t('batch.where.one', 'Only in one place')} />
        </RadioGroup>
      </Field>
      {everywhere ? null : <Select label={t('batch.col.place', 'Place')} value={place} onChange={(event) => setPlace(event.target.value)} options={places} disabled={busy} />}
    </Stack>
  );
  const box = (
    <div className="inb-box" aria-live="polite" aria-busy={what === null}>
      <h3>{t('batch.touch.title', 'What this touches')}</h3>
      {what === null ? (
        <Stack gap="sm">
          <Skeleton height={34} />
          <Skeleton height={34} />
          <Skeleton height={34} />
        </Stack>
      ) : stop ? (
        <Stopped t={t} n={n} what={what} place={at === null ? null : (places.find((one) => one.value === at)?.label ?? '')} sold={sold} />
      ) : (
        <LetGo t={t} n={n} what={what} />
      )}
    </div>
  );

  return (
    <Dialog open onOpenChange={(next) => (next || busy ? undefined : onClose())} size={stop ? 'lg' : 'md'}>
      <DialogHeader icon={<Icon className="size-4" />} tone={stop ? 'danger' : 'pos'} title={stop ? t('batch.stop.title', 'Stop batch {code}', { code: batch.code }) : t('batch.go.title', 'Let batch {code} go again', { code: batch.code })} subtitle={batch.item} closeLabel={t('shared.close', 'Close')} />
      <DialogBody>
        <Stack gap="md">
          {said === null ? null : <Alert tone="danger" role="alert" title={said.title} {...(said.body === undefined ? {} : { body: said.body })} />}
          {stop ? (
            <div className="inb-two">
              <Stack gap="md">
                {sentence}
                <Field label={t('batch.stop.setTo', 'Set it to')}>
                  <SegmentedControl aria-label={t('batch.stop.setTo', 'Set it to')} value={state} disabled={busy} onValueChange={(value) => setState(value === 'waiting' ? 'waiting' : 'blocked')} options={[{ value: 'blocked', label: t('batch.state.blocked', 'Stopped') }, { value: 'waiting', label: t('batch.state.waiting', 'Waiting for a check') }]} />
                </Field>
                {places.length > 1 ? where : null}
              </Stack>
              {box}
            </div>
          ) : (
            <>
              {before === null || before.note === '' ? null : (
                <div className="inb-quote">
                  <p>{before.note}</p>
                  <span className="inb-small">{before.state === 'waiting' ? t('batch.go.heldBy', 'Set to wait by {who}, {when}', { who: before.by, when: before.when }) : t('batch.go.stoppedBy', 'Stopped by {who}, {when}', { who: before.by, when: before.when })}</span>
                </div>
              )}
              {sentence}
              {places.length > 1 && onlyPlace !== undefined ? where : null}
              {box}
            </>
          )}
        </Stack>
      </DialogBody>
      <DialogFooter>
        {stop && !mayLetGo ? <span className="inb-small">{t('batch.onlyManager', 'Only a manager can let it go again.')}</span> : null}
        <Button variant="secondary" disabled={busy} onClick={() => onClose()}>
          {t('shared.cancel', 'Cancel')}
        </Button>
        <Button variant={stop ? 'destructive' : 'primary'} loading={busy} disabled={busy} iconLeft={<Icon className="size-4" />} onClick={() => void save()}>
          {stop ? (state === 'waiting' ? t('batch.stop.wait', 'Hold it for a check') : t('batch.stop.go', 'Stop this batch')) : t('batch.go.go', 'Let it go again')}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

type Say = (thousandths: number) => string;

function Stopped({ t, n, what, place, sold }: { t: AddOnTranslate; n: Say; what: Touches; place: string | null; sold: string | null }): ReactNode {
  const untouched = what.keeps.length === 0 && what.back.length === 0;
  const other = what.others[0];
  return (
    <>
      {place !== null ? (
        <Touch icon="package-x" tone="danger" title={t('batch.touch.stopPlace', '{n} in {place} can’t be sold or used', { n: n(what.qty), place })}>
          {what.rest > 0 ? t('batch.touch.rest', 'The other {n} of this batch stay good to use.', { n: n(what.rest) }) : null}
        </Touch>
      ) : (
        <Touch icon="package-x" tone="danger" title={t('batch.touch.stop', '{n} can’t be sold or used any more', { n: n(what.qty) })}>
          {what.places.map((one) => `${one.place} ${n(one.qty)}`).join(', ')}
        </Touch>
      )}
      <Touch icon="store" tone="neutral" title={t('batch.touch.stay', '{n} of this item stay available', { n: n(Math.max(0, what.availableAfter)) })}>
        {t('batch.touch.stayMore', 'Now it is {n}. If none is left, customers read “out of stock”.', { n: n(Math.max(0, what.availableBefore)) })}
      </Touch>
      {what.keeps.slice(0, NAMED).map((one) => (
        <Touch key={`k ${one.label}`} icon="archive" tone="warn" title={t('batch.touch.keeps', '{order} keeps its {n}, but they are stopped', { order: named(t, one), n: n(one.qty) })}>
          {t('batch.touch.keepsMore', 'They were set aside from this very batch. Give the order others, or let these go again.')}
        </Touch>
      ))}
      <More t={t} list={what.keeps} />
      {what.back.slice(0, NAMED).map((one, index) => (
        <Touch key={`b ${one.label}`} icon="hourglass" tone="warn" title={one.more === true ? t('batch.touch.backMore', '{order} waits for {n} more', { order: named(t, one), n: n(one.qty) }) : t('batch.touch.back', '{order} goes back to waiting for {n}', { order: named(t, one), n: n(one.qty) })}>
          {index === 0 && other !== undefined ? t('batch.touch.other', '{order} gets its {n} from another batch.', { order: named(t, other), n: n(other.qty) }) : null}
        </Touch>
      ))}
      <More t={t} list={what.back} />
      {untouched ? (
        <Touch icon="check" tone="pos" title={t('batch.touch.none', 'No order is touched')}>
          {sold === null ? t('batch.touch.noneMore', 'Nobody has set any aside, and none is sold.') : null}
        </Touch>
      ) : null}
      {sold === null || place !== null ? null : (
        <Touch icon="arrow-up-right" tone="neutral" title={t('batch.touch.sold', '{n} are sold already', { n: sold })}>
          {t('batch.touch.soldMore', 'The page of the batch shows where they went.')}
        </Touch>
      )}
    </>
  );
}

function LetGo({ t, n, what }: { t: AddOnTranslate; n: Say; what: Touches }): ReactNode {
  const kept = what.keeps[0];
  return (
    <>
      <Touch icon="check" tone="pos" title={t('batch.touch.go', '{n} are for sale again', { n: n(what.qty) })}>
        {t('batch.touch.goMore', '{n} of this item are then available.', { n: n(Math.max(0, what.availableAfter)) })}
      </Touch>
      {what.gets.slice(0, NAMED).map((one, index) => (
        <Touch key={`g ${one.label}`} icon="archive" tone="pos" title={t('batch.touch.gets', '{order} gets its {n}', { order: named(t, one), n: n(one.qty) })}>
          {index === 0 ? t('batch.touch.getsMore', 'It has waited longest.') : null}
        </Touch>
      ))}
      <More t={t} list={what.gets} />
      {kept === undefined ? null : <Touch icon="archive" tone="pos" title={t('batch.touch.again', '{order} has its {n} back', { order: named(t, kept), n: n(kept.qty) })} />}
    </>
  );
}

const named = (t: AddOnTranslate, one: For): string => (one.label === '' ? t('batch.touch.somebody', 'An order') : one.label);

function More({ t, list }: { t: AddOnTranslate; list: readonly For[] }): ReactNode {
  return list.length <= NAMED ? null : <div className="inb-small">{t('batch.touch.more', '{n, plural, one {and # more order} other {and # more orders}}', { n: list.length - NAMED })}</div>;
}
