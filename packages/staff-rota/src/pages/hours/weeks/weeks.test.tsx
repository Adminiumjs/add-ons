// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { openEmpty, openFull, signIn } from '../../../cases/bakery-page.ts';
import { BAKERY_NOW, wall, type Bakery } from '../../../cases/bakery.ts';
import { said } from '../../../cases/stage.ts';
import { resetWorld, world } from '../../testing/host.tsx';
import { reasonEnough } from '../acts.ts';
import Page from './index.tsx';

let bakery: Bakery;
beforeEach(async () => {
  resetWorld();
  bakery = await openFull();
  vi.useFakeTimers({ now: BAKERY_NOW, toFake: ['Date'] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const piece = (from: string): HTMLElement => document.querySelector<HTMLElement>(`[data-part="piece"][data-from="${from}"]`)!;
const line = (from: string, name: string): HTMLElement => piece(from).querySelector<HTMLElement>(`[data-part="line"][data-name="${name}"]`)!;
const cells = (row: HTMLElement): string[] => [...row.querySelectorAll('td')].map((one) => one.textContent ?? '');
const open = async (userId = 'u-lena', planner = false): Promise<void> => {
  signIn(bakery, userId, planner);
  render(<Page />);
  await waitFor(() => expect(document.querySelector('[data-part="piece"]') ?? document.querySelector('[data-part="day"]')).not.toBeNull());
};
const say = async (name: string, day: string, values: Record<string, unknown>, by = 'u-lena'): Promise<void> => {
  const stay = bakery.stay(name, day);
  const row = { id: 700 + bakery.tables['corrections']!.length, member_id: bakery.who[name]!, stint_id: stay['id'], what: 'times', day, in_at: stay['in_at'], out_at: stay['out_at'], break_minutes: stay['break_minutes'], reason: 'He stayed until later', state: 'applied', asked_by: by, decided_by: null, decided_at: null, ...values };
  bakery.tables['corrections']!.push(row);
  expect(bakery.apply(row, by)).toBeNull();
};

describe('the hours of a week', () => {
  it('opens on the week that is over, in the two pieces the month cuts it into', async () => {
    await open();
    expect(screen.getByText('May 31 – June 6')).toBeTruthy();
    expect(cells(line('2027-05-31', 'Olga P.')).slice(0, 5)).toEqual(['6:00', '6:00', '0:00', '–', ' Open']);
    expect(cells(line('2027-06-01', 'Olga P.')).slice(0, 5)).toEqual(['6:00', '5:50', '−0:10', '–', ' Open']);
    expect(cells(line('2027-06-01', 'Lena H.'))[4]).toContain('A planner approves this');
    expect(within(line('2027-06-01', 'Lena H.')).queryByRole('button', { name: /Approve/ })).toBeNull();
  });

  it('who had no shift and has no hours is one line, and a name is found all the same', async () => {
    await open();
    expect(line('2027-06-01', 'Ali D.')).toBeNull();
    expect(piece('2027-06-01').textContent).toMatch(/people had no shift and have no hours/);
    fireEvent.click(within(piece('2027-06-01')).getByRole('button', { name: 'Show' }));
    expect(line('2027-06-01', 'Ali D.').textContent).toContain('No hours');
  });

  it('on the first day there is no wall of empty rows, and nothing to approve', async () => {
    bakery = await openEmpty();
    await open();
    expect(document.querySelectorAll('[data-part="line"]').length).toBe(0);
    expect(piece('2027-06-01').textContent).toContain('No shifts and no hours');
    expect(screen.queryByRole('button', { name: /Approve/ })).toBeNull();
  });

  it('the sum is the sum of the rows, and every row the sum of its stays', async () => {
    await open();
    for (const from of ['2027-05-31', '2027-06-01']) {
      const rows = [...piece(from).querySelectorAll<HTMLElement>('[data-part="line"]')];
      const minutes = (text: string): number => (text === '–' ? 0 : Number(text.split(':')[0]) * 60 + Number(text.split(':')[1]));
      const total = rows.reduce((all, row) => all + minutes(cells(row)[1]!), 0);
      expect(cells(piece(from).querySelector<HTMLElement>('tr.sum')!)[1]).toBe(said(total));
      const to = from === '2027-05-31' ? '2027-05-31' : '2027-06-06';
      const stays = bakery.tables['stints']!.filter((row) => String(row['day']).slice(0, 10) >= from && String(row['day']).slice(0, 10) <= to && row['place_id'] !== 2);
      expect(total).toBe(stays.reduce((all, row) => all + Number(row['minutes']), 0));
    }
  });

  it('all without questions are approved with one press, and nobody approves their own', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Approve all without questions (4)' }));
    await waitFor(() => expect(bakery.sheet('Olga P.', '2027-06-01')['state']).toBe('approved'));
    expect(['Olga P.', 'Jon P.'].map((name) => bakery.sheet(name, '2027-05-31')['state'])).toEqual(['approved', 'approved']);
    expect(bakery.sheet('Lena H.', '2027-06-01')['state']).toBe('open');
    await waitFor(() => expect(screen.queryByRole('button', { name: /Approve all/ })).toBeNull());
    // The first of the two pieces is through, and out of the way.
    expect(within(piece('2027-05-31')).getByRole('button', { expanded: false }).textContent).toContain('Approved');
  });

  it('a week with a question leads to it, and one that is not over waits', async () => {
    world.search = { week: '2027-06-07' };
    await open();
    expect(within(line('2027-06-07', 'Ali D.')).getByRole('button', { name: '1 question' })).toBeTruthy();
    expect(cells(line('2027-06-07', 'Tom R.'))[4]).toBe('At work now');
    expect(cells(line('2027-06-07', 'Olga P.'))[4]).toBe('Not over yet');
    expect(line('2027-06-07', 'Jon P.').textContent).toContain('Sun to Mon Jun 7: 9:40 rest, 11:00 is set.');
    expect(screen.queryByRole('button', { name: /Approve all/ })).toBeNull();
    fireEvent.click(within(line('2027-06-07', 'Ali D.')).getByRole('button', { name: 'Clear up' }));
    expect(world.navigated.at(-1)?.to).toContain('clear-up');
  });

  it('hours that change after they were approved say from what to what, who and when', async () => {
    Object.assign(bakery.sheet('Jon P.', '2027-05-31'), { state: 'approved', approved_by: 'u-lena', approved_at: new Date(BAKERY_NOW - 60_000).toISOString() });
    await say('Jon P.', '2027-05-31', { out_at: wall('2027-05-31 14:25') });
    expect(bakery.sheet('Jon P.', '2027-05-31')['state']).toBe('changed');
    await open();
    const row = line('2027-05-31', 'Jon P.');
    expect(cells(row)[1]).toBe('7:27  becomes  7:52');
    expect(row.textContent).toContain('Changed since');
    expect(row.textContent).toContain('Out 14:00  becomes  14:25, You, Wed Jun 9, 09:20');
    // Never with the others: somebody looks at it once more.
    expect(screen.getByRole('button', { name: 'Approve all without questions (3)' })).toBeTruthy();
    fireEvent.click(within(row).getByRole('button', { name: /^Approve Jon/ }));
    await waitFor(() => expect(bakery.sheet('Jon P.', '2027-05-31')['state']).toBe('approved'));
  });

  it('an older week that is not approved is one press away', async () => {
    world.search = { week: '2027-06-07' };
    await open();
    const older = document.querySelector<HTMLElement>('[data-part="older"]')!;
    expect(older.textContent).toContain('1 older week is not approved.');
    fireEvent.click(within(older).getByRole('button', { name: 'Look at the oldest' }));
    expect(world.navigated.at(-1)).toMatchObject({ search: { week: '2027-05-31' } });
  });

  it('hours that moved while the page was open are not approved', async () => {
    await open();
    bakery.stay('Olga P.', '2027-06-01')['minutes'] = 340;
    bakery.sheet('Olga P.', '2027-06-01')['minutes'] = 340;
    fireEvent.click(screen.getByRole('button', { name: /Approve all without questions/ }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Olga P.: the hours changed while this page was open. Not approved.'));
    expect([bakery.sheet('Olga P.', '2027-06-01')['state'], bakery.sheet('Olga P.', '2027-05-31')['state']]).toEqual(['open', 'approved']);
  });

  it('a person who left stays in the weeks they worked', async () => {
    bakery.tables['members']!.find((row) => row['id'] === bakery.who['Olga P.'])!['active'] = false;
    await open();
    expect(cells(line('2027-06-01', 'Olga P.'))[1]).toBe('5:50');
    expect(piece('2027-06-01').textContent).not.toContain('Kai B.');
  });
});

describe('one person’s week', () => {
  const day = (date: string): HTMLElement => document.querySelector<HTMLElement>(`[data-part="day"][data-day="${date}"]`)!;
  const at = (name: string, from: string): void => {
    world.splat = `staff-rota-hours/person/${String(bakery.sheet(name, from)['id'])}`;
  };

  it('shows every day, and what stood there before beside who changed it and why', async () => {
    await say('Olga P.', '2027-06-07', { out_at: wall('2027-06-07 15:30'), reason: 'Olga closed the counter' });
    at('Olga P.', '2027-06-07');
    await open();
    expect(document.querySelectorAll('[data-part="day"]').length).toBe(7);
    const history = [...day('2027-06-07').querySelectorAll('[data-part="history"] p')];
    expect(history.map((one) => one.textContent)).toEqual(['Out 15:10, tapped · 5:40', 'Out 15:30, You, Wed Jun 9, 09:20: Olga closed the counter · 6:00']);
    expect(history[0]!.querySelector('s')?.textContent).toBe('Out 15:10, tapped');
    expect(screen.getByText('worked 12:00')).toBeTruthy();
    expect(screen.getByText('planned 12:00')).toBeTruthy();
  });

  it('a correction wants its reason, shows what the day becomes, and keeps the old times', async () => {
    at('Olga P.', '2027-06-01');
    await open();
    fireEvent.click(within(day('2027-06-01')).getByRole('button', { name: /^Correct/ }));
    fireEvent.change(within(day('2027-06-01')).getByLabelText('Out'), { target: { value: '15:30' } });
    expect(day('2027-06-01').textContent).toContain('09:30 to 15:30: 5:50  becomes  6:00. Olga is told.');
    expect((within(day('2027-06-01')).getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(within(day('2027-06-01')).getByLabelText('What happened?'), { target: { value: 'She counted the till' } });
    fireEvent.click(within(day('2027-06-01')).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.getByText('worked 12:00')).toBeTruthy());
    expect(bakery.tables['stint_versions']!.filter((row) => row['stint_id'] === bakery.stay('Olga P.', '2027-06-01')['id']).map((row) => said(row['minutes']))).toEqual(['5:50', '6:00']);
  });

  it('hours nobody clocked are added, and hours that were no work taken out, each with its reason', async () => {
    at('Olga P.', '2027-06-01');
    await open();
    fireEvent.click(within(day('2027-06-02')).getByRole('button', { name: /^Add hours/ }));
    const add = (label: string, value: string): void => void fireEvent.change(within(day('2027-06-02')).getByLabelText(label), { target: { value } });
    add('In', '9');
    add('Out', '1230');
    add('What happened?', 'Helped with the stock');
    fireEvent.click(within(day('2027-06-02')).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(said(bakery.stay('Olga P.', '2027-06-02')?.['minutes'])).toBe('3:30'));
    await waitFor(() => expect(within(day('2027-06-02')).getByRole('button', { name: /^Correct/ })).toBeTruthy());
    fireEvent.click(within(day('2027-06-02')).getByRole('button', { name: /^Correct/ }));
    fireEvent.click(within(day('2027-06-02')).getByRole('button', { name: 'This was no work …' }));
    add('What happened?', 'It was somebody else');
    fireEvent.click(within(day('2027-06-02')).getByRole('button', { name: 'It was no work' }));
    await waitFor(() => expect(day('2027-06-02').textContent).toContain('No work, You'));
    expect(screen.getByText('worked 11:50')).toBeTruthy();
  });

  it('presses that came later are one line, however many they are', async () => {
    for (const [kind, time] of [['in', '06:00'], ['break', '09:00'], ['back', '09:30'], ['out', '11:30']] as const) await bakery.tap('Sara C.', kind, `2027-06-08 ${time}`, { late: true, via: 'phone' });
    at('Sara C.', '2027-06-07');
    await open();
    expect((day('2027-06-08').textContent.match(/sent later/g) ?? []).length).toBe(1);
    expect(day('2027-06-08').textContent).toContain('In 06:00, Break 09:00, Back 09:30, Out 11:30: sent later, arrived');
  });

  it('nobody corrects their own', async () => {
    at('Lena H.', '2027-06-01');
    await open();
    expect(screen.queryByRole('button', { name: /^Correct|^Add hours/ })).toBeNull();
    expect(screen.getByTestId('staff-rota-person-week').textContent).toContain('These are your own hours.');
  });

  it('a night counts for the day it began, and the night the clocks change says so', async () => {
    resetWorld();
    bakery = await openEmpty();
    await bakery.day('Viktor M.', '2027-10-30', '22:00', '06:00', ['03:30', '04:00']);
    vi.setSystemTime(Date.parse('2027-11-01T08:00:00Z'));
    at('Viktor M.', '2027-10-25');
    await open();
    expect(day('2027-10-30').textContent).toContain('Counts for Saturday October 30, the day it began.');
    expect(day('2027-10-30').textContent).toContain('Clocks went back one hour this night. 22:00 to 06:00 were 9:00.');
    expect(screen.getByText('worked 8:30')).toBeTruthy();
  });

  it('two places in one day stand under each other, and the month adds up', async () => {
    await bakery.day('Mia K.', '2027-06-08', '08:00', '11:00');
    await bakery.day('Mia K.@B', '2027-06-08', '12:00', '14:00');
    vi.setSystemTime(BAKERY_NOW);
    at('Mia K.', '2027-06-07');
    world.search = { days: 'month' };
    await open('u-selin', true);
    expect(document.querySelectorAll('[data-day="2027-06-08"]').length).toBe(2);
    expect(document.querySelectorAll('[data-part="day"]').length).toBe(31);
    expect(screen.getByText('worked 5:00')).toBeTruthy();
    expect(screen.getByTestId('staff-rota-person-week').textContent).toContain('Weststadt');
  });

  it('on paper stands everything, what stood before struck through', async () => {
    await say('Olga P.', '2027-06-07', { out_at: wall('2027-06-07 15:30'), reason: 'Olga closed the counter' });
    at('Olga P.', '2027-06-07');
    const print = vi.fn();
    window.print = print;
    await open('u-selin', true);
    fireEvent.click(screen.getByRole('button', { name: 'Print' }));
    await waitFor(() => expect(print).toHaveBeenCalled());
    const paper = document.querySelector<HTMLElement>('[data-part="paper"]')!;
    expect(paper.textContent).toContain('Olga Petrova');
    expect(paper.textContent).toContain('Payroll number 107');
    expect([...paper.querySelectorAll('s')].map((one) => one.textContent)).toEqual(['09:30', '15:10', '5:40']);
    expect(paper.textContent).toContain('Lena H., Wed Jun 9, 09:20: Olga closed the counter');
    expect(paper.textContent).toContain('worked 12:00');
  });

  it('paper says who somebody is, never “You”', async () => {
    await say('Olga P.', '2027-06-07', { out_at: wall('2027-06-07 15:30'), reason: 'Olga closed the counter' });
    at('Olga P.', '2027-06-07');
    const print = vi.fn();
    window.print = print;
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Print' }));
    await waitFor(() => expect(print).toHaveBeenCalled());
    const paper = document.querySelector<HTMLElement>('[data-part="paper"]')!.textContent;
    expect(paper).toContain('Lena H., Wed Jun 9, 09:20: Olga closed the counter');
    expect(paper).not.toContain('You');
  });

  it('hours that are not there are said to be gone', async () => {
    world.splat = 'staff-rota-hours/person/99999';
    signIn(bakery, 'u-lena');
    render(<Page />);
    expect(await screen.findByText('These hours are not there, or not yours to look at.')).toBeTruthy();
  });
});

describe('a week whose hours were kept across the end of a month', () => {
  it('stays one piece, with everybody’s hours in it once', async () => {
    const sheets = bakery.tables['sheets']!;
    const [olga, day] = [bakery.who['Olga P.']!, (row: Record<string, unknown>, column: string) => String(row[column]).slice(0, 10)];
    const [first, second] = ['2027-05-31', '2027-06-01'].map((from) => sheets.find((one) => one['member_id'] === olga && day(one, 'from_day') === from)!);
    for (const stay of bakery.tables['stints']!) if (stay['sheet_id'] === second!['id']) stay['sheet_id'] = first!['id'];
    Object.assign(first!, { to_day: second!['to_day'], minutes: Number(first!['minutes']) + Number(second!['minutes']) });
    sheets.splice(sheets.indexOf(second!), 1);
    await open();
    expect(document.querySelectorAll('[data-part="piece"]')).toHaveLength(1);
    expect(cells(line('2027-05-31', 'Olga P.')).slice(0, 3)).toEqual(['12:00', '11:50', '−0:10']);
    // Whose hours are cut keeps both, each approved on its own.
    const both = Object.entries(bakery.who).filter(([, member]) => sheets.filter((one) => one['member_id'] === member && ['2027-05-31', '2027-06-01'].includes(day(one, 'from_day'))).length === 2).map(([name]) => name);
    const shown = both.filter((name) => line('2027-05-31', name) !== null);
    expect(shown.length).toBeGreaterThan(0);
    for (const name of shown) expect(piece('2027-05-31').querySelectorAll(`[data-part="line"][data-name="${name}"]`)).toHaveLength(2);
  });
});

describe('a reason somebody can be told', () => {
  it('is three words, or four characters where words have no spaces between them', () => {
    expect(['Went home', 'She went home', '· · ·', '忘了', '忘记打卡', '忘記打卡了'].map(reasonEnough)).toEqual([false, true, false, false, true, true]);
  });
});
