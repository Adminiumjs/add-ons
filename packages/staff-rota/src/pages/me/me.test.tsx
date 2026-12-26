// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetWorld, seed, world } from '../testing/host.tsx';
import { phone, resetPhone } from './testing/phone.ts';
import { spanOf } from '../week/when.ts';

const { default: Page } = await import('./index.tsx');
const { forgetQueues } = await import('./phone.ts');

/** Wednesday morning. */
const NOW = Date.parse('2027-06-09T07:50:00Z');
const ZONE = 'Europe/Berlin';
const iso = (at: number): string => new Date(at).toISOString();
type More = Record<string, string | number | null>;
const shift = (id: number, member: number | null, day: string, from: string, to: string, more: More = {}) => {
  const { startsAt, endsAt } = spanOf(ZONE, day, from, to);
  return { id, week_id: 1, place_id: 1, member_id: member, person_id: member === 21 ? 2 : member, job_id: 1, job_name: 'Café', day, starts_at: iso(startsAt), ends_at: iso(endsAt), break_minutes: 0, planned_minutes: (endsAt - startsAt) / 60_000, state: member === null ? 'open' : 'assigned', week_state: 'published', ...more };
};
const member = (id: number, name: string, user: string | null, more: Record<string, unknown> = {}) => ({ id, place_id: 1, person_id: id, short_name: name, user_id: user, time_zone: ZONE, week_starts: 'mon', lead: false, active: true, clock_state: 'out', since: null, ask_at: null, break_due_at: null, ...more });

