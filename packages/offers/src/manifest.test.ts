/**
 * THE MANIFEST, HELD TO WHAT IT PROMISES.
 *
 * The manifest is the whole add-on as an installer sees it: the tables it
 * makes, the rules Adminium keeps on them, the ledger a posting writes into,
 * the reads a price is worked out from and the file that decides. This suite
 * validates it with the validator an install uses, then checks the things a
 * validator cannot know — that the file it names is the one the build writes,
 * that the deciding code may write only what is its to write, and that every
 * state it writes is a move the table lists.
 */

import { POSTING_ROWS_MAX } from '@adminium/add-on-contracts';
import { validateManifest } from '@adminiumjs/manifest';
import { describe, expect, it } from 'vitest';

import manifest from '../manifest.json' with { type: 'json' };
import { BUILT_FILES, OUTPUT } from '../vite.config.ts';
import { BATCH_CARDS_MAX } from './rows/cards.ts';

interface Column {
  ref: string;
  type: string;
  role?: string;
  nullable?: boolean;
  default?: unknown;
  maxLength?: number;
  scale?: number | string;
  unique?: boolean;
  references?: string;
  rules?: Record<string, unknown>;
}
interface Move {
  to: string;
  planned?: boolean;
  roles?: string[];
}
interface Posting {
  id: string;
  into: { addOn: string; ledger: string; action: string };
  via?: string;
  post?: { on: Record<string, unknown> };
  reverse?: unknown;
  map: Record<string, unknown>;
}
interface Table {
  ref: string;
  columns: Column[];
  unique?: string[][];
  indexes?: string[][];
  postings?: Posting[];
  states?: { column: string; initial: string; moves: Record<string, Move[]>; timed?: { from: string; to: string; at: unknown }[]; lock?: { when: string[]; except?: string[] } };
}
interface Scope {
  insert?: string[];
  update?: { by: string[]; set: string[] };
}
interface Action {
  inputs: Record<string, string>;
  phases: string[];
  reads: { as: string; table: string }[];
  locks: { read: string; column: string; table: string }[];
  writes?: string[];
  decides?: { input: string; min: string; max: Record<string, string> }[];
  holds?: boolean;
  unavailable?: unknown;
}
interface Ledger {
  id: string;
  receipts: string;
  refusal: string;
  writes: Record<string, Scope>;
  actions: Record<string, Action>;
}

const tables = manifest.requiredSchema.tables as unknown as Table[];
const tableOf = (ref: string): Table => {
  const found = tables.find((table) => table.ref === ref);
  if (found === undefined) throw new Error(`no table "${ref}"`);
  return found;
};
const columnOf = (table: string, ref: string): Column => {
  const found = tableOf(table).columns.find((column) => column.ref === ref);
  if (found === undefined) throw new Error(`no column "${table}.${ref}"`);
  return found;
};
const ledgers = manifest.addOn.ledgers as unknown as Ledger[];
const value = ledgers[0]!;

/** The rules through which Adminium fills a column itself: nothing else may write one. */
const DECIDING = ['rollup', 'formula', 'copy', 'stamp', 'sequence', 'format', 'code', 'lookup', 'customerKey', 'codeLast4'];
const decided = (column: Column): boolean => DECIDING.some((rule) => column.rules?.[rule] !== undefined);
interface Rollup {
  from: string;
  via: string;
  sum?: string;
  count?: boolean;
  unlessSet?: string;
  where?: unknown;
  balance?: { column: string; of: string; minus?: string[] };
  cap?: boolean;
  capUnless?: { column: string };
}
const rollupOf = (table: string, ref: string): Rollup => columnOf(table, ref).rules?.['rollup'] as Rollup;
/** Every column a total keeps as its balance. */
const balances = (table: Table): string[] => table.columns.flatMap((column) => ((column.rules?.['rollup'] as Rollup | undefined)?.balance === undefined ? [] : [(column.rules?.['rollup'] as Rollup).balance!.column]));

describe('the manifest', () => {
  it('validates, and names every built file', () => {
    const result = validateManifest(manifest);
    const issues = result.ok ? [] : result.issues.map((issue) => `${String(issue.path)}: ${issue.message}`);
    expect(issues).toEqual([]);
    // One file answers both questions: which rows a posting makes, and what an order's reductions come to.
    expect(manifest.addOn.provides).toEqual([
      { contract: 'posting-rows', version: 1, server: OUTPUT.server },
      { contract: 'price-adjust', version: 1, server: OUTPUT.server },
      // What it prints is a module of its own: the deciding file runs with no clock, and a printed card has a date on it.
      { contract: 'document-render', version: 1, server: OUTPUT.documents },
    ]);
    for (const entry of manifest.addOn.provides) expect(BUILT_FILES).toContain(entry.server);
  });

  it('is an add-on that attaches to every deployment, and to none in particular', () => {
    expect(manifest.kind).toBe('add-on');
    expect(manifest.key).toBe('offers');
    // It must work with no app at all: a card is issued, a voucher used and a code made from its own screens.
    expect(manifest.addOn.attaches).toEqual([{ app: '*' }]);
    expect(manifest.addOn.connect).toEqual({ kind: 'none' });
    expect(manifest.requiredSchema.prefixed).toBe(true);
    expect(manifest.categories).toEqual(['data']);
  });

  it('asks for the server that runs a price rule, and for no app', () => {
    expect(manifest.compatibility).toEqual({ minAdminiumVersion: '0.4.24', requires: [] });
    expect(manifest.addOns.suggests.map((one) => one.key)).toEqual(['invoices']);
  });

  it('tells the books what it does to a card itself, and which of its rows an app tells them', () => {
    const { table, amount, at, source, way, balances: left } = manifest.books.cards;
    for (const column of [amount, at, source, way.column]) expect(columnOf(table, column), column).toBeDefined();
    expect(columnOf(left.table, left.amount)).toBeDefined();
    // Every way a row can have is said, once: one the books do not know would be a row they cannot place.
    const said = [...way.money, ...way.other, ...way.elsewhere, ...way.brought];
    expect([...said].sort()).toEqual([...(columnOf(table, way.column) as unknown as { enum: string[] }).enum].sort());
    expect(new Set(said).size).toBe(said.length);
    expect(way.money).toEqual(['cash', 'card', 'other']);
  });
});

