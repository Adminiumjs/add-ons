// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetStatus, STATUS } from '../builder/status.ts';
import { resetBuilders, SAVE_DELAY_MS } from '../builder/store.ts';
import { resetWorld, seed, world, type Call } from '../testing/host.tsx';
import { formRow, summary } from '../testing/rows.ts';

const { default: Forms } = await import('../forms/index.tsx');

type Row = Record<string, string | number | boolean | null>;
const words = (text: string) => ({ 'en-US': text });
const KEY = '7d1f0c52-5a7e-4c1b-9d41-3b8f2a0e6c11';
const definition = {
  v: 1,
  kind: 'health',
  languages: ['en-US'],
  defaultLanguage: 'en-US',
  title: words('Before your class'),
  questions: [{ id: 'q1', kind: 'short', label: words('Anything we should know?') }],
  ending: { kind: 'words', words: words('Thank you.') },
  health: { app: 'fitness', consent: words('I agree.'), version: 1 },
};
const healthRow = (more: Partial<Row> = {}): Row => ({
  id: KEY,
  name: 'Before your class',
  slug: 'health-k3x9qz',
  kind: 'health',
  state: 'draft',
  definition: JSON.stringify(definition),
  settings: '{}',
  published: null,
  published_at: null,
  updated_at: '2026-11-03T10:00:00.000Z',
  closed_at: null,
  ...more,
});
const LIVE = { state: 'live', published: JSON.stringify({ definition, settings: {} }), published_at: '2026-11-03T10:00:00.000Z' };
const FITNESS = { app: 'fitness', name: 'Fitness Studio', days: 30, months: 12 };

/** What Adminium says; `health` left out, as an older one does. */
function answer(health: unknown = [FITNESS]): void {
  world.api = (_method, path) => (path === STATUS ? { data: { mail: { sends: false, blocked: 'no-mail-server' }, reach: { state: 'reachable' }, notice: true, publicOrigin: 'https://studio.example.test', websites: [], roles: [], ...(health === undefined ? {} : { health }) } } : {});
}
const settle = async (ms = SAVE_DELAY_MS + 50): Promise<void> => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};
const calls = (kind: Call['kind']): Call[] => world.calls.filter((call) => call.kind === kind);
const show = async (splat: string): Promise<void> => {
  world.splat = splat;
  render(<Forms />);
  await settle(10);
};