function setTheWorld(): void {
  seed('places', [{ id: 1, name: 'Markt', time_zone: ZONE, active: true }, { id: 2, name: 'West', time_zone: ZONE, active: true }] as never);
  seed('people', [[1, 'Lena H.'], [2, 'Tom R.'], [3, 'Jon P.'], [4, 'Mia K.']].map(([id, name]) => ({ id: id!, short_name: name!, active: true })) as never);
  seed('members', [member(1, 'Lena H.', 'u-lena', { lead: true }), member(2, 'Tom R.', 'u-tom'), member(3, 'Jon P.', 'u-jon'), member(4, 'Mia K.', 'u-mia')] as never);
  seed('jobs', [{ id: 1, name: 'Café', position: 1, active: true }]);
  seed('weeks', [{ id: 1, place_id: 1, week_of: '2027-06-07', state: 'published' }]);
  seed('shifts', [
    shift(1, 2, '2027-06-09', '10:00', '16:00'),
    shift(2, 3, '2027-06-09', '10:00', '16:00'),
    shift(3, 2, '2027-06-11', '06:00', '12:00'),
    shift(4, 3, '2027-06-12', '07:00', '13:00'),
    shift(5, null, '2027-06-13', '12:00', '18:00'),
    shift(6, 2, '2027-06-15', '12:00', '18:00', { state: 'draft', week_state: 'draft' }),
  ]);
}
/** What the server does with a press, as far as the clock on the page shows it. */
const ledger = (row: Record<string, unknown>): void => {
  const state = { in: 'in', back: 'in', break: 'break', out: 'out' }[String(row['kind'])]!;
  for (const one of world.tables['members']!) if (one['user_id'] === phone.person) Object.assign(one, { clock_state: state, since: row['said_at'] as string });
};
const show = async (splat = ''): Promise<void> => {
  world.splat = `staff-rota-me${splat}`;
  render(<Page />);
  await act(async () => undefined);
};
const text = (): string => document.body.textContent!.replaceAll('\u00a0', ' ').replace(/@media[\s\S]*?\}\s*\}/g, '');
const later = async (ms: number): Promise<void> => {
  vi.setSystemTime(Date.now() + ms);
  await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
};
const press = async (name: string | RegExp): Promise<void> => {
  await act(async () => void fireEvent.click(screen.getByRole('button', { name })));
};

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  resetWorld();
  resetPhone();
  forgetQueues();
  phone.tapped = ledger;
  localStorage.clear();
  setTheWorld();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('today', () => {
  it('says when they work next, at first sight', async () => {
    await show();
    expect(text()).toContain('Today, Wednesday June 9');
    expect(text()).toContain('10:00–16:00');
    expect(text()).toContain('Café, Markt');
    expect(text()).toContain('With Jon P.');
    // A week that is not out is nobody's business yet, though a planner's role would read it.
    await later(24 * 3_600_000);
    expect(text()).toContain('Nothing today. Your next shift:');
    expect(text()).toContain('Tomorrow, Friday June 11');
  });

  it('a changed shift stands out until they say they have seen it', async () => {
    const was = spanOf(ZONE, '2027-06-09', '11:00', '16:00');
    seed('shift_notes', [{ id: 1, shift_id: 1, member_id: 2, for_whom: 'person', what: 'changed', change: 'changed', was_day: '2027-06-09', was_starts: iso(was.startsAt), was_ends: iso(was.endsAt), was_job: 'Café', was_break: 0, created_at: iso(NOW - 3_600_000) }]);
    world.decide = (table, row) => (table === 'shift_answers' ? { ...row, created_at: iso(Date.now()) } : row);
    await show();
    expect(text()).toContain('New: 10:00 instead of 11:00');
    await press('I have seen it');
    expect(text()).not.toContain('New: 10:00');
    expect(world.tables['shift_answers']).toMatchObject([{ shift_id: 1, member_id: 2, what: 'seen' }]);
  });

  it('a change that could not be said to be seen stays', async () => {
    const was = spanOf(ZONE, '2027-06-09', '11:00', '16:00');
    seed('shift_notes', [{ id: 1, shift_id: 1, member_id: 2, for_whom: 'person', what: 'changed', change: 'changed', was_day: '2027-06-09', was_starts: iso(was.startsAt), was_ends: iso(was.endsAt), was_job: 'Café', was_break: 0, created_at: iso(NOW - 3_600_000) }]);
    world.before = () => {
      throw new TypeError('no line');
    };
    await show();
    await press('I have seen it');
    expect(text()).toContain('New: 10:00 instead of 11:00');
    expect(text()).toContain('That did not go through.');
  });

  it('somebody whose role reads everybody sees only their own', async () => {
    phone.person = 'u-lena';
    seed('stints', [{ id: 1, member_id: 3, day: '2027-06-08', in_at: iso(NOW - 26 * 3_600_000), out_at: null, state: 'asks', question: 'no-out', minutes: 0 }] as never);
    seed('requests', [{ id: 1, kind: 'take', shift_id: 5, from_member: 3, state: 'asked', begins_at: iso(NOW + 9e8), created_at: iso(NOW) }] as never);
    await show();
    expect(text()).toContain('No shift of yours is out yet.');
    expect(text()).not.toContain('When did you leave');
    expect(text()).not.toContain('Waits for your lead');
  });

  it('nobody on the rota, and somebody who has left, are told so', async () => {
    phone.person = 'u-new';
    world.cannot.add('create:places');
    await show();
    expect(text()).toContain('You are not on the rota yet.Ask your lead to add you.');
    expect(screen.queryByRole('button', { name: /Open the week/ })).toBeNull();
    cleanup();
    // Whoever makes the rota has no lead to ask: often it is the first screen they see.
    world.cannot.delete('create:places');
    await show();
    expect(text()).toContain('You make the rota.');
    screen.getByRole('button', { name: /Open the week/ });
    cleanup();
    phone.person = 'u-jon';
    seed('members', world.tables['members']!.map((row) => (row['id'] === 3 ? { ...row, active: false } : row)));
    await show();
    expect(text()).toContain('You do not work here any more.');
    expect(screen.queryByRole('button', { name: 'Clock in' })).toBeNull();
    expect(screen.getByRole('button', { name: 'My hours' })).toBeTruthy();
  });
});

