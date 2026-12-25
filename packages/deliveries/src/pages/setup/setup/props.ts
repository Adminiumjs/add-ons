import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import type { Ports, Values } from '../../vans/common/ports.ts';
import type { Say } from '../../vans/common/say.ts';
import type { Setup } from '../common/acts.ts';

/** What every step is given. */
export interface StepProps {
  t: AddOnTranslate;
  say: Say;
  /** Today. */
  now: string;
  ports: Ports;
  data: Setup;
  busy: boolean;
  trouble: string | null;
  clear: () => void;
  run: (act: () => Promise<unknown>) => Promise<boolean>;
  /** Saves settings and says so. */
  save: (values: Values, words?: string) => Promise<boolean>;
  go: (to: string) => void;
  /** The set-up is not through yet. */
  first: boolean;
  sayIt: (words: string) => void;
}
export interface BodyProps extends StepProps {
  /** The buttons under a step; `commit` saves what is still only typed. */
  foot: (commit?: () => Promise<boolean>) => ReactNode;
}
