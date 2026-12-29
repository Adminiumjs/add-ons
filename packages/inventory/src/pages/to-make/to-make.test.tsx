// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { wordsFor } from '../shared/messages.ts';
import { MADE, REFUSAL, SHARED } from '../strings/index.ts';
import { resetWorld, seed, world } from '../testing/host.tsx';
import { missing, whoGets } from './missing.ts';
import { ToMake } from './ToMake.tsx';

const t = wordsFor(SHARED, REFUSAL, MADE);
const point = (id: number, item: number, name: string, more: Record<string, string | number | boolean | null>) => ({ id, item_id: item, item_name: name, place_id: 1, place_name: 'Cellar', source: 'made', item_active: true, reorder_paused: false, low: 1, available: '0', reorder_level: null, reorder_qty: null, to_order: '0', blocked: '0', ...more });

beforeEach(() => {
  resetWorld();
  seed('settings', [{ id: 1, default_place_id: 1 }]);
  seed('places', [{ id: 1, name: 'Cellar', active: true }]);
  seed('items', [{ id: 21, name: 'Strawberry jam', unit: 'Jar', decimals: 0, cost_avg: '1.8400', source: 'made', active: true, tracks_batches: true }, { id: 22, name: 'Lemon curd', unit: 'Jar', decimals: 0, cost_avg: '1.1000', source: 'made', active: true, tracks_batches: false }]);
  seed('stock_points', [
    point(10, 21, 'Strawberry jam', { available: '14.000', reorder_level: '20.000', reorder_qty: '60.000', to_order: '18.000', blocked: '21.000' }),
    point(11, 22, 'Lemon curd', { available: '-2.000', reorder_level: '6.000' }),
    point(12, 23, 'Jam sugar', { source: 'bought', available: '1.000', reorder_level: '6.000' }),
  ]);
  seed('reservations', [{ id: 9, stock_point_id: 10, state: 'waiting', qty: '18.000', aside: true, for_label: 'R-1009' }]);
  seed('levels', [{ id: 71, stock_point_id: 10, item_id: 21, batch_id: 7, batch_code: 'SJ0602', held_back: true, qty: '21.000' }]);
  seed('batches', [{ id: 7, item_id: 21, code: 'SJ0602', state: 'blocked', expires_on: '2028-06-02' }]);
  seed('movements', [{ id: 1, level_id: 71, kind: 'made', qty: '21.000', at: '2027-06-02T10:00:00.000Z', source_table: 'inventory:makings', source_row: '1' }]);
  seed('po_lines', [{ id: 1, po_id: 88, item_id: 23, item_name: 'Jam sugar', open_qty: '40.000', order_status: 'sent' }, { id: 2, po_id: 90, item_id: 23, item_name: 'Jam sugar', open_qty: '5.000', order_status: 'draft' }]);
  seed('purchase_orders', [{ id: 88, number: 'PO-0088', expected_on: '2027-06-09' }, { id: 90, number: 'PO-0090', expected_on: null }]);
  seed('makings', []);
});
afterEach(() => cleanup());

describe('what is missing', () => {
  it('is up to the level, and what is waited for beside it', () => {
    expect(missing({ available: '14.000', reorder_level: '20.000', to_order: '18.000' })).toBe(24_000);
    expect(missing({ available: '-2.000', reorder_level: '6.000', to_order: null })).toBe(6000);
    expect(missing({ available: '30.000', reorder_level: null, to_order: '2.000' })).toBe(2000);
  });
  it('goes to whoever waits, the oldest first, once what is short is made up', () => {
    expect(whoGets(10_000, 0, [{ id: 2, for_label: 'B', qty: '5' }, { id: 1, for_label: 'A', qty: '8' }])).toEqual({ got: [{ label: 'A', qty: 8000 }, { label: 'B', qty: 2000 }], rest: 0 });
    expect(whoGets(10_000, -4000, [])).toEqual({ got: [], rest: 6000 });
  });
});