describe('the clock', () => {
  it('in, a break, back and out, each in one press', async () => {
    await show();
    await press('Clock in');
    expect(text()).toContain('Noted 09:50');
    expect(text()).toContain('In since 09:50');
    await later(3 * 3_600_000);
    expect(text()).toContain('Since 09:50');
    await press('Break');
    await later(20 * 60_000);
    expect(text()).toContain('Break since 12:50');
    await press('Back');
    await later(3 * 3_600_000);
    await press('Clock out');
    await later(20_000);
    expect(text()).toContain('Out 16:10');
    expect(text()).toContain('By mistake?');
    expect(world.tables['taps']!.map((row) => row['kind'])).toEqual(['in', 'break', 'back', 'out']);
    expect(world.tables['taps']!.every((row) => row['member_id'] === 2 && row['via'] === 'phone' && row['late'] === false)).toBe(true);
  });

  it('two taps of one thumb are one press', async () => {
    await show();
    const button = screen.getByRole('button', { name: 'Clock in' });
    await act(async () => (fireEvent.click(button), void fireEvent.click(button)));
    expect(world.tables['taps']).toHaveLength(1);
  });

  it('without a signal the press is kept with its time, says so, and goes once when the line is back', async () => {
    phone.line = 'off';
    await show();
    await press('Clock in');
    expect(text()).toContain('Noted 09:50');
    expect(text()).toContain('will be sent');
    await later(30 * 60_000);
    expect(text()).toContain('One tap is not sent yet.');
    expect(text()).toContain('In 09:50');
    // They are at work, whatever has arrived.
    expect(screen.getByRole('button', { name: 'Clock out' })).toBeTruthy();
    phone.line = 'on';
    await press('Send it now');
    await waitFor(() => expect(world.tables['taps']).toHaveLength(1));
    expect(world.tables['taps']![0]).toMatchObject({ said_at: iso(NOW), late: true });
    await waitFor(() => expect(text()).not.toContain('not sent yet'));
  });

  it('a press whose answer was lost is sent again under its key, and counts once', async () => {
    phone.line = 'lost';
    await show();
    await press('Clock in');
    await later(60_000);
    expect(text()).toContain('One tap is not sent yet.');
    phone.line = 'on';
    await press('Send it now');
    await waitFor(() => expect(phone.sends.length).toBeGreaterThan(1));
    expect(new Set(phone.sends.map((one) => one.key)).size).toBe(1);
    expect(world.tables['taps']).toHaveLength(1);
  });

  it('a press Adminium does not take says so until somebody was told', async () => {
    phone.refuse = 'FEATURE_OFF';
    await show();
    await press('Clock in');
    expect(text()).toContain('In 09:50 was not taken.');
    expect(screen.getByRole('button', { name: 'Clock in' })).toBeTruthy();
    await press('I have told them');
    expect(text()).not.toContain('was not taken');
  });

  it('undo takes a press back: the opposite one, or nothing at all where it never left the phone', async () => {
    await show();
    await press('Clock in');
    await later(3000);
    await press('Undo');
    expect(world.tables['taps']!.map((row) => row['kind'])).toEqual(['in', 'out']);
    expect(text()).toContain('Undone.');
    expect(text()).not.toContain('Out 09:50');
    cleanup();
    seed('taps', []);
    seed('members', world.tables['members']!.map((row) => ({ ...row, clock_state: 'out', since: null })));
    forgetQueues();
    phone.line = 'off';
    await show();
    await press('Clock in');
    await press('Undo');
    phone.line = 'on';
    await later(60_000);
    expect(world.tables['taps']).toHaveLength(0);
    expect(text()).not.toContain('not sent yet');
  });

  it('asks where only when nothing says it', async () => {
    seed('members', [...world.tables['members']!, member(21, 'Tom R.', 'u-tom', { place_id: 2, person_id: 2 })] as never);
    await show();
    await press('Clock in');
    // The shift at ten is at the first place.
    expect(world.tables['taps']![0]!['member_id']).toBe(2);
    cleanup();
    forgetQueues();
    seed('taps', []);
    seed('shifts', []);
    seed('members', world.tables['members']!.map((row) => ({ ...row, clock_state: 'out', since: null })));
    await show();
    await press('Clock in all the same');
    const asked = screen.getByRole('dialog', { name: 'Where are you working?' });
    await act(async () => void fireEvent.click(within(asked).getByRole('button', { name: 'West' })));
    expect(world.tables['taps']![0]!['member_id']).toBe(21);
  });

  it('asks about the break before they go, once it is due', async () => {
    seed('members', world.tables['members']!.map((row) => (row['id'] === 2 ? { ...row, clock_state: 'in', since: iso(NOW - 7 * 3_600_000), break_due_at: iso(NOW - 3_600_000) } : row)));
    await show();
    expect(text()).toContain('No break is noted today.');
    await press(/I had my break/);
    expect(world.tables['taps']![0]).toMatchObject({ kind: 'out', break_said: true });
  });
});

