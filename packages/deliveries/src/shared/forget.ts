/** What of a delivery says who somebody is: emptied, or taken away, when a person's details are to go. */
export const HOLDS_PEOPLE = {
  stops: ['name', 'phone', 'email', 'line1', 'line2', 'postcode', 'place', 'note', 'pin_note', 'address_given', 'import_key', 'left_note'],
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
