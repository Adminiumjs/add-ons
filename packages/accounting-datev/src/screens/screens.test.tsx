// @vitest-environment happy-dom
/** What this add-on says of its own: its numbers, its accounts, the adviser's yes, and why a document stays out. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DoorsContext, FilesPage, MatchingPage, StartPage } from '@adminium/add-on-books-console';
import type { BooksLine, Company } from '@adminium/add-on-books-console/parts';
import { sampleBooks, type Sample } from '@adminium/add-on-books-console/sample';
import { Refused, resetWorld, world } from '@adminium/add-on-books-console/testing';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TAX_CODES } from '../charts.ts';
import type { FileSettings } from '../contract.ts';
import { readSettings } from '../settings.ts';
import { settings as filledIn } from '../testing/practice.ts';
import { accountingFile } from '../writer.ts';
import { byHand, taxName, usualFor, whyNot } from './accounts.tsx';
import { SettingsContext } from './door.ts';
import { LETTER } from './letter.ts';
import { DATEV } from './service.ts';
import { DATEV_WORDS } from './words.ts';

const line = (name: string, group: string, taxed: boolean, account: string | null = null, taxCode: string | null = null): BooksLine => ({ line: name, group, taxed, rateBp: taxed ? Number(/\.(\d+)$/.exec(name)?.[1] ?? 0) : null, words: { key: name.split(/[.:]/)[0]!, app: null }, account, taxCode }) as BooksLine;
const LINES = (): BooksLine[] => [line('sales.1900', 'sales', true), line('sales.700', 'sales', true), line('tips', 'sales', false), line('cards', 'debts', false), line('cash', 'money', false), line('card', 'money', false)];
const MATCHED = (): BooksLine[] => [line('sales.1900', 'sales', true, '8400', 'auto-19'), line('sales.700', 'sales', true, '8300', 'auto-7'), line('tips', 'sales', false, '1755'), line('cash', 'money', false, '1000')];

const text = (): string => (document.body.textContent ?? '').replace(/\s+/g, ' ');
const button = (name: string | RegExp): HTMLButtonElement => screen.getByRole<HTMLButtonElement>('button', { name });
const type = (label: string, value: string): void => void fireEvent.change(screen.getByLabelText(label), { target: { value } });
const chart = (name: string): void => void fireEvent.click(screen.getByRole('radio', { name }));
const leave = (label: string, value: string): void => {
  type(label, value);
  fireEvent.blur(screen.getByLabelText(label));
};

interface Set { sample: Sample; saved: FileSettings[]; held: () => FileSettings; matched: unknown[] }
function open(page: 'start' | 'matching' | 'files', rest: string[], { held = {}, lines = LINES(), at = 'open', me = {}, over = {}, company = {} }: { over?: Record<string, unknown>; company?: Partial<Company>; held?: FileSettings; lines?: BooksLine[]; at?: 'new' | 'open'; me?: Record<string, boolean> } = {}): Set {
  const sample = sampleBooks({ kind: 'file', at, me, refuse: (status, message, reason) => new Refused(status, message, reason) });
  let now = held;
  const saved: FileSettings[] = [];
  const matched: unknown[] = [];
  const doors = {
    ...sample,
    ...over,
    state: async () => { const state = await sample.state(); return { ...state, company: state.company === null ? null : { ...state.company, ...company } }; },
    lists: async () => ({ accounts: [], taxCodes: TAX_CODES.map(({ id, name, rateBp }) => ({ id, name, rateBp, active: true })) }),
    lines: async () => ({ lines: structuredClone(lines) }),
    match: async (_id: string, some: readonly { line: string; account: string | null; taxCode: string | null }[]) => {
      matched.push(...some);
      for (const one of some) Object.assign(lines.find((other) => other.line === one.line)!, one);
      return { ok: true };
    },
  };
  world.key = DATEV.key;
  world.splat = [`${DATEV.key}-${page}`, ...rest].join('/');
  const Screen = { start: StartPage, matching: MatchingPage, files: FilesPage }[page];
  const door = { read: async () => now, save: async (values: FileSettings) => { saved.push(values); now = { ...now, ...values }; } };
  render(<SettingsContext.Provider value={door}><DoorsContext.Provider value={doors as never}><Screen service={DATEV} /></DoorsContext.Provider></SettingsContext.Provider>);
  return { sample, saved, held: () => now, matched };
}

beforeEach(() => {
  resetWorld();
  vi.useFakeTimers({ now: new Date(2027, 6, 2, 9, 30).getTime(), toFake: ['Date'] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('what the adviser tells', () => {
  const first = (): Set => open('start', ['setup'], { at: 'new' });
  it('chooses nothing beforehand, and names every field that is missing', async () => {
    const { saved } = first();
    await screen.findByRole('heading', { name: 'What your adviser tells you' });
    await screen.findByLabelText('Adviser number');
    expect(screen.getByLabelText<HTMLSelectElement>('Digits of an account').value).toBe('');
    fireEvent.click(button('Save'));
    expect(text()).toContain('7 fields are not right yet');
    expect(screen.getAllByText('This is still missing.')).toHaveLength(7);
    expect(saved).toEqual([]);
  });
  it('fills in the two shared accounts as a start, and lets one that was typed stand', async () => {
    first();
    await screen.findByLabelText('Adviser number');
    type('Digits of an account', '5');
    chart('SKR 04');
    expect(screen.getByLabelText<HTMLInputElement>('For the takings of a day').value).toBe('36300');
    expect(screen.getByLabelText<HTMLInputElement>('For all customers together').value).toBe('100000');
    type('For the takings of a day', '36310');
    chart('SKR 03');
    expect(screen.getByLabelText<HTMLInputElement>('For the takings of a day').value).toBe('36310');
  });
  it('keeps what the writer then takes as it stands', async () => {
    const { saved, held } = first();
    await screen.findByLabelText('Adviser number');
    type('Adviser number', '1000');
    type('Client number', '10042');
    type('Business year starts in', '1');
    type('Digits of an account', '4');
    chart('SKR 03');
    fireEvent.click(button('Save'));
    expect(text()).toContain('An adviser number is between 1001 and 9999999.');
    expect(saved).toEqual([]);
    type('Adviser number', '29098');
    fireEvent.click(button('Save'));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(accountingFile.about(held())).toMatchObject({ company: { id: '29098/10042' }, problems: [] });
  });
  it('keeps the two numbers while the books are open', async () => {
    open('start', ['setup'], { held: filledIn() });
    expect((await screen.findByLabelText<HTMLInputElement>('Adviser number')).disabled).toBe(true);
    expect(text()).toContain('close the books first');
  });
  it('says what a file was checked with, and that no tax adviser has read one in yet', async () => {
    first();
    await screen.findByText('Try one month first');
    expect(text()).toContain('DATEV’s own checking program found nothing wrong; no tax adviser has read one in yet.');
  });
});

describe('the accounts', () => {
  it('fills in the usual ones where one is surely meant', async () => {
    const { matched } = open('matching', [], { held: filledIn() });
    fireEvent.click(await screen.findByRole('button', { name: 'Fill in the usual accounts' }));
    await waitFor(() => expect(matched).toHaveLength(5));
    expect(matched).toEqual([
      { line: 'sales.1900', account: '8400', taxCode: 'auto-19' },
      { line: 'sales.700', account: '8300', taxCode: 'auto-7' },
      { line: 'cards', account: '1796', taxCode: null },
      { line: 'cash', account: '1000', taxCode: null },
      { line: 'card', account: '1360', taxCode: null },
    ]);
    // Nobody can say from here where tips go.
    await waitFor(() => expect(text()).toContain('5 of 6'));
  });
  it('does not keep one that would book a wrong tax, and says why', async () => {
    const { matched } = open('matching', [], { held: filledIn() });
    const field = 'Account for Sales at 7%';
    await screen.findByLabelText(field);
    leave(field, '8400');
    expect(text()).toContain('works with another tax rate');
    leave('Account for Tips', '8400');
    expect(text()).toContain('takes tax out of every amount. Here there is none.');
    expect(matched).toEqual([]);
    leave(field, '8300');
    await waitFor(() => expect(matched).toEqual([{ line: 'sales.700', account: '8300', taxCode: 'auto-7' }]));
  });
  it('asks for the adviser’s yes last, keeps it, and takes it back when an account changes', async () => {
    const lines = MATCHED();
    const { held } = open('matching', [], { held: { ...filledIn(), agreed_accounts: '' }, lines });
    const tick = await screen.findByRole<HTMLInputElement>('checkbox', { name: /My adviser has looked at these accounts/ });
    expect(tick.checked).toBe(false);
    fireEvent.click(tick);
    await waitFor(() => expect(held()['agreed_accounts']).toBe('SKR03:4 T1792 K10000 1000 1755 8300/auto-7 8400/auto-19'));
    await waitFor(() => expect(screen.getByRole<HTMLInputElement>('checkbox').checked).toBe(true));
    leave('Account for Tips', '1756');
    await waitFor(() => expect(screen.getByRole<HTMLInputElement>('checkbox').checked).toBe(false));
  });
  it('does not ask while no line has an account', async () => {
    open('matching', [], { held: filledIn() });
    await screen.findByRole('button', { name: 'Fill in the usual accounts' });
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
  it('asks while a line is still open: only what uses that line waits', async () => {
    open('matching', [], { held: filledIn(), lines: [...MATCHED(), line('rounding', 'sales', false)] });
    await screen.findByRole('checkbox');
    expect(text()).toContain('4 of 5 matched');
  });
  it('leaves out what is entered by hand', async () => {
    open('matching', [], { held: filledIn(), lines: [...MATCHED(), line('sales.0:reverse-charge', 'sales', true)] });
    await screen.findByRole('checkbox');
    expect(text()).toContain('Here the customer pays the tax.');
  });
});

describe('the adviser’s yes, for somebody who may not change it', () => {
  const KEEPER = { connect: false };
  it('is shown with who said it, and cannot be pressed', async () => {
    open('matching', [], { me: KEEPER, lines: MATCHED(), company: { agreed: { holds: true, by: 'Maya Winter', at: new Date(2027, 5, 14, 9).getTime() } } });
    const tick = await screen.findByRole<HTMLInputElement>('checkbox', { name: /My adviser has looked at these accounts/ });
    expect([tick.checked, tick.disabled]).toEqual([true, true]);
    expect(text()).toContain('Said by Maya Winter on June 14.');
  });
  it('says who can give it where nobody has, and holds the files back', async () => {
    open('matching', [], { me: KEEPER, lines: MATCHED(), company: { agreed: { holds: false, by: null, at: null } } });
    await screen.findByText('Not said yet. Somebody who may manage add-ons ticks this.');
    cleanup();
    open('files', ['2027-06'], { me: KEEPER, lines: MATCHED(), company: { agreed: { holds: false, by: null, at: null } } });
    await screen.findByText('First your adviser looks at the accounts');
    expect(button('Make the files').disabled).toBe(true);
  });
});

describe('the month', () => {
  it('makes no file before the adviser’s yes', async () => {
    open('files', ['2027-06'], { held: { ...filledIn(), agreed_accounts: '' }, lines: MATCHED() });
    await screen.findByText('First your adviser looks at the accounts');
    expect(button('Make the files').disabled).toBe(true);
  });
  it('says how far DATEV’s tax is from the apps’, by the writer’s own reckoning', async () => {
    const file = (id: string, notes: { code: string; ref: string | null }[]) => ({ id, name: `${id}.csv`, from: '2027-06-01', to: '2027-06-30', kinds: ['takings'], part: 1, lines: 4, madeAt: 1, handedAt: null, entries: 1, sums: [], notes });
    open('files', ['2027-06'], { held: filledIn(), lines: MATCHED(), over: { files: async () => ({ files: [file('a', [{ code: 'cents-apart', ref: '-5' }]), file('b', [{ code: 'cents-apart', ref: '2' }]), file('c', [])] }) } });
    await screen.findByText('For these files we reckon €0.03 less tax in DATEV than in your apps.');
  });
  it('makes them after it, and says what DATEV does with the tax', async () => {
    open('files', ['2027-06'], { held: filledIn(['8400/auto-19', '8300/auto-7', '1755', '1000']), lines: MATCHED() });
    await waitFor(() => expect(button('Make the files').disabled).toBe(false));
    expect(text()).toContain('DATEV works out the tax again');
    expect(text()).toContain('Try one month first');
  });
});

describe('the words for what the writer says', () => {
  const SOURCES = ['writer', 'charts'].map((name) => readFileSync(join(import.meta.dirname, `../${name}.ts`), 'utf8'));
  it('has a sentence for every code there is, in every language', () => {
    const codes = [...new Set(SOURCES.flatMap((source) => [...source.matchAll(/'((?:account|number|only|before|tax|nothing|too|no-such)-[a-z-]+)'/g)].map((one) => one[1]!)))];
    expect(codes.length).toBeGreaterThan(15);
    for (const tag of Object.keys(DATEV_WORDS)) for (const code of codes) expect(whyNot(code, 'X', tag), `${tag} ${code}`).toBeTruthy();
    expect(whyNot('something-else', null, 'en-US')).toBeNull();
  });
  it('names every way tax gets into the books', () => {
    for (const { id } of TAX_CODES) for (const tag of Object.keys(DATEV_WORDS)) expect(taxName(id, tag), `${tag} ${id}`).toBeTruthy();
    expect(taxName('key-101', 'en-US')).toBe('19%, with tax key 101');
    expect(taxName('t19', 'en-US')).toBeNull();
  });
  it('gives no start where the adviser has to say', () => {
    const { datev } = readSettings(filledIn());
    for (const name of ['tips', 'rounding', 'over', 'sales.0', 'sales.0:exempt', 'sales.1600']) expect(usualFor(datev!, line(name, 'sales', name.startsWith('sales'))), name).toBeNull();
    expect(byHand({ line: 'sales.0:exempt' }, 'en-US')).toBeNull();
  });
  it('asks the adviser for every number the settings need', () => {
    for (const word of ['Beraternummer', 'Mandantennummer', 'SKR 03 oder SKR 04', 'Stellen', 'Wirtschaftsjahr', 'Verrechnungskonto', 'Debitorenkonto']) expect(LETTER).toContain(word);
  });
});
