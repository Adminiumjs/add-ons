/** Who delivers, where the vans start, and how long a customer waits at most. */
import { addressed } from '../../shared/marks.ts';
import { depotName } from '../../shared/names.ts';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { Btn, Cards, Check, Icon, Note, Over, Pick, Refused, Text, To } from '../../vans/common/parts.tsx';
import { zoneHere } from '../../../import/time.ts';
import type { Depot } from '../../vans/common/rows.ts';
import { clockTrouble, clockWords, placeOfZone, tenHere } from '../../shared/mail-clock.ts';
import { importPath } from '../../vans/common/where.ts';
import { promised, saveDepot, saveSettings, typedDepot, useDepot as putDepot, type TypedDepot } from '../common/acts.ts';
import type { BodyProps, StepProps } from './props.ts';

/** Every country there is today, by its two letters. */
const COUNTRIES: readonly string[] = (() => {
  const letters = Array.from({ length: 26 }, (_, at) => String.fromCharCode(65 + at));
  const not = new Set(['EU', 'EZ', 'UN', 'XA', 'XB', 'ZZ', 'QO']);
  const names = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' });
  // A country that is no more says the one it became.
  return letters.flatMap((a) => letters.map((b) => a + b)).filter((code) => !not.has(code) && names.of(code) !== undefined && new Intl.Locale(`und-${code}`).region === code);
})();

/** The country somebody most likely sits in: the clock on the wall says more than the language they read. */
export function countryHere(): string {
  try {
    const own = new Intl.Locale(navigator.language);
    const spoken = own.region ?? own.maximize().region ?? 'DE';
    const zone = zoneHere();
    const within = COUNTRIES.filter((code) => {
      const at = new Intl.Locale(`und-${code}`) as unknown as { getTimeZones?: () => string[]; timeZones?: string[] };
      return (at.getTimeZones?.() ?? at.timeZones ?? []).includes(zone);
    });
    return within.length === 0 || within.includes(spoken) ? spoken : within[0]!;
  } catch {
    return 'DE';
  }
}
/** Every country by its name in the reader's language. */
export function useCountries(locale: string): readonly { value: string; label: string }[] {
  return useMemo(() => {
    const names = new Intl.DisplayNames(locale, { type: 'region', fallback: 'none' });
    return COUNTRIES.map((code) => ({ value: code, label: names.of(code) ?? code })).sort((a, b) => a.label.localeCompare(b.label, locale));
  }, [locale]);
}

const LENGTHS = [60, 120, 240];
export function lengthWords(t: StepProps['t'], minutes: number): string {
  return minutes % 60 === 0 ? t('setup.hours', '{n, plural, one {# hour} other {# hours}}', { n: minutes / 60 }) : t('setup.minutes', '{n, plural, one {# minute} other {# minutes}}', { n: minutes });
}

