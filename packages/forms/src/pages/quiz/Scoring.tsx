/**
 * A QUIZ'S SIDE COLUMN (comp P9 A1): the pass mark, the pools and what the
 * whole key comes to, in place of a form's settings — a quiz becomes no row,
 * tells nobody and has no limits of its own: the app's quiz door has its
 * rules (attempts, time, opening and closing).
 *
 * Under them, where the key stands: kept, waiting for a right answer, or
 * refused, and the sample's mark (a key that came with the sample serves no
 * live exam until it is written again).
 */
import type { ReactNode } from 'react';

import { NumberField } from '../builder/fields.tsx';
import { numberOf, type Definition } from '../builder/draft.ts';
import { Alert, Button, Card, Stack, type AddOnTranslate } from '../shared/host.ts';
import { setAsk, setPass, totals } from './key.ts';
import type { QuizKeyState } from './keyStore.ts';

function KeyState({ t, quiz, d }: { t: AddOnTranslate; quiz: QuizKeyState; d: Definition }): ReactNode {
  if (quiz.read === 'failed')
    return (
      <Alert
        tone="danger"
        title={t('builder.quiz.readFailed', 'The answer key could not be read')}
        action={
          <Button variant="secondary" size="sm" onClick={quiz.reload}>
            {t('shared.retry', 'Try again')}
          </Button>
        }
      />
    );
  if (quiz.read === 'loading') return <span className="text-body-sm text-fg-muted">{t('builder.quiz.reading', 'Reading the answer key…')}</span>;
  if (quiz.save === 'incomplete' && quiz.fit.missing.length > 0)
    return (
      <Alert
        tone="warn"
        title={t('builder.quiz.incomplete', 'The key is not complete')}
        body={t('builder.quiz.incompleteBody', '{questions} have no right answer yet. The key is kept once every question has one.', { questions: quiz.fit.missing.map((id) => t('builder.card.number', 'Q{n}', { n: numberOf(d, id) })).join(', ') })}
      />
    );
  if (quiz.save === 'incomplete') return <Alert tone="warn" title={t('builder.quiz.unfit', 'The key does not fit the questions yet')} body={t('builder.quiz.unfitBody', 'Look at the questions marked above.')} />;
  if (quiz.save === 'error')
    return (
      <Alert
        tone="danger"
        title={t('builder.quiz.saveFailed', 'The answer key was not saved')}
        action={
          <Button variant="secondary" size="sm" onClick={() => void quiz.flush()}>
            {t('shared.retry', 'Try again')}
          </Button>
        }
      />
    );
  return <span className="text-body-sm text-fg-muted">{quiz.save === 'saved' ? t('builder.quiz.saved', 'Answer key saved on the server') : t('builder.saving', 'Saving')}</span>;
}

export function Scoring({ t, d, quiz, mayEdit }: { t: AddOnTranslate; d: Definition; quiz: QuizKeyState; mayEdit: boolean }): ReactNode {
  const editing = mayEdit && !quiz.locked && quiz.read === 'ready';
  const sums = totals(d, quiz.kd);
  return (
    <Stack gap="md">
      <Card title={t('builder.quiz.scoring', 'Scoring')} padded>
        <Stack gap="md">
          <NumberField
            t={t}
            label={t('builder.quiz.pass', 'Pass mark')}
            unit="%"
            value={quiz.kd.pass ?? undefined}
            optional
            whole={false}
            min={0}
            max={100}
            disabled={!editing}
            onChange={(value) => quiz.change((kd) => setPass(kd, value ?? null))}
          />
          <span className="text-body-sm text-fg-muted">
            {quiz.kd.pass === null ? t('builder.quiz.passNone', 'No pass mark: a go is scored, never passed or failed.') : t('builder.quiz.passLine', 'A go passes with {pass}% of its points.', { pass: quiz.kd.pass })}
          </span>
          <span className="text-body-sm text-fg-muted">
            {quiz.kd.pools.length === 0
              ? t('builder.quiz.poolsNone', 'Every go asks all {count, plural, one {# question} other {# questions}}. Put questions in a pool on their cards to draw a few of them.', { count: sums.questions })
              : t('builder.quiz.poolsLine', 'Each go asks {asked} of the {count} questions.', { asked: sums.drawn, count: sums.questions })}
          </span>
          {quiz.kd.pools.map((pool, at) => (
            <NumberField
              key={String(at)}
              t={t}
              label={t('builder.quiz.poolAsks', 'Pool {n}: how many of its {count} a go asks', { n: at + 1, count: pool.questions.length })}
              value={pool.ask}
              min={1}
              max={pool.questions.length}
              disabled={!editing}
              onChange={(value) => (value === undefined ? undefined : quiz.change((kd) => setAsk(kd, at, value)))}
            />
          ))}
          <span className="text-body-sm text-fg-muted">{t('builder.quiz.total', 'All questions together: {points, plural, one {# point} other {# points}}.', { points: sums.all })}</span>
        </Stack>
      </Card>
      {quiz.sample ? <Alert tone="warn" title={t('builder.quiz.sample', 'This key came with the sample')} body={t('builder.quiz.sampleBody', 'Write it again before a live exam: until then the quiz opens only for the sample’s own course.')} /> : null}
      <KeyState t={t} quiz={quiz} d={d} />
    </Stack>
  );
}