describe('the tables', () => {
  it('are the thirty of the design, each with a key of its own, first', () => {
    expect(tables.map((table) => table.ref).sort()).toEqual(
      [
        'applied',
        'batch_chunks',
        'card_actions',
        'card_activations',
        'card_batches',
        'card_ledger',
        'ceilings',
        'codes',
        'gift_cards',
        'group_members',
        'groups',
        'messages',
        'offer_breaks',
        'offer_targets',
        'offers',
        'postings',
        'reasons',
        'redemptions',
        'settings',
        'voucher_actions',
        'voucher_batches',
        'vouchers',
        'points_rewards',
        'points_levels',
        'points_members',
        'points_lots',
        'points_entries',
        'points_actions',
        'points_adjustments',
        'points_rate_changes',
      ].sort(),
    );
    for (const table of tables) {
      expect(table.columns[0], table.ref).toMatchObject({ ref: 'id', role: 'pk' });
      expect(new Set(table.columns.map((column) => column.ref)).size, table.ref).toBe(table.columns.length);
    }
  });

  it('bound every text column, so each can be indexed on every database', () => {
    // The terms of the points program are a page of text, its rates are a list as long as they were changed, and the months a reward's points came from are as many as there are: nothing looks one up by them.
    const unbound = tables.flatMap((table) => table.columns.filter((one) => one.type === 'text' && one.maxLength === undefined).map((one) => `${table.ref}.${one.ref}`));
    expect(unbound).toEqual(['settings.points_terms', 'settings.points_rates', 'vouchers.points_lots']);
    for (const table of tables) {
      for (const column of table.columns.filter((one) => one.type === 'text' && !unbound.includes(`${table.ref}.${one.ref}`))) expect(column.maxLength, `${table.ref}.${column.ref}`).toBeGreaterThan(0);
    }
  });

  it('no unique set names a column that may be empty', () => {
    const sets = tables.flatMap((table) => (table.unique ?? []).map((set) => ({ table: table.ref, set })));
    expect(sets.map((one) => `${one.table}: ${one.set.join(', ')}`).sort()).toEqual(['group_members: group_id, email', 'offer_breaks: offer_id, from_qty', 'offer_targets: offer_id, kind, source_table, source_row', 'points_lots: member_id, month', 'points_members: old_table, old_row']);
    // Somebody in a group who asked to be forgotten leaves a row with no address.
    // Most members come from no older table: a set with an empty column in it holds nobody apart, on all three databases.
    for (const { table, set } of sets.filter((one) => one.table !== 'points_members')) for (const ref of set) if (`${table}.${ref}` !== 'group_members.email') expect(columnOf(table, ref).nullable, `${table}.${ref}`).not.toBe(true);
    // A column that is unique by itself may be empty only where a row may have none: a credit has no code, a card that was
    // never moved no old key, a card nobody opened by link no token. A discount code and a name are never empty.
    const alone = tables.flatMap((table) => table.columns.filter((column) => column.unique === true).map((column) => `${table.ref}.${column.ref}${column.nullable === true ? ' (may be empty)' : ''}`));
    expect(alone.sort()).toEqual([
      'card_batches.code',
      'ceilings.role',
      'codes.code',
      'gift_cards.code (may be empty)',
      'gift_cards.link_token (may be empty)',
      'gift_cards.moved_from (may be empty)',
      'groups.name',
      // One request asked twice is one act; a member may be known by an address, by a mobile, or (gone) by neither.
      'points_actions.client_key (may be empty)',
      'points_levels.from_points (may be empty)',
      'points_members.email (may be empty)',
      'points_members.mobile (may be empty)',
      'reasons.label',
      'vouchers.code',
    ]);
  });

  it('a balance and its parts keep one scale', () => {
    const shape = (column: Column) => `${column.type}:${String(column.scale ?? '')}`;
    let seen = 0;
    for (const table of tables) {
      for (const column of table.columns) {
        const rollup = column.rules?.['rollup'] as Rollup | undefined;
        if (rollup?.balance === undefined) continue;
        seen += 1;
        const parts = [column, columnOf(table.ref, rollup.balance.column), columnOf(table.ref, rollup.balance.of), ...(rollup.sum === undefined ? [] : [columnOf(rollup.from, rollup.sum)])];
        expect(new Set(parts.map(shape)).size, `${table.ref}.${column.ref}: ${parts.map((part) => `${part.ref} ${shape(part)}`).join(', ')}`).toBe(1);
      }
    }
    // An offer's budget, a pack's uses, a card's money, a batch's count.
    expect(seen).toBe(4);
  });

  it('have one settings row an install can make: every column of it may be empty or has a default', () => {
    expect(manifest.addOn.settingsTable).toBe('settings');
    for (const column of tableOf('settings').columns.filter((one) => one.role !== 'pk')) expect(column.nullable === true || column.default !== undefined, `settings.${column.ref}`).toBe(true);
    expect(manifest).not.toHaveProperty('seeds');
    expect(manifest).not.toHaveProperty('settings');
  });

  it('say which row of another table a row belongs to by a stored table name and a key', () => {
    for (const ref of ['offer_targets', 'vouchers', 'voucher_batches', 'card_ledger', 'redemptions', 'applied']) {
      expect(columnOf(ref, 'source_table'), ref).toMatchObject({ type: 'text', maxLength: 96, rules: { tableRef: true } });
      expect(columnOf(ref, 'source_row').maxLength, ref).toBe(64);
    }
    // No host row is the empty name, never an empty column.
    for (const ref of ['offer_targets', 'vouchers', 'voucher_batches', 'card_ledger', 'redemptions', 'applied']) expect(columnOf(ref, 'source_table'), ref).toMatchObject({ default: '' });
    expect(columnOf('gift_cards', 'moved_table')).toMatchObject({ default: '', rules: { tableRef: true } });
  });

  it('keep an address as personal data, in one spelling, beside a key that stands for it', () => {
    for (const [table, address, key] of [
      ['group_members', 'email', 'member_key'],
      ['vouchers', 'holder_email', 'holder_key'],
      ['gift_cards', 'owner_email', 'owner_key'],
    ] as const) {
      expect(columnOf(table, address).rules, `${table}.${address}`).toMatchObject({ personal: true, normalize: 'email' });
      expect(columnOf(table, key), `${table}.${key}`).toMatchObject({ type: 'text', maxLength: 64, nullable: true, rules: { customerKey: { of: address } } });
    }
    expect(columnOf('gift_cards', 'recipient_email').rules).toMatchObject({ personal: true, normalize: 'email' });
    expect(columnOf('messages', 'to_address').rules).toMatchObject({ personal: true });
    // A use is told apart by the key Adminium proved, never by an address.
    expect(columnOf('redemptions', 'customer')).toMatchObject({ type: 'text', maxLength: 64, nullable: true });
    expect(tableOf('redemptions').columns.map((column) => column.ref).filter((ref) => ref.includes('email'))).toEqual([]);
  });

  it('take no link and no address in the text a person types onto a card or an action', () => {
    for (const [table, ref] of [
      ['gift_cards', 'recipient_name'],
      ['gift_cards', 'sender_name'],
      ['gift_cards', 'message'],
      ['vouchers', 'holder_name'],
      ['card_actions', 'reason'],
    ] as const) {
      expect(columnOf(table, ref).rules?.['plainText'], `${table}.${ref}`).toBeDefined();
    }
  });
});