export function Business(props: BodyProps): ReactNode {
  const { t, say, ports, data, run, save, go, first, foot, sayIt } = props;
  const { settings, fed } = data;
  const depots = data.depots.filter((one) => one.active);
  const [main] = depots;
  const [own, setOwn] = useState({ business: settings.business, phone: settings.phone });
  const [depot, setDepot] = useState<TypedDepot>(main === undefined ? { name: '', line1: '', town: '', country: countryHere(), pin: '' } : { ...typedDepot(main), country: main.country === '' ? countryHere() : main.country });
  const [open, setOpen] = useState<string | null>(null);
  const [told, setTold] = useState(0);
  const countries = useCountries(say.locale);
  useEffect(() => {
    let here = true;
    promised(ports, Date.now()).then((count) => here && setTold(count), () => undefined);
    return () => {
      here = false;
    };
  }, [ports, settings.windowMinutes]);

  /** Saves what was typed and is not saved yet; one save after the other, so that leaving a field and pressing Next is not two depots. */
  const line = useRef<Promise<boolean>>(Promise.resolve(true));
  const latest = useRef({ own, depot, settings, main });
  latest.current = { own, depot, settings, main };
  /** What the last save made, until the page has read it. */
  const made = useRef<{ main?: Depot; settings?: typeof settings }>({});
  useEffect(() => {
    made.current = {};
  }, [data]);
  const commit = (): Promise<boolean> => {
    line.current = line.current.then(async () => {
      const at = { ...latest.current, ...made.current };
      const typed = { business: at.own.business.trim(), phone: at.own.phone.trim(), line1: at.depot.line1.trim(), town: at.depot.town.trim() };
      const values = { ...(typed.business === at.settings.business ? {} : { business_name: typed.business === '' ? null : typed.business }), ...(typed.phone === at.settings.phone ? {} : { phone: typed.phone === '' ? null : typed.phone }) };
      const before = at.main === undefined ? null : typedDepot(at.main);
      const some = typed.line1 !== '' || typed.town !== '';
      const changed = before === null ? some : before.line1 !== typed.line1 || before.town !== typed.town || (before.country !== at.depot.country && (some || before.country !== ''));
      if (Object.keys(values).length === 0 && !changed) return true;
      const ok = await run(async () => {
        if (Object.keys(values).length > 0) {
          await saveSettings(ports, at.settings, values);
          made.current.settings = { ...at.settings, business: typed.business, phone: typed.phone };
        }
        if (changed) made.current.main = await saveDepot(ports, at.main ?? null, { ...at.depot, name: at.main?.name ?? '' });
      });
      if (ok) sayIt(t('setup.saved', 'Saved'));
      return ok;
    });
    return line.current;
  };
  const choices = [...new Set([...LENGTHS, settings.windowMinutes])].sort((a, b) => a - b);

  return (
    <>
      {fed ? (
        <Note icon="store" title={t('setup.shop', 'Your orders come in by themselves.')}>
          {t('setup.shop.body', 'An order for which your own van is chosen in the shop becomes a delivery here.')}
        </Note>
      ) : first ? (
        <Note icon="list-plus" title={t('setup.noShop', 'No shop is connected.')}>
          {t('setup.noShop.body', 'Type stops, or bring a list.')}{' '}
          <To to={importPath()} go={go}>
            <Icon name="upload" size={15} />
            {t('setup.bringList', 'Bring a list')}
          </To>
        </Note>
      ) : null}
      <div className="dvv-two">
        <Text label={t('setup.name', 'Name of the business')} hint={t('setup.name.why', 'Stands above every delivery and in every mail.')} value={own.business} onText={(business) => setOwn((now) => ({ ...now, business }))} onBlur={() => void commit()} maxLength={120} autoComplete="organization" />
        <Text label={t('setup.phone', 'Phone, for customers and drivers')} hint={t('setup.phone.why', 'Whoever is not at home, or at a closed door, calls it.')} value={own.phone} onText={(phone) => setOwn((now) => ({ ...now, phone }))} onBlur={() => void commit()} maxLength={40} inputMode="tel" dir="ltr" autoComplete="tel" />
        <Text label={t('setup.depot.street', 'Depot: street and number')} hint={t('setup.depot.why', 'Where the vans are loaded. Only you see it.')} value={depot.line1} onText={(line1) => setDepot((now) => ({ ...now, line1 }))} onBlur={() => void commit()} maxLength={200} />
        <Text label={t('setup.depot.town', 'Postcode and town')} value={depot.town} {...(main?.hidden === true ? { hint: t('setup.depot.hidden', 'The postcode is not shown to you. It stays unless you type another one.') } : {})} onText={(town) => setDepot((now) => ({ ...now, town }))} onBlur={() => void commit()} maxLength={140} />
        <label className="dvv-field">
          <span>{t('setup.country', 'Country')}</span>
          <Pick
            label={t('setup.country', 'Country')}
            value={depot.country}
            options={countries}
            onPick={(country) => {
              setDepot((now) => ({ ...now, country }));
              latest.current = { ...latest.current, depot: { ...latest.current.depot, country } };
              void commit();
            }}
          />
        </label>
        <div className="dvv-field">
          <span>{t('setup.depot.place', 'On the map')}</span>
          {/* It has its place from the start: nothing on this page moves while somebody presses “Next”. */}
          {main === undefined ? (
            <span className="dvv-row dvv-mut" style={{ minHeight: 36 }}>
              {t('setup.depot.pinSoon', 'Found by its town')}
            </span>
          ) : (
            <span className="dvv-row" style={{ minHeight: 36 }}>
              <span className="dvv-mut">{main.pin === null ? t('setup.depot.noPin', 'Not found') : main.pin.town ? t('setup.depot.townPin', 'The middle of {town}', { town: main.town }) : t('setup.depot.pin', 'A pin set by hand')}</span>
              <button type="button" className="dvv-link" onClick={() => setOpen(main.id)}>
                {t('setup.depot.setPin', 'Set the pin')}
              </button>
            </span>
          )}
        </div>
      </div>
      <Clock {...props} />
      {data.depots.length < 2 ? null : (
        <div className="dvv-part">
          <h3>{t('setup.depots', 'All depots')}</h3>
          <ul className="dvv-list">
            {data.depots.map((one) => (
              <li key={one.id} className={one.active ? '' : 'off'}>
                <Icon name="warehouse" />
                <span className="dvv-grow dvv-any">
                  <b>
                    <bdi>{depotName(t, one)}</bdi>
                  </b>{' '}
                  <span className="dvv-mut">
                    <bdi>{addressed(one.line1, one.town)}</bdi>
                  </span>
                </span>
                {one.active ? null : <span>{t('setup.unused', 'not in use')}</span>}
                <Btn look="g" onClick={() => setOpen(one.id)}>
                  {t('setup.change', 'Change')}
                </Btn>
              </li>
            ))}
          </ul>
        </div>
      )}
      {main === undefined || first ? null : (
        <div>
          <Btn look="g" icon="plus" onClick={() => setOpen('new')}>
            {t('setup.depot.another', 'Another depot')}
          </Btn>
        </div>
      )}
      <div className="dvv-part">
        <h3>{t('setup.window', 'How long is a time window?')}</h3>
        <Cards label={t('setup.window', 'How long is a time window?')} name="window" value={String(settings.windowMinutes)} options={choices.map((one) => ({ value: String(one), title: lengthWords(t, one) }))} onPick={(value) => void save({ window_minutes: Number(value) })} />
        <p>{t('setup.window.why', 'So long a customer has to be at home: the time the van is expected lies in the middle. Shorter is kinder to them and tighter for the driver.')}</p>
        {told === 0 ? null : <p>{t('setup.window.told', '{n, plural, one {# customer has been told a time already.} other {# customers have been told a time already.}} It stays theirs.', { n: told })}</p>}
      </div>
      {!fed || first ? null : (
        <div className="dvv-part">
          <h3>{t('setup.later.title', 'When an order cannot be made into a delivery')}</h3>
          <Check label={t('setup.later.let', 'Let the order through and show it under “Not finished”. Otherwise the shop is told no while somebody packs it.')} checked={settings.takeLater} onCheck={(on) => void save({ take_later: on })} />
        </div>
      )}
      {foot(commit)}
      {open === null ? null : <DepotBox {...props} depot={data.depots.find((one) => one.id === open) ?? null} countries={countries} onClose={() => setOpen(null)} onDone={(saved) => {
        setOpen(null);
        if (saved.id === main?.id) setDepot({ ...typedDepot(saved), country: saved.country === '' ? depot.country : saved.country });
      }} />}
    </>
  );
}

