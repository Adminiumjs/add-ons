/**
 * A QUIZ'S ANSWERS, BY ATTEMPT (CR-FORMS-2, comp P9 A2).
 *
 * Each go a student hands in is one row of the answers table, written by
 * Adminium's quiz door: when it was handed in, its score and what it was out
 * of, and — where the door says so — which go it was, whether it passed, and
 * whether an essay waits for a teacher. The rows are the ones the reader
 * reaches: a teacher sees the goes at their own courses' quizzes and no
 * other (LA18), so this page cuts nothing itself.
 *
 * No student is named: the answers row names nobody. A student's goes, by
 * name, are on the app's grading screen.
 */
import type { ReactNode } from 'react';

import { Alert, Card, DataTable, EmptyState, StatusPill, Stack, useAccess, useLocaleTag, useRecords, type DataRow, type TableColumn } from '../shared/host.ts';
import type { TabProps } from '../shared/slot.ts';

/** The most goes the page lists at once. */
export const ATTEMPTS_SHOWN = 199;
const COLUMNS = ['id', 'submitted_at', 'score', 'score_of', 'attempt', 'passed', 'essay_waiting'];

const numberOf = (value: unknown): number | null => {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
};
const yesNo = (value: unknown): boolean | null => (value === true || value === 1 || value === '1' || value === 'true' ? true : value === false || value === 0 || value === '0' || value === 'false' ? false : null);

/** A score as people read it: no needless decimals. */
export function scoreWords(score: unknown, of: unknown, locale: string): string | null {
  const [got, out] = [numberOf(score), numberOf(of)];
  if (got === null) return null;
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  return out === null ? format.format(got) : `${format.format(got)} / ${format.format(out)}`;
}

export function QuizAnswers({ t, form }: TabProps): ReactNode {
  const access = useAccess();
  const locale = useLocaleTag();
  const read = useRecords('answers', { filter: [{ column: 'form_id', op: 'eq', value: form.id }], sort: [{ column: 'submitted_at', direction: 'desc' }], pageSize: ATTEMPTS_SHOWN, columns: COLUMNS, enabled: access.ready && access.canRead('answers') });
  const when = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const dash = <span className="text-fg-subtle">—</span>;

  if (access.ready && !access.canRead('answers')) return <Alert tone="info" title={t('answers.quiz.refused', 'You may not read the answers to this quiz.')} />;

  const columns: TableColumn[] = [
    { key: 'attempt', label: t('answers.quiz.attempt', 'Attempt'), render: (row: DataRow) => (numberOf(row['attempt']) === null ? dash : <span className="font-mono">{String(numberOf(row['attempt']))}</span>) },
    {
      key: 'submitted_at',
      label: t('answers.quiz.handedIn', 'Handed in'),
      render: (row: DataRow) => {
        const at = typeof row['submitted_at'] === 'string' ? Date.parse(row['submitted_at']) : NaN;
        return Number.isNaN(at) ? dash : <span className="font-mono">{when.format(at)}</span>;
      },
    },
    {
      key: 'score',
      label: t('answers.quiz.scored', 'Scored'),
      render: (row: DataRow) => {
        const words = scoreWords(row['score'], row['score_of'], locale);
        return words === null ? dash : <span className="font-mono">{words}</span>;
      },
    },
    {
      key: 'passed',
      label: t('answers.quiz.passed', 'Passed'),
      render: (row: DataRow) => {
        const passed = yesNo(row['passed']);
        if (yesNo(row['essay_waiting']) === true) return <StatusPill status="waiting" tone="neutral">{t('answers.quiz.notYet', 'Not yet')}</StatusPill>;
        return passed === null ? dash : passed ? <StatusPill status="passed" tone="pos">{t('answers.quiz.yes', 'Passed')}</StatusPill> : <StatusPill status="failed" tone="danger">{t('answers.quiz.no', 'Not passed')}</StatusPill>;
      },
    },
    {
      key: 'essay_waiting',
      label: t('answers.quiz.essay', 'Essay'),
      render: (row: DataRow) => {
        const waiting = yesNo(row['essay_waiting']);
        return waiting === true ? <StatusPill status="waiting" tone="warn">{t('answers.quiz.waiting', 'Waiting')}</StatusPill> : waiting === false ? <span className="text-fg-muted">{t('answers.quiz.marked', 'Marked')}</span> : dash;
      },
    },
  ];

  return (
    <Stack gap="md">
      <span className="text-body-sm text-fg-muted">{t('answers.quiz.lead', 'Scores by attempt, as Adminium scored each go. Only the quizzes of courses you may see are here; a student’s goes, by name, are on the course’s grading screen.')}</span>
      <Card padded={false}>
        <DataTable
          columns={columns}
          rows={read.rows}
          loading={!access.ready || read.loading}
          empty={<EmptyState compact title={t('answers.quiz.none', 'No attempt handed in yet')} body={t('answers.quiz.noneBody', 'Each go a student hands in shows here, scored.')} />}
          cardsBelow={680}
        />
      </Card>
      {read.hasMore ? <span className="text-body-sm text-fg-muted">{t('answers.quiz.more', 'Showing the {count} newest.', { count: ATTEMPTS_SHOWN })}</span> : null}
    </Stack>
  );
}
