// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { wordsFor } from '../shared/messages.ts';
import { ISSUE, REFUSAL, SHARED } from '../strings/index.ts';
import { Refused, resetWorld, seed, world } from '../testing/host.tsx';
import { BATCH_MAX, partsOf } from './BatchTab.tsx';
import { CARD_BATCH_MAX } from './CardBatchTab.tsx';
import { Issue } from './Issue.tsx';

const t = wordsFor(SHARED, REFUSAL, ISSUE);

const ADJUSTS = { canChange: true, adjusts: [{ table: 'tbl_orders', tableLabel: 'Orders', owner: 'shop', enabled: true, state: 'live', adjust: {}, holding: 0, what: [{ table: 'tbl_products', ref: 'shop:products', label: 'Products', as: 'item' }, { table: 'tbl_tags', label: 'Tags', as: 'tag' }] }] };

beforeEach(() => {
  resetWorld();
  seed('settings', [{ id: 1, card_min: '10.00', card_max: '500.00', cards_paused: false }]);
  for (const table of ['gift_cards', 'card_actions', 'vouchers', 'voucher_batches', 'batch_chunks', 'card_batches', 'card_activations']) seed(table, []);
  world.api = (method, path) => {
    if (path.endsWith('/kit')) return { connectionId: 'c1' };
    if (path.includes('/adjusts')) return ADJUSTS;
    if (method === 'get' && path.includes('/data/c1/tbl_products')) return { data: [{ id: 7, name: 'Massage 60 min', price: '80.00' }, { id: 8, name: 'Massage 30 min' }].filter((row) => !path.includes('q=') || row.name.toLowerCase().includes(decodeURIComponent(/q=([^&]*)/.exec(path)?.[1] ?? '').toLowerCase())) };
    return {};
  };
});
afterEach(() => cleanup());

const desk = (): void => {
  for (const no of ['create:card_actions', 'move:gift_cards:cancel-card', 'create:voucher_batches', 'create:card_batches', 'create:card_activations']) world.cannot.add(no);
};
const viewer = (): void => {
  desk();
  world.cannot.add('create:vouchers');
};
/** The tab in sight: every tab stays drawn, so a field is looked for in the one that shows. */
const panel = (): HTMLElement => document.querySelector('[role="tabpanel"]:not([hidden])') as HTMLElement;
const shown = (): ReturnType<typeof within> => within(panel());
const type = (label: RegExp | string, value: string): void => void fireEvent.change(shown().getByLabelText(label), { target: { value } });
const tab = (name: string): void => void fireEvent.click(screen.getByRole('tab', { name }));