describe('swaps and open shifts', () => {
  it('asks a colleague for one of theirs, and says that both still come', async () => {
    await show('/swap/3');
    expect(text()).toContain('06:00–12:00');
    expect(screen.getByRole('button', { name: 'Ask' }).getAttribute('aria-disabled')).toBe('true');
    await act(async () => void fireEvent.click(screen.getByRole('radio', { name: /Jon P\./ })));
    // Two of his could be had for this one.
    await act(async () => void fireEvent.click(screen.getByRole('radio', { name: /Sat Jun 12/ })));
    await press('Ask Jon');
    expect(world.tables['requests']).toMatchObject([{ kind: 'swap', shift_id: 3, other_shift_id: 4, from_member: 2, to_member: 3, state: 'asked' }]);
    const [request] = world.tables['requests']!;
    expect(world.navigated.at(-1)!.to).toContain(`swap/request/${String(request!['id'])}`);
    cleanup();
    await show(`/swap/request/${String(request!['id'])}`);
    expect(text()).toContain('Jon still has to agree');
    expect(text()).toContain('Until then you still come to your shift on Fri Jun 11');
    cleanup();
    phone.person = 'u-jon';
    await show(`/swap/request/${String(request!['id'])}`);
    expect(text()).toContain('Tom R. asks you to swap.');
    await press('Agree');
    expect(world.tables['requests']![0]!['state']).toBe('agreed');
    expect(text()).toContain('Your lead still has to say yes');
  });

  it('a swap refused says by whom and why', async () => {
    seed('requests', [{ id: 9, kind: 'swap', shift_id: 3, other_shift_id: 4, from_member: 2, to_member: 3, state: 'refused', agreed_by: 'u-jon', answered_by: 'u-lena', answered_at: iso(NOW), refused_why: 'Jon opens the shop', begins_at: iso(NOW + 9e8), created_at: iso(NOW - 1000) }] as never);
    await show('/swap/request/9');
    expect(text()).toContain('Your lead said no.');
    expect(text()).toContain('Jon opens the shop');
    expect(text()).toContain('Both shifts stay as they were.');
  });

  it('asks for an open shift once, takes it back, and hears when somebody else has it', async () => {
    world.tables['shifts']!.find((row) => row['id'] === 5)!['asked'] = 1;
    await show('/open');
    expect(text()).toContain('One person has asked for it.');
    await press(/I.d like this one/);
    expect(world.tables['requests']).toMatchObject([{ kind: 'take', shift_id: 5, from_member: 2 }]);
    expect(text()).toContain('Your lead decides.');
    await act(async () => {
      Object.assign(world.tables['shifts']!.find((row) => row['id'] === 5)!, { member_id: 4, person_id: 4, state: 'assigned' });
      seed('shifts', world.tables['shifts']!);
    });
    expect(text()).toContain('This time somebody else has it.');
    expect(text()).toContain('Thank you for asking.');
  });

  it('without an answer nothing is claimed, and pressing again asks once', async () => {
    phone.line = 'lost';
    await show('/open');
    await press(/I.d like this one/);
    phone.line = 'on';
    expect(world.tables['requests']).toHaveLength(1);
    await waitFor(() => expect(text()).toContain('Asked.'));
  });
});