describe('codes', () => {
  it('a card and a voucher are given a code by Adminium; a discount code is a word somebody types', () => {
    expect(columnOf('gift_cards', 'code')).toMatchObject({ unique: true, nullable: true, rules: { code: { prefix: 'GC-', length: 12 } } });
    // One column cannot make two prefixes: a voucher's word is read from what it is worth, and its code is stored bare.
    expect(columnOf('vouchers', 'code').rules).toEqual({ code: { length: 12 } });
    // A code Adminium makes is a secret: what staff type into its column is dropped, and no log shows it. A discount code is
    // published on a leaflet, so its column is plain text kept as codes are compared; one is made on request, before the save.
    expect(columnOf('codes', 'code')).toEqual({ ref: 'code', type: 'text', maxLength: 24, unique: true, rules: { normalize: 'code' } });
    expect(manifest.addOn.adjuster.codes).toMatchObject({ table: 'codes', column: 'code', reserved: ['GC', 'VC', 'PK'] });
    expect(manifest.addOn.adjuster.vouchers).toEqual({
      table: 'vouchers',
      column: 'code',
      prefixes: ['VC-', 'PK-'],
      held: 'holder_key',
      // Without a holder, staff may name only a voucher from points, and none whose holder asked to be forgotten: every other one is found by its code alone.
      unheld: { where: [{ column: 'points_member_id', set: true }, { column: 'holder_forgotten', eq: false }] },
    });
  });

  it('a list shows the last four of a code it never shows', () => {
    expect(columnOf('gift_cards', 'label')).toMatchObject({ type: 'text', maxLength: 4, nullable: true, rules: { codeLast4: { of: 'code' } } });
    expect(columnOf('vouchers', 'code_last4')).toMatchObject({ type: 'text', maxLength: 4, nullable: true, rules: { codeLast4: { of: 'code' } } });
  });

  it('the token of a card\'s own link is one staff never see', () => {
    expect(columnOf('gift_cards', 'link_token')).toMatchObject({ unique: true, nullable: true, rules: { code: { length: 16, hiddenFromStaff: true } } });
  });
});

describe('the limits', () => {
  it('an offer with a budget is capped by it, and one with none is not capped at nothing', () => {
    expect(rollupOf('offers', 'given')).toEqual({ from: 'redemptions', via: 'offer_id', sum: 'amount', unlessSet: 'given_back_at', balance: { column: 'budget_left', of: 'budget' }, cap: true, capUnless: { column: 'budget_open' } });
    expect(columnOf('offers', 'budget_open')).toMatchObject({ type: 'bool', default: true });
    expect(columnOf('offers', 'budget').rules).toMatchObject({ requiredWhen: { column: 'budget_open', in: [false] } });
  });

  it('a use given back is counted by no total', () => {
    expect(rollupOf('offers', 'uses')).toEqual({ from: 'redemptions', via: 'offer_id', count: true, unlessSet: 'given_back_at' });
    expect(rollupOf('codes', 'uses')).toEqual({ from: 'redemptions', via: 'code_id', count: true, unlessSet: 'given_back_at' });
    expect(rollupOf('vouchers', 'uses_taken')).toEqual({ from: 'redemptions', via: 'voucher_id', sum: 'uses', unlessSet: 'given_back_at', balance: { column: 'uses_left', of: 'uses_total' }, cap: true });
  });

  it('a card never goes below nothing, except while its history is being brought in', () => {
    expect(rollupOf('gift_cards', 'taken')).toEqual({ from: 'card_ledger', via: 'card_id', sum: 'taken', balance: { column: 'balance', of: 'opening' }, cap: true, capUnless: { column: 'moving' } });
    // Nothing writes `opening`: it is there because a cap needs a balance.
    expect(columnOf('gift_cards', 'opening')).toMatchObject({ default: 0 });
    expect(value.writes['gift_cards']?.update?.set).not.toContain('opening');
    // What the holder reads has the holder's sign.
    expect(columnOf('card_ledger', 'amount').rules).toEqual({ formula: { sub: [0, 'taken'] } });
  });

  it('a code and an offer each take only as many uses as they say, held ones counted', () => {
    const counted = { column: 'state', values: ['held', 'counted'] };
    expect((tableOf('redemptions') as unknown as { capacity: unknown }).capacity).toEqual([
      { kind: 'parent', via: 'code_id', size: { column: 'max_uses' }, countWhere: counted, lockBy: 'code_id' },
      { kind: 'parent', via: 'offer_id', size: { column: 'max_uses' }, countWhere: counted, lockBy: 'offer_id' },
    ]);
    // The end of a hold is the receipt's, so no column of a use says it.
    expect(tableOf('redemptions').columns.map((column) => column.ref)).not.toContain('held_until');
    expect(columnOf('postings', 'held_until')).toMatchObject({ type: 'timestamptz', nullable: true });
  });

  it('a batch makes no more vouchers than it was asked for, in parts of five hundred at most', () => {
    expect(rollupOf('voucher_batches', 'asked')).toEqual({ from: 'batch_chunks', via: 'batch_id', sum: 'size', balance: { column: 'to_make', of: 'count' }, cap: true });
    expect(columnOf('batch_chunks', 'size').rules).toMatchObject({ validation: { min: 1, max: 500 } });
    expect(columnOf('voucher_batches', 'count').rules).toMatchObject({ validation: { min: 1, max: 5000 } });
  });

  it('the reads a save makes by something other than a key each have an index', () => {
    expect(tableOf('redemptions').indexes).toEqual([
      ['source_table', 'source_row'],
      ['customer', 'offer_id'],
    ]);
    expect(tableOf('applied').indexes).toEqual([['source_table', 'source_row']]);
    expect(tableOf('vouchers').indexes).toEqual([['sale_table', 'sale_row'], ['points_member_id'], ['points_reward_id']]);
    expect(tableOf('messages').indexes).toEqual([['card_id'], ['voucher_id'], ['member_id'], ['lot_id'], ['lot_member_id'], ['reward_member_id']]);
    expect(tableOf('points_entries').indexes).toEqual([['source_table', 'source_row'], ['member_id', 'at'], ['lot_id'], ['voucher_id']]);
    expect(tableOf('points_lots').indexes).toEqual([['state', 'ends_on']]);
    expect(tableOf('points_members').indexes).toEqual([['state', 'last_at'], ['merged_into']]);
  });
});

