/** The driver's own round, stop by stop. Which step is on the screen is in the address, so the phone's back button goes one step back. */
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { GuideLink } from '../../shared/guide.tsx';
import { useNavigate, useParams } from '../../shared/host.ts';
import { wordsFor } from '../../shared/messages.ts';
import { roundName, type Named } from '../../shared/names.ts';
import { NotYet } from '../../shared/NotYet.tsx';
import { MY_ROUND, SHARED } from '../../strings/index.ts';
import { clockOf } from '../clock.ts';
import { CouldNotDeliver } from '../Failed.tsx';
import { Finished, FinishRound } from '../Finish.tsx';
import { HandOver } from '../HandOver.tsx';
import { LeftSomewhere } from '../Left.tsx';
import { Rounds, RoundScreen } from '../MyRound.tsx';
import { CallOffice, DoNotDeliver, End, Icon, Press, Refuse, Screen } from '../parts.tsx';
import { partsOf, to } from '../paths.ts';
import { canKeep } from '../phone.ts';
import { isEnded } from '../round.ts';
import { PinNote, StopScreen, type StepProps } from '../Stop.tsx';
import { type Driver, useDriver } from '../use-driver.ts';
import { useSeen } from '../use-seen.ts';
import { CheckVan, LoadVan, ReportFault, StartRound } from '../Van.tsx';
import { NotTaken, notTaken, Result, StoreEmptied, Waiting } from '../Waiting.tsx';

const t = wordsFor(SHARED, MY_ROUND);

/** What this phone was driving, so that a round given to somebody else is said and does not just vanish. */
interface Mine extends Named {
  id: string;
}

/**
 * How many things wait, noted outside the store they wait in: when the phone
 * has emptied that store, this still says so. Where both are gone, nobody can
 * know.
 */
const markOf = (person: string): string => `deliveries-waits:${person}`;
const mark = {
  read: (person: string): number | null => {
    try {
      const held = localStorage.getItem(markOf(person));
      return held === null ? null : Number(held);
    } catch {
      return null;
    }
  },
  write: (person: string, since: number | null): void => {
    try {
      if (since === null) localStorage.removeItem(markOf(person));
      else localStorage.setItem(markOf(person), String(since));
    } catch {
      // Without it the page still keeps and sends.
    }
  },
};

/** Since when things were lost with the phone's store; null while nothing was. */
function useEmptied({ phone }: Driver): [number | null, () => void] {
  const [emptied, setEmptied] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const { person, acts, lines } = phone;
  useEffect(() => {
    let on = true;
    void acts.ready.then(() => {
      if (!on) return;
      const since = mark.read(person);
      if (since !== null && acts.lines().length === 0) setEmptied(since);
      setReady(true);
    });
    return () => {
      on = false;
    };
  }, [acts, person]);
  const oldest = lines.find((line) => line.state === 'waiting' || line.state === 'sending')?.madeAt ?? null;
  useEffect(() => {
    if (ready && emptied === null) mark.write(person, oldest === null ? null : Date.parse(oldest));
  }, [ready, emptied, person, oldest]);
  return [
    emptied,
    () => {
      mark.write(person, null);
      setEmptied(null);
    },
  ];
}

/** Everything of the rounds taken off this phone once they are over and all of it has reached Adminium. */
function useCleared(driver: Driver): void {
  const { phone, rounds, loading, error, asOf } = driver;
  const idle = !loading && error === null && asOf === null && phone.waiting === 0 && !phone.lines.some((line) => line.state !== 'sent' && line.kind !== 'drive' && line.kind !== 'pin') && rounds.every((round) => round.over);
  const held = phone.lines.length + phone.photos.length;
  const { acts, pictures, drafts } = phone;
  useEffect(() => {
    if (!idle) return undefined;
    // A moment for the list of rounds to be read again after the last save.
    const timer = setTimeout(() => {
      void (async () => {
        if (held > 0) {
          await pictures.clear();
          await acts.clear();
        }
        for (const key of await drafts.keys()) if (key !== 'mine') await drafts.drop(key);
      })();
    }, 1500);
    return () => clearTimeout(timer);
  }, [idle, held, acts, pictures, drafts]);
}