describe('what is told and asked', () => {
  it('a weekday they cannot work goes to every place, and is one entry', async () => {
    seed('members', [...world.tables['members']!, member(21, 'Tom R.', 'u-tom', { place_id: 2, person_id: 2 })] as never);
    await show('/cannot');
    await act(async () => void fireEvent.click(screen.getByRole('radio', { name: 'Friday' })));
    expect(text()).toContain('You have a shift then: Fri Jun 11.');
    await press('Save');
    await waitFor(() => expect(world.tables['availability']).toHaveLength(2));
    expect(world.tables['availability']!.map((row) => [row['member_id'], row['kind'], row['weekday'], row['day']])).toEqual([[2, 'cannot', 'fri', null], [21, 'cannot', 'fri', null]]);
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Remove: Every Friday' })).toHaveLength(1));
    await press('Remove: Every Friday');
    await press('Remove');
    await waitFor(() => expect(world.tables['availability']).toHaveLength(0));
  });

  it('several days are one word to every place', async () => {
    await show('/cannot');
    await act(async () => void fireEvent.click(screen.getByRole('tab', { name: 'Once' })));
    fireEvent.change(screen.getByLabelText('Day'), { target: { value: '2027-06-10' } });
    await press('Several days …');
    fireEvent.change(screen.getByLabelText('Until (can stay empty)'), { target: { value: '2027-06-08' } });
    await press('Save');
    expect(world.tables['availability'] ?? []).toHaveLength(0);
    fireEvent.change(screen.getByLabelText('Until (can stay empty)'), { target: { value: '2027-06-13' } });
    expect(text()).toContain('You have a shift then: Fri Jun 11.');
    await press('Save');
    await waitFor(() => expect(world.tables['availability']).toHaveLength(1));
    expect(world.tables['availability']![0]).toMatchObject({ weekday: null, day: '2027-06-10', until: '2027-06-13', from_time: null });
    await screen.findByRole('button', { name: 'Remove: Thu to Sun Jun 13' });
  });

  it('the hours of a week, and a question about them', async () => {
    seed('sheets', [{ id: 1, member_id: 2, from_day: '2027-06-07', to_day: '2027-06-13', state: 'open' }]);
    seed('stints', [
      { id: 1, member_id: 2, day: '2027-06-07', in_at: '2027-06-07T04:00:00.000Z', out_at: '2027-06-07T12:00:00.000Z', break_minutes: 30, minutes: 450, state: 'done' },
      { id: 2, member_id: 2, day: '2027-06-08', in_at: '2027-06-08T04:00:00.000Z', out_at: '2027-06-08T04:00:20.000Z', break_minutes: 0, minutes: 0, state: 'done' },
      { id: 3, member_id: 3, day: '2027-06-08', in_at: '2027-06-08T04:00:00.000Z', out_at: '2027-06-08T10:00:00.000Z', break_minutes: 0, minutes: 360, state: 'done' },
    ] as never);
    world.decide = (table, row) => (table === 'corrections' ? { ...row, state: 'asked', asked_by: 'u-tom', created_at: iso(Date.now()) } : row);
    await show('/hours');
    expect(text()).toContain('06:00–14:00');
    expect(text()).toContain('So farOpen7:30');
    // Pressed by mistake and taken back: no day of work.
    expect(text()).not.toContain('Tue Jun 8');
    cleanup();
    await show('/hours/1');
    fireEvent.change(screen.getByLabelText('Out'), { target: { value: '14.25' } });
    await press('Send');
    expect(text()).toContain('A few words, so that your lead understands.');
    fireEvent.change(screen.getByLabelText('What happened?'), { target: { value: 'The delivery was late' } });
    await press('Send');
    await waitFor(() => expect(world.tables['corrections']).toMatchObject([{ member_id: 2, stint_id: 1, what: 'times', day: '2027-06-07', in_at: '2027-06-07T04:00:00.000Z', out_at: '2027-06-07T12:25:00.000Z', break_minutes: 30 }]));
    cleanup();
    await show('/hours');
    expect(text()).toContain('You asked: Out 14:00 → 14:25. Your lead looks at it.');
  });

  it('when did you leave yesterday: nothing is chosen for them, and it is kept without a signal', async () => {
    seed('stints', [{ id: 7, member_id: 2, shift_id: 8, day: '2027-06-08', in_at: '2027-06-08T10:00:00.000Z', out_at: null, break_minutes: 0, minutes: 0, state: 'asks', question: 'no-out' }]);
    seed('shifts', [...world.tables['shifts']!, shift(8, 2, '2027-06-08', '12:00', '20:00')]);
    await show();
    expect(text()).toContain('When did you leave yesterday?');
    expect(text()).toContain('In 12:00, no Out. Shift ended 20:00.');
    // It does not stand in the way of a new day.
    expect(screen.getByRole('button', { name: 'Clock in' })).toBeTruthy();
    cleanup();
    phone.line = 'off';
    await show('/left/7');
    expect(screen.getAllByRole('radio').every((one) => one.getAttribute('aria-checked') === 'false')).toBe(true);
    await act(async () => void fireEvent.click(screen.getByRole('radio', { name: '20:00' })));
    fireEvent.change(screen.getByLabelText('What happened?'), { target: { value: 'Till was closed' } });
    await press('Send');
    expect(text()).toContain('20:00, thank you.');
    expect(text()).toContain('It is sent when the line is back.');
    expect(world.tables['corrections'] ?? []).toHaveLength(0);
    cleanup();
    await show();
    expect(text()).toContain('You have answered.');
  });

  it('mails: some can be switched off, and they come in the language of the person', async () => {
    seed('person_contact', [{ id: 4, person_id: 2, email: 'tom@example.com', mails: true, language: null }]);
    world.locale = 'de-DE';
    await show();
    await waitFor(() => expect(world.tables['person_contact']).toMatchObject([{ id: 4, language: 'de-DE', mails: true }]));
    cleanup();
    world.locale = 'en-US';
    await show('/about');
    expect(text()).toContain('you always get one');
    await act(async () => void fireEvent.click(screen.getByRole('radio', { name: 'No' })));
    await waitFor(() => expect(world.tables['person_contact']).toMatchObject([{ mails: false, no_offers: 1, self_id: 4 }]));
    expect(text()).not.toContain('no address of yours');
  });

  it('what is kept about them, and nothing about a PIN where there is none', async () => {
    seed('member_private', [{ id: 1, member_id: 2, hours_week: '20' }]);
    seed('settings', [{ id: 1, keep_years: 3 }]);
    world.tables['places']![0]!['contact_id'] = 1;
    world.api = () => {
      throw new Error('not there');
    };
    await show('/about');
    expect(text()).toContain('Tom R.');
    expect(text()).toContain('20:00 a week');
    expect(text()).toContain('Your lead: Lena');
    expect(text()).not.toContain('Lena H.');
    expect(text()).toContain('At least 3 years');
    expect(text()).not.toContain('PIN');
  });
});