describe('the states', () => {
  const movesOf = (ref: string) => tableOf(ref).states!.moves;
  const move = (ref: string, from: string, to: string): Move => {
    const found = (movesOf(ref)[from] ?? []).find((one) => one.to === to);
    if (found === undefined) throw new Error(`${ref}: no move ${from} → ${to}`);
    return found;
  };

  it('every status the planner writes is a move the table lists', () => {
    // What the deciding code sets, from which state: a planned update is judged as a declared move.
    const written: Record<string, [string, string][]> = {
      // A card that a refund ended is a card again when the refund did not go through.
      gift_cards: [['inactive', 'active'], ['void', 'active']],
      vouchers: [
        ['issued', 'used'],
        ['used', 'issued'],
        ['issued', 'voided'],
        ['used', 'voided'],
        ['expired', 'issued'],
        ['expired', 'voided'],
      ],
    };
    expect(value.writes['gift_cards']?.update?.set).toContain('status');
    expect(value.writes['vouchers']?.update?.set).toContain('status');
    for (const [ref, moves] of Object.entries(written)) {
      for (const [from, to] of moves) {
        // Made only by the deciding code: never a button, and refused to every person and role.
        expect(move(ref, from, to), `${ref}: ${from} → ${to}`).toEqual({ to, planned: true });
      }
    }
    // The moves a manager or the clock makes are not the planner's.
    const planned = (ref: string) => Object.entries(movesOf(ref)).flatMap(([from, list]) => list.filter((one) => one.planned === true).map((one) => `${from} → ${one.to}`));
    expect(planned('gift_cards')).toEqual(['inactive → active', 'void → active']);
    expect(planned('vouchers').sort()).toEqual(written['vouchers']!.map(([from, to]) => `${from} → ${to}`).sort());
    expect(planned('offers')).toEqual([]);
    // No other table whose status the ledger may write.
    expect(Object.entries(value.writes).filter(([, scope]) => scope.update?.set.includes('status')).map(([ref]) => ref).sort()).toEqual(['gift_cards', 'vouchers']);
  });

  it('a manager makes every move a person makes', () => {
    for (const ref of ['offers', 'vouchers', 'gift_cards']) {
      for (const [from, list] of Object.entries(movesOf(ref))) {
        for (const one of list.filter((candidate) => candidate.planned !== true)) expect(one.roles, `${ref}: ${from} → ${one.to}`).toEqual(['manager']);
      }
    }
  });

  it('a last day is the whole of that day: the clock moves the row the day after', () => {
    const dayAfter = (column: string) => ({ column, time: '00:00', plus: { days: 1 } });
    expect(tableOf('offers').states!.timed).toEqual([
      { from: 'active', to: 'ended', at: dayAfter('ends_on') },
      { from: 'paused', to: 'ended', at: dayAfter('ends_on') },
    ]);
    expect(tableOf('vouchers').states!.timed).toEqual([{ from: 'issued', to: 'expired', at: dayAfter('expires_on') }]);
    expect(tableOf('gift_cards').states!.timed).toEqual([{ from: 'active', to: 'expired', at: dayAfter('expires_on') }]);
    for (const ref of ['offers', 'vouchers', 'gift_cards']) {
      for (const timed of tableOf(ref).states!.timed ?? []) expect(move(ref, timed.from, timed.to).planned, `${ref}: ${timed.from} → ${timed.to}`).toBeUndefined();
    }
  });

  it('every card starts holding nothing and inactive, and nobody makes a cancelled or expired one a card again', () => {
    const cards = tableOf('gift_cards').states!;
    expect(cards.initial).toBe('inactive');
    expect(movesOf('gift_cards')['void']!.filter((one) => one.planned !== true)).toEqual([]);
    expect(movesOf('gift_cards')['expired']).toEqual([]);
    expect(columnOf('gift_cards', 'void_reason').rules).toMatchObject({ requiredWhen: { column: 'status', in: ['void'] } });
    expect(movesOf('vouchers')['voided']).toEqual([]);
  });

  it('an ended offer is locked but for its last day, which running it again asks for', () => {
    expect(tableOf('offers').states!.lock).toEqual({ when: ['ended'], except: ['ends_on'] });
    expect(move('offers', 'ended', 'active').roles).toEqual(['manager']);
  });
});

