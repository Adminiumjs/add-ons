/** A batch's state as a word, with its sign: never told by colour alone. */
import type { ReactNode } from 'react';

import { Tag, lucideByName, type AddOnTranslate, type Tone } from '../shared/host.ts';

export const STATE_TONE: Readonly<Record<string, Tone>> = { clear: 'pos', waiting: 'warn', blocked: 'danger' };
export const STATE_ICON: Readonly<Record<string, string>> = { clear: 'check', waiting: 'hourglass', blocked: 'octagon-x' };

export function stateWords(t: AddOnTranslate, state: string): string {
  switch (state) {
    case 'blocked':
      return t('batch.state.blocked', 'Stopped');
    case 'waiting':
      return t('batch.state.waiting', 'Waiting for a check');
    default:
      return t('batch.state.clear', 'Good to use');
  }
}

export function StateTag({ t, state }: { t: AddOnTranslate; state: string }): ReactNode {
  const Icon = lucideByName(STATE_ICON[state] ?? 'check');
  return (
    <Tag tone={STATE_TONE[state] ?? 'neutral'}>
      <span className="inb-tag">
        <Icon />
        {stateWords(t, state)}
      </span>
    </Tag>
  );
}
