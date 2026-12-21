/** The small pieces both the gallery and the detail sheet draw. */
import type { CSSProperties, ReactNode } from 'react';

import { lucideByName } from './host.ts';
import type { Kind } from './model.ts';
import type { PageWords } from './words.ts';

const big: CSSProperties = { display: 'inline-block', transform: 'scale(1.6)' };

const ICON: Readonly<Record<Kind, string>> = { picture: 'image', video: 'video', document: 'file-text' };

export function kindWord(w: PageWords, kind: Kind | null): string {
  return kind === 'video' ? w.video : kind === 'document' ? w.document : kind === 'picture' ? w.picture : '';
}

/** One of the dashboard's icons, by its name. */
export function Glyph({ name, large = false }: { name: string; large?: boolean }): ReactNode {
  const Icon = lucideByName(name);
  return (
    <span aria-hidden="true" style={large ? big : undefined}>
      <Icon />
    </span>
  );
}

/** A kind's icon. */
export function KindIcon({ kind, large = false }: { kind: Kind | null; large?: boolean }): ReactNode {
  return <Glyph name={kind === null ? 'file' : ICON[kind]} large={large} />;
}

