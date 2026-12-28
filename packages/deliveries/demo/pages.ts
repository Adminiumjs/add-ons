/** The shipped pages, loaded once there is a host for them, and each only when it is opened. */
import { lazy, type ComponentType } from 'react';

const page = (load: () => Promise<{ default: unknown }>): ComponentType => lazy(load as () => Promise<{ default: ComponentType }>);

export const PAGES: Readonly<Record<string, ComponentType>> = {
  'deliveries-day': page(() => import('../src/pages/office/day/index.tsx')),
  'deliveries-round': page(() => import('../src/pages/office/round/index.tsx')),
  'deliveries-stop': page(() => import('../src/pages/office/stop/index.tsx')),
  'deliveries-not-finished': page(() => import('../src/pages/office/not-finished/index.tsx')),
  'deliveries-vans': page(() => import('../src/pages/vans/vans/index.tsx')),
  'deliveries-my-round': page(() => import('../src/pages/driver/my-round/index.tsx')),
  'deliveries-where': page(() => import('../src/pages/office/where/index.tsx')),
  'deliveries-setup': page(() => import('../src/pages/setup/setup/index.tsx')),
  'deliveries-import': page(() => import('../src/pages/setup/import/index.tsx')),
};
