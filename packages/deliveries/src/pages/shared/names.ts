/**
 * WHAT SOMETHING IS CALLED WHILE NOBODY GAVE IT A NAME, and what a phone said
 * with one press. Neither is ever kept as a sentence: it is said here, in the
 * language of whoever reads it.
 */
import type { LeftAt, NoProof } from '../../shared/doorstep.ts';
import type { AddOnTranslate } from './host.ts';
import { joined } from './marks.ts';

export interface Named {
  name: string;
  /** The how-manieth of its day; null on one that was made without. */
  number: number | null;
}
export const roundName = (t: AddOnTranslate, round: Named): string => (round.name !== '' ? round.name : round.number === null ? t('shared.round', 'Round') : t('shared.round.number', 'Round {number}', { number: String(round.number) }));
export const depotName = (t: AddOnTranslate, depot: { name: string }): string => (depot.name === '' ? t('shared.depot', 'Depot') : depot.name);

/** A place a driver chose with one press. */
export function placeName(t: AddOnTranslate, at: LeftAt): string {
  if (at === 'garage') return t('shared.door.garage', 'Garage door');
  return at === 'terrace' ? t('shared.door.terrace', 'Terrace') : t('shared.door.shed', 'Shed');
}
/** Where something was left: the place chosen, and what was typed beside it. */
export const leftPlace = (t: AddOnTranslate, left: { leftAt: LeftAt | null; leftWhere: string }): string => joined(t, left.leftAt === null ? '' : placeName(t, left.leftAt), left.leftWhere);

function proofWords(t: AddOnTranslate, why: NoProof): string {
  switch (why) {
    case 'cannot_sign':
      return t('shared.door.cannotSign', 'No signature: they could not sign');
    case 'no_camera':
      return t('shared.door.noCamera', 'No photo: the camera did not work');
    case 'dark':
      return t('shared.door.dark', 'No photo: it was too dark');
    case 'people':
      return t('shared.door.people', 'No photo: somebody stood in the picture');
  }
}
/** What else was pressed at the door, each in words. */
export const pressedToo = (t: AddOnTranslate, said: { noProof: NoProof | null; shortPaid: boolean }): string[] => [...(said.shortPaid ? [t('shared.door.shortPaid', 'Did not pay all of it')] : []), ...(said.noProof === null ? [] : [proofWords(t, said.noProof)])];
