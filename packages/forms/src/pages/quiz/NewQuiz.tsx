/**
 * A NEW QUIZ, ASKED FOR BY AN APP (CR-FORMS-3).
 *
 *   /add-ons/forms/forms/quizzes/new?from=<path>&context=<words>&title=<words>
 *
 * A lesson in an app has no quiz yet: the app opens this, the person says
 * "Make the quiz", and a draft quiz is made (its key made here, as every new
 * form's is) and the person goes back to `from` with `form=<key>` added. The
 * app links it to the lesson under its own grants, then opens it by its key.
 * Nothing is made by following the link alone: a link somebody sends can make
 * no row.
 */
import { useState, type ReactNode } from 'react';

import { Icon } from '../builder/parts.tsx';
import { draftValues, newSlug, randomKey } from '../forms/newForm.ts';
import { Button, Card, EmptyState, Stack, asDataError, useAccess, useLocaleTag, useNavigate, useSearch, useWrite, type AddOnTranslate } from '../shared/host.ts';
import { useServerLanguages } from '../shared/languages.ts';
import { PageFrame } from '../shared/PageFrame.tsx';
import { listAt } from '../shared/paths.ts';
import { refusal } from '../shared/refusal.ts';
import { asJson } from '../shared/row.ts';
import { useToast } from '../shared/toast.ts';
import { backWith, openedOf, routeTo, shownWords, TITLE_MAX } from './opened.ts';

export function NewQuiz({ t }: { t: AddOnTranslate }): ReactNode {
  const search = useSearch({ strict: false });
  const access = useAccess();
  const locale = useLocaleTag();
  const offered = useServerLanguages();
  const navigate = useNavigate();
  const write = useWrite('forms');
  const toast = useToast();
  const [making, setMaking] = useState(false);
  const opened = openedOf(search);
  const title = shownWords(search['title'], TITLE_MAX);
  const heading = t('builder.quiz.newTitle', 'New quiz');

  if (opened === null) {
    return (
      <PageFrame t={t} title={heading} backTo={listAt('quiz')} testId="forms-new-quiz">
        <EmptyState title={t('builder.quiz.newNoLesson', 'A quiz is made from a lesson')} body={t('list.empty.quizzes.body', 'Add one from a lesson in your course.')} />
      </PageFrame>
    );
  }

  const make = async (): Promise<void> => {
    setMaking(true);
    try {
      const key = randomKey();
      const values = draftValues(t, 'quiz', locale, newSlug('quiz'), () => key, offered);
      // The lesson's own words name it, where the app gave them.
      const definition = values['definition'] as unknown as { defaultLanguage: string } & Record<string, unknown>;
      const named = title === null ? values : { ...values, name: title, definition: asJson({ ...definition, title: { [definition.defaultLanguage]: title } }) };
      await write.create(named);
      await navigate(routeTo(backWith(opened.from, key)));
    } catch (caught) {
      toast(refusal(t, asDataError(caught)).message, 'error');
    } finally {
      setMaking(false);
    }
  };

  const mayMake = access.ready && access.canCreate('forms');
  return (
    <PageFrame t={t} title={heading} loading={!access.ready} refused={access.ready && !access.canCreate('forms')} testId="forms-new-quiz">
      <Card padded>
        <Stack gap="md">
          <span className="text-body text-fg">
            {opened.context === null ? t('builder.quiz.newFor', 'Make a new quiz for this lesson?') : t('builder.quiz.newForNamed', 'Make a new quiz for {lesson}?', { lesson: opened.context })}
          </span>
          <span className="text-body-sm text-fg-muted">{t('builder.quiz.newBody', 'It starts as a draft with no questions. You go back to the lesson, which links it; open it from there to write its questions and key.')}</span>
          <Stack direction="row" gap="sm" wrap>
            <Button variant="primary" iconLeft={<Icon name="plus" />} loading={making} disabled={!mayMake} onClick={() => void make()}>
              {t('builder.quiz.make', 'Make the quiz')}
            </Button>
            <Button variant="secondary" onClick={() => void navigate(routeTo(opened.from))}>
              {t('builder.quiz.back', 'Back to the lesson')}
            </Button>
          </Stack>
        </Stack>
      </Card>
    </PageFrame>
  );
}
