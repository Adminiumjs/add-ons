/** The days it goes out, the closed ones, fixed windows, and the postcodes it drives to. None of it has to be filled in. */
import { colon, sentences } from '../../shared/marks.ts';
import { roundName } from '../../shared/names.ts';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';

import { zoneHere } from '../../../import/time.ts';
import { Btn, Cards, Check, Chip, Icon, IconBtn, Note, Over, Refused, Text, To, Toggle } from '../../vans/common/parts.tsx';
import { roundPath } from '../../vans/common/where.ts';
import { addClosed, addWindow, dropRow, moveDay, onDay, saveArea, type OnDay } from '../common/acts.ts';
import { codesOf, EVERY_DAY, nextOpen, oddWindow, shutOn, type Area, type Law } from '../../../shared/days.ts';
import type { BodyProps } from './props.ts';
import { Week } from './Week.tsx';

/** A week, two, a month, a quarter. */
const DETAILS_DAYS = [7, 14, 30, 90];
/** Minutes a round may be there late, and minutes a stop takes. */
const GRACES = [0, 10, 15, 30];
const STOP_MINUTES = [5, 8, 12, 15];
const among = (choices: readonly number[], now: number): number[] => [...new Set([...choices, now])].sort((a, b) => a - b);

export function Days(props: BodyProps & { law: Law }): ReactNode {
  const { t, say, now, ports, data, law, busy, trouble, clear, run, save, go, sayIt } = props;
  const [closing, setClosing] = useState({ day: '', name: '' });
  const [stands, setStands] = useState<OnDay | null>(null);
  const [window_, setWindow] = useState({ from: '', to: '' });
  const [odd, setOdd] = useState(false);
  const [area, setArea] = useState<Area | 'new' | null>(null);
  const saved = (ok: boolean): boolean => {
    if (ok) sayIt(t('setup.saved', 'Saved'));
    return ok;
  };
  const { day } = closing;
  useEffect(() => {
    let here = true;
    setStands(null);
    if (day !== '') onDay(ports, day).then((all) => here && setStands(all), () => undefined);
    return () => {
      here = false;
    };
  }, [ports, day, data]);
  const already = law.closed.some((one) => one.day === day);
  const after: Law = { ...law, closed: [...law.closed, { id: '', day, name: '' }] };
  const next = day === '' ? null : nextOpen(after, day);
  const close = (move: boolean): void =>
    void run(async () => {
      if (!already) await addClosed(ports, day, closing.name);
      if (move && next !== null && stands !== null) await moveDay(ports, stands.loose, next, zoneHere());
    }).then((ok) => {
      if (saved(ok)) setClosing((typed) => (typed.day === day ? { day: '', name: '' } : typed));
    });
  const wrong = oddWindow(window_, law.windows);
  const coming = law.closed.filter((one) => one.day >= now);
  const isShut = shutOn(law, now) !== null;

  return (
    <>
      <p className="dvv-mut">{t('setup.days.lead', 'Nothing here has to be filled in. Empty means: any day, any place, and a time window laid around the van’s time.')}</p>
      <div className="dvv-part">
        <h3>{t('setup.open', 'You deliver on')}</h3>
        <Week t={t} say={say} value={law.openDays} label={t('setup.open', 'You deliver on')} disabled={busy} onDays={(days) => days !== '' && void save({ open_days: days })} />
        <p>
          {sentences(t, t('setup.open.why', 'A list you bring says which of its deliveries fall on another day, and what the next open one is.'), isShut ? t('setup.open.today', 'Today nothing goes out.') : '')}
        </p>
      </div>
      <div className="dvv-part">
        <h3>{t('setup.closed', 'Closed days')}</h3>
        {coming.length === 0 ? null : (
          <ul className="dvv-list">
            {coming.map((one) => (
              <li key={one.id}>
                <Icon name="calendar-x" />
                <span className="dvv-grow dvv-any">
                  <b>{say.day(one.day)}</b> <span className="dvv-mut">
                    <bdi>{one.name}</bdi>
                  </span>
                </span>
                <IconBtn icon="trash-2" look="g" label={t('setup.closed.open', 'Open again on {day}', { day: say.day(one.day) })} disabled={busy} onClick={() => void run(() => dropRow(ports, 'closed_days', one.id)).then(saved)} />
              </li>
            ))}
          </ul>
        )}
        <form
          className="dvv-row dvv-wrap"
          style={{ alignItems: 'flex-end' }}
          onSubmit={(event) => {
            event.preventDefault();
            if (day !== '' && stands !== null) close(false);
          }}
        >
          <Text label={t('setup.closed.day', 'Day')} type="date" value={day} onText={(value) => setClosing((was) => ({ ...was, day: value }))} />
          <div className="dvv-grow" style={{ minWidth: 160 }}>
            <Text label={t('setup.closed.name', 'Why, if you like')} value={closing.name} onText={(name) => setClosing((was) => ({ ...was, name }))} maxLength={120} placeholder={t('setup.closed.such', 'Easter Monday')} />
          </div>
          <Btn type="submit" icon="plus" disabled={busy || day === '' || already || stands === null}>
            {t('setup.closed.add', 'Close this day')}
          </Btn>
        </form>
        {already ? <p>{t('setup.closed.already', 'This day is closed already.')}</p> : null}
        {stands === null || (stands.loose.length === 0 && stands.rounds.length === 0) ? null : (
          <Note tone="warn" icon="calendar-x" title={t('setup.closed.stands', 'Something is to go out that day.')}>
            <div className="dvv-col" style={{ gap: 6, marginTop: 4 }}>
              {stands.loose.length === 0 ? null : (
                <span className="dvv-row dvv-wrap">
                  <span className="dvv-grow">{t('setup.closed.loose', '{n, plural, one {# delivery on no round yet. Its customer has been told nothing.} other {# deliveries on no round yet. Their customers have been told nothing.}}', { n: stands.loose.length })}</span>
                  {next === null ? null : (
                    <Btn look="p" disabled={busy} onClick={() => close(true)}>
                      {already ? t('setup.closed.move', 'Move to {day}', { day: say.day(next) }) : t('setup.closed.closeMove', 'Close, and move to {day}', { day: say.day(next) })}
                    </Btn>
                  )}
                </span>
              )}
              {stands.rounds.map((round) => (
                <span key={round.id}>
                  <To to={roundPath(round.id)} go={go}>
                    <bdi>{roundName(t, round)}</bdi>
                  </To>
                  {colon(t)}
                  {round.state === 'planning' ? t('setup.closed.round', '{n, plural, one {# stop. Give it another day on the round.} other {# stops. Give them another day on the round.}}', { n: round.stops }) : t('setup.closed.round.out', '{n, plural, one {# stop, and its customer knows the time.} other {# stops, and their customers know the time.}} The round stays until you take it back.', { n: round.stops })}
                </span>
              ))}
            </div>
          </Note>
        )}
      </div>
      {data.settings.nextRound === null ? null : (
        <div className="dvv-part">
          <h3>{t('setup.nextRound', 'The next round')}</h3>
          <Toggle
            label={t('setup.nextRound.on', 'Put an order on the next round by itself')}
            more={t('setup.nextRound.why', 'Only where its app asks for that, as a kitchen does. It goes on the first round today that has room and is there in the promised time. If none is, it waits in the list.')}
            checked={data.settings.nextRound}
            onSwitch={(on) => void save({ next_round: on }).then(saved)}
          />
          {!data.settings.nextRound || data.settings.nextGrace === null ? null : (
            <>
              <p style={{ margin: '14px 0 6px', fontWeight: 600 }}>{t('setup.nextRound.grace', 'How late may it be there?')}</p>
              <Cards
                label={t('setup.nextRound.grace', 'How late may it be there?')}
                name="grace"
                value={String(data.settings.nextGrace)}
                options={among(GRACES, data.settings.nextGrace).map((minutes) => ({ value: String(minutes), title: minutes === 0 ? t('setup.nextRound.never', 'Never late') : t('setup.nextRound.minutes', '{n, plural, one {# minute} other {# minutes}}', { n: minutes }) }))}
                onPick={(value) => void save({ next_grace: Number(value) }).then(saved)}
              />
              <p className="dvv-mut">{t('setup.nextRound.grace.why', 'An order that will be there after the promised time says so on its round, with the minutes.')}</p>
            </>
          )}
          {!data.settings.nextRound || data.settings.roundMinutes === null ? null : (
            <>
              <p style={{ margin: '14px 0 6px', fontWeight: 600 }}>{t('setup.nextRound.stop', 'How long does one stop take, with the way to it?')}</p>
              <Cards
                label={t('setup.nextRound.stop', 'How long does one stop take, with the way to it?')}
                name="stop-minutes"
                value={String(data.settings.roundMinutes)}
                options={among(STOP_MINUTES, data.settings.roundMinutes).map((minutes) => ({ value: String(minutes), title: t('setup.nextRound.minutes', '{n, plural, one {# minute} other {# minutes}}', { n: minutes }) }))}
                onPick={(value) => void save({ round_minutes: Number(value) }).then(saved)}
              />
            </>
          )}
        </div>
      )}
      {data.settings.detailsDays === null ? null : (
        <div className="dvv-part">
          <h3>{t('setup.details', 'Names and addresses')}</h3>
          <Cards
            label={t('setup.details.how', 'How long do they stay after the delivery?')}
            name="details"
            value={String(data.settings.detailsDays)}
            options={among(DETAILS_DAYS, data.settings.detailsDays).map((days) => ({ value: String(days), title: t('setup.details.days', '{n, plural, one {# day} other {# days}}', { n: days }) }))}
            onPick={(value) => void save({ details_days: Number(value) }).then(saved)}
          />
          <p className="dvv-mut">{t('setup.details.why', 'Only of orders whose app lets an address go early, as a kitchen does. What was delivered, and when, stays. Every other stop is kept for 400 days, as before.')}</p>
        </div>
      )}
      <div className="dvv-part">
        <h3>{t('setup.windows', 'Fixed time windows')}</h3>
        {law.windows.length === 0 ? (
          <p>{t('setup.windows.none', 'None. Each customer is told a window of the usual length around the time the van is expected.')}</p>
        ) : (
          <ul className="dvv-list">
            {law.windows.map((one) => (
              <li key={one.id}>
                <Icon name="clock" />
                <b className="dvv-grow">{say.span(one.from, one.to)}</b>
                <IconBtn icon="trash-2" look="g" label={t('setup.windows.drop', 'Take away {window}', { window: say.span(one.from, one.to) })} disabled={busy} onClick={() => void run(() => dropRow(ports, 'windows', one.id)).then(saved)} />
              </li>
            ))}
          </ul>
        )}
        <form
          className="dvv-row dvv-wrap"
          style={{ alignItems: 'flex-end' }}
          onSubmit={(event) => {
            event.preventDefault();
            if (wrong !== null) return setOdd(true);
            setOdd(false);
            void run(() => addWindow(ports, window_.from, window_.to)).then((ok) => {
              // The next one may be typed already while this one is saved.
              if (saved(ok)) setWindow((now) => (now.from === window_.from && now.to === window_.to ? { from: '', to: '' } : now));
            });
          }}
        >
          <Text label={t('setup.windows.from', 'From')} type="time" value={window_.from} onText={(from) => setWindow((was) => ({ ...was, from }))} />
          <Text label={t('setup.windows.to', 'To')} type="time" value={window_.to} onText={(to) => setWindow((was) => ({ ...was, to }))} />
          <Btn type="submit" icon="plus" disabled={busy || window_.from === '' || window_.to === ''}>
            {t('setup.windows.add', 'Add')}
          </Btn>
        </form>
        {odd && wrong !== null && window_.from !== '' ? (
          <p role="alert" className="dvv-in-danger">
            {wrong === 'same' ? t('setup.windows.same', 'This one is there already.') : t('setup.windows.order', 'It ends at least a quarter of an hour after it begins, on the same day.')}
          </p>
        ) : null}
        <p>{t('setup.windows.why', 'With fixed ones, a customer is told the one the van comes in. Whoever has been told a time already keeps it.')}</p>
      </div>
      <div className="dvv-part">
        <h3>{t('setup.areas', 'Areas')}</h3>
        {law.areas.length === 0 ? <p>{t('setup.areas.none', 'None. You drive wherever an order goes to.')}</p> : (
          <ul className="dvv-list">
            {law.areas.map((one) => (
              <li key={one.id} className={one.active ? '' : 'off'}>
                <Icon name="map" />
                <span className="dvv-grow dvv-any">
                  <b>
                    <bdi>{one.name}</bdi>
                  </b>{' '}
                  <span className="dvv-mut">
                    <bdi dir="ltr">{one.codes}</bdi>
                  </span>
                </span>
                {one.active ? one.days === '' || one.days === EVERY_DAY ? null : <Chip>{[...one.days].map((n) => say.weekday(`2027-03-0${n}`, 'short')).join(' ')}</Chip> : <span>{t('setup.unused', 'not in use')}</span>}
                <Btn look="g" onClick={() => (clear(), setArea(one))}>
                  {t('setup.change', 'Change')}
                </Btn>
              </li>
            ))}
          </ul>
        )}
        <div>
          <Btn icon="plus" onClick={() => (clear(), setArea('new'))}>
            {t('setup.areas.new', 'New area')}
          </Btn>
        </div>
        <p>{t('setup.areas.why', 'A list you bring says which addresses lie in none of them. They are not refused: you may still drive there.')}</p>
      </div>
      {area === null ? null : (
        <AreaBox
          {...props}
          area={area === 'new' ? null : area}
          trouble={trouble}
          onClose={() => setArea(null)}
          onSave={(typed) => void run(() => saveArea(ports, area === 'new' ? null : area.id, typed)).then((ok) => saved(ok) && setArea(null))}
          onDrop={() => area !== 'new' && void run(() => dropRow(ports, 'areas', area.id)).then((ok) => saved(ok) && setArea(null))}
        />
      )}
    </>
  );
}

