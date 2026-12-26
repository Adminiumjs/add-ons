/** What every screen about people stands in. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import { PageFrame } from '../../shared/PageFrame.tsx';
import { HoursLook } from '../../hours/look.tsx';
import { Look } from '../../week/look.tsx';
import { Face, useWidth } from '../../week/parts.tsx';
import type { Crew, Person } from '../crew.ts';
import { SetupLook } from '../look.tsx';
import type { CrewRead } from '../use-crew.ts';

export interface FrameProps {
  t: AddOnTranslate;
  read: CrewRead;
  title: string;
  backTo?: string;
  said?: string;
  testId: string;
  children: (crew: Crew, width: number) => ReactNode;
}
export function SetupFrame({ t, read, title, backTo, said, testId, children }: FrameProps): ReactNode {
  const [measure, width] = useWidth();
  return (
    <PageFrame t={t} title={title} {...(backTo === undefined ? {} : { backTo })} width="wide" status={said ?? ''} loading={read.loading} refused={!read.loading && !read.allowed} error={read.error} onRetry={read.retry} testId={testId}>
      {read.crew === null ? null : (
        <div className={`srh srs${width < 620 ? ' small' : width < 1000 ? ' mid' : width < 1090 ? ' tight' : ''}`} ref={measure}>
          <Look />
          <HoursLook />
          <SetupLook />
          {children(read.crew, width)}
        </div>
      )}
    </PageFrame>
  );
}

export const FaceOf = ({ crew, person }: { crew: Pick<Crew, 'people'>; person: Person }): ReactNode => <Face name={person.short} index={Math.max(0, crew.people.findIndex((one) => one.id === person.id))} />;
