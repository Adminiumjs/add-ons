/**
 * THE CLOCK CUSTOMERS READ. The office plans by the clock on its own wall,
 * mails and the customer's page are written by the zone Adminium holds for the
 * database. Where nobody has set that one it is the server's own, and "between
 * 10 and 12" reaches the customer as "between 9 and 11". So no round is let out
 * before the two are known to say the same.
 */
import { momentIn, timeAt } from '../../shared/clock.ts';
import type { AddOnTranslate } from './host.ts';

export interface MailClock {
  /** This Adminium says which zone it is; an older one says nothing. */
  told: boolean;
  zone: string | null;
  /** Only the server's own: nobody has set it or found it right. */
  guessed: boolean;
}
export const NO_CLOCK: MailClock = { told: false, zone: null, guessed: false };

/** Out of the add-on's kit, whether it lies in an envelope or not. */
export function clockIn(reply: unknown): MailClock {
  const kit = ((reply as { data?: unknown } | null)?.data ?? reply ?? {}) as { timeZone?: unknown; timeZoneGuessed?: unknown };
  if (kit.timeZone === undefined) return NO_CLOCK;
  return { told: true, zone: typeof kit.timeZone === 'string' ? kit.timeZone : null, guessed: kit.timeZoneGuessed === true };
}

/** Both walls show the same time at that moment, whatever the two zones are called. */
export function sameClock(one: string, other: string, at: number): boolean {
  try {
    const wall = (zone: string): string => `${new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(at)} ${timeAt(zone, at)}`;
    return wall(one) === wall(other);
  } catch {
    return false;
  }
}

/** `unset`: nobody has set the zone. `differs`: customers would read another time. `unasked`: this Adminium does not say, and nobody has looked. */
export type ClockTrouble = 'unset' | 'differs' | 'unasked';
export function clockTrouble(clock: MailClock, said: string, here: string, at: number): ClockTrouble | null {
  if (!clock.told) return said !== '' && sameClock(said, here, at) ? null : 'unasked';
  if (clock.zone === null || clock.guessed) return 'unset';
  return sameClock(clock.zone, here, at) ? null : 'differs';
}

/** "Berlin" out of "Europe/Berlin". */
export const placeOfZone = (zone: string): string => (zone.split('/').at(-1) ?? zone).replace(/_/g, ' ');

/** Ten in the morning here, as a clock there shows it. */
export const tenHere = (here: string, there: string, day: string): string => timeAt(there, momentIn(here, day, '10:00'));

export function clockWords(t: AddOnTranslate, clock: MailClock, trouble: ClockTrouble, here: string): string {
  switch (trouble) {
    case 'differs':
      return t('shared.clock.differs', 'Your customers would read other times than you: mails are written by the clock of {there}, this computer shows that of {here}. The owner changes it under “Data connections”, “Regional settings”.', { there: placeOfZone(clock.zone ?? ''), here: placeOfZone(here) });
    case 'unset':
      return t('shared.clock.unset', 'Nobody has set the time zone your customers read times in. The owner sets it under “Data connections”, “Regional settings”.');
    case 'unasked':
      return t('shared.clock.unasked', 'First see whether your customers read the right times: the first step of the set-up asks.');
  }
}
