/**
 * WHAT A QUIZ'S SCREENS SAY ABOVE ITS QUESTIONS (comp P9 A1, CD206):
 *
 * - opened from an app: "Opened from: B1 Evenings › Unit 4 › Unit 4 check ·
 *   Back to the lesson", on every tab of the quiz;
 * - what a quiz is: "Kind: Quiz. Quizzes open only inside the course; the
 *   forms page never serves them.";
 * - once a go was drawn: the questions and the key are locked, with
 *   "Make a copy" to change them (a new draft quiz with the same questions and
 *   key, opened at once, still knowing the way back).
 */
import { useState, type ReactNode } from 'react';

import { newSlug, randomKey } from '../forms/newForm.ts';
import { Alert, Button, asDataError, useNavigate, useWrite, type AddOnTranslate, type DataValue } from '../shared/host.ts';
import { formAt } from '../shared/paths.ts';
import { refusal } from '../shared/refusal.ts';
import { asJson, type FormRow } from '../shared/row.ts';
import { useToast } from '../shared/toast.ts';
import { Icon } from '../builder/parts.tsx';
import { wordIn, type Draft } from '../builder/draft.ts';
import { fitKey } from './key.ts';
import { writeKey, type QuizKeyState } from './keyStore.ts';
import { openedSearch, routeTo, type Opened } from './opened.ts';

/** "Opened from …", with the way back. */
export function OpenedBanner({ t, opened }: { t: AddOnTranslate; opened: Opened }): ReactNode {
  const navigate = useNavigate();
  return (
    <span role="note" className="flex flex-wrap items-center gap-2 rounded-lg bg-info-soft px-3 py-2 text-[12.5px] text-info">
      <Icon name="graduation-cap" />
      {opened.context === null ? (
        <span className="font-semibold">{t('builder.quiz.openedFromApp', 'Opened from a lesson')}</span>
      ) : (
        <span>
          {t('builder.quiz.openedFrom', 'Opened from:')} <bdi className="font-bold">{opened.context}</bdi>
        </span>
      )}
      <span aria-hidden="true">·</span>
      <Button variant="link" size="sm" onClick={() => void navigate(routeTo(opened.from))}>
        {t('builder.quiz.back', 'Back to the lesson')}
      </Button>
    </span>
  );
}

/** What a quiz is, under its title. */
export function KindLine({ t }: { t: AddOnTranslate }): ReactNode {
  return <span className="text-body-sm text-fg-muted">{t('builder.quiz.kindLine', 'Kind: Quiz. Quizzes open only inside the course; the forms page never serves them.')}</span>;
}

/** The values of a copy of a quiz: a new draft with the same questions. */
export function copyValues(t: AddOnTranslate, form: FormRow, draft: Draft, key: string, slug: string): Record<string, DataValue> {
  const d = draft.definition;
  const title = wordIn(d.title, d.defaultLanguage) || form.name;
  const named = t('builder.quiz.copyTitle', '{title} (copy)', { title }).slice(0, 200);
  const definition = { ...d, title: Object.fromEntries(Object.entries(d.title).map(([lang, words]) => [lang, t('builder.quiz.copyTitle', '{title} (copy)', { title: words ?? '' }).slice(0, 200)])) };
  return { id: key, kind: 'quiz', slug, name: named, state: 'draft', definition: asJson(definition), settings: asJson(draft.settings) };
}

/** "Questions and answers are locked", and the copy that changes them. */
export function LockNote({ t, form, draft, quiz, opened }: { t: AddOnTranslate; form: FormRow; draft: Draft; quiz: QuizKeyState; opened: Opened | null }): ReactNode {
  const write = useWrite('forms');
  const navigate = useNavigate();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const copy = async (): Promise<void> => {
    setBusy(true);
    try {
      const key = randomKey();
      await write.create(copyValues(t, form, draft, key, newSlug('quiz')));
      const fit = fitKey(draft.definition, quiz.kd);
      if (fit.key !== null) await writeKey(key, fit.key);
      toast(t('builder.quiz.copied', 'Copy made. Change it, then link it to the lesson in place of this one.'));
      await navigate({ to: formAt('quiz', key), search: openedSearch(opened) });
    } catch (caught) {
      toast(refusal(t, asDataError(caught)).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Alert
      tone="warn"
      title={t('builder.quiz.locked', 'Questions and answers are locked because students have started.')}
      body={t('builder.quiz.lockedBody', 'Make a copy to change them. Nothing of a go already taken changes.')}
      action={
        <Button variant="secondary" size="sm" loading={busy} iconLeft={<Icon name="copy" />} onClick={() => void copy()}>
          {t('builder.quiz.copy', 'Make a copy')}
        </Button>
      }
    />
  );
}