function AreaBox({ t, say, busy, trouble, area, onClose, onSave, onDrop }: BodyProps & { area: Area | null; onClose: () => void; onSave: (typed: Omit<Area, 'id'>) => void; onDrop: () => void }): ReactNode {
  const [typed, setTyped] = useState<Omit<Area, 'id'>>(area ?? { name: '', codes: '', days: '', active: true });
  const [missing, setMissing] = useState(false);
  const { read, odd } = codesOf(typed.codes);
  const bad = typed.name.trim() === '' || read.length === 0 || odd.length > 0;
  const save = (event: FormEvent): void => {
    event.preventDefault();
    if (bad) return setMissing(true);
    onSave(typed);
  };
  return (
    <Over title={area === null ? t('setup.areas.new', 'New area') : t('setup.areas.change', 'Change {name}', { name: area.name })} closeLabel={t('shared.setup.close', 'Close')} onClose={onClose}>
      <form onSubmit={save} noValidate>
        <div className="body">
          <Text label={t('setup.areas.name', 'Name')} value={typed.name} onText={(name) => setTyped((was) => ({ ...was, name }))} maxLength={80} autoFocus placeholder={t('setup.areas.such', 'North')} />
          <Text area label={t('setup.areas.codes', 'Postcodes')} hint={t('setup.areas.codes.how', 'With commas between them. 3718* means all that begin so, 37190-37199 a row of them.')} value={typed.codes} onText={(codes) => setTyped((was) => ({ ...was, codes }))} maxLength={500} dir="ltr" placeholder="37170, 3718*, 37190-37199" />
          {odd.length === 0 ? null : <p className="dvv-in-danger">{t('setup.areas.odd', 'Not a postcode: {parts}', { parts: say.list(odd.slice(0, 5)) })}</p>}
          <div className="dvv-field">
            <span>{t('setup.areas.days', 'You drive there on')}</span>
            <Week t={t} say={say} value={typed.days} label={t('setup.areas.days', 'You drive there on')} onDays={(days) => setTyped((was) => ({ ...was, days }))} />
            <span className="dvv-mut">{t('setup.areas.days.why', 'None chosen: on every day you deliver.')}</span>
          </div>
          {area === null ? null : <Check label={t('setup.areas.use', 'In use')} checked={typed.active} onCheck={(active) => setTyped((was) => ({ ...was, active }))} />}
          {missing && bad && odd.length === 0 ? (
            <p role="alert" className="dvv-in-danger">
              {t('setup.areas.missing', 'It needs a name and at least one postcode.')}
            </p>
          ) : null}
          {trouble === null ? null : <Refused title={trouble} />}
        </div>
        <footer>
          {area === null ? null : (
            <Btn look="g" icon="trash-2" disabled={busy} style={{ marginInlineEnd: 'auto' }} onClick={onDrop}>
              {t('setup.areas.drop', 'Take it away')}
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
