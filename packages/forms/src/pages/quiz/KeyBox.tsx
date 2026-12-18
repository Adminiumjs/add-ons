/**
 * ONE QUESTION'S POINTS AND ANSWER KEY, ON ITS CARD (comp P9 A1).
 *
 * The key sits in a dashed box with a key icon and says where it is kept:
 * "Kept on the server; students never receive it" (CD199). Closed, it reads
 * the right answer in a line; open, it edits it. A question a person marks
 * (`long`) has no key, only its points. The question's pool is chosen here
 * too: "Always asked", or one of the quiz's pools.
 */
import type { ReactNode } from 'react';

import { NumberField } from '../builder/fields.tsx';
import { Icon } from '../builder/parts.tsx';
import { wordIn, type Lang, type Question } from '../builder/draft.ts';
import { Checkbox, Select, Switch, Textarea, type AddOnTranslate } from '../shared/host.ts';
import { pointsOf, poolOf, setEntry, setPool, type KeyDraft } from './key.ts';
import type { QuizKeyState } from './keyStore.ts';

const choiceWords = (question: Question, id: string, lang: Lang, fallback: Lang): string => {
  if (question.kind !== 'one' && question.kind !== 'several') return id;
  const choice = question.choices.find((one) => one.id === id);
  return choice === undefined ? id : wordIn(choice.label, lang, fallback) || id;
};

/** The right answer in one line, as the closed card reads it. */
export function keyLine(t: AddOnTranslate, question: Question, kd: KeyDraft, lang: Lang, fallback: Lang): string | null {
  const entry = kd.questions[question.id];
  switch (question.kind) {
    case 'one':
      return entry?.right === undefined ? null : choiceWords(question, entry.right, lang, fallback);
    case 'several':
      return (entry?.rights ?? []).length === 0 ? null : (entry?.rights ?? []).map((id) => choiceWords(question, id, lang, fallback)).join(' · ');
    case 'short':
      return (entry?.accepted ?? []).length === 0 ? null : (entry?.accepted ?? []).join(' / ');
    case 'number':
      return entry?.value === undefined || entry.value === null ? null : (entry.tolerance ?? 0) > 0 ? t('builder.quiz.key.numberWithin', '{value}, give or take {tolerance}', { value: entry.value, tolerance: entry.tolerance ?? 0 }) : String(entry.value);
    case 'long':
      return t('builder.quiz.key.byTeacher', 'Marked by a teacher');
    default:
      return null;
  }
}

function KeyEditor({ t, question, quiz, lang, fallback }: { t: AddOnTranslate; question: Question; quiz: QuizKeyState; lang: Lang; fallback: Lang }): ReactNode {
  const entry = quiz.kd.questions[question.id];
  const set = (change: Parameters<typeof setEntry>[2]): void => quiz.change((kd) => setEntry(kd, question.id, change));
  switch (question.kind) {
    case 'one':
      return (
        <Select
          label={t('builder.quiz.key.right', 'Right answer')}
          value={entry?.right ?? ''}
          options={[{ value: '', label: t('builder.quiz.key.pick', 'Pick the right answer') }, ...question.choices.map((choice) => ({ value: choice.id, label: choiceWords(question, choice.id, lang, fallback) }))]}
          onChange={(event) => set(event.target.value === '' ? { right: undefined } : { right: event.target.value })}
        />
      );
    case 'several': {
      const rights = entry?.rights ?? [];
      return (
        <span className="flex flex-col gap-2">
          <span className="text-[12.5px] font-bold">{t('builder.quiz.key.rights', 'Right answers')}</span>
          {question.choices.map((choice) => {
            const id = `forms-key-${question.id}-${choice.id}`;
            return (
              <span key={choice.id} className="flex items-center gap-2">
                <Checkbox id={id} checked={rights.includes(choice.id)} onCheckedChange={(checked) => set({ rights: checked ? [...rights, choice.id] : rights.filter((one) => one !== choice.id) })} />
                <label htmlFor={id} className="text-body-sm">
                  <bdi>{choiceWords(question, choice.id, lang, fallback)}</bdi>
                </label>
              </span>
            );
          })}
          <Switch label={t('builder.quiz.key.partial', 'Part marks: each right pick earns its share, each wrong pick takes one away')} checked={entry?.partial === true} onCheckedChange={(checked) => set({ partial: checked })} />
        </span>
      );
    }
    case 'short':
      return (
        <span className="flex flex-col gap-2">
          <span className="flex flex-col gap-1.5">
            <label htmlFor={`forms-key-${question.id}-accepted`} className="text-[12.5px] font-bold">
              {t('builder.quiz.key.accepted', 'Answers taken as right, one a line')}
            </label>
            <Textarea id={`forms-key-${question.id}-accepted`} rows={3} maxLength={4000} value={(entry?.accepted ?? []).join('\n')} onChange={(event) => set({ accepted: event.target.value.split('\n') })} />
          </span>
          <Switch label={t('builder.quiz.key.case', 'Capital letters must match')} checked={entry?.caseSensitive === true} onCheckedChange={(checked) => set({ caseSensitive: checked })} />
        </span>
      );
    case 'number':
      return (
        <span className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <NumberField t={t} label={t('builder.quiz.key.value', 'Right number')} value={entry?.value ?? undefined} optional whole={false} min={-1e12} max={1e12} onChange={(value) => set({ value: value ?? null })} />
          <NumberField t={t} label={t('builder.quiz.key.tolerance', 'Still right if off by')} value={entry?.tolerance ?? 0} whole={false} min={0} max={1e12} onChange={(value) => set({ tolerance: value ?? 0 })} />
        </span>
      );
    default:
      return null;
  }
}

