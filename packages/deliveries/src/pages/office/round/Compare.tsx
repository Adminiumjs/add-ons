/** The order as it is beside the one suggested. Nothing changes until it is taken. */
import { useMemo, type ReactNode } from 'react';

import { DOOR_MINUTES, type Place, type Way } from '../../../order/way.ts';
import type { AddOnTranslate } from '../../shared/host.ts';
import { Btn, Icon } from '../common/parts.tsx';
import type { Say } from '../common/say.ts';
import { Sketch } from '../common/Sketch.tsx';
import { outside, walked, type Line } from '../common/way.ts';

/** The numbers that jumped: all but the longest row that still rises. */
export function jumped(order: readonly number[]): ReadonlySet<number> {
  const best = order.map(() => 1);
  const from = order.map(() => -1);
  order.forEach((value, at) => {
    for (let before = 0; before < at; before += 1) {
      if (order[before]! < value && best[before]! + 1 > best[at]!) {
        best[at] = best[before]! + 1;
        from[at] = before;
      }
    }
  });
  const stays = new Set<number>();
  for (let at = best.indexOf(Math.max(...best)); at >= 0; at = from[at]!) stays.add(order[at]!);
  return new Set(order.filter((one) => !stays.has(one)));
}
export function duration(t: AddOnTranslate, say: Say, minutes: number): string {
  const all = Math.round(minutes / 5) * 5 || Math.round(minutes);
  const [hours, rest] = [Math.floor(all / 60), all % 60];
  if (hours === 0) return t('round.minutes', '{minutes} min', { minutes: say.number(rest) });
  if (rest === 0) return t('round.hours', '{hours} h', { hours: say.number(hours) });
  return t('round.hoursMinutes', '{hours} h {minutes} min', { hours: say.number(hours), minutes: say.number(rest) });
}

export function Compare({ t, say, line, ids, depot, busy, onTake, onLeave }: { t: AddOnTranslate; say: Say; line: Line; ids: readonly string[]; depot: Place | null; busy: boolean; onTake: () => void; onLeave: () => void }): ReactNode {
  const now = line.open.map((one) => one.id);
  const places = now.map((id) => line.numbers.get(id)!);
  const jumps = useMemo(() => jumped(ids.map((id) => now.indexOf(id))), [ids, now]);
  // Where nobody was promised a time, nothing is inside one either.
  const windowed = line.open.some((stop) => stop.to !== null);
  const one = (title: string, order: readonly string[], way: Way, strong: boolean): ReactNode => {
    const late = outside(way);
    return (
      <section className={`dvo-card${strong ? ' strong' : ''}`} style={{ overflow: 'hidden' }} aria-label={title}>
        <Sketch
          t={t}
          depot={depot}
          width={320}
          height={232}
          spots={order.flatMap((id, at) => {
            const place = line.open.find((stop) => stop.id === id)!.place;
            return place === null ? [] : [{ id, place, number: say.number(places[at]!) }];
          })}
        />
        <div className="dvo-col" style={{ padding: '14px 16px 16px', gap: 8 }}>
          <h3 style={{ fontSize: 13, fontWeight: 700 }}>{title}</h3>
          <p style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.02em', lineHeight: 1.2 }}>{t('shared.office.km', 'about {km} km', { km: say.number(Math.round(way.km)) })}</p>
          <p>{t('round.driving', '{time} of driving', { time: duration(t, say, way.minutes) })}</p>
          <p style={windowed ? { gap: 7, fontWeight: 600 } : { display: 'none' }} className={`dvo-row ${late > 0 ? 'dvo-in-warn' : 'dvo-in-pos'}`}>
            <Icon name={late > 0 ? 'clock-alert' : 'circle-check'} />
            <span>{late > 0 ? t('shared.office.outside', '{count, plural, one {# stop is outside its window} other {# stops are outside their window}}', { count: late }) : t('round.inside', 'Every stop is inside its window')}</span>
          </p>
          <p className="dvo-seq dvo-n">
            {order.map((id) => (
              <span key={id} className={strong && jumps.has(now.indexOf(id)) ? 'moved' : ''}>
                {say.number(line.numbers.get(id)!)}
              </span>
            ))}
          </p>
        </div>
      </section>
    );
  };
  return (
    <div className="dvo-col" style={{ gap: 14 }} data-part="compare">
      <div className="dvo-pair">
        {one(t('round.now', 'Now'), now, line.way, false)}
        {one(t('round.suggested', 'Suggested'), ids, walked(line, ids), true)}
      </div>
      <div className="dvo-row dvo-wrap">
        <Btn look="p" icon="check" disabled={busy} autoFocus onClick={onTake}>
          {t('round.take', 'Take it')}
        </Btn>
        <Btn onClick={onLeave}>{t('shared.office.cancel', 'Leave it')}</Btn>
        <span className="dvo-mut dvo-grow" style={{ minWidth: 220 }}>
          {t('round.estimate', 'An estimate from straight lines, with {minutes} minutes at each door.', { minutes: say.number(DOOR_MINUTES) })}
        </span>
      </div>
    </div>
  );
}
