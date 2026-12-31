/**
 * The Shelves screens' module: what the manifest's page `inventory-shelves`
 * points at. The list of a place's shelves and pallets, and under
 * `/<shelf>` one of them with all that lies on it, which is why the page is
 * declared with `detail: true`.
 */
import type { ReactNode } from 'react';

import { useParams, useSearch } from '../shared/host.ts';
import { wordsFor } from '../shared/messages.ts';
import { FLOOR, REFUSAL, SHARED, SHELVES } from '../strings/index.ts';
import { OneSpot } from './OneSpot.tsx';
import { Shelves } from './Shelves.tsx';

const t = wordsFor(SHARED, REFUSAL, FLOOR, SHELVES);

export default function ShelvesPage(): ReactNode {
  const { _splat } = useParams({ strict: false });
  const id = (_splat ?? '').split('/').filter(Boolean)[1];
  const place = useSearch({ strict: false })['place'];
  if (id !== undefined) return <OneSpot key={id} t={t} spotId={id} />;
  return <Shelves t={t} startPlace={typeof place === 'string' || typeof place === 'number' ? String(place) : ''} />;
}
