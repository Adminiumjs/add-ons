/**
 * WHERE EACH SCREEN OF THIS ADD-ON LIVES IN THE DASHBOARD.
 *
 * One code page, `forms`, holds every screen: the dashboard opens the page the
 * first segment after `/add-ons/forms/` names and hands it the rest
 * (`routeOf`). A form is `/add-ons/forms/forms/<slug>[/share|/answers]`, a
 * survey `/add-ons/forms/forms/surveys/<slug>[/share|/results|/invitations]`.
 *
 * Adminium's own mails and bells link to these same addresses:
 * `/add-ons/forms/forms/<slug>/answers?answer=<id>`,
 * `/add-ons/forms/forms/surveys/<slug>/results?answer=<id>` and
 * `/add-ons/forms/forms/<slug>?settings=limits`. A page ref must be the
 * add-on's key or start with it, so there is no page `surveys`: a survey is
 * a path inside `forms`, and no form may take the slug `surveys` (nor `api`).
 *
 * A quiz is `/add-ons/forms/forms/quizzes/<key>[/answers]`, by its row's KEY,
 * not its slug: an app links a quiz by key (`assignments.form_id`) and opens
 * it from a lesson by that key, and a quiz's slug is never served. No form
 * takes the slug `quizzes` (`builder/slug.ts`).
 */
export const ADD_ON = 'forms';
/** The code page's ref: the add-on's key, the one ref every add-on may use. */
export const PAGE = 'forms';
/** The path segment surveys live under, inside the page. */
export const SURVEYS = 'surveys';
/** The path segment quizzes live under, inside the page. */
export const QUIZZES = 'quizzes';

/**
 * The path segment health questions live under. No form can take it as its
 * link name (a link name holds no `_`), so no address of a form changes.
 */
export const HEALTH = '_health';

export type Kind = 'form' | 'survey' | 'quiz' | 'health';
export type FormTab = 'questions' | 'share' | 'answers';
export type SurveyTab = 'questions' | 'share' | 'results' | 'invitations';
export type QuizTab = 'questions' | 'answers';
export type HealthTab = 'questions' | 'answers';

const BASE = `/add-ons/${ADD_ON}/${PAGE}`;
const slugPart = (slug: string): string => encodeURIComponent(slug);

/** The list, on its forms, surveys or quizzes tab. */
export const listAt = (kind: Kind): string => (kind === 'survey' ? `${BASE}/${SURVEYS}` : kind === 'quiz' ? `${BASE}/${QUIZZES}` : kind === 'health' ? `${BASE}/${HEALTH}` : BASE);
/** A form or a survey by its slug, a quiz and health questions by their key, on one of its tabs (the questions when none). */
export function formAt(kind: Kind, slug: string, tab?: FormTab | SurveyTab | QuizTab | HealthTab): string {
  const at = kind === 'survey' ? `${BASE}/${SURVEYS}/${slugPart(slug)}` : kind === 'quiz' ? `${BASE}/${QUIZZES}/${slugPart(slug)}` : kind === 'health' ? `${BASE}/${HEALTH}/${slugPart(slug)}` : `${BASE}/${slugPart(slug)}`;
  return tab === undefined || tab === 'questions' ? at : `${at}/${tab}`;
}
/** A kind no address outside the app serves: opened by its row's key, its slug told to nobody. */
export const byKey = (kind: Kind): boolean => kind === 'quiz' || kind === 'health';
/** Where a form's own screens are: a quiz and health questions by their key, any other by its slug. */
export const pathKeyOf = (form: { kind: Kind; id: string; slug: string }): string => (byKey(form.kind) ? form.id : form.slug);
/** The address a new quiz made from an app is asked for at. */
export const NEW_QUIZ = 'new';
/** The generated page that keeps how long answers are kept. */
export const SETTINGS = '/p/forms-settings';