/** The round that was on this phone and is not any more, though it was not over. */
function useTakenAway({ phone, rounds, loading, error, asOf }: Driver): [Mine | null, () => void] {
  const { drafts } = phone;
  const [mine, setMine] = useState<Mine | null>(null);
  const out = rounds.find((round) => round.state === 'out') ?? null;
  const [id, name, number] = [out?.id ?? null, out?.name ?? '', out?.number ?? null];
  useEffect(() => {
    void drafts.read<Mine>('mine').then((found) => setMine((had) => had ?? found));
  }, [drafts]);
  useEffect(() => {
    if (id === null) return;
    setMine({ id, name, number });
    void drafts.write('mine', { id, name, number });
  }, [drafts, id, name, number]);
  const over = mine !== null && rounds.some((round) => round.id === mine.id && round.state === 'done');
  const forget = (): void => {
    setMine(null);
    void drafts.drop('mine');
  };
  const latest = useRef(forget);
  latest.current = forget;
  useEffect(() => {
    if (over) latest.current();
  }, [over]);
  const gone = mine !== null && !loading && error === null && asOf === null && !rounds.some((round) => round.id === mine.id);
  return [gone ? mine : null, forget];
}

function MyRound(): ReactNode {
  const driver = useDriver();
  const go = useNavigate();
  const parts = partsOf(useParams({ strict: false })['_splat']);
  const [emptied, forgetEmptied] = useEmptied(driver);
  const [taken, forgetTaken] = useTakenAway(driver);
  useCleared(driver);
  const [result, setResult] = useState<{ line: string; stop: string | null; run: string } | null>(null);
  const { rounds } = driver;
  const active = rounds.filter((round) => round.state !== 'done');
  const [where, runId, what, stopId, ...step] = parts;
  const several = active.length > 1;
  const named = where === 'round' ? (rounds.find((round) => round.id === runId) ?? null) : null;
  const round = named ?? (several ? null : (active[0] ?? null));
  const stops = round === null ? [] : driver.stopsOf(round.id);
  const seen = useSeen(driver.phone.drafts, round?.id ?? null, stops, driver.stopsKnown && round !== null && driver.asOf === null);
  const stop = what === 'stop' && named !== null ? (stops.find((one) => one.id === stopId) ?? null) : null;

  // A stop called back while it was open: said over the page, whatever step that is on.
  const openedAs = useRef<{ id: string; recalled: boolean } | null>(null);
  if (stop === null) openedAs.current = null;
  else if (openedAs.current?.id !== stop.id) openedAs.current = { id: stop.id, recalled: stop.recalled };
  const heard = stop !== null && stop.recalled && !isEnded(stop) && openedAs.current?.recalled === false && !seen.knowsRecall(stop);

  const strip =
    result === null || what !== undefined ? null : (
      <Result
        t={t}
        driver={driver}
        lineId={result.line}
        stop={result.stop}
        onClose={() => setResult(null)}
        onCorrect={(id) => {
          setResult(null);
          const wrong = driver.stopsOf(result.run).find((one) => one.id === id);
          void go({ to: to.stop(result.run, id, wrong?.now === 'failed' ? 'fail' : 'hand', 'fix') });
        }}
      />
    );
  // Whoever goes on to the next thing is done with the last one.
  const goesOn = what !== undefined;
  useEffect(() => {
    if (goesOn) setResult(null);
  }, [goesOn]);

  if (emptied !== null) return <StoreEmptied t={t} driver={driver} at={emptied} onSeen={forgetEmptied} />;
  if (where === 'waiting') return <Waiting t={t} driver={driver} over={null} />;
  const title = t('myRound.title', 'My round');
  if (taken !== null) {
    return (
      <Screen
        t={t}
        driver={driver}
        title={title}
        back={false}
        foot={
          <>
            <CallOffice t={t} driver={driver} look="p w" />
            <Press look="w" icon="check" onClick={forgetTaken}>
              {t('myRound.seen', 'Seen')}
            </Press>
          </>
        }
      >
        <Refuse title={t('myRound.taken.title', '{round} is not your round any more.', { round: roundName(t, taken) })}>{t('myRound.taken.body', 'The office gave it to somebody else or took it back. Ask where the parcels go that are still in your van.')}</Refuse>
        <NotTaken t={t} driver={driver} lines={notTaken(driver)} />
      </Screen>
    );
  }
  if (driver.loading || driver.error !== null) return <Screen t={t} driver={driver} title={title} back={false} />;
  if (round === null) {
    if (several) return <Rounds t={t} driver={driver} rounds={active} />;
    const last = rounds.at(-1);
    if (last !== undefined) return <Finished t={t} driver={driver} round={last} over={null} />;
    return (
      <Screen t={t} driver={driver} title={title} back={false}>
        <NotTaken t={t} driver={driver} lines={notTaken(driver)} />
        <End icon="calendar" title={t('myRound.none', 'No round for you today')}>
          {t('myRound.none.body', 'When the office gives you one, it stands here.')}
        </End>
        <GuideLink t={t} guide="driver" held={driver.asOf !== null || driver.phone.offline || driver.phone.waiting > 0} />
      </Screen>
    );
  }
  if (round.state === 'done') return <Finished t={t} driver={driver} round={round} over={null} />;
  if (!driver.stopsKnown) return <Screen t={t} driver={{ ...driver, loading: true }} title={title} back={false} />;

  const recalled =
    !heard || stop === null ? null : (
      <div className="drv-over" role="dialog" aria-modal="true" aria-label={t('myRound.recalled.title', 'Do not deliver')}>
        <section>
          <div>
            <DoNotDeliver t={t} at={stop.changedAt === null ? '' : clockOf(stop.changedAt, driver.locale)} />
            <button
              type="button"
              autoFocus
              className="drv-btn w"
              onClick={() => {
                openedAs.current = { id: stop.id, recalled: true };
                seen.look(stop);
                void go({ to: to.stop(round.id, stop.id), replace: true });
              }}
            >
              <Icon name="check" />
              {t('myRound.seen', 'Seen')}
            </button>
          </div>
        </section>
      </div>
    );
  const props: StepProps = {
    t,
    driver,
    round,
    stops,
    seen,
    several,
    over: recalled ?? strip,
    step,
    finished: (line, at) => {
      setResult({ line: line.id, stop: at?.id ?? null, run: round.id });
      void go({ to: to.round(round.id), replace: true });
    },
  };
  if (named !== null) {
    if (what === 'stop') {
      if (stop === null) {
        return (
          <Screen t={t} driver={driver} title={title} back={to.round(round.id)}>
            <End icon="list-minus" title={t('myRound.stopGone', 'This stop is not on your round any more')} act={<Press icon="arrow-left" onClick={() => void go({ to: to.round(round.id) })}>{t('myRound.back', 'Back to my round')}</Press>}>
              {t('myRound.stopGone.body', 'If its parcel is in your van, bring it back.')}
            </End>
          </Screen>
        );
      }
      const [first, ...rest] = step;
      const given = { ...props, stop, step: rest };
      // Nothing is said at a door before the round has begun.
      if (round.state === 'out') {
        if (first === 'hand') return <HandOver key={stop.id} {...given} />;
        if (first === 'left') return <LeftSomewhere key={stop.id} {...given} />;
        if (first === 'fail') return <CouldNotDeliver key={stop.id} {...given} />;
        if (first === 'pin') return <PinNote key={stop.id} {...given} />;
      }
      return <StopScreen key={stop.id} {...given} />;
    }
    if (what === 'finish' && round.state === 'out') return <FinishRound {...props} />;
    if (round.state === 'ready') {
      if (what === 'van') return <CheckVan {...props} />;
      if (what === 'fault') return <ReportFault {...props} />;
      if (what === 'load') return <LoadVan {...props} />;
      if (what === 'start') return <StartRound {...props} />;
    }
  }
  return <RoundScreen {...props} />;
}

export default function MyRoundPage(): ReactNode {
  // Older than what this page keeps its saves with: it says so, and shows no round it could lose something of.
  if (!canKeep) return <NotYet t={t} title={t('myRound.title', 'My round')} />;
  return <MyRound />;
}
