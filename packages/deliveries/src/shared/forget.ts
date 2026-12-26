/**
 * What of a delivery says who somebody is: emptied, or taken away, when a
 * person's details are to go. One list for both ways there: the office's own
 * button, and an app that removes the person an order was for (`holdsPeople`).
 */
export const HOLDS_PEOPLE = {
  // `given_mark` says nothing of anybody. It goes with the address it guards, which is then no longer the order's.
  stops: ['name', 'phone', 'email', 'line1', 'line2', 'postcode', 'town', 'place', 'note', 'pin_note', 'address_key', 'address_said', 'address_given', 'given_mark', 'import_key', 'left_note'],
  /** What was said of a thing, by the order or at the door. What the thing is stays. */
  stop_items: ['item_note'],
  handovers: ['to_name', 'left_where', 'note'],
  tries: ['note'],
  late_acts: ['words', 'to_name', 'left_where'],
  /** Taken away whole: a signature or a picture of a door has nothing left to empty. */
  proofs: 'delete',
  /** So are the mails: Adminium never lets the address of one that went be changed. */
  messages: 'delete',
} as const;
/** Those that keep a mark that something was removed. */
export const MARKED = ['stops', 'handovers', 'tries'] as const;

/** The number a stop gets that came without one: its own, and nobody's name. */
export const ownNumber = (id: unknown): string => `S-${String(id)}`;
/** Somebody typed the name, or a part of it, where the number stands. */
export const namesThem = (reference: unknown, name: unknown): boolean => {
  const parts = String(name ?? '').toLowerCase().split(/[^\p{L}]+/u).filter((part) => [...part].length > 2);
  const said = String(reference ?? '').toLowerCase().split(/[^\p{L}]+/u);
  return parts.some((part) => said.includes(part));
};
