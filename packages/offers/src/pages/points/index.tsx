/** The Points screen's module: what the manifest's page `offers-points` points at. */
import type { ReactNode } from 'react';

import { wordsFor } from '../shared/messages.ts';
import { POINTS, REFUSAL, SHARED } from '../strings/index.ts';
import { Points } from './Points.tsx';

const t = wordsFor(SHARED, REFUSAL, POINTS);

export default function PointsPage(): ReactNode {
  return <Points t={t} />;
}
