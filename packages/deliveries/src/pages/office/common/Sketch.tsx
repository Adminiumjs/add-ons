/**
 * THE ROUND AS A DRAWING: the pins where they lie to each other, numbered,
 * and the way through them. No map picture is behind it, so opening a round
 * asks nobody anything and says to nobody where the customers live.
 */
import { useMemo, type ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import type { Place } from '../../../order/way.ts';

export interface Spot {
  id: string;
  number: string;
  place: Place;
  next?: boolean;
}
interface Point {
  x: number;
  y: number;
}

/** From degrees to the drawing, north up, and close neighbours moved apart until both can be read. */
export function laidOut(places: readonly Place[], width: number, height: number, radius: number): Point[] {
  if (places.length === 0) return [];
  const middle = places.reduce((sum, one) => sum + one.lat, 0) / places.length;
  const flat = places.map((one) => ({ x: one.lng * Math.cos((middle * Math.PI) / 180), y: -one.lat }));
  const [left, right] = [Math.min(...flat.map((one) => one.x)), Math.max(...flat.map((one) => one.x))];
  const [top, bottom] = [Math.min(...flat.map((one) => one.y)), Math.max(...flat.map((one) => one.y))];
  const edge = radius + 12;
  const scale = Math.min((width - 2 * edge) / Math.max(right - left, 1e-6), (height - 2 * edge) / Math.max(bottom - top, 1e-6), 40_000);
  const points = flat.map((one) => ({ x: width / 2 + (one.x - (left + right) / 2) * scale, y: height / 2 + (one.y - (top + bottom) / 2) * scale }));
  const apart = radius * 2 + 2;
  for (let turn = 0; turn < 60; turn += 1) {
    let moved = false;
    for (let a = 0; a < points.length; a += 1) {
      for (let b = a + 1; b < points.length; b += 1) {
        const [p, q] = [points[a]!, points[b]!];
        const [dx, dy] = [q.x - p.x, q.y - p.y];
        const far = Math.hypot(dx, dy);
        if (far >= apart) continue;
        // Two on one spot go apart by an angle of their own, the same each time it is drawn.
        const angle = far < 0.01 ? (a * 2.4 + b) % (2 * Math.PI) : Math.atan2(dy, dx);
        const push = (apart - far) / 2 + 0.05;
        p.x -= Math.cos(angle) * push;
        p.y -= Math.sin(angle) * push;
        q.x += Math.cos(angle) * push;
        q.y += Math.sin(angle) * push;
        moved = true;
      }
    }
    for (const one of points) {
      one.x = Math.min(width - edge, Math.max(edge, one.x));
      one.y = Math.min(height - edge, Math.max(edge, one.y));
    }
    if (!moved) break;
  }
  return points;
}

export function Sketch({ t, depot, spots, width, height }: { t: AddOnTranslate; depot: Place | null; spots: readonly Spot[]; width: number; height: number }): ReactNode {
  const radius = spots.length > 40 ? 9 : spots.length > 18 ? 10.5 : 12.5;
  const points = useMemo(() => laidOut([...(depot === null ? [] : [depot]), ...spots.map((one) => one.place)], width, height, radius), [depot, spots, width, height, radius]);
  const home = depot === null ? null : points[0]!;
  const doors = depot === null ? points : points.slice(1);
  const line = [...(home === null ? [] : [home]), ...doors].map((one) => `${one.x.toFixed(1)},${one.y.toFixed(1)}`).join(' ');
  return (
    <svg className="dvo-map" viewBox={`0 0 ${String(width)} ${String(height)}`} role="img" aria-label={t('shared.office.sketch', 'The stops as they lie to each other, in their order')}>
      <polyline points={line} fill="none" stroke="var(--accent)" strokeWidth="2" strokeDasharray="3 4" strokeLinecap="round" />
      {doors.map((at, index) => {
        const one = spots[index]!;
        return (
          <g key={one.id}>
            <circle cx={at.x} cy={at.y} r={radius} fill={one.next === true ? 'var(--accent)' : 'var(--surface)'} stroke="var(--accent)" strokeWidth="1.75" />
            <text x={at.x} y={at.y} dy="0.36em" textAnchor="middle" fontSize={radius < 10 ? 9.5 : 12} fontWeight="700" fontFamily="var(--font-mono)" fill={one.next === true ? 'var(--accent-fg)' : 'var(--fg)'}>
              {one.number}
            </text>
          </g>
        );
      })}
      {home === null ? null : (
        <g transform={`translate(${(home.x - 13).toFixed(1)} ${(home.y - 13).toFixed(1)})`}>
          <rect width="26" height="26" rx="7" fill="var(--fg)" />
          <path d="M6 20v-9l7-4 7 4v9M9.5 20v-6h7v6M9.5 17h7" fill="none" stroke="var(--surface)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}