/** The key box of one question: its points, its pool, and its right answer. */
export function KeyBox({ t, question, quiz, open, mayEdit, lang, fallback }: { t: AddOnTranslate; question: Question; quiz: QuizKeyState; open: boolean; mayEdit: boolean; lang: Lang; fallback: Lang }): ReactNode {
  const line = keyLine(t, question, quiz.kd, lang, fallback);
  const pool = poolOf(quiz.kd, question.id);
  const pools = quiz.kd.pools;
  const editing = open && mayEdit && !quiz.locked;
  return (
    <span className="flex flex-col gap-3 border-t border-border pt-3">
      {editing ? (
        <span className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <NumberField t={t} label={t('builder.quiz.points', 'Points')} value={pointsOf(quiz.kd, question.id)} whole={false} min={0} max={100} onChange={(value) => quiz.change((kd) => setEntry(kd, question.id, { points: value ?? 0 }))} />
          <Select
            label={t('builder.quiz.pool', 'Pool')}
            value={pool === null ? '' : String(pool)}
            options={[
              { value: '', label: t('builder.quiz.pool.always', 'Always asked') },
              ...pools.map((one, at) => ({ value: String(at), label: t('builder.quiz.pool.n', 'Pool {n}: asks {ask} of {count}', { n: at + 1, ask: one.ask, count: one.questions.length }) })),
              { value: String(pools.length), label: t('builder.quiz.pool.new', 'A new pool') },
            ]}
            onChange={(event) => quiz.change((kd) => setPool(kd, question.id, event.target.value === '' ? null : Number(event.target.value)))}
          />
        </span>
      ) : null}
      <span className="flex flex-col gap-2 rounded-lg border border-dashed border-border-strong bg-surface-2 px-3 py-2" data-quiz-key={question.id}>
        <span className="flex flex-wrap items-center gap-2 text-[12.5px]">
          <Icon name="key-round" />
          <span className="font-bold">{t('builder.quiz.key.title', 'Answer key')}</span>
          {editing ? null : line === null ? <span className="font-semibold text-warn">{t('builder.quiz.key.none', 'No right answer yet')}</span> : <bdi className="text-fg">{line}</bdi>}
          <span className="ms-auto text-[11.5px] text-fg-subtle">{t('builder.quiz.key.kept', 'Kept on the server; students never receive it')}</span>
        </span>
        {editing ? <KeyEditor t={t} question={question} quiz={quiz} lang={lang} fallback={fallback} /> : null}
        {editing ? null : (
          <span className="text-[11.5px] text-fg-subtle">
            {t('builder.quiz.points.line', '{points, plural, one {# point} other {# points}}', { points: pointsOf(quiz.kd, question.id) })}
            {pool === null ? null : ` · ${t('builder.quiz.pool.inN', 'in pool {n}', { n: pool + 1 })}`}
          </span>
        )}
      </span>
    </span>
  );
}
