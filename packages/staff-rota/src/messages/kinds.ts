/** The languages a mail can be in. */
export const EVERY_TAG = ['en-US', 'de-DE', 'fr-FR', 'cs-CZ', 'da-DK', 'ar-EG', 'zh-CN', 'zh-TW'] as const;

/** What a message can say, and what a person calls it in the list of messages. The outbox table's own choices are these. */
export const KINDS = {
  week: 'The week is out',
  changed: 'Shifts changed',
  'changed-soon': 'A shift of today changed',
  open: 'A shift is open',
  swap: 'A swap needs them',
  decide: 'A request waits for the lead',
  yes: 'Their request was approved',
  no: 'Their request was refused',
  missing: 'Hours are missing',
  hours: 'Their hours were changed',
  'hours-no': 'A correction was refused',
} as const;
export type Kind = keyof typeof KINDS;
export const EVERY_KIND = Object.keys(KINDS) as readonly Kind[];

/**
 * What somebody may do without: an offer, or an answer that stands on their
 * screen as well. Everything else the shop has to be able to show it said: the
 * week, a change to it, and whatever was done to somebody's hours.
 */
export const CAN_BE_SWITCHED_OFF: readonly Kind[] = ['open', 'swap', 'decide', 'yes', 'no'];
