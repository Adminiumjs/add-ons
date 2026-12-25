/** One van: whether it may drive, the rounds it stands on, and its faults, open and fixed. */
import dataKit from '@adminium/add-on-contracts/runtime/data';
import { useState, type FormEvent, type ReactNode } from 'react';

import { PageFrame, useSaid } from '../../shared/PageFrame.tsx';
import type { AddOnTranslate } from '../../shared/host.ts';
import { fixFault, giveVan, letDrive, loadVan, openAgain, reportFault, saveVan, setInUse } from '../common/acts.ts';
import { Look } from '../common/look.tsx';
import { Btn, Done, Empty, Icon, IconBtn, isTouch, Note, Num, Over, PickRow, Pop, Refused, Text, To, useSize } from '../common/parts.tsx';
import type { Fault, Round, Van } from '../common/rows.ts';
import { today, useSay, type Say } from '../common/say.ts';
import { useBusy, useLoad } from '../common/use-load.ts';
import { usePorts } from '../common/use-ports.ts';
import { VanBox } from '../common/VanBox.tsx';
import { roundPath, useGo, vansPath } from '../common/where.ts';
import { StateChip } from './Vans.tsx';

type Upload = (table: string, column: string) => { upload: (key: string, file: Blob, options?: { name?: string }) => Promise<unknown> };
/** Not there on an older dashboard: a fault is then reported in words alone. */
const useUpload = (dataKit as unknown as { useUpload?: Upload }).useUpload;
const useNoUpload: Upload = () => ({ upload: async () => undefined });
const PICTURE = 10 * 1024 * 1024;

