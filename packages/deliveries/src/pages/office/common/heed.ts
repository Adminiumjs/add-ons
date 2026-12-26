/**
 * WHAT SPEAKS AGAINST A ROUND AS IT STANDS: the shop is closed that day, its
 * driver is away, a street lies where nobody drives that day. It is said when
 * the round is made and once more before it is let out, and it never refuses:
 * whoever plans knows of the holiday that is worked. Only a van that must not
 * drive stays in the yard, and that is Adminium's own no.
 */
import { areaOf, offOn, shutOn } from '../../../shared/days.ts';
import type { Round, Shop, Stop } from './rows.ts';

export type Heed =
  | { what: 'closed'; name: string }
  | { what: 'weekday' }
  | { what: 'away'; driver: string; until: string | null }
  | { what: 'notNow' | 'offDay'; driver: string }
  | { what: 'areaDay'; count: number; areas: readonly string[] }
  | { what: 'noArea'; count: number };

export function heedsOf(shop: Shop, round: Pick<Round, 'day' | 'driverId'>, stops: readonly Pick<Stop, 'postcode'>[]): Heed[] {
  const out: Heed[] = [];
  const shut = shutOn(shop.law, round.day);
  if (shut?.why === 'closed') out.push({ what: 'closed', name: shut.name });
  if (shut?.why === 'weekday') out.push({ what: 'weekday' });
  const driver = shop.drivers.find((one) => one.userId === round.driverId);
  const off = driver === undefined ? null : offOn(driver, round.day);
  if (off === 'away') out.push({ what: 'away', driver: driver!.name, until: driver!.awayTo });
  else if (off !== null) out.push({ what: off === 'weekday' ? 'offDay' : 'notNow', driver: driver!.name });
  // A stop without a postcode is not known to lie anywhere, so nothing is said of it.
  const areas = stops.filter((one) => one.postcode !== '').map((one) => areaOf(shop.law, one.postcode));
  const nowhere = areas.filter((one) => one === null).length;
  // On a closed day every area is shut: that is said once, above.
  const other = shut !== null ? [] : areas.flatMap((area) => (area !== null && area !== undefined && shutOn(shop.law, round.day, area) !== null ? [area.name] : []));
  if (other.length > 0) out.push({ what: 'areaDay', count: other.length, areas: [...new Set(other)] });
  if (nowhere > 0) out.push({ what: 'noArea', count: nowhere });
  return out;
}
