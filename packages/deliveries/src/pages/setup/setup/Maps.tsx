/** Map pictures and pins: what somebody outside would see of it, and what works without. */
import type { ReactNode } from 'react';

import { Cards, Icon, To } from '../../vans/common/parts.tsx';
import { setupPath } from '../../vans/common/where.ts';
import { setMaps } from '../common/acts.ts';
import type { BodyProps } from './props.ts';

export function Maps({ t, ports, data, busy, run, go, foot, sayIt }: BodyProps): ReactNode {
  return (
    <>
      <div className="dvv-part">
        <h3>{t('setup.maps', 'Map pictures')}</h3>
        <Cards
          label={t('setup.maps', 'Map pictures')}
          name="maps"
          value={data.mapsOn ? 'on' : 'off'}
          options={[
            { value: 'on', title: t('setup.maps.on', 'On'), more: t('setup.maps.on.what', 'They come from another company’s server') },
            { value: 'off', title: t('setup.maps.off', 'Off'), more: t('setup.maps.off.what', 'The lists work the same') },
          ]}
          disabled={busy || !data.maySettings}
          onPick={(value) => void run(() => setMaps(ports, value === 'on')).then((ok) => ok && sayIt(t('setup.saved', 'Saved')))}
        />
        <p>{t('setup.maps.why', 'With “On”, that company sees which part of the map somebody looks at, never a name.')}</p>
        <p>{data.maySettings ? t('setup.maps.all', 'This counts for the whole of Adminium, not only for deliveries.') : t('setup.maps.owner', 'Only the owner can change this. It counts for the whole of Adminium.')}</p>
      </div>
      <div className="dvv-part">
        <h3>{t('setup.search', 'Address search')}</h3>
        <ul className="dvv-list">
          <li>
            <Icon name="map-pin" size={18} />
            <span className="dvv-grow">
              <b>{t('setup.search.none', 'None yet. Pins are set by hand.')}</b>
              <br />
              <span className="dvv-mut">{t('setup.search.kept', 'A pin is kept, so each address is set once.')}</span>
            </span>
          </li>
        </ul>
        <p>
          {t('setup.search.why', 'Until an address has a pin, the middle of its town is used. Adminium knows the towns itself: no address leaves your server.')}{' '}
          <To to={setupPath('import')} go={go}>
            {t('setup.search.list', 'Bring a list of addresses with their pins')}
          </To>
        </p>
      </div>
      {foot()}
    </>
  );
}
