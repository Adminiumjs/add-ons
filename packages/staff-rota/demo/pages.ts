/** The shipped pages, loaded once there is a host for them. */
import { lazy, type ComponentType } from 'react';

export type Page = ComponentType;
const page = (load: () => Promise<{ default: unknown }>): Page => lazy(load as () => Promise<{ default: ComponentType }>) as unknown as Page;

export const PAGES: Readonly<Record<string, Page>> = {
  'staff-rota-me': page(() => import('../src/pages/me/index.tsx')),
  'staff-rota-week': page(() => import('../src/pages/week/index.tsx')),
  'staff-rota-requests': page(() => import('../src/pages/requests/index.tsx')),
  'staff-rota-clear-up': page(() => import('../src/pages/hours/clear-up/index.tsx')),
  'staff-rota-hours': page(() => import('../src/pages/hours/weeks/index.tsx')),
  'staff-rota-pay-file': page(() => import('../src/pages/hours/pay-file/index.tsx')),
  'staff-rota-people': page(() => import('../src/pages/setup/people/index.tsx')),
  'staff-rota-tablets': page(() => import('../src/pages/tablets/index.tsx')),
  'staff-rota-settings': page(() => import('../src/pages/setup/settings/index.tsx')),
  'staff-rota-old-hours': page(() => import('../src/pages/hours/old-hours/index.tsx')),
};
