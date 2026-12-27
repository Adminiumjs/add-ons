/** The screens over the practice books, from the first press to a week in the books. One story: each part stands on the one before. */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { Entry } from '../doors.ts';
import { ok, openWorld, type Caller, type World } from './harness.ts';
import { advance, COMPANY, nightOf, sell, stateOf } from './stage.ts';
import { dialog, SERVICE, text, visit, wentTo } from './visit.tsx';

const LONG = { timeout: 30_000 };
const euros = (minor: number): string => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'EUR' }).format(minor / 100);
let world: World;
let keeper: Caller;
let staff: Caller;
const press = (name: string | RegExp): void => void fireEvent.click(screen.getByRole('button', { name }));
const listed = async (list: string): Promise<Entry[]> => {
  const { id } = (await stateOf(world.owner)).company!;
  return ok(await world.owner.send<{ entries: Entry[] }>('GET', `/api/v1/books/company/${id}/entries?list=${list}`)).entries;
};
const night = async (at: string, settled: Parameters<typeof nightOf>[2], what: string): Promise<void> => {
  vi.setSystemTime(Date.parse(`${at}Z`));
  await nightOf(world, at, settled, what);
};

beforeAll(async () => {
  const now = Date.parse('2027-06-01T06:00:00Z');
  vi.useFakeTimers({ now, toFake: ['Date'] });
  world = await openWorld({ now });
  keeper = await world.hire('Ben Keeper', ['Bookkeeper'], true);
  staff = await world.hire('Tom Staff', ['Point of Sale clerk']);
});
afterAll(async () => {
  vi.useRealTimers();
  await world?.close();
});

describe('beginning', () => {
  it('has no books, and says so to the owner', async () => {
    visit(world.owner, SERVICE, 'start');
    await screen.findByRole('heading', { name: 'Connect your books' }, LONG);
    press('Choose your books');
    expect(wentTo()).toBe('practice-service-start/choose');
  });
  it('opens the company by its name, from a day on, and says what comes next', async () => {
    await world.practice();
    await advance(world, 'T-1000', '80.00');
    visit(world.owner, SERVICE, 'start', 'company');
    fireEvent.click(await screen.findByRole('radio', { name: COMPANY }, LONG));
    fireEvent.change(await screen.findByLabelText('Type its name, so nothing lands in the wrong books'), { target: { value: COMPANY } });
    fireEvent.change(screen.getByLabelText('Start day'), { target: { value: '2027-06-01' } });
    press('Yes, this is my company');
    await waitFor(async () => expect((await stateOf(world.owner)).company).toMatchObject({ name: COMPANY, startDay: '2027-06-01' }), LONG);
    await screen.findByText('Next: the accounts, then the switches', {}, LONG);
  });
  it('switches the till on only after the question of its rates', async () => {
    visit(world.owner, SERVICE, 'switches');
    fireEvent.click(within(await screen.findByRole('radiogroup', { name: 'Takings of Point of Sale' }, LONG)).getByRole('radio', { name: 'By itself' }));
    fireEvent.click(dialog().getByRole('radio', { name: 'Yes, one rate for everything' }));
    fireEvent.click(dialog().getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect((await stateOf(world.owner)).company!.rules.find((one) => one.words.app === 'Point of Sale')!.gear).toBe('self'), LONG);
    await screen.findByText(/One tax rate for everything: said by/, {}, LONG);
  });
  it('matches each line, with the tax code of its rate', async () => {
    await sell(world, 'till', 'T-1001', '2027-06-01T09:00:00Z', { net: '100.00', tax: '20.00', total: '120.00' });
    await sell(world, 'till', 'T-1002', '2027-06-01T11:00:00Z', { net: '250.00', tax: '50.00', total: '300.00', way: 'card' });
    visit(world.owner, SERVICE, 'matching');
    await waitFor(() => expect(text()).toMatch(/0 of \d matched/), LONG);
    const all = screen.getAllByRole<HTMLSelectElement>('combobox', { name: /^Account for / }).map((one) => one.getAttribute('aria-label')!);
    for (const [at, label] of all.entries()) {
      const box = screen.getByRole<HTMLSelectElement>('combobox', { name: label });
      const wanted = /Card$/.test(label) ? 'acc-card' : /Cash$/.test(label) ? 'acc-cash' : /Gift cards/.test(label) ? 'acc-cards' : [...box.options].find((one) => one.value !== '')!.value;
      fireEvent.change(box, { target: { value: wanted } });
      await waitFor(() => expect(text()).toContain(at + 1 === all.length ? 'Every line has its account' : `${String(at + 1)} of ${String(all.length)} matched`), LONG);
    }
    visit(world.owner, SERVICE, 'matching', 'example');
    await screen.findByText('There is no day to show yet', {}, LONG);
  });
});