describe('To make', () => {
  it('lists made items that are short, with what lies there stopped, and what is on order beside them', () => {
    render(<ToMake t={t} startOpen={false} startItem="" />);
    const [curd, jam] = screen.getAllByRole('row').slice(1) as [HTMLElement, HTMLElement];
    expect(curd.textContent).toContain('Lemon curd');
    expect(curd.textContent).toContain('None left');
    expect(jam.textContent).toContain('R-1009 waits for 18');
    expect(jam.textContent).toContain('21 more lie here, stopped:');
    expect(within(jam).getByRole('link', { name: 'SJ0602' }).getAttribute('href')).toBe('/add-ons/inventory/inventory-batch/7');
    expect(jam.textContent).toContain('14 of 20');
    expect(jam.textContent).toContain('24');
    expect(screen.getAllByRole('row')).toHaveLength(3);
    expect(screen.getByText('+40')).toBeTruthy();
    expect(screen.getByText('Not sent yet')).toBeTruthy();
  });

  it('adds what was made, says who has it at once, and offers to take it back', async () => {
    render(<ToMake t={t} startOpen={false} startItem="" />);
    fireEvent.click(within(screen.getAllByRole('row')[2] as HTMLElement).getByRole('button', { name: 'Add to stock' }));
    const dialog = screen.getByRole('dialog');
    expect((within(dialog).getByLabelText('How many') as HTMLInputElement).value).toBe('60');
    expect(within(dialog).getByText('18 are set aside for R-1009 at once')).toBeTruthy();
    expect(within(dialog).getByText('42 more can be sold.')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add to stock' }));
    expect(within(dialog).getByText('Enter a code for the batch')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Batch'), { target: { value: 'sj-0608' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add to stock' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(world.calls.find((call) => call.kind === 'create')).toMatchObject({ table: 'makings', values: { item_id: '21', place_id: '1', qty: '60', state: 'clear', batch_code: 'SJ0608' } });
    expect(world.toasts[0]).toMatchObject({ title: '60 are in stock in Cellar', description: '18 set aside for R-1009.' });
    world.toasts[0]?.action?.onAction();
    await waitFor(() => expect(world.calls.find((call) => call.kind === 'update')).toMatchObject({ table: 'makings' }));
  });

  it('says when the code belongs to a stopped batch', async () => {
    render(<ToMake t={t} startOpen startItem="21" />);
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('How many'), { target: { value: '5' } });
    fireEvent.change(within(dialog).getByLabelText('Batch'), { target: { value: 'SJ-0602' } });
    expect(await within(dialog).findByText('Batch SJ0602 is stopped')).toBeTruthy();
    expect(within(dialog).getByText('Stopped, as the batch is')).toBeTruthy();
    expect(within(dialog).getByText('Not for sale until the batch is let go')).toBeTruthy();
  });

  it('warns when the last goods came from an app, by the batch where the code is known, and never refuses', async () => {
    seed('movements', [{ id: 1, level_id: 71, kind: 'made', qty: '24.000', at: '2027-06-04T10:00:00.000Z', by_app: 'factory', source_table: null, source_row: null }]);
    render(<ToMake t={t} startOpen startItem="21" />);
    const dialog = screen.getByRole('dialog');
    expect(await within(dialog).findByText('Goods of this item last came from an app')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Batch'), { target: { value: 'SJ0602' } });
    expect(await within(dialog).findByText(/^Batch SJ0602 already came from an app, 24 on /)).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('How many'), { target: { value: '5' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Book anyway' }));
    await waitFor(() => expect(world.calls.some((call) => call.kind === 'create' && call.table === 'makings')).toBe(true));
  });

  it('shows no cost to somebody who may not read one, and asks for none', async () => {
    world.unreadable = { items: ['cost_avg'], makings: ['unit_cost'] };
    render(<ToMake t={t} startOpen startItem="21" />);
    expect(within(screen.getByRole('dialog')).queryByLabelText('Cost of one')).toBeNull();
  });

  it('says when nothing is to be made, and where to begin when no item is made here', () => {
    seed('stock_points', []);
    const first = render(<ToMake t={t} startOpen={false} startItem="" />);
    expect(screen.getByText('Every item you make is above its reorder level, and nobody waits for one.')).toBeTruthy();
    first.unmount();
    seed('items', []);
    render(<ToMake t={t} startOpen={false} startItem="" />);
    expect(screen.getByRole('button', { name: 'Open items' })).toBeTruthy();
  });
});