describe('Issue', () => {
  it('the desk sees the voucher tab only, and a viewer is told their role cannot issue', async () => {
    desk();
    render(<Issue t={t} />);
    expect((await screen.findAllByRole('tab')).map((one) => one.textContent)).toEqual(['Voucher']);
    cleanup();
    viewer();
    render(<Issue t={t} />);
    expect(await screen.findByText('Your role cannot issue.')).toBeTruthy();
    expect(screen.queryAllByRole('tab')).toEqual([]);
    expect(screen.queryByRole('button', { name: /Issue|Make/ })).toBeNull();
  });

  it('opens on the tab asked for when the role has it, and closes to a path of the dashboard only', async () => {
    world.search = { tab: 'batch', back: '/pages/offers-vouchers' };
    render(<Issue t={t} />);
    expect((await screen.findByRole('tab', { name: 'Batch' })).getAttribute('aria-selected')).toBe('true');
    cleanup();
    // The desk asking for the batch tab gets the one it has.
    desk();
    world.search = { tab: 'batch', back: 'https://elsewhere.example/steal' };
    render(<Issue t={t} />);
    expect((await screen.findByRole('tab', { name: 'Voucher' })).getAttribute('aria-selected')).toBe('true');
    type(/^Amount/, '5');
    type(/^Called/, 'Five off');
    fireEvent.click(screen.getByRole('radio', { name: 'Whoever holds it' }));
    fireEvent.click(screen.getByRole('button', { name: 'Issue the voucher' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Done' }));
    expect(world.navigated).toEqual([{ to: '/add-ons/offers/offers-look-up' }]);
    for (const back of ['//elsewhere.example', '/a?b=c', 'javascript:alert(1)']) {
      cleanup();
      world.navigated = [];
      world.search = { back };
      render(<Issue t={t} />);
      type(/^Amount/, '5');
      type(/^Called/, 'Five off');
      fireEvent.click(screen.getByRole('radio', { name: 'Whoever holds it' }));
      fireEvent.click(screen.getByRole('button', { name: 'Issue the voucher' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Done' }));
      expect(world.navigated, back).toEqual([{ to: '/add-ons/offers/offers-look-up' }]);
    }
  });

  it('a card by hand asks why, and is made with its first value in one save', async () => {
    world.once = (table, row) => (table === 'gift_cards' ? [{ table: 'gift_cards', key: String(row['id']), column: 'code', value: 'GC-7K2MW3HNQ4XP', print: 'tok-1' }] : []);
    render(<Issue t={t} />);
    fireEvent.click(await screen.findByRole('button', { name: '50.00' }));
    type(/^For/, 'Ana');
    type(/^Email/, 'ana@example.com');
    fireEvent.click(screen.getByRole('button', { name: 'Issue the card' }));
    // Said at the top and on the field.
    expect(await screen.findAllByText('Say why.')).toHaveLength(2);
    expect(screen.getByText('1 thing needs fixing')).toBeTruthy();
    expect(world.calls.some((call) => call.kind === 'tree')).toBe(false);
    type(/^Why/, 'Sold at the counter');
    fireEvent.click(screen.getByRole('radio', { name: 'Card' }));
    fireEvent.click(screen.getByRole('button', { name: 'Issue the card' }));
    expect(await screen.findByText('Gift card issued')).toBeTruthy();
    expect(world.calls.filter((call) => call.kind === 'tree')).toEqual([
      {
        kind: 'tree',
        table: 'gift_cards',
        values: {
          values: { kind: 'card', recipient_name: 'Ana', recipient_email: 'ana@example.com', sender_name: null, message: null, send_on: null, language: 'en-US' },
          children: { card_actions: [{ values: { action: 'issue', amount: '50', paid_by: 'card', reason: 'Sold at the counter' } }] },
        },
      },
    ]);
  });

  it('the code shows in three groups of four, once, and printing hands over the one-use token', async () => {
    world.once = (table, row) => (table === 'gift_cards' ? [{ table: 'gift_cards', key: String(row['id']), column: 'code', value: 'GC-7K2MW3HNQ4XP', print: 'tok-1' }] : []);
    render(<Issue t={t} />);
    type(/^Amount/, '25');
    type(/^Why/, 'Sold at the counter');
    fireEvent.click(await screen.findByRole('radio', { name: "Don't send, I'll print it" }));
    fireEvent.click(screen.getByRole('button', { name: 'Issue the card' }));
    const chips = await screen.findByRole('group', { name: 'The code' });
    expect([...chips.children].map((chip) => chip.textContent)).toEqual(['GC', '-7K2M', '-W3HN', '-Q4XP']);
    expect(chips.getAttribute('dir')).toBe('ltr');
    expect(screen.getByText('The full code is shown only this once.')).toBeTruthy();
    expect(screen.getByText('Not sent')).toBeTruthy();
    // "Don't send" keeps no address.
    expect((world.calls.find((call) => call.kind === 'tree')?.values as { values: Record<string, unknown> }).values['recipient_email']).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Print' }));
    await waitFor(() => expect(world.calls.some((call) => call.kind === 'document')).toBe(true));
    // Nothing typed about the business: only that it is the first print.
    expect(world.calls.find((call) => call.kind === 'document')).toMatchObject({ table: 'gift_cards', values: 'gift-card', options: { print: true, once: 'tok-1' } });
    expect((world.calls.find((call) => call.kind === 'document')?.options as { values: unknown }).values).toEqual({ first: '1' });
    // The code went nowhere but the screen.
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(JSON.stringify(world.navigated)).not.toMatch(/7K2M|Q4XP/);
  });

  it('a card to send needs an address, a dated one a day from tomorrow, and an amount inside the limits', async () => {
    render(<Issue t={t} />);
    type(/^Amount/, '5');
    type(/^Why/, 'x');
    fireEvent.click(await screen.findByRole('radio', { name: 'On a date' }));
    fireEvent.click(screen.getByRole('button', { name: 'Issue the card' }));
    expect(await screen.findByText('3 things need fixing')).toBeTruthy();
    expect(screen.getAllByText('From 10.00 to 500.00').length).toBeGreaterThan(1);
    expect(screen.getByText('Enter an email, or choose not to send it.')).toBeTruthy();
    expect(screen.getByText('Choose a day from tomorrow on.')).toBeTruthy();
    type(/^Amount/, '500.01');
    type(/^Email/, 'not-an-address');
    fireEvent.click(screen.getByRole('button', { name: 'Issue the card' }));
    expect(await screen.findByText('This is not an email address.')).toBeTruthy();
    expect(screen.getByText('3 things need fixing')).toBeTruthy();
    expect(world.calls.some((call) => call.kind === 'tree')).toBe(false);
  });

  it('a refused card keeps what was typed and says why; while cards are brought in from the till it says so', async () => {
    seed('settings', [{ id: 1, card_min: '10.00', card_max: '500.00', cards_paused: true }]);
    world.before = (kind) => {
      if (kind === 'tree') throw new Refused('POSTING_REFUSED', '', { reason: 'not-allowed' });
    };
    render(<Issue t={t} />);
    type(/^Amount/, '25');
    type(/^Why/, 'Sold at the counter');
    fireEvent.click(await screen.findByRole('radio', { name: "Don't send, I'll print it" }));
    fireEvent.click(screen.getByRole('button', { name: 'Issue the card' }));
    expect(await screen.findByText('Gift cards are being brought in from the till. Try again when that has finished.')).toBeTruthy();
    expect((shown().getByLabelText(/^Why/) as HTMLTextAreaElement).value).toBe('Sold at the counter');
    expect((shown().getByLabelText(/^Amount/) as HTMLInputElement).value).toBe('25');
  });

  it('a named voucher needs an address', async () => {
    render(<Issue t={t} />);
    tab('Voucher');
    type(/^Amount/, '5');
    type(/^Called/, 'Five off');
    fireEvent.click(screen.getByRole('button', { name: 'Issue the voucher' }));
    expect(await screen.findAllByText('A voucher for a named person needs their email.')).toHaveLength(2);
    expect(world.calls.some((call) => call.kind === 'create')).toBe(false);
    type(/^Email/, 'ana@example.com');
    type(/^Name/, 'Ana');
    fireEvent.click(screen.getByRole('button', { name: 'Issue the voucher' }));
    await waitFor(() => expect(world.calls.some((call) => call.kind === 'create')).toBe(true));
    expect(world.calls.find((call) => call.kind === 'create')).toMatchObject({ table: 'vouchers', values: { worth: 'amount', value: '5', uses_total: 1, public_name: 'Five off', holder_name: 'Ana', holder_email: 'ana@example.com', expires_on: null, note: null } });
  });

  it("a voucher prints with the business's address and tax number at its foot, and is asked for nothing it has no place for", async () => {
    world.tables['settings'] = [{ id: 1, from_name: 'Harbour Tours', address_lines: 'Kai 7\n20457 Hamburg', tax_name: 'VAT ID', tax_number: ' ' }];
    world.once = (table, row) => (table === 'vouchers' ? [{ table: 'vouchers', key: String(row['id']), column: 'code', value: 'AAAABBBB7K2M', print: 'tok-9' }] : []);
    render(<Issue t={t} />);
    tab('Voucher');
    type(/^Called/, 'Five off');
    type(/^Amount/, '5');
    fireEvent.click(screen.getByRole('radio', { name: 'Whoever holds it' }));
    fireEvent.click(screen.getByRole('button', { name: 'Issue the voucher' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Print' }));
    await waitFor(() => expect(world.calls.some((call) => call.kind === 'document')).toBe(true));
    expect((world.calls.find((call) => call.kind === 'document')?.options as { values: unknown }).values).toEqual({ issuer: 'Harbour Tours', address: 'Kai 7\n20457 Hamburg' });
  });

  it("a voucher's code shows VC or PK from its worth, and a pack is so many uses of a thing picked by search", async () => {
    world.once = (table, row) => (table === 'vouchers' ? [{ table: 'vouchers', key: String(row['id']), column: 'code', value: 'AAAABBBB7K2M', print: 'tok-9' }] : []);
    render(<Issue t={t} />);
    tab('Voucher');
    fireEvent.click(shown().getByRole('radio', { name: /^A pack/ }));
    type(/^Called/, '10 massages');
    fireEvent.click(screen.getByRole('radio', { name: 'Whoever holds it' }));
    // Nothing picked yet, and eleven is fine but one is not a pack.
    type(/^Uses/, '1');
    fireEvent.click(screen.getByRole('button', { name: 'Issue the voucher' }));
    expect(await screen.findByText('Choose what it is for.')).toBeTruthy();
    expect(screen.getByText('A pack has from 2 to 50 uses.')).toBeTruthy();
    // Only tables whose rows are things are offered: a tag is no row.
    const from = await shown().findByLabelText(/^From/);
    expect([...from.querySelectorAll('option')].map((option) => option.textContent)).toEqual(['Choose…', 'Products']);
    fireEvent.change(from, { target: { value: '0' } });
    fireEvent.change(shown().getByLabelText(/^What it is for/), { target: { value: '60' } });
    fireEvent.click(await screen.findByRole('option', { name: 'Massage 60 min' }));
    expect(screen.queryByRole('option', { name: 'Massage 30 min' })).toBeNull();
    type(/^Uses/, '10');
    fireEvent.click(screen.getByRole('button', { name: 'Issue the voucher' }));
    expect(await screen.findByText('Pack issued')).toBeTruthy();
    expect(world.calls.find((call) => call.kind === 'create')).toMatchObject({ table: 'vouchers', values: { worth: 'pack', what: 'item', source_table: 'shop:products', source_row: '7', uses_total: 10, holder_email: null } });
    expect([...screen.getByRole('group', { name: 'The code' }).children].map((chip) => chip.textContent)).toEqual(['PK', '-AAAA', '-BBBB', '-7K2M']);
    fireEvent.click(screen.getByRole('button', { name: 'Print' }));
    await waitFor(() => expect(world.calls.find((call) => call.kind === 'document')).toMatchObject({ table: 'vouchers', values: 'voucher', options: { once: 'tok-9' } }));
    cleanup();

    world.calls = [];
    render(<Issue t={t} />);
    tab('Voucher');
    type(/^Amount/, '5');
    type(/^Called/, 'Five off');
    fireEvent.click(screen.getByRole('radio', { name: 'Whoever holds it' }));
    fireEvent.click(screen.getByRole('button', { name: 'Issue the voucher' }));
    expect([...(await screen.findByRole('group', { name: 'The code' })).children].map((chip) => chip.textContent)).toEqual(['VC', '-AAAA', '-BBBB', '-7K2M']);
  });

  it('a batch is cut into parts of five hundred', () => {
    expect(partsOf(1200)).toEqual([500, 500, 200]);
    expect(partsOf(500)).toEqual([500]);
    expect(partsOf(501)).toEqual([500, 1]);
    expect(partsOf(1)).toEqual([1]);
    expect(partsOf(BATCH_MAX)).toHaveLength(10);
  });

  const batch = (count: string): void => {
    tab('Batch');
    type(/^Name of the batch/, 'Leaflet drop, October');
    type(/^How many/, count);
    type(/^Amount/, '5');
    type(/^Called/, 'Five off');
    fireEvent.change(panel().querySelector('input[type="date"]') as HTMLInputElement, { target: { value: '2099-11-30' } });
  };

  /** What Adminium does when a part is made: the batch's own count of its vouchers goes up. */
  const counted = (rows: readonly Record<string, unknown>[], results: readonly { ok: boolean }[]): void => {
    const row = world.tables['voucher_batches']?.[0];
    if (row !== undefined) row['made'] = Number(row['made'] ?? 0) + rows.reduce<number>((total, part, index) => (results[index]?.ok === true ? total + Number(part['size']) : total), 0);
  };

  it('a batch is sent as chunks and a chunk not run is sent again', async () => {
    let calls = 0;
    world.createEach = (_table, rows) => {
      calls += 1;
      // The first time the middle part runs out of time; sent again, it is made.
      const out = rows.map((row, index) => (calls === 1 && index === 1 ? ({ key: String(index), ok: false, notRun: true } as const) : ({ key: String(index), ok: true, row: { id: 100 + index, ...row } } as const)));
      counted(rows, out);
      return out;
    };
    render(<Issue t={t} />);
    batch('1200');
    expect(screen.getByText('1200 codes, each good once, until Nov 30, 2099')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Make the codes' }));
    expect(await screen.findByText('1200 codes made')).toBeTruthy();
    expect(world.calls.find((call) => call.kind === 'create')).toMatchObject({ table: 'voucher_batches', values: { name: 'Leaflet drop, October', count: 1200, worth: 'amount', value: '5', public_name: 'Five off', expires_on: '2099-11-30' } });
    const id = world.tables['voucher_batches']?.[0]?.['id'];
    expect(world.calls.filter((call) => call.kind === 'createEach').map((call) => call.values)).toEqual([
      [{ batch_id: id, size: 500 }, { batch_id: id, size: 500 }, { batch_id: id, size: 200 }],
      [{ batch_id: id, size: 500 }],
    ]);
  });

  it('a part refused twice is not sent a third time: the sheet says how many were made and where to finish', async () => {
    world.createEach = (_table, rows) => {
      const out = rows.map((row, index) => (row['size'] === 200 ? ({ key: String(index), ok: false, error: { code: 'WRITE_CONFLICT', message: '' } } as const) : ({ key: String(index), ok: true, row: { id: 100 + index, ...row } } as const)));
      counted(rows, out);
      return out;
    };
    render(<Issue t={t} />);
    batch('1200');
    fireEvent.click(screen.getByRole('button', { name: 'Make the codes' }));
    expect(await screen.findByText('1000 of 1200 made. Finish it under Voucher batches.')).toBeTruthy();
    // Why the part was refused is said, in words.
    expect(screen.getByText('Someone else changed this at the same time. Nothing was saved. Try again.')).toBeTruthy();
    expect(world.calls.filter((call) => call.kind === 'createEach')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Open the batch' }).getAttribute('href')).toBe(`/p/offers-voucher-batches/r/${String(world.tables['voucher_batches']?.[0]?.['id'])}`);
  });

  it('download asks Adminium for the file', async () => {
    world.createEach = (_table, rows) => {
      const out = rows.map((row, index) => ({ key: String(index), ok: true, row: { id: 100 + index, ...row } }) as const);
      counted(rows, out);
      return out;
    };
    render(<Issue t={t} />);
    batch('200');
    fireEvent.click(screen.getByRole('button', { name: 'Make the codes' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Download the codes (CSV)' }));
    await waitFor(() => expect(world.calls.some((call) => call.kind === 'download')).toBe(true));
    const id = world.tables['voucher_batches']?.[0]?.['id'];
    expect(world.calls.find((call) => call.kind === 'export')).toEqual({ kind: 'export', table: 'vouchers', options: { filter: [{ column: 'batch_id', op: 'eq', value: id }], columns: ['code', 'public_name', 'worth', 'value', 'expires_on'], format: 'csv' } });
    expect(world.calls.find((call) => call.kind === 'download')).toMatchObject({ key: 'export-1' });
    // Nothing was read to build a file here: no list of the vouchers was asked for.
    expect(world.calls.some((call) => call.kind === 'list' && call.table === 'vouchers')).toBe(false);
    expect(document.querySelector('a[download]')).toBeNull();
  });

  it('a look at another tab throws nothing away: a code shown once is still there, and so is a form half filled', async () => {
    world.once = (table, row) => (table === 'gift_cards' ? [{ table: 'gift_cards', key: String(row['id']), column: 'code', value: 'GC-7K2MW3HNQ4XP', print: 'tok-1' }] : []);
    render(<Issue t={t} />);
    type(/^Amount/, '25');
    type(/^Why/, 'Sold at the counter');
    fireEvent.click(shown().getByRole('radio', { name: "Don't send, I'll print it" }));
    fireEvent.click(screen.getByRole('button', { name: 'Issue the card' }));
    await screen.findByRole('group', { name: 'The code' });
    tab('Voucher');
    type(/^Called/, 'Five off');
    tab('Gift card');
    expect([...shown().getByRole('group', { name: 'The code' }).children].map((chip) => chip.textContent)).toEqual(['GC', '-7K2M', '-W3HN', '-Q4XP']);
    tab('Voucher');
    expect((shown().getByLabelText(/^Called/) as HTMLInputElement).value).toBe('Five off');
  });

  it('the count shown when a batch is done is the batch\'s own, even when the answers were lost on the way', async () => {
    world.createEach = (_table, rows) => {
      const row = world.tables['voucher_batches']?.[0];
      if (row !== undefined) row['made'] = 200;
      // Made, and the answer never arrived.
      throw new Refused('CLIENT_ERROR', 'The connection was lost.');
      return rows.map((_, index) => ({ key: String(index), ok: true, row: {} }) as const);
    };
    render(<Issue t={t} />);
    batch('200');
    fireEvent.click(screen.getByRole('button', { name: 'Make the codes' }));
    expect(await screen.findByText('200 codes made')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Download the codes (CSV)' })).toBeTruthy();
  });

  it('a batch needs a name, a count within five thousand and a last day', async () => {
    render(<Issue t={t} />);
    tab('Batch');
    type(/^How many/, '5001');
    fireEvent.click(screen.getByRole('button', { name: 'Make the codes' }));
    expect(await screen.findByText('Name the batch.')).toBeTruthy();
    expect(screen.getAllByText('From 1 to 5000').length).toBeGreaterThan(1);
    expect(screen.getByText('Say when the codes stop working.')).toBeTruthy();
    expect(world.calls.some((call) => call.kind === 'create' || call.kind === 'createEach')).toBe(false);
  });
});

describe('printed gift cards', () => {
  const cardBatch = (): void => {
    tab('Batch');
    fireEvent.click(shown().getByRole('radio', { name: 'Printed gift cards' }));
  };

  it('a role that makes card batches and no codes sees the cards form, with no switch; one that makes both picks', async () => {
    world.cannot.add('create:voucher_batches');
    world.search = { tab: 'batch' };
    render(<Issue t={t} />);
    expect(await shown().findByRole('button', { name: 'Make the cards' })).toBeTruthy();
    expect(shown().queryByRole('radio', { name: 'Voucher codes' })).toBeNull();
    cleanup();
    world.cannot.delete('create:voucher_batches');
    world.search = { tab: 'batch', batch: 'cards' };
    render(<Issue t={t} />);
    expect(await shown().findByRole('button', { name: 'Make the cards' })).toBeTruthy();
    fireEvent.click(shown().getByRole('radio', { name: 'Voucher codes' }));
    expect(shown().getByRole('button', { name: 'Make the codes' })).toBeTruthy();
  });

  it('ten cards of 25, to be sold later: one save of the batch, and the sheet printed with the token the save handed back', async () => {
    world.once = (table, row) => (table === 'card_batches' ? [{ table: 'card_batches', key: String(row['id']), column: 'code', value: 'GB-7K2MW3HNQ4XP', print: 'tok-b' }] : []);
    world.unreadable['gift_cards'] = ['code'];
    render(<Issue t={t} />);
    cardBatch();
    type(/^How many/, '12');
    type(/^Amount on each card/, '25');
    type(/^Note/, 'Market stall, Saturday');
    expect(shown().getByText('12 cards of 25.00, inactive until sold')).toBeTruthy();
    // To be sold later: no "paid by" is asked, and none is sent.
    expect(shown().queryByRole('radio', { name: 'Cash' })).toBeNull();
    fireEvent.click(shown().getByRole('button', { name: 'Make the cards' }));
    expect(await screen.findByText('12 gift cards made')).toBeTruthy();
    expect(world.calls.find((call) => call.kind === 'create')).toMatchObject({ table: 'card_batches', values: { count: 12, amount: '25', active: false, paid_by: null, note: 'Market stall, Saturday' } });
    expect(screen.getByText('2 sheets of A4')).toBeTruthy();
    // No code is ever on this screen: the batch's own is what lets its maker print, and the cards' are on the sheet only.
    expect(document.body.textContent).not.toMatch(/7K2M|GB-/);
    fireEvent.click(screen.getByRole('button', { name: 'Print the cards' }));
    await waitFor(() => expect(world.calls.find((call) => call.kind === 'document')).toMatchObject({ table: 'card_batches', values: 'gift-card-sheet', options: { print: true, once: 'tok-b' } }));
    // A reader who reads no code has had their one print.
    expect(await screen.findByText('Printed. Only a manager can print these cards again.')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Print the cards' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('paid for already: active now, and how it was paid', async () => {
    render(<Issue t={t} />);
    cardBatch();
    type(/^How many/, '1');
    fireEvent.click(shown().getByRole('button', { name: '50.00' }));
    fireEvent.click(shown().getByRole('radio', { name: 'Already, active now' }));
    fireEvent.click(shown().getByRole('radio', { name: 'Card' }));
    expect(shown().getByText('1 card of 50.00, active now')).toBeTruthy();
    fireEvent.click(shown().getByRole('button', { name: 'Make the cards' }));
    expect(await screen.findByText('1 gift card made')).toBeTruthy();
    expect(screen.getByText('Each is active and holds its amount.')).toBeTruthy();
    expect(world.calls.find((call) => call.kind === 'create')).toMatchObject({ table: 'card_batches', values: { count: 1, amount: '50', active: true, paid_by: 'card', note: null } });
    // A manager prints again whenever: no token is needed, and none is sent.
    fireEvent.click(screen.getByRole('button', { name: 'Print the cards' }));
    await waitFor(() => expect(world.calls.find((call) => call.kind === 'document')).toMatchObject({ table: 'card_batches', values: 'gift-card-sheet', options: { print: true } }));
    expect((world.calls.find((call) => call.kind === 'document')?.options as Record<string, unknown>)['once']).toBeUndefined();
  });

  it('a batch needs a count within the most and an amount inside the limits, and says so when cards are paused', async () => {
    render(<Issue t={t} />);
    cardBatch();
    type(/^How many/, String(CARD_BATCH_MAX + 1));
    type(/^Amount on each card/, '5');
    fireEvent.click(shown().getByRole('button', { name: 'Make the cards' }));
    expect(await screen.findByText('2 things need fixing')).toBeTruthy();
    expect(shown().getAllByText('From 1 to 200').length).toBeGreaterThan(1);
    expect(shown().getAllByText('From 10.00 to 500.00').length).toBeGreaterThan(1);
    expect(world.calls.some((call) => call.kind === 'create')).toBe(false);
    cleanup();
    seed('settings', [{ id: 1, card_min: '10.00', card_max: '500.00', cards_paused: true }]);
    world.before = (kind) => {
      if (kind === 'create') throw new Refused('POSTING_REFUSED', '', { reason: 'not-allowed' });
    };
    render(<Issue t={t} />);
    cardBatch();
    type(/^How many/, '10');
    type(/^Amount on each card/, '25');
    fireEvent.click(shown().getByRole('button', { name: 'Make the cards' }));
    expect(await screen.findByText('Gift cards are being brought in from the till. Try again when that has finished.')).toBeTruthy();
  });

  it('a role that activates and nothing else sees the one tab; the code is typed or scanned and Enter sends it', async () => {
    for (const no of ['create:card_actions', 'create:vouchers', 'create:voucher_batches', 'create:card_batches']) world.cannot.add(no);
    world.decide = (table, row) => (table === 'card_activations' ? { ...row, label: '9QXA', amount: '25.00' } : row);
    render(<Issue t={t} />);
    expect((await screen.findAllByRole('tab')).map((one) => one.textContent)).toEqual(['Activate']);
    fireEvent.click(shown().getByRole('button', { name: 'Activate the card' }));
    expect(await shown().findAllByText('Type or scan the code on the card.')).toHaveLength(2);
    expect(world.calls.some((call) => call.kind === 'create')).toBe(false);
    type(/^Code on the card/, ' gc-7k2m-w3hn-9qxa ');
    fireEvent.keyDown(shown().getByLabelText(/^Code on the card/), { key: 'Enter' });
    expect(await screen.findByText('Card activated')).toBeTruthy();
    expect(world.calls.find((call) => call.kind === 'create')).toMatchObject({ table: 'card_activations', values: { card_code: 'gc-7k2m-w3hn-9qxa', paid_by: 'cash', note: null } });
    expect(screen.getByText('•••• 9QXA')).toBeTruthy();
    expect(screen.getByText('25.00')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Activate another' }));
    expect((shown().getByLabelText(/^Code on the card/) as HTMLInputElement).value).toBe('');
  });

  it('says why a card is not activated, on the code', async () => {
    const said: [Refused, string][] = [
      [new Refused('VALIDATION_FAILED', 'Some values were refused.', { fields: { card_code: { code: 'unknown' } } }), 'No card has this code. Check it and try again.'],
      [new Refused('POSTING_REFUSED', '', { reason: 'used-up' }), 'This card is already active.'],
      [new Refused('POSTING_REFUSED', '', { reason: 'void' }), 'This card was cancelled. It cannot be sold.'],
      [new Refused('POSTING_REFUSED', '', { reason: 'expired' }), 'This card has expired. It cannot be sold.'],
      [new Refused('POSTING_REFUSED', '', { reason: 'not-valid' }), 'This card has no printed amount. Load it by hand under Gift card.'],
      [new Refused('POSTING_REFUSED', '', { reason: 'not-allowed' }), 'Cards cannot be activated right now, or its amount is outside what a card may hold. Ask a manager.'],
    ];
    for (const [refused, words] of said) {
      cleanup();
      world.before = (kind) => {
        if (kind === 'create') throw refused;
      };
      world.search = { tab: 'activate' };
      render(<Issue t={t} />);
      type(/^Code on the card/, 'GC-7K2M-W3HN-9QXA');
      fireEvent.click(shown().getByRole('button', { name: 'Activate the card' }));
      expect((await shown().findAllByText(words)).length, words).toBeGreaterThan(0);
      // What was typed stays, to be fixed.
      expect((shown().getByLabelText(/^Code on the card/) as HTMLInputElement).value).toBe('GC-7K2M-W3HN-9QXA');
    }
  });
});
