/**
 * What an invoice's original asks for, fixed.
 *
 * Adminium owes an original to every invoice that was issued, made or not yet,
 * under the details the app named on that day. A required detail without a
 * default that no app names makes the document impossible, so Adminium gives up
 * what it owes: a new version of this add-on that asks for one more would end
 * the originals of invoices already issued, for good. A new detail is optional,
 * or has a default, or is only asked for by `check`, which holds back and keeps.
 */
import { describe, expect, it } from 'vitest';

import provider from './server.ts';

/** Every app that has originals names these since the first of them (1.0.67). Nothing may be added. */
const ASKED: Record<string, readonly string[]> = { invoice: ['customerName'], 'credit-note': [] };

describe('a kind that has originals', () => {
  it.each(provider.originals().map((one) => one.kind))('%s asks for no detail it did not ask for from the start', (kind) => {
    const asked = provider.describe(kind).slots.filter((slot) => slot.required && slot.default === undefined).map((slot) => slot.id);
    expect(asked.filter((id) => !(ASKED[kind] ?? []).includes(id))).toEqual([]);
  });
});
