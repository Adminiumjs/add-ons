/** The files of a month over the practice writer: opened, typed, made, handed over, and what changed after that. */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { BooksFile } from '../doors.ts';
import { ok, openWorld, TELLS_CHANGED, type World } from './harness.ts';
import { nightOf, sell, stateOf } from './stage.ts';
import { dialog, FILE, text, visit } from './visit.tsx';

const LONG = { timeout: 30_000 };
const ACCOUNTS: readonly (readonly [RegExp, string])[] = [[/Sales at/, '8400'], [/Cash$/, '1000'], [/Card$/, '1360'], [/Gift|advance/, '1718']];
let world: World;
const press = (name: string | RegExp): void => void fireEvent.click(screen.getByRole('button', { name }));
const files = async (): Promise<BooksFile[]> => ok(await world.owner.send<{ files: BooksFile[] }>('GET', `/api/v1/books/company/${(await stateOf(world.owner)).company!.id}/files`)).files;
const night = async (at: string, settled: Parameters<typeof nightOf>[2], what: string): Promise<void> => {
  vi.setSystemTime(Date.parse(`${at}Z`));
  await nightOf(world, at, settled, what);
};

beforeAll(async () => {
  const now = Date.parse('2027-06-29T06:00:00Z');
  vi.useFakeTimers({ now, toFake: ['Date'] });
  world = await openWorld({ now });
});
afterAll(async () => {
  vi.useRealTimers();
  await world?.close();
});

