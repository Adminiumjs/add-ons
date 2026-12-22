/**
 * THE RULES OF HEALTH QUESTIONS, in words: fixed by Adminium for the kind,
 * with no switch here that changes one. Each is kept by the server whatever
 * this add-on does, so this list promises nothing of its own.
 */
import type { ReactNode } from 'react';

import { Icon } from '../builder/parts.tsx';
import type { HealthApp } from '../builder/status.ts';
import type { AddOnTranslate } from '../shared/host.ts';

export function rulesOf(t: AddOnTranslate, app: HealthApp | undefined): string[] {
  return [
    t('builder.health.rule.who', 'Answered only by somebody signed in to the app, or by a child’s guardian.'),
    t('builder.health.rule.consent', 'Under a consent of their own: never ticked for them, and never a condition of anything.'),
    t('builder.health.rule.never', 'Never mailed, exported, searched, or shown to the assistant.'),
    t('builder.health.rule.read', 'Read only through the app, by the people it lets read them. Each opening is written down.'),
    app === undefined
      ? t('builder.health.rule.gone', 'Deleted when the consent is taken back, soon after nothing in the app holds them any more, and within a year of the last time they were confirmed.')
      : t('builder.health.rule.goneAfter', 'Deleted when the consent is taken back, {days} days after the last thing in the app that holds them ended, and {months} months after they were last confirmed.', { days: app.days, months: app.months }),
  ];
}

export function Rules({ t, app }: { t: AddOnTranslate; app: HealthApp | undefined }): ReactNode {
  return (
    <ul aria-label={t('builder.health.rules', 'The rules of this kind')} className="flex list-none flex-col gap-2 rounded-lg bg-surface-2 px-3 py-3">
      {rulesOf(t, app).map((rule) => (
        <li key={rule} className="flex items-start gap-2 text-[12.5px] text-fg-muted">
          <span className="mt-px shrink-0 text-fg-subtle" aria-hidden="true">
            <Icon name="lock" />
          </span>
          <span className="min-w-0 flex-1">{rule}</span>
        </li>
      ))}
    </ul>
  );
}
