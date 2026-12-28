/** WHICH BOOKS: each way there is, with what it takes. */
import type { ReactNode } from 'react';

import { Alert, Button, useNavigate } from '../kit.ts';
import { CHOICES } from '../service.ts';
import { Page, pathOf, usePath, useGo, type View } from '../parts/gate.tsx';
import { Icon } from '../parts/parts.tsx';
import { useTalk } from '../parts/talk.tsx';

export function Choose({ service, state, me }: View): ReactNode {
  const { t } = useTalk();
  const go = useGo(service);
  const navigate = useNavigate();
  const path = usePath(service);
  const here = new Set([...state.addOns, ...state.files.map((one) => one.key), service.key]);
  // Without an address on the internet no service can send the person back after signing in.
  const local = state.server.address === null;
  const offered = CHOICES.filter((one) => !one.held || here.has(one.key));
  const choices = offered.some((one) => one.key === service.key) ? offered : [{ key: service.key, name: service.name, kind: service.kind, who: 'practiceWho', what: 'practiceNeeds', time: 'about5' } as const, ...offered];
  return (
    <Page title={t('accounting')} sub={t('whereBooks')} back={path('start')}>
      {local && choices.some((one) => one.kind === 'service') ? <Alert tone="info" title={t('noAddress')} body={t('noAddressText')} /> : null}
      <div className="bc-three">
        {choices.map((one) => {
          const shut = local && one.kind === 'service' && one.key !== service.key;
          const away = !here.has(one.key);
          const points = [t(one.kind === 'service' ? 'sendsItself' : 'filesMonthly'), t(one.what), t(one.time)];
          return (
            <section key={one.key} className={`bc-card bc-pad ${shut ? 'bc-later' : ''}`} aria-label={one.name}>
              <div><h2 className="bc-mid">{one.kind === 'file' ? t('fileFor', { s: one.name }) : one.name}</h2><p style={{ fontWeight: 600 }}>{t(one.who)}</p></div>
              <ul style={{ display: 'grid', gap: 7, flex: 1, alignContent: 'start' }}>
                {points.map((point) => <li key={point} className="bc-row bc-top" style={{ gap: 9 }}><Icon name="check" size={15} className="bc-ink-neutral" style={{ marginTop: 2 }} /><span className="bc-grow">{point}</span></li>)}
              </ul>
              {shut ? <p className="bc-row bc-top" style={{ fontWeight: 600, gap: 8 }}><Icon name="globe" size={16} style={{ marginTop: 2 }} />{t('needsAddress')}</p> : null}
              {away ? <p className="bc-mut">{t('notInstalled')}</p> : null}
              <div>
                <Button
                  disabled={shut || (away && !me.connect)}
                  onClick={() => {
                    if (away) void navigate({ to: '/studio/add-ons' });
                    else if (one.key !== service.key) void navigate({ to: pathOf(one.key, 'start') });
                    else go('start', service.guide === undefined || service.kind === 'file' ? 'company' : 'guide');
                  }}
                >
                  {away ? t('getIt') : one.kind === 'file' ? t('chooseFile') : t('chooseThis', { s: one.name })}
                </Button>
              </div>
            </section>
          );
        })}
      </div>
      {choices.length > 1 ? <p className="bc-mut">{t('oneAtATime')}</p> : null}
    </Page>
  );
}
