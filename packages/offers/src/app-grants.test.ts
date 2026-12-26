/**
 * WHAT AN APP'S ROLE MAY BE GIVEN OF THE PRINTED CARDS.
 *
 * An app attached to Offers gives a role of its own a hold on Offers' tables
 * (`roles[].tables` in the app's manifest). A screens-only counter role of a
 * shop that sells printed cards in person is given exactly: make and read a
 * batch, read the cards without their codes, activate a card by its code.
 * This suite asks Adminium's own ceiling what such a grant comes to, so a
 * change here that would cut it — or widen it to a code — fails.
 */
import { roleTableHold } from '@adminiumjs/manifest';
import { describe, expect, it } from 'vitest';

import manifest from '../manifest.json' with { type: 'json' };

type Grant = Parameters<typeof roleTableHold>[0];
const shape = { tables: manifest.requiredSchema.tables, ledgers: manifest.addOn.ledgers } as unknown as Parameters<typeof roleTableHold>[1];
const hold = (grant: Omit<Grant, 'addOn'>) => roleTableHold({ addOn: 'offers', ...grant } as Grant, shape);

/** The grants a counter role of an app asks for. */
const COUNTER: readonly Omit<Grant, 'addOn'>[] = [
  { table: 'card_batches', actions: ['read', 'create'], limit: { readable: ['count', 'amount', 'active', 'paid_by', 'note', 'by', 'at', 'made', 'unsold'], creatable: ['count', 'amount', 'active', 'paid_by', 'note'] } },
  { table: 'gift_cards', actions: ['read'], limit: { readable: ['label', 'status', 'face', 'balance', 'expires_on', 'issued_at', 'batch_id'] } },
  { table: 'card_activations', actions: ['read', 'create'], limit: { readable: ['card_id', 'label', 'amount', 'paid_by', 'note', 'by', 'at'], creatable: ['card_code', 'paid_by', 'note'] } },
];

describe('an app\'s counter role', () => {
  it('is given every grant it asks for, whole', () => {
    for (const grant of COUNTER) {
      const given = hold(grant);
      expect(given.skipped, grant.table).toBeUndefined();
      expect(given.narrowed, grant.table).toBeUndefined();
      expect(given.actions, grant.table).toEqual(grant.actions);
      expect(given.limit, grant.table).toEqual(grant.limit);
    }
  });

  it('reads a card without its code when it says so, and a batch without the code it is printed by', () => {
    expect(hold(COUNTER[1]!).readable).not.toContain('code');
    expect(hold(COUNTER[0]!).readable).not.toContain('code');
  });

  it('never changes a card, a batch or a sale, and never takes a card\'s value by hand', () => {
    expect(hold({ table: 'gift_cards', actions: ['read', 'create', 'update', 'delete'] }).actions).toEqual(['read']);
    expect(hold({ table: 'card_ledger', actions: ['read', 'create'] }).actions).toEqual(['read']);
    // The receipts of the ledger are nobody's: not even to read.
    expect(hold({ table: 'postings', actions: ['read'] }).actions).toEqual([]);
  });
});

/** What the cashier of an app that gives points asks for: a member found, and what points buy. */
const CASHIER: readonly Omit<Grant, 'addOn'>[] = [
  { table: 'points_members', actions: ['read', 'read_pii'], limit: { readable: ['name', 'state', 'balance', 'level_id', 'joined_at'] } },
  { table: 'points_rewards', actions: ['read'], limit: { readable: ['name', 'points', 'worth', 'value', 'min_spend', 'active'] } },
];

describe('an app\'s cashier and the points', () => {
  it('is given every grant it asks for, whole', () => {
    for (const grant of CASHIER) {
      const given = hold(grant);
      expect(given.skipped, grant.table).toBeUndefined();
      expect(given.narrowed, grant.table).toBeUndefined();
      expect(given.actions, grant.table).toEqual(grant.actions);
    }
  });

  it('asks for a member by its app\'s own rows, whose postings Offers carries out: the requests typed here are forgotten by the ledger, so they are its own', () => {
    expect(hold({ table: 'points_actions', actions: ['read', 'create'], limit: { readable: ['kind', 'at'], creatable: ['kind', 'member_id'] } }).actions).toEqual(['read']);
    expect(hold({ table: 'points_adjustments', actions: ['read'] }).actions).toEqual(['read']);
  });

  it('never writes a balance, a month or a voucher', () => {
    for (const table of ['points_members', 'points_lots', 'points_entries']) expect(hold({ table, actions: ['read', 'create', 'update', 'delete'] }).actions, table).toEqual(['read']);
    expect(hold({ table: 'vouchers', actions: ['read', 'update'] }).actions).not.toContain('update');
  });
});
