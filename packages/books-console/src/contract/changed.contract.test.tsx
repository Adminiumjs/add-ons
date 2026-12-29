/** A day that did not add up and was left out, whose figures are put right later: a server from 0.4.25 on says both, and the screen shows them before anything goes. */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { EntryView } from '../doors.ts';
import { ENGINES, ok, openWorld, TELLS_CHANGED, type World } from './harness.ts';
import { showingAddOn, till } from './practice.ts';
import { matchAll, nightOf, openBooks, sell, stateOf, turnOn } from './stage.ts';
import { dialog, SERVICE, text, visit } from './visit.tsx';

const LONG = { timeout: 30_000 };
const NOTE = 'This day was left out before';

describe.skipIf(!TELLS_CHANGED).each(ENGINES)('what changed of a day that was left out, on %s', (engine) => {
  let world: World;
  let ticket: number;
  const waiting = async (list: string): Promise<{ id: string; day: string; number: string }[]> => ok(await world.owner.send<{ entries: { id: string; day: string; number: string }[] }>('GET', `/api/v1/books/company/${(await stateOf(world.owner)).company!.id}/entries?list=${list}`)).entries;
  const night = async (at: string, settled: Parameters<typeof nightOf>[2], what: string): Promise<void> => {
    vi.setSystemTime(Date.parse(`${at}Z`));
    await nightOf(world, at, settled, what);
  };
  const opened = async (list: string): Promise<EntryView> => {
    const [one, ...more] = await waiting(list);
    expect(more).toEqual([]);
    visit(world.owner, SERVICE, 'documents', 'entry', one!.id);
    return ok(await world.owner.send<EntryView>('GET', `/api/v1/books/entries/${one!.id}`));
  };
  const rows = (): (string | null)[][] => within(screen.getByRole('region', { name: NOTE })).getAllByRole('row').slice(1).map((row) => [...row.children].map((one) => one.textContent));
  beforeAll(async () => {
    const now = Date.parse('2027-06-01T06:00:00Z');
    vi.useFakeTimers({ now, toFake: ['Date'] });
    world = await openWorld({ now, engine, apps: [till()], addOns: [await showingAddOn('service')] });
    await world.practice();
    await openBooks(world);
    // Food and drinks on one ticket, of which the app names the drinks alone.
    ticket = await sell(world, 'till', 'T-1', '2027-06-01T09:00:00Z', { net: '10.00', tax: '2.00', total: '33.60' });
    // What is still owed has no tax here, so what the app says of the tax later makes another sum of it.
    ok(await world.owner.send('PUT', `/api/v1/books/company/${(await stateOf(world.owner)).company!.id}/answers/deposit-tax`, { answer: 'no', about: null }));
    await turnOn(world, 'till', 'self');
    await matchAll(world);
    await night('2027-06-02T03:50:00', (counts) => counts['needs-you'] === 1, 'the day that does not add up');
  });
  afterAll(async () => {
    vi.useRealTimers();
    await world?.close();
  });

  it('a day of its own has no such note, and is left out as ever', async () => {
    expect((await opened('needs-you')).changed).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Leave it out' }, LONG));
    expect(screen.queryByRole('region', { name: NOTE })).toBeNull();
    expect(dialog().getByText(/will then not be in your books/)).toBeTruthy();
    fireEvent.click(dialog().getByRole('button', { name: 'Leave it out' }));
    await waitFor(async () => expect(await waiting('left-out')).toHaveLength(1), LONG);
  });
  it('the same sum with another tax stands there with both, and Send brings the difference', async () => {
    await world.change('practice_till_orders', ticket, { net: '28.00', tax: '5.60' });
    await night('2027-06-03T03:40:00', (counts) => counts.waiting === 1, 'what changed of it');
    const view = await opened('waiting');
    await screen.findByRole('region', { name: NOTE }, LONG);
    expect(text()).toContain('Reason: I enter it in my books by hand.');
    expect(rows()).toEqual([
      ['Total', '€33.60', '€33.60'],
      ['Tax', '€2.00', '€5.60'],
      ['Paid in advance or still owed', '€21.60', '€0.00'],
      ['Sales at 20%', '€10.00 + €2.00 Tax', '€28.00 + €5.60 Tax'],
    ]);
    // The entry is the difference alone: that is what goes.
    expect([view.entry.total, view.entry.tax, view.changed!.after.tax - view.changed!.before.tax]).toEqual([0, 360, 360]);
    expect(screen.getByText(/^“Send” brings only the difference into your books/)).toBeTruthy();
    expect(screen.getByText(/^“Leave it out” brings nothing into your books/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: NOTE })).toBeNull(), LONG);
    await night('2027-06-03T04:20:00', (counts) => counts.sent === 1, 'the difference in the books');
    // The day itself stays out.
    expect((await waiting('left-out')).map((one) => one.day)).toEqual(['2027-06-01']);
  });
  it('changed once more, it asks again from what went, and nothing goes when it is left out', async () => {
    await world.change('practice_till_orders', ticket, { net: '30.00', tax: '6.00', total: '36.00', paid: '36.00' });
    const { data } = ok(await world.owner.send<{ data: { id: number }[] }>('GET', `${world.at('practice_till_order_payments')}?limit=10`));
    await world.change('practice_till_order_payments', data[0]!.id, { amount: '36.00' });
    await night('2027-06-04T03:30:00', (counts) => counts.waiting === 1, 'the second change');
    await opened('waiting');
    await screen.findByRole('region', { name: NOTE }, LONG);
    expect(rows().slice(0, 2)).toEqual([['Total', '€33.60', '€36.00'], ['Tax', '€5.60', '€6.00']]);
    expect(rows()).toContainEqual(['Paid: Cash', '€33.60', '€36.00']);
    fireEvent.click(screen.getByRole('button', { name: 'Leave it out' }));
    expect(dialog().getByText(/^The difference will then not go to your books/)).toBeTruthy();
    fireEvent.click(dialog().getByRole('button', { name: 'Leave it out' }));
    await waitFor(async () => expect(await waiting('left-out')).toHaveLength(2), LONG);
    expect((await stateOf(world.owner)).company!.counts).toMatchObject({ sent: 1, waiting: 0, 'needs-you': 0 });
  });
});
