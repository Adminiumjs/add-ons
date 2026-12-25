import type { AddOnTranslate } from '../../shared/host.ts';
import { clockTrouble, clockWords } from '../../shared/mail-clock.ts';
import type { Round, Shop } from './rows.ts';

/** Why this round cannot be let out; null when it can. `here`: the zone of the planner's clock. */
export function whyNot(t: AddOnTranslate, shop: Shop, round: Round, stops: number, here: string): string | null {
  const van = shop.vans.find((one) => one.id === round.vanId);
  if (stops === 0) return t('shared.office.release.noStop', 'Put a stop on it first.');
  if (van === undefined) return t('shared.office.release.noVan', 'Choose a van first.');
  if (van.barred) return t('shared.office.release.barred', 'This van must not drive.');
  if (!van.active) return t('shared.office.release.vanAway', 'This van is not in use.');
  if (round.driverId === null) return t('shared.office.release.noDriver', 'Choose a driver first.');
  const trouble = clockTrouble(shop.clock, shop.settings.clockSaid, here, round.startsAt);
  if (trouble !== null) return clockWords(t, shop.clock, trouble, here);
  return null;
}