/** Whether customers read the times the office plans. An Adminium that does not say it cannot be asked: then a person looks, and says so. */
function Clock({ t, say, data, busy, save, now }: StepProps): ReactNode {
  const { clock, settings } = data;
  const here = say.zone;
  const trouble = clockTrouble(clock, settings.clockSaid, here, Date.now());
  const place = placeOfZone(here);
  const link = data.maySettings ? (
    <a className="dvv-btn" href="/studio">
      {t('setup.clock.open', 'To the data connections')}
    </a>
  ) : undefined;
  return (
    <div className="dvv-part" data-part="clock">
      <h3>{t('setup.clock', 'Which clock do your customers read?')}</h3>
      {trouble === null ? (
        <p className="dvv-row" style={{ alignItems: 'flex-start' }}>
          <span className="dvv-in-pos">
            <Icon name="circle-check" size={17} />
          </span>
          <span>
            {t('setup.clock.reads', 'Your customers read times in: {place}', { place: placeOfZone(clock.zone ?? settings.clockSaid) })}
            {clock.told ? null : <span className="dvv-mut"> {t('setup.clock.said', 'Somebody looked and said so.')}</span>}
          </span>
        </p>
      ) : trouble === 'unasked' ? (
        <Note
          tone="warn"
          icon="clock-alert"
          title={t('setup.clock.look', 'Look once whether it is {place}.', { place })}
          action={
            <>
              {link}
              <Btn look="p" icon="check" disabled={busy} onClick={() => void save({ clock_said: here })}>
                {t('setup.clock.yes', 'Yes, it is {place}', { place })}
              </Btn>
            </>
          }
        >
          {t('setup.clock.where', 'Mails write times in the time zone that stands under “Data connections”, “Regional settings”. Where nobody has set it, it is the server’s own, often UTC: a van you send for {ten} would then come at {other} for your customers.', { ten: say.time('10:00'), other: say.time(tenHere(here, 'UTC', now)) })}
        </Note>
      ) : (
        <Note tone="warn" icon="clock-alert" action={link}>
          {clockWords(t, clock, trouble, here)}{' '}
          {clock.zone === null ? null : t('setup.clock.sample', 'A van you send for {ten} comes at {other} for them now.', { ten: say.time('10:00'), other: say.time(tenHere(here, clock.zone, now)) })}
        </Note>
      )}
    </div>
  );
}

