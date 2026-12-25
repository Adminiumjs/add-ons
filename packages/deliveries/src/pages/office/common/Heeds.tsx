/** What speaks against a round as it stands, one line for each. */
import type { ReactNode } from 'react';

import type { Shut } from '../../../shared/days.ts';
import type { AddOnTranslate } from '../../shared/host.ts';
import { listed } from '../../shared/marks.ts';
import type { Heed } from './heed.ts';
import { Note } from './parts.tsx';
import { firstName, type Say } from './say.ts';

export function Heeds({ t, say, day, heeds }: { t: AddOnTranslate; say: Say; day: string; heeds: readonly Heed[] }): ReactNode {
  if (heeds.length === 0) return null;
  return (
    <Note tone="warn" icon="calendar-x">
      <span data-part="heeds" style={{ display: 'grid', gap: 2 }}>
        {heeds.map((one) => (
          <span key={one.what}>{heedWords(t, say, day, one)}</span>
        ))}
      </span>
    </Note>
  );
}

export function heedWords(t: AddOnTranslate, say: Say, day: string, heed: Heed): string {
  switch (heed.what) {
    case 'closed':
    case 'weekday':
      return shutWords(t, say, day, heed.what === 'closed' ? { why: 'closed', name: heed.name } : { why: 'weekday' });
    case 'away':
      return heed.until === null ? t('shared.office.heed.away', '{name} is ill or away on this day.', { name: firstName(heed.driver) }) : t('shared.office.heed.awayUntil', '{name} is ill or away until {day}.', { name: firstName(heed.driver), day: say.day(heed.until) });
    case 'offDay':
      return t('shared.office.heed.offDay', '{name} does not usually drive on a {weekday}.', { name: firstName(heed.driver), weekday: say.weekday(day) });
    case 'notNow':
      return t('shared.office.heed.notNow', '{name} does not drive at the moment.', { name: firstName(heed.driver) });
    case 'areaDay':
      return t('shared.office.heed.areaDay', '{count, plural, one {# stop is in an area you do not usually drive to on this day: {areas}.} other {# stops are in areas you do not usually drive to on this day: {areas}.}}', { count: heed.count, areas: listed(t, heed.areas) });
    case 'noArea':
      return t('shared.office.heed.noArea', '{count, plural, one {# stop is outside your areas.} other {# stops are outside your areas.}}', { count: heed.count });
  }
}
/** Why nothing goes out on a day. */
export function shutWords(t: AddOnTranslate, say: Say, day: string, shut: Exclude<Shut, { why: 'area' }>): string {
  if (shut.why === 'weekday') return t('shared.office.heed.weekday', 'You do not usually deliver on a {weekday}.', { weekday: say.weekday(day) });
  return shut.name === '' ? t('shared.office.heed.closed', 'You are closed on this day.') : t('shared.office.heed.closedFor', 'You are closed on this day: {name}.', { name: shut.name });
}
