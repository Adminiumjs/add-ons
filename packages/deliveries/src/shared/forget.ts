/** What of a delivery says who somebody is: emptied, or taken away, when a person's details are to go. */
export const HOLDS_PEOPLE = {
  stops: ['name', 'phone', 'email', 'line1', 'line2', 'postcode', 'place', 'note', 'pin_note'],
  handovers: ['to_name', 'left_where', 'note'],
  tries: ['note'],
  messages: ['to_email', 'to_phone'],
  late_acts: ['words'],
  /** Taken away whole: a signature or a picture of a door has nothing left to empty. */
  proofs: 'delete',
} as const;
