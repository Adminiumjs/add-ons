/**
 * THE ANSWERS TO HEALTH QUESTIONS: how many there are, and nothing else.
 *
 * The rows are in a table no screen of this add-on may read, whoever is
 * signed in. Adminium counts them for whoever may read this add-on's answers
 * and writes each look down, so the count is asked for on this tab alone.
 */
import type { ReactNode } from 'react';

import { Alert, Card, Link, Stack, useAccess } from '../shared/host.ts';
import type { TabProps } from '../shared/slot.ts';

/** Where who opened whose record is listed, for whoever looks after privacy. */
export const READ_TRAIL = '/studio/privacy/records';

export function HealthAnswers({ t, form, summary }: TabProps): ReactNode {
  const access = useAccess();
  if (access.ready && !access.canRead('answers')) return <Alert tone="info" title={t('answers.health.refused', 'You may not see how many health answers there are.')} />;
  const count = form.state === 'draft' ? 0 : (summary?.total ?? null);
  return (
    <Stack gap="md">
      <Card padded>
        <Stack gap="sm">
          <span className="text-[24px] font-bold">{count === null ? '…' : t('answers.health.count', '{count, plural, one {# health answer} other {# health answers}}', { count })}</span>
          <span className="text-body text-fg-muted">{t('answers.health.where', 'Open them from the person, in the app.')}</span>
        </Stack>
      </Card>
      <Alert
        tone="info"
        title={t('answers.health.noList', 'There is no list here')}
        body={t('answers.health.noListBody', 'A health answer opens only from the person it belongs to, for the people the app lets read it. Nobody reads one through Forms, whatever their role.')}
      />
      <span className="text-body-sm text-fg-muted">
        {t('answers.health.trail', 'Every opening is written down: who, whose and when, never what it says.')} <Link to={READ_TRAIL}>{t('answers.health.trailLink', 'Who opened what')}</Link>
      </span>
    </Stack>
  );
}