beforeEach(() => {
  vi.useFakeTimers();
  resetWorld();
  resetStatus();
  resetBuilders();
  answer();
  seed('forms', [healthRow(), formRow(2, { slug: 'visit', title: 'Visit' })]);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the list', () => {
  it('has a tab for them where an app asks health questions, counting no answer', async () => {
    await show('forms/_health');
    expect(screen.getByRole('tab', { name: /Health/ }).textContent).toContain('1');
    expect(screen.getByText('Its answers are not listed here')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Before your class' }).getAttribute('href')).toBe(`/add-ons/forms/forms/_health/${KEY}`);
    // Each look at that figure is written down: none is made for a list.
    expect(calls('summary').map((call) => call.key)).not.toContain(KEY);
  });

  it('shows no trace of them where no app asks any, nor on an Adminium that does not say', async () => {
    for (const none of [[], undefined]) {
      cleanup();
      resetStatus();
      answer(none === undefined ? undefined : none);
      if (none === undefined) world.api = (_method, path) => (path === STATUS ? { data: { mail: {}, reach: { state: 'reachable' }, notice: true, websites: [], roles: [] } } : {});
      seed('forms', [formRow(2, { slug: 'visit', title: 'Visit' })]);
      await show('forms');
      expect(screen.queryByRole('tab', { name: /Health/ })).toBeNull();
    }
  });

  it('makes a draft for an app, once its rules were read, with a consent and no settings', async () => {
    await show('forms/_health');
    fireEvent.click(screen.getByRole('button', { name: 'New health questions' }));
    const dialog = screen.getByRole('dialog');
    const rules = within(dialog).getByRole('list', { name: 'The rules of this kind' });
    expect(within(rules).getAllByRole('listitem')).toHaveLength(5);
    expect(rules.textContent).toContain('30 days');
    expect(rules.textContent).toContain('12 months');
    expect(calls('create')).toEqual([]);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
    await settle(10);
    const made = calls('create')[0]!.values as Row & { definition: typeof definition; settings: unknown };
    expect(made).toMatchObject({ kind: 'health', state: 'draft', name: 'Health questions', settings: {} });
    expect(made.definition.health).toMatchObject({ app: 'fitness', version: 1 });
    expect(made.definition.health.consent['en-US']).toContain('I agree');
    expect(world.navigated.at(-1)!.to).toBe(`/add-ons/forms/forms/_health/${String(made['id'])}`);
  });
});

describe('the builder', () => {
  it('has two tabs, no address, no preview, no row an answer becomes and nobody to tell', async () => {
    await show(`forms/_health/${KEY}`);
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Questions1', 'Answers']);
    expect(screen.queryByRole('button', { name: 'Preview' })).toBeNull();
    const settings = screen.getByRole('complementary', { name: 'Form settings' });
    for (const never of ['Each answer becomes', 'After sending', 'Limits', 'Agreement tick']) expect(settings.textContent, never).not.toContain(never);
    const tell = within(settings).getByLabelText('Send each answer by e-mail');
    expect((tell as HTMLInputElement).disabled).toBe(true);
    // Nothing of an answer is mailed, so no mail is said to wait.
    expect(document.body.textContent).not.toContain('No mail goes out yet');
    // A short answer asks for no name and no address.
    fireEvent.click(document.querySelector('[data-question="q1"]') as HTMLElement);
    expect(screen.queryByLabelText('It asks for')).toBeNull();
  });

  it('is not opened by a form’s address, nor a form by its', async () => {
    await show('forms/health-k3x9qz');
    expect(screen.getByText('This form is not here')).toBeTruthy();
    cleanup();
    await show('forms/_health/2');
    expect(screen.getByText('These health questions are not here')).toBeTruthy();
  });

  it('raises the version with the words of the consent, saves it, and says that everybody is asked again', async () => {
    seed('forms', [healthRow(LIVE)]);
    await show(`forms/_health/${KEY}`);
    expect(screen.getByText('Version 1. Asked for before any answer is kept.')).toBeTruthy();
    // The app stays once its people may have answered.
    expect((screen.getByLabelText('Used by') as HTMLSelectElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('What people agree to'), { target: { value: 'I agree, and more.' } });
    expect(screen.getByText('Version 2. Asked for before any answer is kept.')).toBeTruthy();
    expect(screen.getByText(/everybody is asked again/)).toBeTruthy();
    await settle();
    expect((calls('update').at(-1)!.values as { definition: typeof definition }).definition.health).toEqual({ app: 'fitness', consent: words('I agree, and more.'), version: 2 });
  });

  it('goes live under the slug it has, which is told to nobody', async () => {
    await show(`forms/_health/${KEY}`);
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await settle(10);
    const { values } = calls('move')[0]!.values as { values: Row };
    expect(values).not.toHaveProperty('slug');
    expect(values).toMatchObject({ published: { definition: { kind: 'health', health: { app: 'fitness', version: 1 } }, settings: {} } });
    expect(world.toasts.at(-1)!.title).toBe('Health questions published. The app asks them from now on.');
  });

  it('is not published for an app that asks none, nor beside another set for the same app', async () => {
    answer([]);
    await show(`forms/_health/${KEY}`);
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await settle(10);
    expect(screen.getByText(/Pick the app these questions are for/)).toBeTruthy();
    expect(calls('move')).toEqual([]);

    cleanup();
    resetStatus();
    resetBuilders();
    answer();
    seed('forms', [healthRow(), healthRow({ id: 'other', name: 'The old ones', slug: 'health-other', ...LIVE })]);
    await show(`forms/_health/${KEY}`);
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await settle(10);
    expect(screen.getByText(/“The old ones” already asks for this app/)).toBeTruthy();
    expect(calls('move')).toEqual([]);
  });
});

describe('the answers', () => {
  it('are a number: no list, no row read, and the count asked for on this tab alone', async () => {
    seed('forms', [healthRow(LIVE)]);
    world.summaries = { [KEY]: summary(12) };
    await show(`forms/_health/${KEY}`);
    expect(calls('summary')).toEqual([]);
    cleanup();
    await show(`forms/_health/${KEY}/answers`);
    expect(screen.getByText('12 health answers')).toBeTruthy();
    expect(screen.getByText('There is no list here')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByRole('link', { name: 'Who opened what' }).getAttribute('href')).toBe('/studio/privacy/records');
    expect(world.calls.filter((call) => (call.kind === 'list' || call.kind === 'get') && call.table !== 'forms')).toEqual([]);
  });
});