describe('the ledger', () => {
  it('is one ledger of eighteen actions beside the one of points, and money fails closed', () => {
    expect(ledgers.map((ledger) => ledger.id)).toEqual(['value', 'points']);
    expect(value).toMatchObject({ id: 'value', receipts: 'postings', refusal: 'value' });
    expect(Object.keys(value.actions).sort()).toEqual(['activate', 'card-action', 'expire', 'issue', 'make', 'make-cards', 'move', 'recall', 'recall-pack', 'redeem', 'refund', 'sell', 'sell-pack', 'spend', 'void', 'voucher-action', 'group-member'].sort());
    // No action lets a save through while the add-on cannot answer.
    for (const [name, action] of Object.entries(value.actions)) expect(action.unavailable, name).toBeUndefined();
  });

  it('each action takes, reads and writes what the design says, and nothing else', () => {
    interface Read {
      as: string;
      table: string;
      by: { column: string; from: unknown }[];
      where?: { column: string; eq?: unknown; in?: unknown[] }[];
    }
    const read = (one: Read) =>
      `${one.as}: ${one.table} by ${one.by.map((by) => `${by.column} ← ${String(by.from)}`).join(', ')}${one.where === undefined ? '' : ` where ${one.where.map((where) => `${where.column} ${where.eq !== undefined ? `= ${String(where.eq)}` : `in ${String(where.in)}`}`).join(', ')}`}`;
    const told = Object.fromEntries(
      Object.entries(value.actions).map(([name, action]) => [
        name,
        {
          inputs: Object.entries(action.inputs).map(([input, type]) => `${input} ${type}`).join(', '),
          phases: action.phases.join(', '),
          reads: (action.reads as unknown as Read[]).map(read),
          locks: action.locks.map((lock) => `${lock.read}.${lock.column} of ${lock.table}`).join(', '),
          writes: (action.writes ?? []).join(', '),
        },
      ]),
    );
    const card = 'card: gift_cards by id ← input.card';
    const cardLock = 'card.id of gift_cards';
    // What was written off when a card was closed: an app's row undone after that finds its money there, less what was taken back of it since.
    const closings = (from: string): string[] => [`closings: card_ledger by card_id ← ${from} where kind in void,expire,write_off`, 'reopened: card_ledger by against_id ← closings.id'];
    expect(told).toEqual({
      redeem: {
        inputs: 'reason link?, label text?, called_off bool?',
        phases: 'reserve, post, reverse',
        // What this round wrote, then the rows a use — or a row this round wrote — counts on: a reverse hands no uses, and still reads them.
        reads: [
          'mine: redemptions by receipt_id ← receipt.id',
          'offers: offers by id ← uses.offer,mine.offer_id',
          'codes: codes by id ← uses.code,mine.code_id',
          'vouchers: vouchers by id ← uses.voucher,mine.voucher_id',
          // A row the ledger writes may point only at rows the call was shown: the reason staff gave is one.
          'reasons: reasons by id ← input.reason',
          // What a sold voucher's standing uses have taken up of its price: the use that empties it takes the rest.
          'spent: redemptions by voucher_id ← uses.voucher,mine.voucher_id',
        ],
        locks: 'offers.id of offers, codes.id of codes, vouchers.id of vouchers',
        writes: 'redemptions, vouchers, offers',
      },
      spend: { inputs: 'card link?, due decimal?, ask decimal?, amount decimal, balance_after decimal, label text?', phases: 'post, reverse', reads: [card, 'mine: card_ledger by receipt_id ← receipt.id', 'given: card_ledger by against_id ← mine.id'], locks: cardLock, writes: 'card_ledger, gift_cards' },
      refund: {
        inputs: 'against_table text, against_row text, amount decimal?, label text?',
        phases: 'post, reverse',
        reads: ['spend: card_ledger by source_table ← input.against_table, source_row ← input.against_row where kind = spend', 'card: gift_cards by id ← spend.card_id', 'given: card_ledger by against_id ← spend.id', ...closings('spend.card_id')],
        locks: cardLock,
        writes: 'card_ledger, gift_cards',
      },
      // A till's line names the card it loads; a shopper's line names none, and the card its sale made is found by the round's own receipts.
      issue: {
        inputs: 'card link?, amount decimal?, label text?, to_name text?, to_email text?, message text?, sender text?, language text?, send_on date?',
        phases: 'reserve, post, reverse',
        reads: [card, 'made: gift_cards by receipt_id ← receipt.id', 'mine: card_ledger by receipt_id ← receipt.id', 'given: card_ledger by against_id ← mine.id', ...closings('card.id')],
        locks: `${cardLock}, made.id of gift_cards`,
        writes: 'card_ledger, gift_cards',
      },
      // Named by the line that sold the card, under the card's own lock: the lock a payment by the card takes.
      recall: {
        inputs: 'sale rowRef, amount decimal?, reason text?, label text?',
        phases: 'post, reverse',
        reads: ['sold: card_ledger by source_table ← input.sale.table, source_row ← input.sale.row where kind in issue,top_up', 'card: gift_cards by id ← sold.card_id', 'given: card_ledger by against_id ← sold.id', 'history: card_ledger by card_id ← card.id'],
        locks: cardLock,
        writes: 'card_ledger, gift_cards',
      },
      'card-action': { inputs: 'card link, action text, amount decimal, reason text, paid_by text?', phases: 'post', reads: [card], locks: cardLock, writes: 'card_ledger, gift_cards' },
      'voucher-action': {
        inputs: 'voucher link, action text',
        phases: 'post',
        reads: ['voucher: vouchers by id ← input.voucher', 'last: redemptions by voucher_id ← input.voucher where state = counted', 'none: offers by id ← last.offer_id', 'spent: redemptions by voucher_id ← input.voucher'],
        locks: 'voucher.id of vouchers, none.id of offers',
        writes: 'redemptions, vouchers',
      },
      sell: { inputs: 'voucher link?, amount decimal?, tax_later bool?', phases: 'post, reverse', reads: ['voucher: vouchers by id ← input.voucher'], locks: 'voucher.id of vouchers', writes: 'vouchers' },
      // A pack a shopper's order sells: judged when the order is written, made when it is paid.
      'sell-pack': {
        inputs: 'amount decimal, name text, uses number, what text, target rowRef, holder_email text, holder_name text?, language text?, proved bool?, tax_later bool?, valid_until date?, valid_days number?, quiet bool?, usable_from date?, at_once bool?, only_at text?, everywhere bool?, own_reminders bool?',
        phases: 'reserve, post, reverse',
        reads: ['made: vouchers by receipt_id ← receipt.id'],
        locks: 'made.id of vouchers',
        writes: 'vouchers',
      },
      // Named by the line that sold the pack, under the pack's own lock: the lock a use takes.
      'recall-pack': {
        inputs: 'sale rowRef, even_if_used bool?',
        phases: 'post, reverse',
        reads: ['pack: vouchers by sale_table ← input.sale.table, sale_row ← input.sale.row', 'spent: redemptions by voucher_id ← pack.id'],
        locks: 'pack.id of vouchers',
        writes: 'vouchers',
      },
      expire: { inputs: 'card rowRef', phases: 'post', reads: ['card: gift_cards by id ← input.card.row'], locks: cardLock, writes: 'card_ledger' },
      void: { inputs: 'card rowRef', phases: 'post', reads: ['card: gift_cards by id ← input.card.row'], locks: cardLock, writes: 'card_ledger' },
      make: { inputs: 'batch link, size number', phases: 'post', reads: ['batch: voucher_batches by id ← input.batch'], locks: 'batch.id of voucher_batches', writes: 'vouchers' },
      move: { inputs: 'old_card text, kind text, amount decimal, at text, note text?, old_code text?, old_table text?', phases: 'post', reads: ['card: gift_cards by moved_from ← input.old_card'], locks: cardLock, writes: 'card_ledger, gift_cards' },
      // A batch of printed cards, made with the batch: the cards it adds are locked as a card a sale makes is, by what reads them.
      // The batch itself is not locked: it is the row this very save makes, which nobody else sees until it commits, and a
      // lock standing on it would have had no name when the save took its locks (a single create would start again, and fail).
      'make-cards': {
        inputs: 'batch link?',
        phases: 'post',
        reads: ['batch: card_batches by id ← input.batch', 'cards: gift_cards by batch_id ← input.batch'],
        locks: 'cards.id of gift_cards',
        writes: 'gift_cards, card_ledger',
      },
      // A printed card sold: named by the code typed (Adminium's lookup fills the link), and checked against it again.
      activate: { inputs: 'card link?, code text?, reason text?, paid_by text?', phases: 'post', reads: [card], locks: cardLock, writes: 'card_ledger, gift_cards' },
      // A person held in a group by a row of the app's (a membership), under the group's lock: two saves never count them at once.
      'group-member': {
        inputs: 'group link?, email text',
        phases: 'post, reverse',
        reads: ['group: groups by id ← input.group', 'member: group_members by group_id ← input.group, email ← input.email'],
        locks: 'group.id of groups',
        writes: 'group_members',
      },
    });
  });

  it('writes, of each table, exactly the columns the design gives it', () => {
    expect(value.writes).toEqual({
      card_ledger: { insert: ['card_id', 'kind', 'taken', 'value', 'balance_after', 'against_id', 'source_table', 'source_row', 'source_label', 'note', 'books_way', 'at'] },
      redemptions: {
        insert: ['kind', 'offer_id', 'code_id', 'voucher_id', 'reason_id', 'source_table', 'source_row', 'source_label', 'customer', 'amount', 'uses', 'prepaid', 'state', 'at'],
        update: { by: ['id'], set: ['state', 'at', 'given_back_at'] },
      },
      // A card is inserted by the move, for an older card a till brings in under the code it has always had; by a
      // shopper's sale, with whom it is for and the line that made it; and by a batch of printed cards, with the value
      // each carries and, when paid for already, its last day. A card cancelled by its sale says why.
      gift_cards: {
        insert: ['kind', 'code', 'status', 'issued_at', 'moved_from', 'moved_table', 'moving', 'recipient_name', 'recipient_email', 'sender_name', 'message', 'language', 'source_table', 'source_row', 'send_on', 'batch_id', 'face', 'expires_on', 'remind_on'],
        update: { by: ['id'], set: ['status', 'issued_at', 'expires_on', 'remind_on', 'notify', 'void_reason', 'refunded_out', 'mail_round'] },
      },
      vouchers: {
        insert: ['batch_id', 'worth', 'value', 'what', 'source_table', 'source_row', 'units', 'public_name', 'uses_total', 'expires_on', 'note', 'holder_email', 'holder_name', 'language', 'sold', 'sale_price', 'tax_later', 'sale_table', 'sale_row', 'ends_hard', 'quiet', 'usable_from', 'only_at', 'remind_on', 'own_reminders'],
        update: { by: ['id'], set: ['status', 'sold', 'awaiting_sale', 'sale_price', 'tax_later', 'expires_on', 'notify', 'remind_on'] },
      },
      offers: { update: { by: ['id'], set: ['used_up'] } },
      // A person joins a group by their address, and is held in it or let out by a count of what holds them.
      group_members: { insert: ['group_id', 'email', 'active', 'held'], update: { by: ['id'], set: ['active', 'held'] } },
    });
  });

  it('lets the deciding code write no column Adminium decides, no balance and no key', () => {
    for (const [ref, scope] of Object.entries(value.writes)) {
      const table = tableOf(ref);
      const kept = new Set([...table.columns.filter(decided).map((column) => column.ref), ...balances(table), 'id', 'receipt_id']);
      for (const name of [...(scope.insert ?? []), ...(scope.update?.set ?? [])]) {
        expect(table.columns.map((column) => column.ref), `${ref}.${name}`).toContain(name);
        // The one exception, and only on a row that is added: an older card's own code (below).
        if (ref === 'gift_cards' && name === 'code' && (scope.insert ?? []).includes(name)) continue;
        expect(kept.has(name), `${ref}.${name} is Adminium's to fill`).toBe(false);
      }
    }
    // A code is never the deciding code's to write: Adminium makes each one — but for a card a till brings in, which
    // keeps the code its holder has. The card's own rule says so, a change never writes it, and a voucher's never.
    expect((columnOf('gift_cards', 'code').rules as { code?: { givenByLedger?: boolean } }).code?.givenByLedger).toBe(true);
    expect(value.writes['gift_cards']?.update?.set).not.toContain('code');
    expect((columnOf('vouchers', 'code').rules as { code?: { givenByLedger?: boolean } }).code?.givenByLedger).toBeUndefined();
    expect(value.writes['vouchers']?.insert).not.toContain('code');
    expect(Object.keys(value.writes).sort()).toEqual(['card_ledger', 'gift_cards', 'group_members', 'offers', 'redemptions', 'vouchers']);
  });

  it('marks every row the deciding code adds with the receipt that added it', () => {
    for (const [ref, scope] of Object.entries(value.writes)) {
      if (scope.insert === undefined) continue;
      expect(columnOf(ref, 'receipt_id'), ref).toMatchObject({ type: 'fk', references: 'postings', nullable: true });
    }
  });

  it('stays inside the limits a ledger is held to, and no action writes outside it', () => {
    expect(Object.keys(value.actions).length).toBeLessThanOrEqual(24);
    for (const [name, action] of Object.entries(value.actions)) {
      expect(action.reads.length, name).toBeLessThanOrEqual(6);
      expect(action.writes, `${name} says what it writes`).toBeDefined();
      for (const ref of action.writes ?? []) expect(Object.keys(value.writes), `${name} → ${ref}`).toContain(ref);
      for (const lock of action.locks) expect(action.reads.map((read) => read.as), `${name} locks ${lock.read}`).toContain(lock.read);
    }
  });

  it('a card pays no more than is due and no more than it holds, and says what it then holds', () => {
    const spend = value.actions['spend']!;
    expect(spend.decides).toEqual([
      { input: 'amount', min: '0', max: { input: 'due' } },
      { input: 'amount', min: '0', max: { read: 'card', column: 'balance' } },
      { input: 'balance_after', min: '0', max: { read: 'card', column: 'balance' } },
    ]);
    expect(spend.locks).toEqual([{ read: 'card', column: 'id', table: 'gift_cards' }]);
    // A cash payment in a table that also takes cards has no card: the link may be empty.
    expect(spend.inputs['card']).toBe('link?');
    expect(value.actions['issue']!.inputs['card']).toBe('link?');
    expect(value.actions['sell']!.inputs['voucher']).toBe('link?');
  });

  it('a use holds until its order is posted, under the lock of everything it counts against', () => {
    const redeem = value.actions['redeem']!;
    expect(redeem.holds).toBe(true);
    expect(redeem.phases).toEqual(['reserve', 'post', 'reverse']);
    expect(redeem.locks.map((lock) => lock.table).sort()).toEqual(['codes', 'offers', 'vouchers']);
    // Every input is optional, so a host's rule that maps nothing is a whole rule.
    expect(Object.values(redeem.inputs).every((type) => type.endsWith('?'))).toBe(true);
  });

  it('a refund names the payment it gives back to, never the order', () => {
    const refund = value.actions['refund']!;
    expect(refund.inputs).toMatchObject({ against_table: 'text', against_row: 'text' });
    expect(refund.reads.map((read) => `${read.as}: ${read.table}`)).toEqual(['spend: card_ledger', 'card: gift_cards', 'given: card_ledger', 'closings: card_ledger', 'reopened: card_ledger']);
  });

  it('the add-on\'s own tables post what a person does by hand', () => {
    const own = tables.flatMap((table) => (table.postings ?? []).map((posting) => `${table.ref} ${posting.id} → ${posting.into.action}${posting.via === undefined ? '' : ` via ${posting.via}`}`));
    expect(own.sort()).toEqual([
      'batch_chunks make → make',
      'card_actions card-action → card-action via card_id',
      'card_activations activate → activate',
      'card_batches make-cards → make-cards',
      'gift_cards expire → expire',
      'gift_cards void → void',
      'points_actions points-join → points-join',
      'points_actions points-leave → points-close',
      'points_actions points-merge → points-merge',
      'points_actions points-swap → points-swap',
      'points_actions points-wipe → points-wipe',
      'points_adjustments points-adjust → points-close',
      'points_lots points-end → points-close',
      'points_members points-forget → points-close',
      'points_rate_changes points-rate-change → points-rate',
      'settings points-first-rate → points-rate',
      'settings points-rate → points-rate',
      'voucher_actions voucher-action → voucher-action via voucher_id',
    ]);
    for (const table of tables) for (const posting of table.postings ?? []) expect(posting.into, `${table.ref}.${posting.id}`).toMatchObject({ addOn: 'offers', ledger: table.ref.startsWith('points_') || table.ref === 'settings' ? 'points' : 'value' });
    // No rule posts again on a change: a figure sent in another spelling (`1` for `1.00`) would be one, and the save refused.
    for (const table of tables) for (const posting of table.postings ?? []) expect(Object.keys(posting), `${table.ref}.${posting.id}`).not.toContain('onChange');
    // A card closed by a person or by the clock writes its closing row from the move itself, and nothing takes that back.
    const cards = tableOf('gift_cards').postings!;
    expect(cards.map((posting) => posting.post?.on)).toEqual([{ to: ['void'] }, { to: ['expired'] }]);
    for (const posting of cards) {
      expect(posting.map).toEqual({ card: { row: true } });
      expect(posting.reverse).toBeUndefined();
    }
    // The planner never sets a status that would need a closing row: only the card's own move does.
    expect(['void', 'expired'].some((state) => (tableOf('gift_cards').states!.moves['active'] ?? []).some((one) => one.to === state && one.planned === true))).toBe(false);
  });
});

