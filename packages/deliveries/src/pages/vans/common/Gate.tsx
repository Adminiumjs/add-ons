/** Who may open these pages is known before anything is read. */
import { useEffect, useState, type ReactNode } from 'react';

import { PageFrame } from '../../shared/PageFrame.tsx';
import { useAccess, type AddOnTranslate } from '../../shared/host.ts';

interface GateProps {
  t: AddOnTranslate;
  title: string;
  testId: string;
  children: () => ReactNode;
}
export function Gate(props: GateProps): ReactNode {
  const [here, setHere] = useState(false);
  useEffect(() => setHere(true), []);
  return here ? <Asked {...props} /> : <PageFrame t={props.t} title={props.title} testId={props.testId} loading />;
}
function Asked({ t, title, testId, children }: GateProps): ReactNode {
  const access = useAccess();
  if (access.ready === false) return <PageFrame t={t} title={title} testId={testId} loading />;
  if (!access.canUpdate('vehicles') || !access.canRead('vehicles', ['name', 'inspection_due'])) return <PageFrame t={t} title={title} testId={testId} refused />;
  return children();
}
