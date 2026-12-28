/**
 * WHAT A STRANGER CAN ASK.
 *
 * Two doors, both read-only, both onto one gift card: its own code, typed on
 * an app's balance page; and its own link, in the mail the card came with.
 * Either answers three columns and no other. Whether a card exists, who holds
 * it, and what happened to it are never said to anybody who does not already
 * hold the card.
 *
 * And two reads for a customer signed in on the app's key: the packs and the
 * cards held in the address they proved. Neither carries a code.
 */
import { describe, expect, it } from 'vitest';

import manifest from '../manifest.json' with { type: 'json' };

interface Entry {
  table: string;
  key?: string;
  methods: string[];
  select: string[];
  unlockBy?: { header: boolean; column: string; self: boolean; length: number; where: Record<string, unknown>[] };
  claim?: { by: string; column: string; expires: string };
  level?: string;
  heldBy?: { address: string };
  filters?: { column: string; op: string; value: unknown }[];
  writable?: string[];
  writableValues?: Record<string, string[]>;
  appColumn?: string;
  clientKey?: string;
  requires?: string[];
  perPerson?: { day: number };
  visibleWith?: { table: string; via: string };
}
const m = manifest as unknown as { publicKeys: Record<string, unknown>; publicAccess: Entry[] };
const cards = (manifest.requiredSchema.tables as unknown as { ref: string; columns: { ref: string; rules?: { code?: { prefix?: string; length?: number; hiddenFromStaff?: boolean } } }[] }[]).find((table) => table.ref === 'gift_cards')!;
const rule = (column: string) => cards.columns.find((one) => one.ref === column)!.rules!.code!;
const [byCode, byLink, myPacks, myCards] = m.publicAccess as [Entry, Entry, Entry, Entry];
const doors = [byCode, byLink];
const points = m.publicAccess.slice(4);
const entryOf = (table: string): Entry => points.find((entry) => entry.table === table)!;