describe('what a price is worked out from', () => {
  const adjuster = manifest.addOn.adjuster;

  it('reads every offer with its breaks and targets, and the reasons staff give', () => {
    expect(adjuster.offers.map((read) => `${read.as}: ${read.table}`)).toEqual(['offers: offers', 'breaks: offer_breaks', 'targets: offer_targets', 'reasons: reasons']);
  });

  it('writes what was applied as it read at that moment, by the row and the line it reduced', () => {
    expect(adjuster.applied).toEqual({
      table: 'applied',
      source: { table: 'source_table', row: 'source_row', line: 'source_line' },
      columns: { offer: 'offer_id', code: 'code_id', voucher: 'voucher_id', name: 'name', kind: 'kind', amount: 'amount', reason: 'reason_id', typed: 'typed', at: 'at' },
    });
    for (const column of Object.values(adjuster.applied.columns)) expect(tableOf('applied').columns.map((one) => one.ref)).toContain(column);
    expect(columnOf('applied', 'kind').type).toBe('enum');
    expect((columnOf('applied', 'kind') as unknown as { enum: string[] }).enum).toEqual(['offer', 'code', 'voucher', 'pack', 'staff']);
  });

  it('knows a person by a key, in their groups and in what they used before', () => {
    expect(adjuster.customerKey).toBe('hash');
    expect(adjuster.person).toEqual({
      groups: { table: 'group_members', member: 'member_key', group: 'group_id', active: 'active' },
      uses: { table: 'redemptions', customer: 'customer', offer: 'offer_id', state: 'state', counted: ['held', 'counted'] },
      orders: true,
    });
  });

  it('holds a reduction given by hand to the giver\'s limit, and a comp to a leave', () => {
    expect(adjuster.ceilings).toEqual({ table: 'ceilings', role: 'role', maxPercent: 'max_percent', maxAmount: 'max_amount', comp: 'may_comp' });
    // No row is a limit of nothing, and no leave.
    expect(columnOf('ceilings', 'max_percent')).toMatchObject({ default: 0 });
    expect(columnOf('ceilings', 'may_comp')).toMatchObject({ type: 'bool', default: false });
  });
});

