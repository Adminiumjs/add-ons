/**
 * The page "Put away and move": what the manifest's `inventory-put-away`
 * points at. `?place=` is the store room; `?from=` a shelf something is taken
 * from, or a pallet to move; `?to=` a shelf something is put on.
 */
import type { ReactNode } from 'react';

import { useSearch } from '../shared/host.ts';
import { wordsFor } from '../shared/messages.ts';
import { FLOOR, REFUSAL, SHARED, SHELVES, STOW } from '../strings/index.ts';
import { PutAway } from './PutAway.tsx';

const t = wordsFor(SHARED, REFUSAL, FLOOR, SHELVES, STOW);
const one = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? String(value) : '');

export default function PutAwayPage(): ReactNode {
  const search = useSearch({ strict: false });
  return <PutAway t={t} startPlace={one(search['place'])} startFrom={one(search['from'])} startTo={one(search['to'])} startItem={one(search['item'])} />;
}