describe('what Offers answers to the public', () => {
  it('is two doors on gift cards, two reads of what a person holds, and a member\'s own points, how points work, and nothing else: no code, card row or use is public', () => {
    expect(m.publicAccess.map((entry) => `${entry.table} ${entry.key ?? "the app's key"} ${entry.methods.join(',')}`)).toEqual(["gift_cards the app's key GET", 'gift_cards offers-link GET', "vouchers the app's key GET", "gift_cards the app's key GET", "points_actions the app's key POST", "points_members the app's key GET", "points_lots the app's key GET", "points_entries the app's key GET", "points_rewards the app's key GET", "points_levels the app's key GET", "settings the app's key GET"]);
    expect(m.publicKeys).toEqual({ 'offers-link': {} });
  });

  it('an active card answers status, balance and expiry and no other key', () => {
    for (const entry of doors) expect(entry.select, entry.key ?? 'code').toEqual(['status', 'balance', 'expires_on']);
    // Never who holds it, what was written to it, or either of its secrets.
    for (const entry of doors) for (const never of ['code', 'label', 'link_token', 'recipient_name', 'recipient_email', 'sender_name', 'owner_email', 'message', 'note', 'void_reason', 'kind']) expect(entry.select, never).not.toContain(never);
  });

  it("the code door opens one row to whoever sends that row's own twelve characters, and only an active card in its days", () => {
    expect(byCode.key).toBeUndefined();
    expect(byCode.unlockBy).toEqual({
      header: true,
      column: 'code',
      self: true,
      length: 12,
      where: [
        // A credit has no code and is nobody's to look up.
        { column: 'kind', eq: 'card' },
        // Inactive, cancelled and expired cards answer as an unknown code does.
        { column: 'status', eq: 'active' },
        // Good through its last day; a card with no last day is always in its days.
        { column: 'expires_on', notBefore: 'today', orEmpty: true },
      ],
    });
    // Twelve is the code's own made length, counted without the word it is said with: an older, shorter card is not found here.
    expect(rule('code')).toMatchObject({ prefix: 'GC-', length: 12 });
    expect(byCode.unlockBy!.length).toBe(rule('code').length);
    expect(byCode.claim).toBeUndefined();
  });

  it('the link door is a claim by the card\'s own long token, which staff never see, and closes with the card', () => {
    expect(byLink.claim).toEqual({ by: 'token', column: 'link_token', expires: 'expires_on' });
    expect(rule('link_token')).toMatchObject({ length: 16, hiddenFromStaff: true });
    expect(byLink.unlockBy).toBeUndefined();
  });

  it('a signed-in customer reads only what is held in the address they proved, and never a code', () => {
    expect(myPacks).toMatchObject({ table: 'vouchers', level: 'verified', heldBy: { address: 'holder_email' } });
    // A card dated for a birthday is not shown to its recipient before the day.
    expect(myCards).toMatchObject({ table: 'gift_cards', level: 'verified', heldBy: { address: 'recipient_email', from: 'send_on' } });
    expect(myPacks.select).toEqual(['id', 'worth', 'public_name', 'uses_total', 'uses_left', 'expires_on', 'code_last4', 'usable_from', 'only_at', 'sale_table', 'sale_row', 'min_spend', 'points_spent']);
    expect(myCards.select).toEqual(['id', 'label', 'balance', 'expires_on']);
    for (const entry of [myPacks, myCards]) {
      expect(entry.methods).toEqual(['GET']);
      expect(entry.key).toBeUndefined();
      for (const never of ['code', 'link_token', 'holder_email', 'holder_key', 'recipient_email', 'owner_email', 'sale_price', 'message', 'note']) expect(entry.select, never).not.toContain(never);
    }
    // Only what can still be used: a pack waiting for its sale, a cancelled card or store credit is not listed.
    expect(myPacks.filters).toEqual([{ column: 'status', op: 'eq', value: 'issued' }, { column: 'awaiting_sale', op: 'eq', value: false }]);
    expect(myCards.filters).toEqual([{ column: 'kind', op: 'eq', value: 'card' }, { column: 'status', op: 'eq', value: 'active' }]);
  });

  it('a member acts for themselves alone: the address is the one they proved, never one they send', () => {
    const acts = entryOf('points_actions');
    expect(acts).toMatchObject({ level: 'verified', heldBy: { address: 'email' }, appColumn: 'app', perPerson: { day: 20 } });
    // Neither whom it is for, nor what proves it, nor how it is written down.
    for (const never of ['email', 'mobile', 'proof', 'member_id', 'other_id', 'app', 'by', 'label']) expect(acts.writable, never).not.toContain(never);
    // Joining two members stays a manager's.
    expect(acts.writableValues).toEqual({ kind: ['join', 'swap', 'undo', 'leave'] });
    // One press is one save, however often it arrives.
    expect([acts.clientKey, acts.requires]).toEqual(['client_key', ['client_key']]);
    expect(acts.select).toEqual(['id', 'kind']);
  });

  it('a member reads their own balance, months and history, and anybody the rewards on offer', () => {
    expect(entryOf('points_members')).toMatchObject({ level: 'verified', heldBy: { address: 'email' } });
    for (const table of ['points_lots', 'points_entries']) expect(entryOf(table), table).toMatchObject({ level: 'verified', visibleWith: { table: 'points_members', via: 'member_id' } });
    for (const entry of points) for (const never of ['email', 'mobile', 'address_too', 'member_key', 'by', 'joined_by', 'reason', 'many_on', 'base', 'source_row', 'source_table']) expect(entry.select, `${entry.table}.${never}`).not.toContain(never);
    expect(entryOf('points_rewards').filters).toEqual([{ column: 'active', op: 'eq', value: true }]);
    for (const table of ['points_rewards', 'points_levels']) expect(entryOf(table).level, table).toBeUndefined();
  });

  it('how points work is the same for anybody, and nothing else of the settings is said', () => {
    const rules = entryOf('settings');
    expect(rules.level).toBeUndefined();
    expect(rules.select).toEqual(['id', 'from_name', 'points_state', 'points_by', 'points_each', 'points_from', 'points_months', 'points_warn_days', 'points_terms', 'points_terms_version']);
    // While there are no points, there is no row to read.
    expect(rules.filters).toEqual([{ column: 'points_state', op: 'in', value: ['on', 'ending'] }]);
    const kept = (manifest.requiredSchema.tables as unknown as { ref: string; columns: { ref: string }[] }[]).find((table) => table.ref === 'settings')!.columns.map((column) => column.ref);
    // A column added to the settings later stays inside until it is put on one of the two lists.
    expect(kept.filter((column) => !rules.select.includes(column))).toEqual(['combine_default', 'card_expiry_months', 'card_reminder_days', 'card_min', 'card_max', 'pack_expiry_months', 'pack_low_mail', 'pack_low_uses', 'pack_ends_mail', 'pack_ends_days', 'tax_later', 'cards_paused', 'points_months_before', 'points_months_since', 'points_since', 'points_rates', 'points_book', 'points_programme', 'address_lines', 'tax_name', 'tax_number', 'foot_from']);
  });

  it('neither door writes, lists or filters', () => {
    for (const entry of doors) {
      expect(entry.methods).toEqual(['GET']);
      for (const never of ['insert', 'update', 'filter', 'sort', 'list', 'defaults']) expect(Object.keys(entry), never).not.toContain(never);
    }
  });
});
