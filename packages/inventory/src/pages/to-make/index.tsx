/**
 * The To make screen's module: what the manifest's page `inventory-to-make`
 * points at. It has no line in the menu: the overview, the batches and the
 * message to the manager lead here. `?item=` opens "Add to stock" at once.
 */
import type { ReactNode } from 'react';

import { useSearch } from '../shared/host.ts';
import { wordsFor } from '../shared/messages.ts';
import { MADE, REFUSAL, SHARED } from '../strings/index.ts';
import { ToMake } from './ToMake.tsx';

const t = wordsFor(SHARED, REFUSAL, MADE);
const one = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? String(value) : '');

export default function ToMakePage(): ReactNode {
  const search = useSearch({ strict: false });
  return <ToMake t={t} startItem={one(search['item'])} startOpen={one(search['add']) === '1' || one(search['item']) !== ''} />;
}
