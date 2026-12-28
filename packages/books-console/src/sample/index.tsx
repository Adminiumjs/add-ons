/** Shows screens over the sample's books instead of a server's. */
import { useMemo, type ReactNode } from 'react';

import { DoorsContext } from '../doors.ts';
import { sampleBooks, type SampleOptions } from './books.ts';

export { sampleBooks, type Refuse, type Sample, type SampleOptions } from './books.ts';

export function WithSample({ children, ...options }: SampleOptions & { children: ReactNode }): ReactNode {
  const { kind, at, today, newer } = options;
  const doors = useMemo(() => sampleBooks(options), [kind, at, today, newer]);
  return <DoorsContext.Provider value={doors}>{children}</DoorsContext.Provider>;
}
