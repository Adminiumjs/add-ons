// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { openFull, signIn } from '../../../cases/bakery-page.ts';
import { BAKERY_NOW, wall, type Bakery } from '../../../cases/bakery.ts';
import { said } from '../../../cases/stage.ts';
import { resetWorld, world } from '../../testing/host.tsx';
import Page from './index.tsx';

let bakery: Bakery;
const as = (userId: string, planner = false): void => signIn(bakery, userId, planner);
const questions = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-part="question"]')];
const about = (kind: string, name: RegExp): HTMLElement => questions().find((row) => row.dataset['kind'] === kind && name.test(row.textContent ?? ''))!;
const texts = (): string[] => questions().map((row) => `${row.dataset['kind']!}: ${[...row.querySelectorAll('.srh-line p')].map((one) => one.textContent).join(' | ')}`);
const press = (row: HTMLElement, name: string | RegExp): void => void fireEvent.click(within(row).getByRole('button', { name }));
const type = (row: HTMLElement, label: string | RegExp, value: string): void => void fireEvent.change(within(row).getByLabelText(label), { target: { value } });

beforeEach(async () => {
  resetWorld();
  bakery = await openFull();
  vi.useFakeTimers({ now: BAKERY_NOW, toFake: ['Date'] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const open = async (userId = 'u-lena', planner = false): Promise<void> => {
  as(userId, planner);
  render(<Page />);
  await waitFor(() => expect(questions().length).toBeGreaterThan(0));
};

describe('to clear up', () => {
  it('asks what does not fit, the oldest first, and nothing that is fine', async () => {
    await open();
    expect(texts()).toEqual([
      'break: Viktor M. · Mon Jun 7 | 8:00 without a recorded break.',
      'asked: Jon P. · Mon Jun 7 | Asks for Out 14:00  becomes  14:25. Waited for the late delivery.',
      'rule: Jon P. · Sun to Mon Jun 7 | 9:40 rest, 11:00 is set.',
      'forgot: Ali D. · Tue Jun 8 | In 13:58, no Out. Shift ended 20:00.',
      'asked: Your own · Mon Jun 7 | In 06:20  becomes  05:55. Tablet had no signal.',
    ]);
    expect(screen.getByRole('heading', { name: '4 questions' })).toBeTruthy();
    expect(within(about('asked', /Your own/)).queryByRole('button', { name: 'Yes' })).toBeNull();
    expect(about('asked', /Your own/).textContent).toContain('A planner approves this');
  });

  it('the likely end is offered, and counts only once it is saved', async () => {
    await open();
    press(about('forgot', /Ali/), '20:00, as planned');
    expect(bakery.stay('Ali D.', '2027-06-08')['state']).toBe('asks');
    const row = about('forgot', /Ali/);
    expect(row.textContent).toContain('13:58 to 20:00: 6:02. Ali is told.');
    press(row, 'Save');
    await waitFor(() => expect(about('forgot', /Ali/)).toBeUndefined());
    expect([said(bakery.stay('Ali D.', '2027-06-08')['minutes']), bakery.stay('Ali D.', '2027-06-08')['version']]).toEqual(['6:02', 1]);
    const made = bakery.tables['corrections']!.at(-1)!;
    expect([made['state'], made['reason'], made['asked_by']]).toEqual(['applied', 'Forgot to clock out', 'u-lena']);
  });

  it('another time wants a time that can be, and three words', async () => {
    await open();
    press(about('forgot', /Ali/), 'Another time …');
    const row = about('forgot', /Ali/);
    const save = (): HTMLButtonElement => within(row).getByRole('button', { name: 'Save' });
    expect(save().disabled).toBe(true);
    type(row, 'Out', '20.10');
    type(row, 'What happened?', 'closed till');
    expect(save().disabled).toBe(true);
    type(row, 'What happened?', 'closed the till');
    expect(save().disabled).toBe(false);
    // Yesterday at 13:58 to 11:00 today is still to come.
    type(row, 'Out', '11:00');
    expect(save().disabled).toBe(true);
    expect(row.textContent).toContain('That is later than now.');
    type(row, 'Out', '20.10');
    fireEvent.submit(within(row).getByLabelText('Out').closest('form')!);
    await waitFor(() => expect(said(bakery.stay('Ali D.', '2027-06-08')['minutes'])).toBe('6:12'));
  });

  it('no break is one press; a break is written with its times', async () => {
    await open();
    press(about('break', /Viktor/), 'There was one …');
    const row = about('break', /Viktor/);
    type(row, 'From', '6:00');
    expect((within(row).getByLabelText('To') as HTMLInputElement).value).toBe('06:30');
    expect(row.textContent).toContain('8:00  becomes  7:30');
    type(row, 'What happened?', 'Viktor told me this morning');
    press(row, 'Save');
    await waitFor(() => expect(about('break', /Viktor/)).toBeUndefined());
    expect([said(bakery.stay('Viktor M.', '2027-06-07')['minutes']), bakery.tables['corrections']!.at(-1)!['reason']]).toEqual(['7:30', 'Break 06:00–06:30. Viktor told me this morning']);
  });

  it('"I know" stays with its numbers, and beside what others kept', async () => {
    bakery.tables['weeks']!.push({ id: 1, place_id: 1, week_of: '2027-06-07', state: 'published' });
    bakery.tables['week_private']!.push({ id: 1, week_id: 1, known: JSON.stringify([{ key: 'late:9', by: 'u-lena', at: '2027-06-01T08:00:00Z' }]), published_as: null });
    await open();
    press(about('rule', /Jon/), 'I know');
    await waitFor(() => expect(about('rule', /Jon/)).toBeUndefined());
    const known = JSON.parse(String(bakery.tables['week_private']![0]!['known'])) as { key: string; by: string }[];
    expect(known.map((one) => one.by)).toEqual(['u-lena', 'u-lena']);
    expect(known[0]!.key).toBe('late:9');
    expect(known[1]!.key).toMatch(/^worked\|/);
  });

  it('yes and no to what somebody asked for', async () => {
    await open();
    press(about('asked', /Jon/), 'No, …');
    const row = about('asked', /Jon/);
    type(row, 'Why not?', 'The delivery came at noon');
    press(row, 'Say no');
    await waitFor(() => expect(about('asked', /Jon/)).toBeUndefined());
    expect([bakery.tables['corrections']![0]!['state'], bakery.tables['corrections']![0]!['refused_why'], bakery.stay('Jon P.', '2027-06-07')['version']]).toEqual(['refused', 'The delivery came at noon', 1]);
  });

  it('somebody else was faster: nothing is saved, and the row says who and what', async () => {
    await open();
    // Kai answers while the page is open, and no line of it has come in yet.
    world.before = null;
    const jon = bakery.tables['corrections']![0]!;
    Object.assign(jon, { state: 'applied' });
    bakery.apply(jon, 'u-mia');
    press(about('asked', /Jon/), 'Yes');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Mia K. has answered this already: 06:00 to 14:25.'));
    expect(bakery.stay('Jon P.', '2027-06-07')['version']).toBe(2);
  });

  it('of two answers to the same evening the second takes itself back', async () => {
    await open();
    press(about('forgot', /Ali/), '20:00, as planned');
    bakery.tables['corrections']!.push({ id: 900, member_id: bakery.who['Ali D.']!, stint_id: bakery.stay('Ali D.', '2027-06-08')['id'], what: 'times', day: '2027-06-08', in_at: wall('2027-06-08 13:58'), out_at: wall('2027-06-08 20:30'), break_minutes: 0, reason: 'He stayed until half past', state: 'applied', asked_by: 'u-mia', decided_by: null, decided_at: null });
    bakery.apply(bakery.tables['corrections']!.at(-1)!, 'u-mia');
    press(about('forgot', /Ali/), 'Save');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Mia K. has answered this already: 13:58 to 20:30.'));
    expect(bakery.tables['corrections']!.filter((row) => row['state'] === 'applied').length).toBe(1);
    expect(said(bakery.stay('Ali D.', '2027-06-08')['minutes'])).toBe('6:32');
  });

  it('a tap that comes late beside an answer: both are shown, and either ends the question', async () => {
    await open();
    press(about('forgot', /Ali/), '20:00, as planned');
    press(about('forgot', /Ali/), 'Save');
    await waitFor(() => expect(about('forgot', /Ali/)).toBeUndefined());
    cleanup();
    await bakery.tap('Ali D.', 'out', '2027-06-08 20:12', { late: true, via: 'phone' });
    await open();
    const row = about('both', /Ali/);
    expect(row.textContent).toContain('13:58 – 20:00');
    expect(row.textContent).toContain('13:58 – 20:12');
    press(row, 'Take what was tapped');
    await waitFor(() => expect(about('both', /Ali/)).toBeUndefined());
    expect(said(bakery.stay('Ali D.', '2027-06-08')['minutes'])).toBe('6:14');
  });

  it('taps nobody’s hours were made of are worked out again with a press', async () => {
    bakery.little.provider = { rows: () => ({ rows: [] }) };
    await bakery.tap('Sara C.', 'in', '2027-06-08 06:31');
    await bakery.tap('Sara C.', 'out', '2027-06-08 12:31');
    const taps = bakery.tables['taps']!.filter((row) => row['member_id'] === bakery.who['Sara C.'] && String(row['said_on']) === '2027-06-08').map((row) => String(row['id']));
    world.workOut = (key) => bakery.again(key);
    await open();
    press(about('raw', /Sara/), 'Work out now');
    await waitFor(() => expect(about('raw', /Sara/).textContent).toContain('No hours came of these taps. Write them down yourself.'));
    bakery.little.provider = null;
    press(about('raw', /Sara/), 'Work out now');
    await waitFor(() => expect(about('raw', /Sara/)).toBeUndefined());
    expect(said(bakery.stay('Sara C.', '2027-06-08')['minutes'])).toBe('6:00');
    expect(new Set(world.calls.filter((one) => one.kind === 'work-out').map((one) => `${one.table} ${one.key!} ${String(one.values)}`))).toEqual(new Set(taps.map((id) => `taps ${id} worked-out`)));
  });

  it('taps nobody’s hours were made of are found, and can be written by hand', async () => {
    bakery.little.provider = { rows: () => ({ rows: [] }) };
    await bakery.tap('Sara C.', 'in', '2027-06-08 06:31');
    await bakery.tap('Sara C.', 'out', '2027-06-08 12:31');
    bakery.little.provider = null;
    await open();
    const row = about('raw', /Sara/);
    expect(row.textContent).toContain('Taps not worked out yet. Nothing is lost.');
    press(row, 'Write the hours …');
    type(row, 'What happened?', 'As she tapped it');
    press(row, 'Save');
    await waitFor(() => expect(about('raw', /Sara/)).toBeUndefined());
    expect(said(bakery.stay('Sara C.', '2027-06-08')['minutes'])).toBe('6:00');
  });

  const planned = (name: string, date: string, from: string, to: string): void =>
    void bakery.tables['shifts']!.push({ id: 800 + bakery.tables['shifts']!.length, place_id: 1, member_id: bakery.who[name]!, person_id: bakery.tables['members']!.find((row) => row['id'] === bakery.who[name])!['person_id'], day: date, starts_at: wall(`${date} ${from}`), ends_at: wall(`${date} ${to}`), break_minutes: 30, planned_minutes: 330, state: 'assigned', job_name: 'Counter' });

  it('a shift nobody clocked: worked as planned is written down with who said it', async () => {
    planned('Sara C.', '2027-06-08', '08:00', '14:00');
    await open();
    const row = about('unclocked', /Sara/);
    expect(row.textContent).toContain('08:00 to 14:00 was planned, nobody clocked it.');
    press(row, 'Worked as planned');
    await waitFor(() => expect(about('unclocked', /Sara/)).toBeUndefined());
    expect([said(bakery.stay('Sara C.', '2027-06-08')['minutes']), bakery.stay('Sara C.', '2027-06-08')['corrected']]).toEqual(['5:30', true]);
    const made = bakery.tables['corrections']!.at(-1)!;
    expect([made['asked_by'], made['decided_by'], made['reason'], made['stint_id']]).toEqual(['u-lena', 'u-lena', 'Worked as planned, nobody clocked it', null]);
  });

  it('several of them are answered at once, or one by one, and "was not here" writes no hours', async () => {
    planned('Sara C.', '2027-06-07', '08:00', '14:00');
    planned('Sara C.', '2027-06-08', '08:00', '14:00');
    await open();
    expect(about('unclocked', /Sara/).textContent).toContain('2 shifts were planned, nobody clocked them. Mon Jun 7 08:00–14:00, Tue Jun 8 08:00–14:00');
    press(about('unclocked', /Sara/), 'One by one …');
    await waitFor(() => expect(questions().filter((row) => row.dataset['kind'] === 'unclocked').length).toBe(2));
    press(about('unclocked', /Sara.*Jun 7/), 'Was not here');
    await waitFor(() => expect(questions().filter((row) => row.dataset['kind'] === 'unclocked').length).toBe(1));
    expect(bakery.tables['corrections']!.length).toBe(2);
    const known = JSON.parse(String(bakery.tables['week_private']![0]!['known'])) as { key: string; by: string }[];
    expect(known).toMatchObject([{ key: expect.stringMatching(/^absent\|/) as string, by: 'u-lena' }]);
    // The list at eight looks at one shift at a time: that one is answered, and the other is not.
    await waitFor(() => expect(bakery.tables['shifts']!.filter((row) => String(row['person_id']) === String(bakery.tables['shifts']!.at(-1)!['person_id'])).slice(-2).map((row) => row['settled'] === true)).toEqual([true, false]));
    press(about('unclocked', /Sara/), 'Other times …');
    const row = about('unclocked', /Sara/);
    type(row, 'Out', '13:00');
    type(row, 'What happened?', 'She told me today');
    press(row, 'Save');
    await waitFor(() => expect(about('unclocked', /Sara/)).toBeUndefined());
    expect(said(bakery.stay('Sara C.', '2027-06-08')['minutes'])).toBe('4:30');
  });

  /** On the rota, and at work on a Sunday nobody planned. */
  const unplanned = async (): Promise<void> => {
    planned('Viktor M.', '2027-05-29', '02:00', '10:00');
    await bakery.day('Viktor M.', '2027-06-06', '16:00', '20:00');
    for (const tap of bakery.tables['taps']!.slice(-2)) tap['received_at'] = tap['said_at'];
  };

  it('hours without a shift are asked about, and a no takes them out with its reason', async () => {
    await unplanned();
    await open();
    const row = about('doubt', /Viktor/);
    expect(row.textContent).toContain('No shift was planned then. Did Viktor M. work 16:00 to 20:00?');
    press(row, 'No, …');
    type(about('doubt', /Viktor/), 'What happened?', 'Viktor was at home');
    press(about('doubt', /Viktor/), 'It was no work');
    await waitFor(() => expect(about('doubt', /Viktor/)).toBeUndefined());
    expect(bakery.tables['stints']!.find((one) => String(one['day']).startsWith('2027-06-06') && one['member_id'] === bakery.who['Viktor M.'])).toMatchObject({ state: 'void' });
  });

  it('and a yes keeps them, with who said so', async () => {
    await unplanned();
    await open('u-selin', true);
    press(about('doubt', /Viktor/), 'Yes');
    await waitFor(() => expect(about('doubt', /Viktor/)).toBeUndefined());
    const stay = bakery.stay('Viktor M.', '2027-06-06');
    expect([stay['state'], stay['version'], bakery.tables['corrections']!.length]).toEqual(['done', 1, 2]);
    expect(String(bakery.tables['week_private']![0]!['known'])).toContain(`right|${String(stay['id'])}|1`);
  });

  it('a break pressed without an In is told as it was pressed', async () => {
    await bakery.tap('Sara C.', 'break', '2027-06-08 06:30');
    await open();
    expect(about('forgot', /Sara/).textContent).toContain('Break 06:30, no In.');
  });

  it('a page with nothing to ask says so and leads on', async () => {
    as('u-kai');
    render(<Page />);
    expect(await screen.findByText('Everything is clear.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hours of the week' }));
    expect(world.navigated.at(-1)?.to).toContain('staff-rota-hours');
  });

  it('whoever leads no place is refused', async () => {
    as('u-tom');
    render(<Page />);
    await waitFor(() => expect(screen.getByTestId('staff-rota-clear-up').textContent).toContain('You do not have permission'));
  });
});
