/**
 * The Members screen's module: what the manifest's page `offers-members`
 * points at. The list at the page's own address, and one member at
 * `/<their key>`.
 */
import type { ReactNode } from 'react';

import { useParams } from '../shared/host.ts';
import { wordsFor } from '../shared/messages.ts';
import { MEMBERS, REFUSAL, SHARED } from '../strings/index.ts';
import { List } from './List.tsx';
import { One } from './One.tsx';

const t = wordsFor(SHARED, REFUSAL, MEMBERS);

export default function MembersPage(): ReactNode {
  const { _splat } = useParams({ strict: false });
  const id = (_splat ?? '').split('/').filter(Boolean)[1];
  return id === undefined ? <List t={t} /> : <One key={id} t={t} id={decodeURIComponent(id)} />;
}
