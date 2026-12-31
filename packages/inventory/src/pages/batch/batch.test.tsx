// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { wordsFor } from '../shared/messages.ts';
import { BATCH, FLOOR, PAPER, REFUSAL, SHARED } from '../strings/index.ts';
import { Refused, api, resetWorld, seed, world } from '../testing/host.tsx';
import { Batch } from './Batch.tsx';
import { Batches } from './Batches.tsx';

const t = wordsFor(SHARED, REFUSAL, BATCH, PAPER, FLOOR);
const AT = '2027-06-02T13:10:00.000Z';
const asked: { path: string; body: unknown }[] = [];

beforeEach(() => {
  resetWorld();
  asked.length = 0;
  seed('items', [{ id: 21, name: 'Strawberry jam 250 g', unit: 'Jar', decimals: 0, cost_avg: '1.8400', source: 'made' }]);
  seed('batches', [{ id: 7, item_id: 21, code: 'SJ0602', state: 'clear', state_note: null, state_at: null, expires_on: '2028-06-02', unassigned: false }]);
  seed('levels', [
    { id: 71, stock_point_id: 10, batch_id: 7, batch_code: 'SJ0602', item_name: 'Strawberry jam 250 g', place_id: 1, place_name: 'Cellar', qty: '21.000', set_aside: '4.000', held_back: false, unassigned: false, expires_on: '2028-06-02' },
    { id: 72, stock_point_id: 20, batch_id: 7, batch_code: 'SJ0602', item_name: 'Strawberry jam 250 g', place_id: 2, place_name: 'Shop floor', qty: '18.000', set_aside: '0.000', held_back: false, unassigned: false, expires_on: '2028-06-02' },
  ]);
  seed('stock_points', [
    { id: 10, item_id: 21, on_hand: '30.000', reserved: '4.000', blocked: '0', blocked_aside: '0', available: '26.000' },
    { id: 20, item_id: 21, on_hand: '18.000', reserved: '0', blocked: '0', blocked_aside: '0', available: '18.000' },
  ]);
  seed('reservations', [{ id: 5, item_id: 21, stock_point_id: 10, level_id: 71, state: 'held', qty: '4.000', aside: true, waits: false, for_label: 'R-1001', source_table: 'shop:orders', source_row: '9' }]);
  seed('movements', [
    { id: 1, level_id: 71, kind: 'made', qty: '60.000', source_table: 'inventory:makings', source_row: '31', by: 'Ines Varga', at: AT, pair_id: null },
    { id: 2, level_id: 71, kind: 'moved_out', qty: '-24.000', source_table: 'inventory:transfer_lines', source_row: '4', by: 'Jonas Pell', at: AT, pair_id: null },
    { id: 3, level_id: 72, kind: 'moved_in', qty: '24.000', source_table: 'inventory:transfer_lines', source_row: '4', by: 'Jonas Pell', at: AT, pair_id: 2 },
    { id: 4, level_id: 71, kind: 'sold', qty: '-3.000', source_table: 'shop:orders', source_row: '9', by: 'Jonas Pell', at: AT, pair_id: null },
    { id: 5, level_id: 72, kind: 'sold', qty: '-17.000', source_table: 'till:slips', source_row: '20451', by: 'Rosa Klim', at: AT, pair_id: null },
    { id: 6, level_id: 72, kind: 'written_off', qty: '-1.000', source_table: null, source_row: null, by: 'Rosa Klim', at: AT, pair_id: null },
  ]);
  seed('transfer_lines', [{ id: 4, transfer_id: 118 }]);
  seed('transfers', [{ id: 118, number: 'T-118' }]);
  seed('batch_marks', []);
  seed('reasons', [{ id: 3, label: 'Broken', for: 'write_off', active: true }]);
  api['get'] = async (path) => {
    asked.push({ path, body: null });
    if (path === '/api/v1/add-ons/inventory/kit') return { connectionId: 'main', tables: { movements: { id: 'main.inventory_movements' } }, hosts: [{ tableRef: 'pos:tickets', app: 'Point of Sale' }] };
    if (path === '/api/v1/bootstrap') return { nav: [{ items: [{ slug: 'shop-orders', fallback: 'Orders', connectionId: 'main', appKey: 'shop', sourceTable: 'main.shop_orders' }] }] };
    if (path.startsWith('/api/v1/data/main/main.shop_orders')) return { data: [{ id: 9, number: 'R-1001', customer_name: 'Tilda Brook' }] };
    throw new Refused('NOT_FOUND');
  };
  api['post'] = async (path, body) => {
    asked.push({ path, body });
    const { groupBy } = (body as { descriptor: { groupBy: string[] } }).descriptor;
    if (groupBy[0] === 'by_app') {
      const by = new Map<string | null, number>();
      for (const row of world.tables['movements'] ?? []) if (row['source_row'] === null && row['kind'] !== 'moved_in') by.set((row['by_app'] as string | undefined) ?? null, (by.get((row['by_app'] as string | undefined) ?? null) ?? 0) + 1);
      return { result: { items: [...by].map(([key, n]) => ({ key: key ?? '__null', value: n })) } };
    }
    const sums: Record<string, { qty: number; n: number }> = {};
    for (const row of world.tables['movements'] ?? []) {
      const sum = (sums[String(row['kind'])] ??= { qty: 0, n: 0 });
      sum.qty += Number(row['qty']);
      sum.n += 1;
    }
    return { result: { items: Object.entries(sums).map(([key, values]) => ({ key, values })) } };
  };
});
afterEach(() => cleanup());

