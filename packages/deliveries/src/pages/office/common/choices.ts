import type { AddOnTranslate } from '../../shared/host.ts';
import { meets } from './acts.ts';
import type { Round, Shop } from './rows.ts';

/** The vans and drivers to choose from, the busy ones with a word on it. */
export function choices(t: AddOnTranslate, shop: Shop, round: Round, rounds: readonly Round[]): { vans: { value: string; label: string; disabled?: boolean }[]; drivers: { value: string; label: string; disabled?: boolean }[] } {
  const beside = rounds.filter((one) => one.id !== round.id && meets(one, round.startsAt, round.endsAt));
  const word = (name: string, why: string | null): string => (why === null ? name : t('shared.office.choice', '{name} ({why})', { name, why }));
  return {
    vans: [
      { value: '', label: t('shared.office.noVan', 'No van yet') },
      ...shop.vans
        .filter((one) => one.active || one.id === round.vanId)
        .map((one) => {
          const busy = beside.some((other) => other.vanId === one.id);
          return { value: one.id, label: word(one.name, one.barred ? t('shared.office.mustNot', 'must not drive') : busy ? t('shared.office.busy', 'on another round') : null), disabled: one.id !== round.vanId && (busy || one.barred) };
        }),
    ],
    drivers: [
      { value: '', label: t('shared.office.noDriver', 'No driver yet') },
      ...shop.drivers
        .filter((one) => one.active || one.userId === round.driverId)
        .map((one) => {
          const busy = beside.some((other) => other.driverId === one.userId);
          return { value: one.userId, label: word(one.name, !one.active ? t('shared.office.away', 'not driving now') : busy ? t('shared.office.busy', 'on another round') : null), disabled: one.userId !== round.driverId && busy };
        }),
    ],
  };
}

