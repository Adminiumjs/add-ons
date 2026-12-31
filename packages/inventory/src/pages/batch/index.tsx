/**
 * The Batches screens' module: what the manifest's page `inventory-batch`
 * points at. One address under the dashboard's router, two screens: the list,
 * and `/<batch>` one batch, which is why the page is declared with
 * `detail: true`.
 */
import type { ReactNode } from 'react';

import { useParams, useSearch } from '../shared/host.ts';
import { wordsFor } from '../shared/messages.ts';
import { BATCH, FLOOR, PAPER, REFUSAL, SHARED } from '../strings/index.ts';
import { Batch } from './Batch.tsx';
import { Batches, type Cut } from './Batches.tsx';

const t = wordsFor(SHARED, REFUSAL, BATCH, PAPER, FLOOR);
const CUTS: readonly string[] = ['here', 'soon', 'held'];

export default function BatchPage(): ReactNode {
  const { _splat } = useParams({ strict: false });
  const id = (_splat ?? '').split('/').filter(Boolean)[1];
  const search = useSearch({ strict: false });
  if (id !== undefined) return <Batch key={id} t={t} batchId={id} />;
  const show = String(search['show'] ?? '');
  return <Batches t={t} start={CUTS.includes(show) ? (show as Cut) : 'here'} />;
}