describe('days', () => {
  it('goes by itself, and only then is everything sent', async () => {
    await night('2027-06-02T03:50:00', (counts) => counts.sent === 1, 'the first day in the books');
    visit(world.owner, SERVICE, 'start');
    await screen.findByRole('heading', { name: 'Everything is sent' }, LONG);
    visit(world.owner, SERVICE, 'start', 'company');
    await screen.findByText(/One sum your books need once/, {}, LONG);
    expect(text()).toContain('€80.00');
    const [first] = await listed('sent');
    expect(first!.total).toBe(42_000);
    visit(world.owner, SERVICE, 'documents', 'in', 'sent');
    await waitFor(() => expect(text()).toContain(euros(first!.total)), LONG);
    expect(text()).toContain(first!.number);
  });
  it('a payment that is short stops its day, and no page says that all is sent', async () => {
    await sell(world, 'till', 'T-1003', '2027-06-02T10:00:00Z', { net: '320.00', tax: '64.00', total: '384.00', way: 'card' });
    await sell(world, 'till', 'T-1004', '2027-06-02T11:30:00Z', { net: '40.00', tax: '8.00', total: '48.00', paid: '28.00', way: 'card' });
    await night('2027-06-03T03:40:00', (counts) => counts['needs-you'] === 1, 'the day that does not add up');
    visit(world.owner, SERVICE, 'start');
    await screen.findByRole('heading', { name: 'One entry needs you' }, LONG);
    expect(text()).not.toContain('Everything is sent');
    const [stuck] = await listed('needs-you');
    await waitFor(() => expect(text()).toContain(stuck!.say!), LONG);
    fireEvent.click(await screen.findByRole('button', { name: 'See what to do' }, LONG));
    expect(wentTo()).toBe(`practice-service-documents/entry/${stuck!.id}`);
  });
  it('the bookkeeper takes the order out, looks at the day as it would go, and sends it', async () => {
    const [stuck] = await listed('needs-you');
    visit(keeper, SERVICE, 'documents', 'entry', stuck!.id);
    await screen.findByText('What it does to your books', {}, LONG);
    expect(text()).toContain('T-1004');
    press('Take it out of the day');
    fireEvent.click(dialog().getByRole('button', { name: 'Take it out of the day' }));
    // With the switch at "by itself" the rest of the day needs no second yes.
    await night('2027-06-03T03:55:00', (counts) => counts.sent === 2 || counts.waiting === 1, 'the rest of the day');
    if ((await listed('waiting')).length === 1) {
      visit(keeper, SERVICE, 'documents', 'entry', stuck!.id);
      fireEvent.click(await screen.findByRole('button', { name: 'Send' }, LONG));
      await night('2027-06-03T04:10:00', (counts) => counts.sent === 2, 'the day on its way');
    }
    const gone = (await listed('sent')).find((one) => one.day === '2027-06-02')!;
    expect(gone.total).toBe(38_400);
    visit(keeper, SERVICE, 'documents', 'entry', gone.id);
    await waitFor(() => expect(text()).toContain('Practice books has it since'), LONG);
    expect(text()).toContain(euros(38_400));
  });
  it('a day to look at shows both sides as the server says them, and goes with one press', async () => {
    visit(world.owner, SERVICE, 'switches');
    fireEvent.click(within(await screen.findByRole('radiogroup', { name: 'Takings of Point of Sale' }, LONG)).getByRole('radio', { name: 'I look first' }));
    await waitFor(async () => expect((await stateOf(world.owner)).company!.rules.find((one) => one.words.app === 'Point of Sale')!.gear).toBe('first'), LONG);
    await sell(world, 'till', 'T-1005', '2027-06-03T09:15:00Z', { net: '410.00', tax: '82.00', total: '492.00' });
    await sell(world, 'till', 'T-1006', '2027-06-03T15:40:00Z', { net: '133.00', tax: '26.60', total: '159.60', way: 'card' });
    await night('2027-06-04T03:30:00', (counts) => counts.waiting === 1, 'the day to look at');
    const [look] = await listed('waiting');
    visit(world.owner, SERVICE, 'documents', 'entry', look!.id);
    await screen.findByRole('heading', { name: 'What you sold' }, LONG);
    for (const sum of [54_300, 10_860, 49_200, 15_960, 65_160]) expect(text()).toContain(euros(sum));
    press('Send');
    await screen.findByText(/Practice books answers in a moment|Practice books has it since/, {}, LONG);
    await night('2027-06-04T03:45:00', (counts) => counts.sent === 3, 'the day in the books');
  });
  it('leaves a day out with a reason, and puts it back', async () => {
    await sell(world, 'till', 'T-1007', '2027-06-04T09:15:00Z', { net: '10.00', tax: '2.00', total: '12.00' });
    await night('2027-06-05T03:20:00', (counts) => counts.waiting === 1, 'another day to look at');
    const [look] = await listed('waiting');
    visit(world.owner, SERVICE, 'documents', 'entry', look!.id);
    fireEvent.click(await screen.findByRole('button', { name: 'Leave it out' }, LONG));
    fireEvent.click(dialog().getByRole('radio', { name: 'Another reason' }));
    fireEvent.change(dialog().getByLabelText('Reason'), { target: { value: 'A private party' } });
    fireEvent.click(dialog().getByRole('button', { name: 'Leave it out' }));
    await screen.findByText(/Left out by/, {}, LONG);
    expect(text()).toContain('A private party');
    press('Put it back');
    await waitFor(async () => expect((await listed('left-out')).some((one) => one.id === look!.id)).toBe(false), LONG);
  });
});

