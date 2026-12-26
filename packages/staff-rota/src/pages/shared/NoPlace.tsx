/** Before there is any place no page has something to show: whoever sets the rota up is told where that begins. */
import type { ReactNode } from 'react';

import { Look } from '../week/look.tsx';
import { Banner } from '../week/parts.tsx';
import { GuideLink } from './guide.tsx';
import { useNavigate, type AddOnTranslate } from './host.ts';
import { SETTINGS, under } from './paths.ts';

export function NoPlace({ t }: { t: AddOnTranslate }): ReactNode {
  const navigate = useNavigate();
  return (
    <>
      <Look />
      <div className="srw">
        <Banner
          icon="calendar-days"
          title={t('start.noPlace.title', 'There is no rota yet.')}
          action={
            <button type="button" className="srw-btn main" onClick={() => void navigate({ to: under(SETTINGS, 'first-run') })}>
              {t('start.noPlace.do', 'Set up the rota')}
            </button>
          }
        >
          {t('start.noPlace.body', 'A place, the people, your numbers: it takes a few minutes, and you can stop and go on.')}
        </Banner>
        <GuideLink t={t} guide="office" />
      </div>
    </>
  );
}