describe('the screens that are code', () => {
  type CodePage = { ref: string; title: { key: string; fallback: string }; titles: Record<string, string>; icon: string; client: string; nav?: { group: string; order: number }; detail?: boolean };
  const pages = manifest.addOn.pages as unknown as CodePage[];

  it('are six, each built to a file of its own, and the Issue sheet is in no rail', () => {
    expect(manifest.addOn.hostApi).toBe(2);
    expect(pages.map((page) => `${page.ref} ${page.client} ${page.nav === undefined ? 'unlisted' : `${page.nav.group} ${String(page.nav.order)}`}${page.detail === true ? ' detail' : ''}`)).toEqual([
      'offers-discounts dist/pages/discounts.js offers 10 detail',
      'offers-points dist/pages/points.js offers 46',
      'offers-members dist/pages/members.js offers 47 detail',
      'offers-look-up dist/pages/look-up.js offers 50',
      'offers-issue dist/pages/issue.js unlisted',
      'offers-rules dist/pages/rules.js offers-setup 100',
    ]);
    expect(pages.map((page) => page.client).sort()).toEqual(Object.values(OUTPUT.pages).sort());
    expect(Object.keys(OUTPUT.pages).sort()).toEqual(pages.map((page) => page.ref).sort());
  });

  it('are named in eight languages, and sit in the groups the generated lists sit in', () => {
    const LOCALES = ['ar-EG', 'cs-CZ', 'da-DK', 'de-DE', 'en-US', 'fr-FR', 'zh-CN', 'zh-TW'];
    for (const page of pages) {
      expect(Object.keys(page.titles).sort(), page.ref).toEqual(LOCALES);
      expect(page.titles['en-US'], page.ref).toBe(page.title.fallback);
      for (const title of Object.values(page.titles)) expect(title.trim(), page.ref).not.toBe('');
    }
    const groups = manifest.addOn.navGroups as unknown as { key: string; labels: Record<string, string>; order: number }[];
    const listed = manifest.navGroups as unknown as { key: string; label: Record<string, string>; order: number }[];
    // The same two groups, with the same words and in the same place, whichever kind of page is in them.
    expect(groups.map((group) => [group.key, group.order, group.labels])).toEqual(listed.map((group) => [group.key, group.order, group.label]));
    for (const page of pages) if (page.nav !== undefined) expect(groups.map((group) => group.key), page.ref).toContain(page.nav.group);
    // One rail, one order: no code page takes the place of a generated list.
    const taken = (manifest.pages as unknown as { nav: { order: number } }[]).map((page) => page.nav.order);
    for (const page of pages) if (page.nav !== undefined) expect(taken, page.ref).not.toContain(page.nav.order);
  });
});

