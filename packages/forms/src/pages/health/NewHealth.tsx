/**
 * NEW HEALTH QUESTIONS: their name, the app they are for, and the rules they
 * live by, read before anything is made.
 *
 * Offered only where an installed app asks health questions through this
 * add-on. The draft starts with a consent in plain words, to be read and
 * changed before it goes live.
 */
import { useState, type ReactNode } from 'react';

import { languageFor, draftValues, newSlug, randomKey } from '../forms/newForm.ts';
import { startingWords } from '../builder/starting.ts';
import type { HealthApp } from '../builder/status.ts';
import { Button, Dialog, DialogBody, DialogFooter, DialogHeader, Input, Select, Stack, asDataError, useLocaleTag, useNavigate, useWrite, type AddOnTranslate, type DataValue } from '../shared/host.ts';
import { useServerLanguages } from '../shared/languages.ts';
import { formAt } from '../shared/paths.ts';
import { refusal } from '../shared/refusal.ts';
import { asJson } from '../shared/row.ts';
import { useToast } from '../shared/toast.ts';
import { Rules } from './rules.tsx';

/** The values of a new draft of health questions. */
export function healthValues(t: AddOnTranslate, input: { name: string; app: string; locale: string; offered: readonly string[]; key: string; slug: string }): Record<string, DataValue> {
  const values = draftValues(t, 'health', input.locale, input.slug, () => input.key, input.offered);
  const language = languageFor(input.locale, input.offered);
  const definition = values['definition'] as unknown as Record<string, unknown>;
  return {
    ...values,
    name: input.name,
    definition: asJson({ ...definition, title: { [language]: input.name }, health: { app: input.app, consent: { [language]: startingWords(language).consent }, version: 1 } }),
    settings: asJson({}),
  };
}

export function NewHealth({ t, apps, open, onClose }: { t: AddOnTranslate; apps: readonly HealthApp[]; open: boolean; onClose: () => void }): ReactNode {
  const locale = useLocaleTag();
  const offered = useServerLanguages();
  const navigate = useNavigate();
  const write = useWrite('forms');
  const toast = useToast();
  const [name, setName] = useState(() => t('list.health.name', 'Health questions'));
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const app = apps.find((one) => one.app === picked) ?? apps[0];

  const make = async (): Promise<void> => {
    if (app === undefined) return;
    setBusy(true);
    try {
      const key = randomKey();
      await write.create(healthValues(t, { name: name.trim().slice(0, 200), app: app.app, locale, offered, key, slug: newSlug('health') }));
      await navigate({ to: formAt('health', key) });
    } catch (caught) {
      toast(refusal(t, asDataError(caught)).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())} size="md">
      <DialogHeader title={t('list.newHealth', 'New health questions')} closeLabel={t('shared.close', 'Close')} />
      <DialogBody>
        <Stack gap="md">
          <Input label={t('list.column.name', 'Name')} value={name} maxLength={200} onChange={(event) => setName(event.target.value)} />
          <Select label={t('list.health.app', 'Used by')} value={app?.app ?? ''} options={apps.map((one) => ({ value: one.app, label: one.name }))} onChange={(event) => setPicked(event.target.value)} />
          <Rules t={t} app={app} />
        </Stack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          {t('shared.cancel', 'Cancel')}
        </Button>
        <Button variant="primary" loading={busy} disabled={app === undefined || name.trim() === ''} onClick={() => void make()}>
          {t('list.health.create', 'Create')}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