function DepotBox({ t, ports, data, busy, trouble, run, depot, countries, onClose, onDone }: StepProps & { depot: Depot | null; countries: readonly { value: string; label: string }[]; onClose: () => void; onDone: (saved: Depot) => void }): ReactNode {
  const [typed, setTyped] = useState<TypedDepot>(depot === null ? { name: '', line1: '', town: '', country: data.depots[0]?.country || countryHere(), pin: '' } : typedDepot(depot));
  const set = (key: keyof TypedDepot) => (value: string) => setTyped((now) => ({ ...now, [key]: value }));
  const act = (what: () => Promise<Depot>): void => {
    let saved: Depot | null = null;
    void run(async () => (saved = await what())).then((ok) => ok && saved !== null && onDone(saved));
  };
  const last = depot !== null && depot.active && data.depots.filter((one) => one.active).length === 1;
  return (
    <Over title={depot === null ? t('setup.depot.new', 'New depot') : t('setup.depot.change', 'Change {name}', { name: depotName(t, depot) })} closeLabel={t('shared.setup.close', 'Close')} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          act(() => saveDepot(ports, depot, typed));
        }}
      >
        <div className="body">
          <div className="dvv-two">
            <Text label={t('setup.depot.name', 'Name')} value={typed.name} onText={set('name')} maxLength={120} placeholder={t('shared.depot', 'Depot')} autoFocus />
            <Text label={t('setup.depot.line1', 'Street and number')} value={typed.line1} onText={set('line1')} maxLength={200} />
            <Text label={t('setup.depot.town', 'Postcode and town')} value={typed.town} onText={set('town')} maxLength={140} />
            <label className="dvv-field">
              <span>{t('setup.country', 'Country')}</span>
              <Pick label={t('setup.country', 'Country')} value={typed.country} options={[...(typed.country === '' ? [{ value: '', label: '' }] : []), ...countries]} onPick={set('country')} />
            </label>
            <Text wide dir="ltr" label={t('setup.depot.pinText', 'Its place: a link from a map, or two numbers')} hint={t('setup.depot.pinWhy', 'Without it, the round is reckoned from the middle of the town. Nobody outside is asked.')} value={typed.pin} onText={set('pin')} placeholder={depot?.pin != null && !depot.pin.town ? `${String(depot.pin.lat)}, ${String(depot.pin.lng)}` : '51.6612, 9.6354'} />
          </div>
          {trouble === null ? null : <Refused title={trouble} />}
        </div>
        <footer>
          {depot === null || last ? null : (
            <Btn look="g" icon="archive" disabled={busy} style={{ marginInlineEnd: 'auto' }} onClick={() => act(() => putDepot(ports, depot.id, !depot.active))}>
              {depot.active ? t('setup.depot.unused', 'No longer in use') : t('setup.depot.useAgain', 'Use it again')}
            </Btn>
          )}
          <Btn onClick={onClose}>{t('shared.setup.leave', 'Go back')}</Btn>
          <Btn look="p" type="submit" icon="check" disabled={busy}>
            {t('shared.setup.save', 'Save')}
          </Btn>
        </footer>
      </form>
    </Over>
  );
}
