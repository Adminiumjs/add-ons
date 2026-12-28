/** After the last step: what can be done now, and what a first round would still stumble over. */
import type { ReactNode } from 'react';

import { Btn, Icon } from '../../vans/common/parts.tsx';
import { dayPath, importPath } from '../../vans/common/where.ts';
import type { Lack } from '../common/acts.ts';
import type { StepProps } from './props.ts';
import { lackWords } from './Setup.tsx';

export function Ready({ t, data, go, missing, onOpen }: StepProps & { missing: readonly Lack[]; onOpen: (what: Lack) => void }): ReactNode {
  const stops = missing.some((one) => one === 'van' || one === 'driver' || one === 'vanBarred' || one === 'clock');
  return (
    <section className="dvv-card dvv-step" aria-label={t('setup.ready.label', 'Finished')}>
      <header className="dvv-row" style={{ alignItems: 'flex-start' }}>
        <span className={stops ? 'dvv-in-warn' : 'dvv-in-pos'} style={{ marginTop: 3 }}>
          <Icon name={stops ? 'circle-alert' : 'circle-check'} size={22} />
        </span>
        <div>
          <h2>{stops ? t('setup.ready.not', 'Almost ready') : t('setup.ready', 'Ready for the first round')}</h2>
          <p className="dvv-mut">{stops ? t('setup.ready.not.body', 'You can put rounds together already. This is still missing before one can be let out.') : t('setup.ready.body', 'Put stops on a round, choose the van and the driver, and let it out. All of this can be changed here later.')}</p>
        </div>
      </header>
      {missing.length === 0 ? null : (
        <ul className="dvv-list">
          {missing.map((what) => {
            const words = lackWords(t, what);
            return (
              <li key={what} className="dvv-wrap">
                <span className="dvv-in-warn">
                  <Icon name="circle-alert" size={17} />
                </span>
                <span className="dvv-grow" style={{ minWidth: 200 }}>
                  <b>{words.title}</b> <span className="dvv-mut">{words.body}</span>
                </span>
                <Btn onClick={() => onOpen(what)}>{t('setup.missing.do', 'Do it now')}</Btn>
              </li>
            );
          })}
        </ul>
      )}
      <div className="dvv-foot">
        <Btn look="p" icon="calendar-days" onClick={() => go(dayPath())}>
          {t('setup.ready.go', 'To the deliveries of the day')}
        </Btn>
        <Btn icon="upload" onClick={() => go(importPath())}>
          {data.fed ? t('setup.ready.addresses', 'Bring addresses from a list') : t('setup.bringList', 'Bring a list')}
        </Btn>
      </div>
    </section>
  );
}