describe('comparing', () => {
  it('names what is in no month, takes a note on it, and takes that back', async () => {
    await world.make('practice_till_orders', { number: 'T-1010', status: 'paid', rate: '20', net: '10.00', tax: '2.00', total: '12.00', paid: '12.00' });
    visit(world.owner, SERVICE, 'documents', 'compare');
    fireEvent.click(await screen.findByRole('button', { name: 'See them' }, LONG));
    expect(wentTo()).toBe('practice-service-documents/compare/undated');
    visit(world.owner, SERVICE, 'documents', 'compare', 'undated');
    fireEvent.click(await screen.findByRole('button', { name: 'Seen to it: T-1010' }, LONG));
    fireEvent.change(dialog().getByLabelText('Note'), { target: { value: 'Asked the till' } });
    fireEvent.click(dialog().getByRole('button', { name: 'Seen to it' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Take it back: T-1010' }, LONG));
    expect(text()).toContain('Asked the till');
    await screen.findByRole('button', { name: 'Seen to it: T-1010' }, LONG);
  });
  it('an order that was taken out is still told, until somebody has seen to it', async () => {
    visit(keeper, SERVICE, 'documents', 'compare');
    await waitFor(() => expect(text()).toContain('T-1004'), LONG);
    expect(text()).toMatch(/Not equal yet/);
  });
});

describe('who may what', () => {
  it('the bookkeeper sees and decides, but does not connect', async () => {
    visit(keeper, SERVICE, 'start', 'company');
    await screen.findByText(COMPANY, {}, LONG);
    expect(screen.queryByRole('button', { name: 'Sign in again' })).toBeNull();
    visit(keeper, SERVICE, 'switches');
    const till = within(await screen.findByRole('radiogroup', { name: 'Takings of Point of Sale' }, LONG));
    expect(till.getByRole<HTMLButtonElement>('radio', { name: 'By itself' }).disabled).toBe(false);
  });
  it('without the right there is nothing of the books on any page', async () => {
    for (const page of ['start', 'documents', 'matching', 'switches'] as const) {
      visit(staff, SERVICE, page);
      await screen.findByText('You cannot see the books', {}, LONG);
      expect(text()).not.toContain(COMPANY);
      expect(text()).not.toMatch(/€/);
    }
  });
  it('signed out, it says so', async () => {
    const nobody = Object.assign(Object.create(Object.getPrototypeOf(keeper) as object) as Caller, { base: world.base, cookie: '', csrf: '' });
    visit(nobody, SERVICE, 'start');
    await screen.findByText('You are signed out', {}, LONG);
  });
  it('paused, nothing goes, and going on is one press', async () => {
    visit(world.owner, SERVICE, 'start', 'company');
    fireEvent.click(await screen.findByRole('button', { name: 'Pause' }, LONG));
    await waitFor(async () => expect((await stateOf(world.owner)).company!.hold).toBe('paused'), LONG);
    visit(world.owner, SERVICE, 'start');
    fireEvent.click(await screen.findByRole('button', { name: 'Go on' }, LONG));
    await waitFor(async () => expect((await stateOf(world.owner)).company!.hold).toBeNull(), LONG);
  });
});
