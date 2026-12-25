/** Where an address is, set by hand: a map link or two numbers pasted, or the pin drawn to the door where maps are on. */
import dataKit from '@adminium/add-on-contracts/runtime/data';
import { useState, type ComponentType, type FormEvent, type ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import { addressed } from '../../shared/marks.ts';
import { Btn, Over, Text } from './parts.tsx';
import { depotOf, type Round, type Shop, type Stop } from './rows.ts';
import { nameOf } from './say.ts';

type Point = { lat: number; lng: number };
const MapView = (dataKit as unknown as { MapView?: ComponentType<{ pins: readonly { id: string; lat: number; lng: number; label: string }[]; onMovePin: (id: string, at: Point) => void }> }).MapView;

export function PinBox({ t, shop, round, stop, busy, more, onSave, onClose }: { t: AddOnTranslate; shop: Shop; round: Round | null; stop: Stop; busy: boolean; more?: string; onSave: (where: Point | string) => void; onClose: () => void }): ReactNode {
  const first = stop.place ?? (round === null ? null : depotOf(shop, round)?.place) ?? shop.depots.find((one) => one.active && one.place !== null)?.place ?? null;
  const [typed, setTyped] = useState('');
  const [drawn, setDrawn] = useState<Point | null>(null);
  const [map, showMap] = useState(false);
  const where = typed.trim() !== '' ? typed.trim() : drawn;
  const save = (event: FormEvent): void => {
    event.preventDefault();
    if (where !== null) onSave(where);
  };
  return (
    <Over title={t('shared.office.pin.title', 'Pin for {name}', { name: nameOf(t, stop) })} closeLabel={t('shared.office.close', 'Close')} onClose={onClose}>
      <form onSubmit={save}>
        <div className="body">
          <p>
            <b className="dvo-any"><bdi>{addressed(stop.line1, [stop.postcode, stop.town].filter((one) => one !== '').join(' '))}</bdi></b>
            {more === undefined ? null : <span className="dvo-mut"> {more}</span>}
          </p>
          {stop.pinWrong ? (
            <p className="dvo-in-warn">
              {t('shared.office.pin.wrong', 'The driver says this pin is wrong.')} <bdi>{stop.pinNote}</bdi>
            </p>
          ) : null}
          <Text label={t('shared.office.pin.text', 'A link from a map, or two numbers')} value={typed} onText={setTyped} placeholder="51.6612, 9.6354" dir="ltr" autoFocus />
          {MapView === undefined || first === null ? null : !map ? (
            <div>
              {/* Nobody outside is asked for anything until somebody wants a map. */}
              <Btn icon="map" onClick={() => showMap(true)}>
                {t('shared.office.pin.map', 'Show a map')}
              </Btn>
              <p className="dvo-mut dvo-small" style={{ marginTop: 6 }}>
                {t('shared.office.pin.mapWhose', 'Its pictures come from a map provider, who sees which area you look at, not the address.')}
              </p>
            </div>
          ) : (
            <div className="dvo-field">
              <span>{t('shared.office.pin.draw', 'Or draw the pin to the door')}</span>
              <div>
                <MapView pins={[{ id: stop.id, lat: (drawn ?? first).lat, lng: (drawn ?? first).lng, label: nameOf(t, stop) }]} onMovePin={(_id, at) => setDrawn(at)} />
              </div>
            </div>
          )}
          <p className="dvo-mut">{t('shared.office.pin.once', 'It is kept for this address, so it is set once.')}</p>
        </div>
        <footer>
          <Btn onClick={onClose}>{t('shared.office.cancel', 'Go back')}</Btn>
          <Btn look="p" type="submit" icon="map-pin" disabled={busy || where === null}>
            {t('shared.office.pin.save', 'Keep this pin')}
          </Btn>
        </footer>
      </form>
    </Over>
  );
}
