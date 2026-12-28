/** Around the pages: who the visitor is, five things to try, and the menu each person has. */
import { Component, Suspense, useEffect, useState, useSyncExternalStore, type ComponentType, type ReactNode } from 'react';

import { JOBS, MESSAGES, PLACES, SHIFT_TEMPLATES } from '../src/pages/shared/paths.ts';
import { TABLES } from '../src/manifest/index.ts';
import { SCREENS } from '../src/manifest/pages.ts';
import type { Doc } from '../src/manifest/words.ts';
import { go, goBack, setState, useDemo } from './host.tsx';
import type { Page } from './pages.ts';
import { opens, PARTS, STEPS, VISITORS, WHERE, type Part, type Stage, type Step } from './stage.ts';
import shipped from '../translations/index.json';
import { WORDS, type Words } from './words.ts';
import manifestWords from './titles.ts';

const refOf = (path: string): string => path.split('/')[3] ?? '';
const titleOf = (ref: string, locale: string): string => {
  const page = SCREENS.find((one) => one['ref'] === ref);
  const english = (page?.['titles'] as Record<string, string> | undefined)?.['en-US'] ?? ref;
  return manifestWords(locale)[english] ?? english;
};

/** The short lists Adminium itself makes: shown, not changed. */
const LISTS: Readonly<Record<string, { table: string; columns: readonly string[] }>> = {
  [PLACES]: { table: 'places', columns: ['name', 'week_starts'] },
  [JOBS]: { table: 'jobs', columns: ['name'] },
  [SHIFT_TEMPLATES]: { table: 'shift_templates', columns: ['name', 'starts', 'ends', 'break_minutes'] },
  [MESSAGES]: { table: 'messages', columns: ['kind', 'person_id', 'status'] },
};
function List({ stage, path, words }: { stage: Stage; path: string; words: Words }): ReactNode {
  const { table, columns } = LISTS[path]!;
  const doc = TABLES.find((one) => one['ref'] === table)!;
  const label = (of: Doc): string => (of['label'] as Record<string, string>)['en-US']!;
  const shown = columns.map((name) => (doc['columns'] as Doc[]).find((one) => one['ref'] === name)!);
  return (
    <>
      <h1>{(doc['labelPlural'] as Record<string, string>)['en-US']}</h1>
      <p className="dk-quiet">{words.list}</p>
      <div className="dk-scroll">
        <table className="dk-table">
          <thead>
            <tr>
              {shown.map((column) => (
                <th key={String(column['ref'])} scope="col">
                  {label(column)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {stage.kernel.tables[table]!.map((row) => (
              <tr key={String(row['id'])}>
                {columns.map((name) => (
                  <td key={name}>{String(row[name] ?? '')}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className="dk-btn is-secondary" onClick={goBack}>
        {words.back}
      </button>
    </>
  );
}

/** A page that breaks says so, and the rest of the demo goes on. */
class Kept extends Component<{ words: Words; children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };
  static getDerivedStateFromError(): { broken: boolean } {
    return { broken: true };
  }
  override render(): ReactNode {
    return this.state.broken ? <Nothing words={this.props.words} /> : this.props.children;
  }
}
const Nothing = ({ words }: { words: Words }): ReactNode => (
  <div className="dk-empty" data-part="nothing">
    <b>{words.only}</b>
    <p>{words.onlyBody}</p>
    <button type="button" className="dk-btn is-secondary" onClick={goBack}>
      {words.back}
    </button>
  </div>
);

export function App({ stage, pages }: { stage: Stage; pages: Readonly<Record<string, Page>> }): ReactNode {
  const { part, path, locale, toasts } = useDemo();
  useSyncExternalStore(stage.listen, () => stage.turn);
  const [turn, setTurn] = useState(0);
  const [folded, setFolded] = useState(() => window.innerWidth < 720);
  const [dark, setDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  const words = WORDS[locale] ?? WORDS['en-US']!;
  const done = stage.done();
  const out = done.has('publish');

  useEffect(() => {
    document.documentElement.dataset['theme'] = dark ? 'dark' : 'light';
  }, [dark]);
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale.startsWith('ar') ? 'rtl' : 'ltr';
  }, [locale]);
  useEffect(() => {
    const timer = setInterval(() => stage.tick(), 20_000);
    return () => clearInterval(timer);
  }, [stage]);

  const be = (next: Part, to = VISITORS[next].pages[0]!, search: Readonly<Record<string, string>> = {}): void => {
    setState({ part: next });
    go(to, search, true);
  };
  const begin = (step: Step): void => {
    const { part: whose, path: where, ahead } = WHERE[step];
    setTurn(turn + 1);
    be(whose, where, ahead === undefined ? {} : { week: stage.week(ahead) });
    window.scrollTo(0, 0);
    if (window.innerWidth < 720) setFolded(true);
  };
  const again = (): void => {
    stage.begin(locale);
    setTurn(turn + 1);
    setState({ toasts: [] });
    be('planner');
  };
  const Shown = pages[refOf(path)] as ComponentType | undefined;
  const allowed = opens(VISITORS[part].roles, path);
  // Only the languages the pages themselves are written in.
  const tags = Object.keys(WORDS).filter((tag) => shipped.languages.includes(tag));
  return (
    <>
      <header className="dm-bar">
        <p>{words.note}</p>
        <label>
          <span>{words.as}</span>
          <select value={part} onChange={(event) => be(event.target.value as Part)}>
            {PARTS.map((one) => (
              <option key={one} value={one}>
                {words.part[one]}
              </option>
            ))}
          </select>
        </label>
        {tags.length < 2 ? null : (
          <select aria-label={words.language} value={locale} onChange={(event) => setState({ locale: event.target.value })}>
            {tags.map((tag) => (
              <option key={tag} value={tag}>
                {WORDS[tag]!.name}
              </option>
            ))}
          </select>
        )}
        <button type="button" onClick={() => setDark(!dark)}>
          {dark ? words.light : words.dark}
        </button>
        <button type="button" onClick={again}>
          {words.again}
        </button>
      </header>
      <section className="dm-steps" aria-label={words.steps}>
        <button type="button" aria-expanded={!folded} onClick={() => setFolded(!folded)}>
          <b>{words.steps}</b> {done.size}/{STEPS.length}
        </button>
        {folded ? null : (
          <ol>
            {STEPS.map((step) => (
              <li key={step} className={done.has(step) ? 'done' : ''}>
                <button type="button" onClick={() => begin(step)}>
                  {done.has(step) ? '✓ ' : ''}
                  {step === 'file' && stage.thisMonth() ? words.thisMonth : words.step[step]}
                </button>
              </li>
            ))}
          </ol>
        )}
        {out ? <p role="status">{words.told}</p> : null}
      </section>
      <div className={VISITORS[part].pages.length === 1 ? 'dm-frame one' : 'dm-frame'}>
        {VISITORS[part].pages.length === 1 ? null : (
          <nav className="dm-menu" aria-label="Staff rota">
            {VISITORS[part].pages.map((one) => (
              <button key={one} type="button" {...(refOf(one) === refOf(path) ? { 'aria-current': 'page' as const } : {})} onClick={() => go(one)}>
                {titleOf(refOf(one), locale)}
              </button>
            ))}
          </nav>
        )}
        <main>
          <Kept key={`${String(turn)} ${part} ${locale} ${path}`} words={words}>
            <Suspense fallback={<div className="dk-skeleton" style={{ height: 120 }} />}>{!allowed ? <Nothing words={words} /> : LISTS[path] !== undefined ? <List stage={stage} path={path} words={words} /> : Shown === undefined ? <Nothing words={words} /> : <Shown />}</Suspense>
          </Kept>
        </main>
      </div>
      <div className="dm-toasts" role="status">
        {toasts.map((toast) => (
          <p key={toast.id} className={toast.variant === 'error' || toast.variant === 'danger' ? 'bad' : ''}>
            {toast.title}
          </p>
        ))}
      </div>
    </>
  );
}