describe('a month in files', () => {
  it('opens with the number typed and each field of the customers agreed to', async () => {
    const [writer] = (await stateOf(world.owner)).files;
    visit(world.owner, FILE, 'start', 'company');
    fireEvent.change(await screen.findByLabelText('Type its number, so nothing lands in the wrong books', {}, LONG), { target: { value: writer!.company!.id } });
    const yes = (): HTMLButtonElement => screen.getByRole<HTMLButtonElement>('button', { name: 'Yes, this is my company' });
    expect(yes().disabled).toBe(writer!.customer.length > 0);
    for (const box of screen.queryAllByRole('checkbox')) fireEvent.click(box);
    fireEvent.change(screen.getByLabelText('Start day'), { target: { value: '2027-06-29' } });
    expect(yes().disabled).toBe(false);
    fireEvent.click(yes());
    await waitFor(async () => expect((await stateOf(world.owner)).company).toMatchObject({ byFile: true, startDay: '2027-06-29' }), LONG);
  });
  it('takes accounts as they are typed', async () => {
    visit(world.owner, FILE, 'switches');
    fireEvent.click(within(await screen.findByRole('radiogroup', { name: 'Takings of Point of Sale' }, LONG)).getByRole('radio', { name: 'By itself' }));
    fireEvent.click(dialog().getByRole('radio', { name: 'Yes, one rate for everything' }));
    fireEvent.click(dialog().getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect((await stateOf(world.owner)).company!.rules.find((one) => one.words.app === 'Point of Sale')!.gear).toBe('self'), LONG);
    await sell(world, 'till', 'T-1', '2027-06-29T09:00:00Z', { net: '100.00', tax: '19.00', total: '119.00', rate: '19' });
    await sell(world, 'till', 'T-1a', '2027-06-29T10:00:00Z', { net: '10.00', tax: '1.90', total: '11.90', rate: '19', way: 'card' });
    visit(world.owner, FILE, 'matching');
    await waitFor(() => expect(text()).toMatch(/0 of \d+ matched/), LONG);
    const all = screen.getAllByLabelText<HTMLInputElement>(/^Account for /).map((one) => one.getAttribute('aria-label')!);
    for (const [at, label] of all.entries()) {
      const field = screen.getByLabelText<HTMLInputElement>(label);
      fireEvent.change(field, { target: { value: ACCOUNTS.find(([of]) => of.test(label))?.[1] ?? '8400' } });
      fireEvent.blur(field);
      await waitFor(() => expect(text()).toContain(at + 1 === all.length ? 'Every line has its account' : `${String(at + 1)} of ${String(all.length)} matched`), LONG).catch((error: unknown) => {
        throw new Error(`${label}: ${text().slice(0, 1500)}\n${String(error).slice(0, 200)}`);
      });
    }
  });
  it('a month that runs has no files, and says from when', async () => {
    visit(world.owner, FILE, 'files');
    await screen.findByText('Ready to make from July 1', {}, LONG);
    await night('2027-06-30T03:30:00', (counts) => counts.sent + counts['on-its-way'] === 1, 'the first day ready for the file');
    await sell(world, 'till', 'T-2', '2027-06-30T09:00:00Z', { net: '200.00', tax: '38.00', total: '238.00', rate: '19', way: 'card' });
    await sell(world, 'till', 'T-3', '2027-06-30T10:00:00Z', { net: '10.00', tax: '1.90', total: '11.90', paid: '5.00', rate: '19' });
    await night('2027-07-01T03:30:00', (counts) => counts['needs-you'] === 1, 'the day that does not add up');
  });
  it('are made only with a yes to what is missing, and one can be fetched', async () => {
    visit(world.owner, FILE, 'files', '2027-06');
    fireEvent.click(await screen.findByRole('button', { name: 'Make the files' }, LONG));
    await screen.findByText('June 2027 still has one open problem. Make the files anyway?', {}, LONG);
    expect(await files()).toEqual([]);
    fireEvent.click(dialog().getByRole('button', { name: 'Make them without these' }));
    await screen.findByRole('heading', { name: 'Your files are ready' }, LONG);
    const made = await files();
    expect(made.length).toBeGreaterThan(0);
    for (const one of made) expect(text()).toContain(one.name);
    const link = screen.getAllByRole('link', { name: /^Download: / })[0]!.getAttribute('href')!;
    const file = await world.owner.send<unknown>('GET', link);
    expect(file.status).toBe(200);
    expect(text()).toContain('Not in these files');
  });
  it('handed over, they stay as they are, and what comes after goes into new ones', async () => {
    press('My adviser has them');
    fireEvent.click(dialog().getByRole('button', { name: 'Yes, they have them' }));
    await screen.findByRole('heading', { name: 'Your adviser has them' }, LONG);
    const before = await files();
    expect(before.every((one) => one.handedAt !== null)).toBe(true);
    const { id } = (await stateOf(world.owner)).company!;
    const { entries } = ok(await world.owner.send<{ entries: { id: string }[] }>('GET', `/api/v1/books/company/${id}/entries?list=needs-you`));
    visit(world.owner, FILE, 'documents', 'entry', entries[0]!.id);
    fireEvent.click(await screen.findByRole('button', { name: 'Take it out of the day' }, LONG));
    fireEvent.click(dialog().getByRole('button', { name: 'Take it out of the day' }));
    await night('2027-07-01T03:50:00', (counts) => counts['needs-you'] === 0, 'the rest of the day');
    visit(world.owner, FILE, 'files', '2027-06');
    await screen.findByText('One entry is new since your adviser has the files', {}, LONG);
    fireEvent.click(await screen.findByRole('button', { name: 'Make a file of the new ones' }, LONG));
    await waitFor(async () => expect((await files()).length).toBeGreaterThan(before.length), LONG);
    for (const one of before) expect((await files()).find((now) => now.id === one.id)?.handedAt).toBe(one.handedAt);
  });
  it.skipIf(!TELLS_CHANGED)('what changed of a day that was left out waits with both figures, and a yes puts it with the next file', async () => {
    const list = async (of: string): Promise<{ id: string; day: string }[]> => ok(await world.owner.send<{ entries: { id: string; day: string }[] }>('GET', `/api/v1/books/company/${(await stateOf(world.owner)).company!.id}/entries?list=${of}`)).entries;
    const ticket = await sell(world, 'till', 'T-4', '2027-07-01T09:00:00Z', { net: '10.00', tax: '1.90', total: '35.70', rate: '19' });
    await night('2027-07-02T03:30:00', (counts) => counts['needs-you'] === 1, 'the day that does not add up');
    ok(await world.owner.send('POST', `/api/v1/books/entries/${(await list('needs-you'))[0]!.id}/leave-out`, { reason: 'By hand' }));
    await world.change('practice_till_orders', ticket, { net: '30.00', tax: '5.70' });
    await night('2027-07-03T03:20:00', (counts) => counts.waiting === 1, 'what changed of it');
    const { id } = (await list('waiting'))[0]!;
    visit(world.owner, FILE, 'documents', 'entry', id);
    const note = within(await screen.findByRole('region', { name: 'This day was left out before' }, LONG));
    expect(note.getByRole('row', { name: /^Total/ }).textContent).toBe('Total€35.70€35.70');
    expect(note.getByRole('row', { name: /^Sales at 19%/ }).textContent).toBe('Sales at 19%€10.00 + €1.90 Tax€30.00 + €5.70 Tax');
    press('Send');
    await waitFor(async () => expect((await list('on-its-way')).map((one) => one.id)).toContain(id), LONG);
  });
});
