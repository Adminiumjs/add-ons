/**
 * The page "Find a number": what the manifest's `inventory-numbers` points at.
 * `/<piece>` and `?number=` open on a piece at once.
 */
import type { ReactNode } from 'react';

import { useParams, useSearch } from '../shared/host.ts';
import { wordsFor } from '../shared/messages.ts';
import { FLOOR, NUMBERS, PAPER, REFUSAL, SHARED } from '../strings/index.ts';
import { Numbers } from './Numbers.tsx';

const t = wordsFor(SHARED, REFUSAL, FLOOR, PAPER, NUMBERS);

export default function NumbersPage(): ReactNode {
  const { _splat } = useParams({ strict: false });
  const id = (_splat ?? '').split('/').filter(Boolean)[1];
  const number = useSearch({ strict: false })['number'];
  return <Numbers key={id ?? ''} t={t} startId={id ?? ''} startNumber={typeof number === 'string' || typeof number === 'number' ? String(number) : ''} />;
}