describe('printed gift cards', () => {
  it('a batch asks for so many cards of one amount, paid for now or when each is sold, and is made whole by its own save', () => {
    expect(columnOf('card_batches', 'count')).toMatchObject({ type: 'int', rules: { validation: { min: 1, max: BATCH_CARDS_MAX } } });
    // Made already paid for, each card is two rows of one answer: the card, and the value put on it.
    expect(2 * BATCH_CARDS_MAX).toBeLessThanOrEqual(POSTING_ROWS_MAX);
    expect(columnOf('card_batches', 'amount')).toMatchObject({ type: 'money', scale: 'currency' });
    expect(columnOf('card_batches', 'active')).toMatchObject({ type: 'bool', default: false });
    expect(columnOf('card_batches', 'paid_by')).toMatchObject({ type: 'enum', enum: ['cash', 'card', 'other'], nullable: true, rules: { requiredWhen: { column: 'active', in: [true] } } });
    // By its key, not as a row: a row being made has no key when Adminium names the save's locks, and is read by none.
    expect(tableOf('card_batches').postings).toEqual([{ id: 'make-cards', into: { addOn: 'offers', ledger: 'value', action: 'make-cards' }, post: { on: { create: true } }, map: { batch: 'id' } }]);
    // What it made, and what is still to be sold, Adminium counts.
    expect(rollupOf('card_batches', 'made')).toEqual({ from: 'gift_cards', via: 'batch_id', count: true });
    expect(rollupOf('card_batches', 'unsold')).toEqual({ from: 'gift_cards', via: 'batch_id', count: true, where: { column: 'status', eq: 'inactive' } });
  });

  it('a batch has a code of its own, kept by its last four: the save that makes it hands its maker one print of the sheet', () => {
    expect(columnOf('card_batches', 'code')).toMatchObject({ type: 'text', unique: true, rules: { code: { prefix: 'GB-', length: 12 } } });
    expect(columnOf('card_batches', 'code').rules?.['code']).not.toHaveProperty('givenByLedger');
    expect(columnOf('card_batches', 'label').rules).toEqual({ codeLast4: { of: 'code' } });
  });

  it('a card remembers its batch and the value it carries once sold', () => {
    expect(columnOf('gift_cards', 'batch_id')).toEqual({ ref: 'batch_id', type: 'fk', references: 'card_batches', nullable: true, index: true });
    expect(columnOf('gift_cards', 'face')).toEqual({ ref: 'face', type: 'money', scale: 'currency', nullable: true });
  });

  it('a card is sold by the code typed: Adminium finds it among every card, and the ledger says why one cannot be sold', () => {
    expect(columnOf('card_activations', 'card_code')).toEqual({ ref: 'card_code', type: 'text', maxLength: 64, nullable: true });
    // No condition on the lookup: an active, cancelled or expired card is found, and refused by name, not as "no such code".
    expect(columnOf('card_activations', 'card_id')).toEqual({ ref: 'card_id', type: 'fk', references: 'gift_cards', nullable: true, rules: { lookup: { from: 'card_code', table: 'gift_cards', column: 'code' } } });
    // What was sold, as the card says it, whatever the writer sends.
    expect(columnOf('card_activations', 'label').rules).toEqual({ copy: { via: 'card_id', from: 'label', mode: 'always' } });
    expect(columnOf('card_activations', 'amount').rules).toEqual({ copy: { via: 'card_id', from: 'face', mode: 'always' } });
    expect(columnOf('card_activations', 'paid_by')).toMatchObject({ enum: ['cash', 'card', 'other'], default: 'cash' });
    // The code typed goes to the ledger too, which checks it is the card's.
    expect(tableOf('card_activations').postings).toEqual([{ id: 'activate', into: { addOn: 'offers', ledger: 'value', action: 'activate' }, post: { on: { create: true } }, map: { card: 'card_id', code: 'card_code', reason: 'note', paid_by: 'paid_by' } }]);
  });
});

describe('the ledger of points', () => {
  const points = ledgers[1]!;

  it('is nine actions with receipts of the same book, and no save waits for it to be told no', () => {
    expect(points).toMatchObject({ id: 'points', receipts: 'postings' });
    expect(Object.keys(points.actions)).toEqual(['points-earn', 'points-return', 'points-join', 'points-swap', 'points-close', 'points-merge', 'points-wipe', 'points-unbring', 'points-rate']);
    for (const [name, action] of Object.entries(points.actions)) {
      expect(action.reads.length, name).toBeLessThanOrEqual(6);
      for (const ref of action.writes ?? []) expect(Object.keys(points.writes), `${name} → ${ref}`).toContain(ref);
      for (const lock of action.locks) expect(action.reads.map((read) => read.as), `${name} locks ${lock.read}`).toContain(lock.read);
    }
  });

  it('every act on somebody\'s points locks the member first: two at once are one after the other', () => {
    for (const [name, action] of Object.entries(points.actions)) if (name !== 'points-rate') expect(action.locks[0], name).toMatchObject({ table: 'points_members', column: name === 'points-wipe' ? 'member_id' : 'id' });
  });

  it('writes no balance: what a member, a lot and a level have is counted from the rows', () => {
    for (const [ref, scope] of Object.entries(points.writes)) {
      const counted = tableOf(ref).columns.filter((column) => column.rules?.['rollup'] !== undefined || decided(column)).map((column) => column.ref);
      for (const name of [...(scope.insert ?? []), ...(scope.update?.set ?? [])]) {
        expect(tableOf(ref).columns.map((column) => column.ref), `${ref}.${name}`).toContain(name);
        expect(counted, `${ref}.${name}`).not.toContain(name);
      }
      if (scope.insert !== undefined) expect(columnOf(ref, 'receipt_id'), ref).toMatchObject({ type: 'fk', references: 'postings', nullable: true });
    }
    expect(rollupOf('points_members', 'balance')).toEqual({ from: 'points_entries', via: 'member_id', sum: 'points' });
    expect(rollupOf('points_members', 'ever')).toEqual({ from: 'points_entries', via: 'member_id', sum: 'counts' });
    expect(rollupOf('points_lots', 'points_left')).toEqual({ from: 'points_entries', via: 'lot_id', sum: 'points' });
    // No entry is ever written over but to follow a member who was joined to another.
    expect(points.writes['points_entries']!.update).toEqual({ by: ['id'], set: ['member_id', 'lot_id'] });
  });

  it('a member is personal data in one spelling, and the lots keep only what a mail needs', () => {
    expect(columnOf('points_members', 'email').rules).toMatchObject({ personal: true, normalize: 'email' });
    expect(columnOf('points_members', 'member_key').rules).toEqual({ customerKey: { of: 'email' } });
    for (const ref of ['name', 'mobile']) expect(columnOf('points_members', ref).rules, ref).toMatchObject({ personal: true });
    for (const ref of ['email', 'name', 'mobile', 'proof']) expect(columnOf('points_actions', ref).rules, ref).toMatchObject({ personal: true });
    // What was bought is not kept: an entry has the order\'s number and its sum, no name and no address.
    expect(tableOf('points_entries').columns.filter((column) => column.rules?.['personal'] === true)).toEqual([]);
  });
});
