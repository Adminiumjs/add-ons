/** THE THREE QUESTIONS OF THE FIRST TAB: switch on, end, and the terms members say yes to. */
import { useState, type ReactNode } from 'react';

import { Alert, Button, Checkbox, Dialog, DialogBody, DialogFooter, DialogHeader, Field, Stack, Textarea, useLocaleTag, type AddOnTranslate } from '../shared/host.ts';
import { appNamed } from '../shared/apps.ts';
import { count } from '../shared/cash.ts';
import { HERE, Rich, Strong } from '../shared/Rich.tsx';
import type { Rate, Reward } from './back.ts';
import { Hero } from './Hero.tsx';
import type { Earning } from './read.ts';

interface Shared {
  t: AddOnTranslate;
  saving: boolean;
  failed: string | null;
  onClose: () => void;
}
const Failed = ({ failed }: { failed: string | null }): ReactNode => (failed === null ? null : <Alert tone="danger" role="alert" title={failed} />);

export function Asks({ t, rate, rewards, apps, currency, saving, failed, terms, onClose, onYes }: Shared & { rate: Rate; rewards: readonly Reward[]; apps: readonly Earning[]; currency: string | null | undefined; terms: string; onYes: () => void }): ReactNode {
  const locale = useLocaleTag();
  const [read, setRead] = useState(false);
  const [shows, setShows] = useState(false);
  const names = new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format([...new Set(apps.map((app) => (app.app === null ? app.label : appNamed(app.app))))]);
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())} size="md">
      <DialogHeader title={t('points.on.title', 'Switch points on?')} closeLabel={t('shared.close', 'Close')} />
      <DialogBody>
        <Stack gap="md">
          <Failed failed={failed} />
          <span className="text-body-sm">{names === '' ? t('points.on.bodyNoApp', 'From now on, members earn on finished orders as soon as an app gives points. Nobody is a member yet: each guest says yes first.') : t('points.on.body', 'From now on, members earn on finished orders in {apps}. Nobody is a member by this: each guest says yes first.', { apps: names })}</span>
          <Hero t={t} rate={rate} rewards={rewards} currency={currency} />
          <Stack direction="row" gap="sm" align="center">
            <Checkbox id="points-terms-read" checked={read} onCheckedChange={setRead} />
            <label htmlFor="points-terms-read" className="text-body-sm">{t('points.on.read', 'I have read the terms guests say yes to.')}</label>
          </Stack>
          {shows ? <span className="text-body-sm text-fg-muted" style={{ whiteSpace: 'pre-line' }}>{terms}</span> : <span><Button variant="link" size="sm" onClick={() => setShows(true)}>{t('points.on.show', 'Read them here')}</Button></span>}
        </Stack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>{t('points.cancel', 'Cancel')}</Button>
        <Button variant="primary" disabled={!read} loading={saving} onClick={onYes}>{t('points.switchOn', 'Switch on')}</Button>
      </DialogFooter>
    </Dialog>
  );
}

export function EndDialog({ t, out, last, saving, failed, onClose, onYes }: Shared & { out: number | null; last: string | null; onYes: () => void }): ReactNode {
  const locale = useLocaleTag();
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())} size="md">
      <DialogHeader title={t('points.end.ask', 'End the program?')} closeLabel={t('shared.close', 'Close')} />
      <DialogBody>
        <Stack gap="md">
          <Failed failed={failed} />
          <span className="text-body-sm">{t('points.end.stop', 'Guests stop earning at once, in every app.')}</span>
          <span className="text-body-sm">
            {last === null ? <Rich text={t('points.end.stayOpen', 'The {n} points out there stay good. Guests can still swap them.', { n: HERE[0] })} parts={[<Strong key="n">{count(out, locale)}</Strong>]} /> : <Rich text={t('points.end.stay', 'The {n} points out there stay good. The last of them end on {day}. Until then guests can still swap them.', { n: HERE[0], day: HERE[1] })} parts={[<Strong key="n">{count(out, locale)}</Strong>, <Strong key="day">{last}</Strong>]} />}
          </span>
          <span className="text-body-sm text-fg-muted">{t('points.end.again', 'You can switch it on again. Points go on where they stopped.')}</span>
        </Stack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>{t('points.end.keep', 'Keep it')}</Button>
        <Button variant="destructive" loading={saving} onClick={onYes}>{t('points.end.do', 'End the program')}</Button>
      </DialogFooter>
    </Dialog>
  );
}

export function Terms({ t, terms, edits, saving, failed, onClose, onSave }: Shared & { terms: string; edits: boolean; onSave: (terms: string) => void }): ReactNode {
  const [typed, setTyped] = useState(terms);
  const empty = typed.trim() === '';
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())} size="lg">
      <DialogHeader title={t('points.terms.title', 'What members say yes to')} closeLabel={t('shared.close', 'Close')} />
      <DialogBody>
        <Stack gap="md">
          <Failed failed={failed} />
          {edits ? (
            <Field label={t('points.terms.text', 'The terms')} hint={t('points.terms.hint', 'A change counts for whoever says yes from now on. Members keep the terms they said yes to: tell them of a change yourself.')} {...(empty ? { error: t('points.terms.needed', 'Members have to say yes to something.') } : {})}>
              <Textarea value={typed} rows={12} error={empty} onChange={(event) => setTyped(event.target.value)} />
            </Field>
          ) : (
            <span className="text-body-sm" style={{ whiteSpace: 'pre-line' }}>{terms}</span>
          )}
        </Stack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>{edits ? t('points.cancel', 'Cancel') : t('shared.close', 'Close')}</Button>
        {edits ? <Button variant="primary" disabled={empty || typed === terms} loading={saving} onClick={() => onSave(typed.trim())}>{t('points.save', 'Save')}</Button> : null}
      </DialogFooter>
    </Dialog>
  );
}
