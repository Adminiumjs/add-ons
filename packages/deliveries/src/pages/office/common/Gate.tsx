/** Who may open a screen of the office is known before anything of it is read. */
import { useEffect, useState, type ReactNode } from 'react';

import { PageFrame } from '../../shared/PageFrame.tsx';
import { useAccess, type AddOnTranslate } from '../../shared/host.ts';

interface GateProps {
  t: AddOnTranslate;
  title: string;
  testId: string;
  /** What this screen is for: changing stops, or only looking them up. */
  may: 'change' | 'read';
  children: () => ReactNode;
}
export function Gate(props: GateProps): ReactNode {
  const [here, setHere] = useState(false);
  useEffect(() => setHere(true), []);
  return here ? <Asked {...props} /> : <PageFrame t={props.t} title={props.title} testId={props.testId} loading />;
}
function Asked({ t, title, testId, may, children }: GateProps): ReactNode {
  const access = useAccess();
  if (access.ready === false) return <PageFrame t={t} title={title} testId={testId} loading />;
  if (may === 'change' ? !access.canUpdate('stops') || !access.canRead('stops', ['name']) : !access.canRead('stops')) return <PageFrame t={t} title={title} testId={testId} refused />;
  return children();
}