export function OneVanPage({ t, id }: { t: AddOnTranslate; id: string }): ReactNode {
  const ports = usePorts();
  const say = useSay();
  const go = useGo();
  const now = today();
  const [size, width] = useSize();
  const { data, error, reload, retry } = useLoad(ports, `van ${id}`, async (from) => ({ found: await loadVan(from, id) }), 'vehicle_faults');
  const { busy, trouble, clear, run } = useBusy(t, reload);
  const { upload } = (useUpload ?? useNoUpload)('vehicle_faults', 'photo');
  const [open, setOpen] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [said, sayIt] = useSaid();
  const title = t('vans.title', 'Vans');
  if (data === null) return <PageFrame t={t} title={title} backTo={vansPath()} testId="deliveries-van" loading={error === null} error={error} onRetry={retry} />;
  const { found } = data;
  if (found === null)
    return (
      <PageFrame t={t} title={title} backTo={vansPath()} testId="deliveries-van">
        <Look />
        <div className="dvv">
          <section className="dvv-card">
            <Empty icon="truck" title={t('vans.gone', 'This van is not there any more.')} action={<Btn onClick={() => go(vansPath())}>{t('vans.gone.back', 'All vans')}</Btn>} />
          </section>
        </div>
      </PageFrame>
    );

  const { van, faults, fixed, rounds } = found;
  const done = (words: string): void => {
    setSaved(words);
    sayIt(words);
    setOpen(null);
  };
  const act = (what: () => Promise<unknown>, words: string): void => void run(what).then((ok) => ok && done(words));
  const others = found.vans.filter((one) => one.id !== van.id && one.active && !one.barred);
  const cannot = van.barred || !van.active;
  const report = (text: string, stops: boolean, photo: File | null): void => {
    let without = false;
    void run(async () => {
      const fault = await reportFault(ports, van.id, text, stops);
      // The fault counts, with or without its picture.
      if (photo !== null) await upload(fault.id, photo, { name: photo.name }).catch(() => (without = true));
    }).then((ok) => ok && done(without ? t('vans.reported.noPhoto', 'The fault is reported. Its photo could not be kept.') : t('vans.reported', 'The fault is reported.')));
  };

  return (
    <PageFrame
      t={t}
      title={`${title} / ${van.name}`}
      backTo={vansPath()}
      testId="deliveries-van"
      status={said}
      actions={
        <Btn icon="wrench" onClick={() => (clear(), setOpen('report'))}>
          {t('vans.report', 'Report a fault')}
        </Btn>
      }
    >
      <Look />
      <div ref={size} className={`dvv dvv-${width}${isTouch() ? ' dvv-touch' : ''}`}>
        <div className="dvv-row dvv-wrap">
          <StateChip t={t} van={van} now={now} />
          {van.plate === '' ? null : <Num>{van.plate}</Num>}
          <span className="dvv-mut">{van.inspection === null ? t('vans.noInspection', 'No inspection date yet') : t('vans.inspectionOn', 'Inspection {day}', { day: say.day(van.inspection) })}</span>
          {van.maxStops === null ? null : <span className="dvv-mut">{t('vans.fits', '{n} stops fit into it', { n: say.number(van.maxStops) })}</span>}
          <span className="dvv-grow" />
          <Btn look="g" icon="pencil" onClick={() => (clear(), setOpen('change'))}>
            {t('vans.change', 'Change')}
          </Btn>
        </div>
        {saved === null ? null : <Done action={<IconBtn icon="x" look="g" label={t('shared.setup.close', 'Close')} onClick={() => setSaved(null)} />}>{saved}</Done>}
        {trouble === null || open === 'report' || open === 'change' ? null : <Refused title={trouble} action={<IconBtn icon="x" look="g" label={t('shared.setup.close', 'Close')} onClick={clear} />} />}

        {cannot && rounds.length > 0 ? <Rounds t={t} say={say} van={van} rounds={rounds} others={others} busy={busy} open={open} setOpen={setOpen} go={go} onGive={(round, to) => act(() => giveVan(ports, round.id, to.id), t('vans.given', '{round} goes with {van} now.', { round: nameOf(t, round), van: to.name }))} /> : null}

        <h3>{t('vans.open', 'Open faults ({n})', { n: say.number(faults.length) })}</h3>
        {faults.length === 0 ? (
          <section className="dvv-card">
            <Empty icon="circle-check" title={t('vans.open.none', 'No open fault.')}>
              {t('vans.open.none.body', 'Drivers report faults from the check in the morning.')}
            </Empty>
          </section>
        ) : (
          faults.map((fault) => <OpenFault key={fault.id} t={t} say={say} fault={fault} busy={busy} onMay={(may) => act(() => letDrive(ports, fault.id, may), may ? t('vans.may.saved', 'It may drive with this fault.') : t('vans.mustNot.saved', 'It stays here until this is fixed.'))} onFixed={(note) => act(() => fixFault(ports, fault.id, note), t('vans.fixed.saved', 'Fixed: {text}', { text: fault.text }))} />)
        )}

        {fixed.length === 0 ? null : (
          <section className="dvv-card dvv-col" style={{ padding: '16px 18px', gap: 10 }}>
            <h3>{t('vans.fixed', 'Fixed ({n})', { n: say.number(fixed.length) })}</h3>
            {(open === 'all' ? fixed : fixed.slice(0, 5)).map((fault) => (
              <div key={fault.id} className="dvv-row" style={{ alignItems: 'flex-start' }}>
                <span className="dvv-in-pos" style={{ marginTop: 2 }}>
                  <Icon name="check" size={17} />
                </span>
                <div className="dvv-grow dvv-any">
                  <b>{fault.text}</b>
                  <div className="dvv-mut">
                    {t('vans.fixed.when', 'from {from} to {to}.', { from: say.dayOf(fault.since), to: say.dayOf(fault.fixedAt) })} {fault.answer}
                  </div>
                </div>
                <Btn look="g" disabled={busy} onClick={() => act(() => openAgain(ports, fault.id), t('vans.again.saved', 'Open again: {text}', { text: fault.text }))}>
                  {t('vans.again', 'Not fixed after all')}
                </Btn>
              </div>
            ))}
            {fixed.length > 5 && open !== 'all' ? (
              <button type="button" className="dvv-link" onClick={() => setOpen('all')}>
                {t('vans.fixed.all', 'All {n}', { n: say.number(fixed.length) })}
              </button>
            ) : null}
          </section>
        )}
        {van.active ? null : (
          <Note icon="archive" title={t('vans.unused', 'Not in use.')} action={<Btn disabled={busy} onClick={() => act(() => setInUse(ports, van.id, true), t('vans.used.saved', '{van} is in use again.', { van: van.name }))}>{t('vans.useAgain', 'Use it again')}</Btn>}>
            {t('vans.unused.body', 'It can be put on no new round. The rounds it drove stay as they are.')}
          </Note>
        )}

        {open === 'report' ? <ReportBox t={t} van={van} rounds={rounds.length} canPhoto={useUpload !== undefined} busy={busy} trouble={trouble} onClose={() => setOpen(null)} onSave={report} /> : null}
        {open === 'change' ? (
          <VanBox
            t={t}
            van={van}
            depots={found.depots}
            busy={busy}
            trouble={trouble}
            onClose={() => setOpen(null)}
            onSave={(typed) => act(() => saveVan(ports, van.id, typed), t('vans.saved.van', 'Saved.'))}
            {...(van.active ? { onUnused: () => act(() => setInUse(ports, van.id, false), t('vans.unused.saved', '{van} is no longer in use.', { van: van.name })) } : {})}
          />
        ) : null}
      </div>
    </PageFrame>
  );
}

