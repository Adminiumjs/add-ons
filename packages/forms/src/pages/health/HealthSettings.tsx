/**
 * THE SETTINGS OF HEALTH QUESTIONS: the app they are for, the consent they are
 * answered under, the rules nobody changes here, and Tell, off for good.
 *
 * In place of a form's settings column: health answers become no row, tell
 * nobody, thank nobody and have no limits of their own, so none of a form's
 * sections is drawn.
 */
import type { ReactNode } from 'react';

import { wordIn } from '../builder/draft.ts';
import { Icon } from '../builder/parts.tsx';
import type { HealthApp } from '../builder/status.ts';
import type { Builder } from '../builder/store.ts';
import { Select, Switch, Textarea, type AddOnTranslate } from '../shared/host.ts';
import { isRightToLeft } from '../shared/languages.ts';
import type { FormRow } from '../shared/row.ts';
import { publishedConsent, setApp, setConsent } from './consent.ts';
import { Rules } from './rules.tsx';

/** The most a consent says (`@adminium/add-on-contracts/forms`). */
const CONSENT_MAX = 2000;

function Part({ title, note, children }: { title: string; note?: string; children: ReactNode }): ReactNode {
  return (
    <section className="flex flex-col gap-3 border-b border-border px-4 py-4">
      <span className="flex flex-col">
        <span className="text-[13px] font-bold">{title}</span>
        {note === undefined ? null : <span className="text-[11.5px] text-fg-subtle">{note}</span>}
      </span>
      {children}
    </section>
  );
}

export function HealthSettings({ t, form, builder, mayEdit, apps }: { t: AddOnTranslate; form: FormRow; builder: Builder; mayEdit: boolean; apps: readonly HealthApp[] | null }): ReactNode {
  const d = builder.draft.definition;
  const health = d.health;
  if (health === undefined) return null;
  const lang = builder.editing;
  const live = publishedConsent(form.published);
  const app = apps?.find((one) => one.app === health.app);
  const listed = [...(apps ?? []).map((one) => ({ value: one.app, label: one.name }))];
  // An app that asks no longer, or one not known yet, is still the one these are for.
  if (health.app !== '' && app === undefined) listed.push({ value: health.app, label: health.app });
  const reworded = live !== null && health.version !== live.version;
  return (
    <aside aria-label={t('builder.settings', 'Form settings')} className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
      <span className="flex border-b border-border px-4 py-3.5 text-[14px] font-bold">{t('builder.settings', 'Form settings')}</span>
      <Part title={t('builder.health.app', 'Used by')} note={t('builder.health.appNote', 'The app whose people answer. Once the questions were live it stays: the answers are that app’s.')}>
        <Select
          aria-label={t('builder.health.app', 'Used by')}
          value={health.app}
          disabled={!mayEdit || live !== null}
          options={[...(health.app === '' ? [{ value: '', label: t('builder.health.pick', 'Pick an app') }] : []), ...listed]}
          onChange={(event) => builder.change((draft) => ({ ...draft, definition: setApp(draft.definition, event.target.value) }))}
        />
      </Part>
      <Part title={t('builder.health.consent', 'Consent')} note={t('builder.health.version', 'Version {n}. Asked for before any answer is kept.', { n: health.version })}>
        <span dir={isRightToLeft(lang) ? 'rtl' : 'ltr'} className="flex flex-col gap-1.5">
          <Textarea
            aria-label={t('builder.health.consentWords', 'What people agree to')}
            rows={5}
            maxLength={CONSENT_MAX}
            disabled={!mayEdit}
            value={wordIn(health.consent, lang)}
            onChange={(event) => {
              const text = event.target.value;
              builder.change((draft) => ({ ...draft, definition: setConsent(draft.definition, lang, text, form.published) }));
            }}
          />
        </span>
        <span className="flex items-start gap-2.5">
          <span className="mt-px size-[18px] shrink-0 rounded-sm border-[1.5px] border-border-strong bg-surface" aria-hidden="true" />
          <bdi className="text-[13px] leading-relaxed">{wordIn(health.consent, lang, d.defaultLanguage)}</bdi>
        </span>
        <span className="flex items-center gap-1.5 text-[11.5px] text-fg-subtle">
          <Icon name="lock" />
          {t('builder.health.unticked', 'Always starts unticked. People tick it themselves, or go on without answering.')}
        </span>
        {reworded ? (
          <span role="status" className="text-[12.5px] font-semibold text-warn">
            {t('builder.health.reworded', 'New words make a new version. Once published, everybody is asked again when they next confirm or change their answers. Until then the answers they gave stay, under the words they agreed to.')}
          </span>
        ) : null}
      </Part>
      <Part title={t('builder.health.rules', 'The rules of this kind')} note={t('builder.health.rulesNote', 'Kept by Adminium. No switch changes them.')}>
        <Rules t={t} app={app} />
      </Part>
      <Part title={t('builder.s.tell', 'Tell')}>
        <Switch label={t('builder.health.tell', 'Send each answer by e-mail')} checked={false} disabled onCheckedChange={() => undefined} />
        <span className="text-[12.5px] text-fg-muted">{t('builder.health.tellNever', 'Health answers are never sent by e-mail. Open them from the person, in the app.')}</span>
      </Part>
    </aside>
  );
}