const open = async (): Promise<void> => {
  render(<Batch t={t} batchId="7" />);
  await screen.findByRole('heading', { name: 'Batch SJ0602' });
};

describe('one batch', () => {
  it('says what came in, what is here and where the rest went, with the paper of each movement', async () => {
    await open();
    expect(screen.getByText('Made here').parentElement?.textContent).toContain('60');
    expect(screen.getByText('4 set aside')).toBeTruthy();
    // The sum is asked by level: that is the way the rows are found without reading all of them.
    const sum = asked.find((one) => one.path === '/api/v1/widget-data/query')?.body as { descriptor: { filters: unknown } };
    expect(sum.descriptor.filters).toEqual([{ column: 'level_id', op: 'in', value: ['71', '72'] }]);
    // A move is one line, from where to where; the order names its customer, an app that cannot be read a number.
    expect(await screen.findByText('Cellar to Shop floor')).toBeTruthy();
    expect((await screen.findAllByRole('link', { name: 'Transfer T-118' })).map((link) => link.getAttribute('href'))).toEqual(['/p/inventory-transfers/r/118']);
    expect((await screen.findByRole('link', { name: 'Orders R-1001' })).getAttribute('href')).toBe('/p/shop-orders/r/9');
    expect(screen.getByText('No. 20451 of an app')).toBeTruthy();
    expect(screen.getByText('1 to 5 of 5')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Moved' }));
    await waitFor(() => expect(screen.getByText('1 to 1 of 1')).toBeTruthy());
  });

  it('says of an app that keeps the number to itself which app it was, and that the list is not all there is', async () => {
    seed('movements', [
      ...(world.tables['movements'] ?? []),
      { id: 7, level_id: 71, kind: 'sold', qty: '-2.000', by_app: 'pos', source_table: null, source_row: null, by: 'Rosa Klim', at: AT, pair_id: null },
      { id: 8, level_id: 71, kind: 'used', qty: '-1.000', by_app: 'yoga-studio', source_table: null, source_row: null, by: 'Rosa Klim', at: AT, pair_id: null },
      { id: 9, level_id: 71, kind: 'used', qty: '-1.000', by_app: '-', source_table: null, source_row: null, by: 'Rosa Klim', at: AT, pair_id: null },
    ]);
    await open();
    expect(await screen.findByText('Point of Sale, number kept there')).toBeTruthy();
    expect(screen.getByText('The app “yoga-studio”, number kept there')).toBeTruthy();
    expect(screen.getByText('No number shown for 3 of 8 movements: Point of Sale (1), The app “yoga-studio” (1), A table of your own (1). The number is kept there: look it up by day and amount.')).toBeTruthy();
    expect(screen.getByText('No paper noted for 1 of 8 movements: Inventory did not write it down yet.')).toBeTruthy();
  });

  it('says of a paper that is noted and cannot be read that it cannot be shown', async () => {
    seed('movements', [...(world.tables['movements'] ?? []), { id: 7, level_id: 71, kind: 'received', qty: '2.000', by_app: null, source_table: 'inventory:receipt_lines', source_row: '999', by: 'Rosa Klim', at: AT, pair_id: null }]);
    await open();
    expect(await screen.findByText('Paper can\u2019t be shown')).toBeTruthy();
  });

  it('stops with a sentence, and says before the tap whom it touches', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Stop this batch' }));
    const dialog = screen.getByRole('dialog');
    expect(await within(dialog).findByText('39 can’t be sold or used any more')).toBeTruthy();
    expect(within(dialog).getByText('R-1001 keeps its 4, but they are stopped')).toBeTruthy();
    expect(within(dialog).getByText('9 of this item stay available')).toBeTruthy();
    expect(within(dialog).getByText('20 are sold already')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Stop this batch' }));
    expect(within(dialog).getByText('Say in a sentence what is wrong.')).toBeTruthy();
    expect(world.calls.some((call) => call.kind === 'create')).toBe(false);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Recall' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Stop this batch' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(world.calls.find((call) => call.kind === 'create')).toMatchObject({ table: 'batch_marks', values: { batch_id: '7', state: 'blocked', note: 'Recall' } });
    expect(world.toasts.map((toast) => toast.title)).toEqual(['Batch SJ0602 is stopped']);
  });

  it('keeps the sentence when the save is refused', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Stop this batch' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('What is wrong?'), { target: { value: 'Loose lids' } });
    world.before = () => {
      throw new Refused('POSTING_REFUSED', '', { reason: 'over-limit' });
    };
    fireEvent.click(within(dialog).getByRole('button', { name: 'Stop this batch' }));
    expect(await within(dialog).findByText('This batch lies in too many places for one go')).toBeTruthy();
    expect((within(dialog).getByLabelText('What is wrong?') as HTMLTextAreaElement).value).toBe('Loose lids');
  });

  describe('when it is stopped', () => {
    beforeEach(() => {
      seed('batches', [{ ...(world.tables['batches']?.[0] ?? {}), state: 'blocked', state_note: 'Loose lids', state_at: AT }]);
      seed('levels', (world.tables['levels'] ?? []).map((row) => ({ ...row, held_back: true })));
      seed('batch_marks', [{ id: 1, batch_id: 7, state: 'blocked', place_id: null, note: 'Loose lids', by: 'Jonas Pell', at: AT }]);
    });

    it('says why and by whom, and keeps its ways out', async () => {
      await open();
      expect(screen.getByText('Stopped: 39 here, not for sale')).toBeTruthy();
      expect(screen.getAllByText('Loose lids')).toHaveLength(2);
      expect(screen.queryByRole('button', { name: 'Stop this batch' })).toBeNull();
      // It was made here: there is no supplier to send it back to.
      expect(screen.queryByRole('button', { name: 'Send back to the supplier' })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Count' }));
      expect(world.navigated).toEqual([{ to: '/add-ons/inventory/inventory-counts', search: { start: '1', place: '1' } }]);
      fireEvent.click(screen.getByRole('button', { name: 'Write off' }));
      const dialog = screen.getByRole('dialog');
      fireEvent.change(within(dialog).getByLabelText('How many'), { target: { value: '22' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Write off' }));
      expect(within(dialog).getByText('Only 21 lie here')).toBeTruthy();
      fireEvent.change(within(dialog).getByLabelText('How many'), { target: { value: '21' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Write off' }));
      await waitFor(() => expect(world.calls.find((call) => call.kind === 'create')).toMatchObject({ table: 'uses', values: { item_id: '21', batch_id: '7', place_id: '1', qty: '21', kind: 'written_off' } }));
    });

    it('is let go by a manager, and no button says so to anybody else', async () => {
      await open();
      fireEvent.click(screen.getByRole('button', { name: 'Let it go again' }));
      const dialog = screen.getByRole('dialog');
      expect(await within(dialog).findByText('39 are for sale again')).toBeTruthy();
      fireEvent.click(within(dialog).getByRole('button', { name: 'Let it go again' }));
      await waitFor(() => expect(world.calls.find((call) => call.kind === 'create')).toMatchObject({ table: 'batch_marks', values: { batch_id: '7', state: 'clear', note: null } }));
      cleanup();
      world.cannot.add('update:batches');
      world.unreadable['items'] = ['cost_avg'];
      await open();
      expect(screen.queryByRole('button', { name: 'Let it go again' })).toBeNull();
      expect(screen.getByText('Only a manager can let it go again.')).toBeTruthy();
      expect(screen.queryByText('Cost of one')).toBeNull();
    });
  });

  it('stopped in one place alone, the batch is good and the page says where it is not', async () => {
    seed('levels', (world.tables['levels'] ?? []).map((row) => ({ ...row, held_back: row['id'] === 72 })));
    seed('batch_marks', [{ id: 1, batch_id: 7, state: 'waiting', place_id: 2, note: 'Look at the lids', by: 'Jonas Pell', at: AT }]);
    await open();
    expect(screen.getByText('Waiting for a check: 18 in Shop floor, not for sale')).toBeTruthy();
    expect(screen.getByText('18 of them not for sale')).toBeTruthy();
    expect(screen.getByText('only in Shop floor')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Let it go again' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Let it go again' }));
    await waitFor(() => expect(world.calls.find((call) => call.kind === 'create')).toMatchObject({ values: { state: 'clear', place_id: '2' } }));
  });

  it('that is not there says so; one that may not be read is refused', async () => {
    render(<Batch t={t} batchId="99" />);
    expect(await screen.findByText('This batch is not there')).toBeTruthy();
    cleanup();
    world.closed.add('batches');
    render(<Batch t={t} batchId="7" />);
    expect(screen.getByText('You do not have permission to open this')).toBeTruthy();
  });
});

describe('the batches', () => {
  it('open on what has stock, find a code however it is typed, and lead to the batch', async () => {
    seed('levels', [...(world.tables['levels'] ?? []), { id: 80, batch_id: 8, batch_code: 'OLD1', item_name: 'Lemon curd', place_name: 'Cellar', qty: '0', set_aside: '0', held_back: false, unassigned: false, expires_on: null }]);
    render(<Batches t={t} start="here" />);
    expect(screen.getAllByText('SJ0602')).toHaveLength(2);
    expect(screen.queryByText('OLD1')).toBeNull();
    fireEvent.change(screen.getByLabelText('Find a batch code'), { target: { value: 'old-1' } });
    expect(await screen.findByText('OLD1')).toBeTruthy();
    fireEvent.click(screen.getByText('OLD1'));
    expect(world.navigated).toEqual([{ to: '/add-ons/inventory/inventory-batch/8' }]);
  });
});
