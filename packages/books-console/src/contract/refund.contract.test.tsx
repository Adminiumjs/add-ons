/** A refund that handed out another sum than it says came back at each tax rate: a server from 0.4.27 on books it and tells of it, and the entry shows it. */
import { screen, within } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { EntryView } from '../doors.ts';
import { ENGINES, ok, openWorld, TELLS_REFUNDS, type World } from './harness.ts';
import { deli, showingAddOn } from './practice.ts';
import { matchAll, nightOf, openBooks, stateOf, turnOn } from './stage.ts';
import { SERVICE, text, visit } from './visit.tsx';

const LONG = { timeout: 30_000 };
const NOTE = 'One refund doesn’t come to what it says came back';

describe.skipIf(!TELLS_REFUNDS).each(ENGINES)('a refund that does not add up, on %s', (engine) => {
  let world: World;
  const night = async (at: string, sent: number, what: string): Promise<void> => {
    vi.setSystemTime(Date.parse(`${at}Z`));
    await nightOf(world, at, (counts) => counts.sent === sent, what);
  };
  /** The entry of a day, open on the screen. */
  const opened = async (day: string): Promise<EntryView> => {
    const { id } = (await stateOf(world.owner)).company!;
    const { entries } = ok(await world.owner.send<{ entries: { id: string; day: string }[] }>('GET', `/api/v1/books/company/${id}/entries?list=sent`));
    const one = entries.find((entry) => entry.day === day)!;
    visit(world.owner, SERVICE, 'documents', 'entry', one.id);
    return ok(await world.owner.send<EntryView>('GET', `/api/v1/books/entries/${one.id}`));
  };
  beforeAll(async () => {
    const now = Date.parse('2027-06-01T06:00:00Z');
    vi.useFakeTimers({ now, toFake: ['Date'] });
    world = await openWorld({ now, engine, apps: [deli()], addOns: [await showingAddOn('service')] });
    await world.practice();
    await openBooks(world);
    // Two rates and a gift card on one ticket. The refunds say what came back at each rate, and not that the card did.
    const ticket = await world.make('practice_till_orders', { number: 'T-8', status: 'paid', net: '20.00', tax: '4.00', rate: '20', net_2: '20.00', tax_2: '1.00', rate_2: '5', cards_sold: '50.00', total: '95.00', paid: '95.00', closed_at: '2027-06-01T09:00:00Z' });
    const paid = await world.make('practice_till_order_payments', { order_id: ticket, method: 'cash', amount: '95.00', paid_at: '2027-06-01T09:00:00Z' });
    await turnOn(world, 'till', 'self');
    await matchAll(world);
    await night('2027-06-02T03:50:00', 1, 'the day of the sale');
    await world.make('practice_till_order_refunds', { payment_id: paid, method: 'cash', amount: '62.00', net_1: '10.00', tax_1: '2.00', net_2: '0.00', tax_2: '0.00', made_at: '2027-06-02T09:00:00Z' });
    await night('2027-06-03T03:40:00', 2, 'the day of the refund');
  });
  afterAll(async () => {
    vi.useRealTimers();
    await world?.close();
  });

  it('is booked, and named with its ticket and its sum where the day is looked at', async () => {
    const view = await opened('2027-06-02');
    expect(view.refundsOff).toEqual([expect.objectContaining({ label: 'T-8', currency: 'EUR', decimals: 2, total: 5000 })]);
    await screen.findByText(NOTE, {}, LONG);
    expect(text()).toContain('Booked all the same, as it says here. Look whether the tax is right.');
    expect(text()).toContain(view.refundsOff![0]!.say);
    expect(within(screen.getByText(NOTE).closest('section') ?? document.body).getAllByText(/^T-8: .*50\.00/)).toHaveLength(1);
  });

  it('is said of no day whose refunds add up', async () => {
    expect((await opened('2027-06-01')).refundsOff).toEqual([]);
    await screen.findAllByText(/T-8|Sales at 20%/, {}, LONG);
    expect(screen.queryByText(NOTE)).toBeNull();
  });
});
