/** What a server from 0.4.23 on says as well: payments nobody enters, and gift cards an add-on sells itself. On an older one there is nothing to see, which the other two stories show. */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { ENGINES, NEWER, ok, openWorld, type World } from './harness.ts';
import { counter, desk, showingAddOn } from './practice.ts';
import { matchAll, moveCard, nightOf, openBooks, sell, stateOf } from './stage.ts';
import { dialog, SERVICE, text, visit } from './visit.tsx';

const LONG = { timeout: 30_000 };

describe.skipIf(!NEWER).each(ENGINES)('payments never entered and gift cards, on %s', (engine) => {
  let world: World;
  let card: number;
  const gearOf = async (app: string): Promise<string> => (await stateOf(world.owner)).company!.rules.find((one) => one.rule.startsWith('days:') && one.words.app === app)!.gear;
  const press = (within_: ReturnType<typeof within>, name: string): void => void fireEvent.click(within_.getByRole('radio', { name }));
  const night = async (at: string, sent: number, what: string): Promise<void> => {
    vi.setSystemTime(Date.parse(`${at}Z`));
    await nightOf(world, at, (counts) => counts.sent === sent, what);
  };
  beforeAll(async () => {
    const now = Date.parse('2027-06-01T06:00:00Z');
    vi.useFakeTimers({ now, toFake: ['Date'] });
    world = await openWorld({ now, engine, apps: [desk()], addOns: [counter(['practice-desk']), await showingAddOn('service')] });
    await world.practice();
    card = await moveCard(world, null, 30, '2027-05-20T10:00:00Z', 'card');
    await openBooks(world);
  });
  afterAll(async () => {
    vi.useRealTimers();
    await world?.close();
  });

  it('asks both questions one after the other, and only then switches', async () => {
    visit(world.owner, SERVICE, 'switches');
    press(within(await screen.findByRole('radiogroup', { name: 'Takings of Bookings' }, LONG)), 'By itself');
    press(dialog(), 'Yes, one rate for everything');
    fireEvent.click(dialog().getByRole('button', { name: 'Save' }));
    await screen.findByText('Do you enter every payment in Bookings?', {}, LONG);
    expect(await gearOf('Bookings')).toBe('off');
    press(dialog(), 'No, not every payment');
    fireEvent.click(dialog().getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect(await gearOf('Bookings')).toBe('self'), LONG);
    await screen.findByText(/^Not every payment is entered: said by/, {}, LONG);
  });
  it('says which cards do not go, and asks nothing before they do', async () => {
    await moveCard(world, card, 100, '2027-06-01T05:00:00Z', 'cash', 130);
    visit(world.owner, SERVICE, 'switches');
    await waitFor(() => expect(text()).toContain('€100.00. Enter them in the books by hand.'), LONG);
    press(within(await screen.findByRole('radiogroup', { name: 'Takings of Card Counter' }, LONG)), 'By itself');
    await waitFor(async () => expect(await gearOf('Card Counter')).toBe('self'), LONG);
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(text()).not.toContain('Enter them in the books by hand.'), LONG);
  });
  it('names the line of cards that were corrected or ended', async () => {
    await sell(world, 'desk', 'V-1', '2027-06-01T09:00:00Z', { net: '100.00', tax: '20.00', total: '120.00' });
    const half = await world.make('practice_desk_orders', { number: 'V-2', status: 'paid', rate: '20', net: '50.00', tax: '10.00', total: '60.00', paid: '20.00', closed_at: '2027-06-01T10:00:00Z' });
    await world.make('practice_desk_order_payments', { order_id: half, method: 'cash', amount: '20.00', paid_at: '2027-06-01T10:00:00Z' });
    visit(world.owner, SERVICE, 'matching');
    await screen.findByRole('combobox', { name: 'Account for Gift cards corrected or ended' }, LONG);
    await matchAll(world);
  });
  it('sends a sale as far as its money was entered, and names the rest', async () => {
    await night('2027-06-02T03:50:00', 2, 'the first day of both');
    visit(world.owner, SERVICE, 'documents', 'compare');
    const bookings = within(await screen.findByRole('region', { name: 'Bookings' }, LONG));
    await bookings.findByText('Payments never entered (1)', {}, LONG);
    expect(bookings.getByText('V-2')).toBeTruthy();
    expect(bookings.queryByRole('button', { name: 'Seen to it: V-2' })).toBeNull();
    const { id } = (await stateOf(world.owner)).company!;
    const { entries } = ok(await world.owner.send<{ entries: { id: string; kind: string; app: string | null }[] }>('GET', `/api/v1/books/company/${id}/entries?list=sent`));
    const day = entries.find((one) => one.kind === 'takings' && one.app === 'Bookings')!;
    visit(world.owner, SERVICE, 'documents', 'entry', day.id);
    await screen.findByText('One sale of this day has payments that were never entered', {}, LONG);
    expect(text()).toContain('€40.00');
  });
  it('holds the cards against the books, and what nothing explains can be seen to', async () => {
    visit(world.owner, SERVICE, 'documents', 'compare');
    let cards = within(await screen.findByRole('region', { name: 'Card Counter' }, LONG));
    await cards.findByText('The gift cards agree: the books owe as much on them as is left.', {}, LONG);
    expect(cards.getByRole('table', { name: 'Gift cards against your books' }).textContent).toContain('Card Counter');
    // A balance nobody's row explains.
    await world.change('practice_counter_gift_cards', card, { balance: '125.00' });
    await moveCard(world, null, 40, '2027-06-01T11:00:00Z', null);
    visit(world.owner, SERVICE, 'documents', 'compare');
    cards = within(await screen.findByRole('region', { name: 'Card Counter' }, LONG));
    await cards.findByText(/The gift cards and the books do not agree yet/, {}, LONG);
    fireEvent.click(cards.getAllByRole('button', { name: /^Seen to it: / })[0]!);
    fireEvent.click(dialog().getByRole('button', { name: 'Seen to it' }));
    await cards.findByRole('button', { name: /^Take it back: / }, LONG);
  });
  it('the sum the books need once says what was left on the cards', async () => {
    visit(world.owner, SERVICE, 'start', 'company');
    await waitFor(() => expect(text()).toContain('Left on gift cards · Card CounterOne card with something left on it€30.00'), LONG);
  });
});