const nameOf = (t: AddOnTranslate, round: Round): string => (round.name === '' ? t('vans.round', 'Round') : round.name);

function Rounds({ t, say, van, rounds, others, busy, open, setOpen, go, onGive }: { t: AddOnTranslate; say: Say; van: Van; rounds: readonly Round[]; others: readonly Van[]; busy: boolean; open: string | null; setOpen: (what: string | null) => void; go: (to: string) => void; onGive: (round: Round, van: Van) => void }): ReactNode {
  return (
    <section className="dvv-card danger" aria-label={t('vans.stands.label', 'The rounds it stands on')}>
      <h3 style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)' }}>{rounds.length === 1 ? t('vans.stands.one', '{van} stands on 1 round', { van: van.name }) : t('vans.stands.some', '{van} stands on {n} rounds', { van: van.name, n: say.number(rounds.length) })}</h3>
      <ul className="dvv-vans">
        {rounds.map((round) => (
          <li key={round.id} className="dvv-row dvv-wrap" style={{ paddingInline: 18 }}>
            <div className="dvv-grow">
              <div>
                <To to={roundPath(round.id)} go={go} className="dvv-round">
                  {nameOf(t, round)}
                </To>
                , {say.day(round.day)}
              </div>
              <span className="dvv-mut">
                {round.stops === 1 ? t('vans.stops.one', '1 stop') : t('vans.stops.some', '{n} stops', { n: say.number(round.stops) })} ·{' '}
                {round.state === 'out' ? t('vans.stands.out', 'on the road now: call the driver') : round.state === 'ready' ? t('vans.stands.ready', 'released, but cannot leave') : t('vans.stands.planning', 'cannot be released')}
              </span>
            </div>
            {round.state === 'out' ? null : (
              <div style={{ position: 'relative' }}>
                <Btn look="p" icon="truck" disabled={busy} aria-haspopup="menu" aria-expanded={open === `give ${round.id}`} onClick={() => setOpen(open === `give ${round.id}` ? null : `give ${round.id}`)}>
                  {t('vans.other', 'Choose another van')}
                </Btn>
                {open !== `give ${round.id}` ? null : (
                  <Pop title={t('vans.other', 'Choose another van')} onClose={() => setOpen(null)}>
                    {others.length === 0 ? <p style={{ padding: 10 }}>{t('vans.other.none', 'No other van may drive. A new one is added under Vans.')}</p> : null}
                    {others.map((one) => (
                      <PickRow key={one.id} icon="truck" hint={one.maxStops !== null && one.maxStops < round.stops ? t('vans.other.small', 'fits {n}', { n: say.number(one.maxStops) }) : undefined} onClick={() => onGive(round, one)}>
                        {one.name}
                      </PickRow>
                    ))}
                  </Pop>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Photo({ t, file }: { t: AddOnTranslate; file: string | null }): ReactNode {
  const [failed, setFailed] = useState(false);
  if (file === null || failed) return <div className="none">{failed ? t('vans.photo.gone', 'The photo cannot be shown') : t('vans.photo.none', 'No photo')}</div>;
  const at = `/api/v1/files/${encodeURIComponent(file)}/content`;
  return (
    <a href={at} target="_blank" rel="noreferrer">
      <img src={at} alt={t('vans.photo', 'Photo of the fault')} onError={() => setFailed(true)} />
    </a>
  );
}

function OpenFault({ t, say, fault, busy, onMay, onFixed }: { t: AddOnTranslate; say: Say; fault: Fault; busy: boolean; onMay: (may: boolean) => void; onFixed: (note: string) => void }): ReactNode {
  const [note, setNote] = useState('');
  return (
    <section className="dvv-card dvv-fault" aria-label={fault.text}>
      <Photo t={t} file={fault.photo} />
      <form
        className="dvv-col"
        onSubmit={(event) => {
          event.preventDefault();
          onFixed(note);
        }}
      >
        <div className="dvv-any">
          <h2 style={{ fontSize: 18 }}>{fault.text}</h2>
          <span className="dvv-mut">{fault.by === '' ? say.dayOf(fault.since) : t('vans.saidSo', '{name} said so on {day}', { name: fault.by, day: say.dayOf(fault.since) })}</span>
        </div>
        <Either t={t} name={`may-${fault.id}`} may={!fault.stops} disabled={busy} onMay={onMay} />
        <Text label={t('vans.note', 'Note, if you like')} hint={fault.by === '' ? undefined : t('vans.note.who', '{name} reads it.', { name: fault.by })} value={note} onText={setNote} placeholder={t('vans.note.such', 'What was done')} maxLength={500} />
        <div>
          <Btn look="p" type="submit" icon="check" disabled={busy}>
            {t('vans.fix', 'Fixed')}
          </Btn>
        </div>
      </form>
    </section>
  );
}

function Either({ t, name, may, disabled, onMay }: { t: AddOnTranslate; name: string; may: boolean; disabled?: boolean; onMay: (may: boolean) => void }): ReactNode {
  return (
    <fieldset className="dvv-either" aria-label={t('vans.mayDrive', 'May the van drive with it?')}>
      <label className={may ? 'on' : ''}>
        <input type="radio" name={name} checked={may} disabled={disabled === true} onChange={() => onMay(true)} />
        <Icon name="check" size={16} />
        {t('vans.state.may', 'May drive')}
      </label>
      <label className={may ? '' : 'on no'}>
        <input type="radio" name={name} checked={!may} disabled={disabled === true} onChange={() => onMay(false)} />
        <Icon name="circle-x" size={16} />
        {t('vans.state.mustNot', 'Must not drive')}
      </label>
    </fieldset>
  );
}

function ReportBox({ t, van, rounds, canPhoto, busy, trouble, onClose, onSave }: { t: AddOnTranslate; van: Van; rounds: number; canPhoto: boolean; busy: boolean; trouble: string | null; onClose: () => void; onSave: (text: string, stops: boolean, photo: File | null) => void }): ReactNode {
  const [text, setText] = useState('');
  const [may, setMay] = useState(true);
  const [photo, setPhoto] = useState<File | null>(null);
  const [missing, setMissing] = useState(false);
  const large = photo !== null && photo.size > PICTURE;
  const save = (event: FormEvent): void => {
    event.preventDefault();
    if (text.trim() === '') return setMissing(true);
    if (!large) onSave(text, !may, photo);
  };
  return (
    <Over title={t('vans.report.title', 'A fault on {van}', { van: van.name })} closeLabel={t('shared.setup.close', 'Close')} onClose={onClose}>
      <form onSubmit={save} noValidate>
        <div className="body">
          <Text label={t('vans.report.what', 'What is wrong?')} value={text} onText={setText} maxLength={500} area autoFocus placeholder={t('vans.report.such', 'In the workshop until Friday')} />
          <Either t={t} name="may-new" may={may} onMay={setMay} />
          <p className="dvv-mut">
            {may
              ? t('vans.report.may', 'The drivers see it before they leave.')
              : rounds === 0
                ? t('vans.report.mustNot', 'It can go on no round until somebody here says “Fixed”. This is also the way to say that it is in the workshop.')
                : rounds === 1
                  ? t('vans.report.mustNot.one', 'It stands on 1 round, which then needs another van. It can leave again once somebody here says “Fixed”.')
                  : t('vans.report.mustNot.some', 'It stands on {n} rounds, which then need another van. It can leave again once somebody here says “Fixed”.', { n: rounds })}
          </p>
          {canPhoto ? (
            <div className="dvv-row dvv-wrap">
              <label className="dvv-btn" style={{ position: 'relative' }}>
                <Icon name="camera" />
                {photo === null ? t('vans.report.photo', 'Add a photo') : t('vans.report.photoOther', 'Another photo')}
                <input type="file" accept="image/png,image/jpeg" style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} onChange={(event) => setPhoto(event.target.files?.[0] ?? photo)} />
              </label>
              {photo === null ? null : (
                <>
                  <span className="dvv-mut dvv-any">{photo.name}</span>
                  <IconBtn icon="x" look="g" label={t('vans.report.photoNone', 'Without a photo')} onClick={() => setPhoto(null)} />
                </>
              )}
            </div>
          ) : null}
          {large ? (
            <p role="alert" className="dvv-in-danger">
              {t('vans.report.large', 'This photo is over 10 MB. Take a smaller one.')}
            </p>
          ) : null}
          {missing && text.trim() === '' ? (
            <p role="alert" className="dvv-in-danger">
              {t('vans.report.missing', 'Say in a few words what is wrong.')}
            </p>
          ) : null}
          {trouble === null ? null : <Refused title={trouble} />}
        </div>
        <footer>
          <Btn onClick={onClose}>{t('shared.setup.leave', 'Leave it')}</Btn>
          <Btn look="p" type="submit" icon="wrench" disabled={busy || large}>
            {t('vans.report', 'Report a fault')}
          </Btn>
        </footer>
      </form>
    </Over>
  );
}
