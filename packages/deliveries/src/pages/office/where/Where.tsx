/** "Where is my order", for whoever picks up the phone: a reference in, a state out. No name, no address, no phone stands here, because none is read. */
import { useEffect, useState, type ReactNode } from 'react';

import { PageFrame, useSaid } from '../../shared/PageFrame.tsx';
import type { AddOnTranslate, DataError } from '../../shared/host.ts';
import { joined, sentences, stop as ended } from '../../shared/marks.ts';
import { findStops } from '../common/load.ts';
import { Look } from '../common/look.tsx';
import { Empty, Icon, Num, Refused, StopChip, useSize } from '../common/parts.tsx';
import { refusalOf } from '../common/ports.ts';
import type { Stop } from '../common/rows.ts';
import { outcomeOf, useSay, type Say } from '../common/say.ts';
import { refusedWords } from '../common/use-office.ts';
import { usePorts } from '../common/use-ports.ts';

/** What can be read out to the customer. */
export function answerFor(t: AddOnTranslate, say: Say, stop: Stop): string {
  const outcome = outcomeOf(t, null, stop, say.locale);
  const at = stop.endedAt === null ? '' : say.moment(stop.endedAt);
  if (stop.state === 'delivered') return joined(t, outcome, at);
  if (stop.state === 'failed') return sentences(t, joined(t, outcome, at) + ended(t), stop.againOn === null ? t('where.noNewDay', 'It has no new day yet.') : t('where.again', 'It comes again on {day}.', { day: say.day(stop.againOn) }));
  if (stop.state === 'cancelled' || stop.state === 'withdrawn' || stop.stage === 'stopped') return t('where.notComing', 'It is not being delivered.');
  const day = stop.runDay ?? stop.againOn;
  if (stop.state === 'in_doubt') return t('where.checking', 'It is not delivered yet. The shop is asking the driver.');
  if (stop.state === 'on_way') return t('where.onWay', 'The driver is on the way there now.');
  if (day === null) return t('where.noDay', 'It has no day yet.');
  if (stop.stage === 'onVan') return stop.from === null || stop.to === null ? t('where.onVan', 'It is on the van today.') : t('where.onVanWindow', 'It is on the van, and comes between {window}.', { window: say.span(stop.from, stop.to) });
  return stop.from === null || stop.to === null ? t('where.day', 'It is to come on {day}.', { day: say.day(day) }) : t('where.dayWindow', 'It is to come on {day}, {window}.', { day: say.day(day), window: say.span(stop.from, stop.to) });
}

export function Where({ t, asked }: { t: AddOnTranslate; asked: string }): ReactNode {
  const say = useSay();
  const ports = usePorts();
  const [said, tell] = useSaid();
  const [box, size] = useSize();
  const [typed, setTyped] = useState(asked);
  const [found, setFound] = useState<{ words: string; stops: readonly Stop[] } | null>(null);
  const [error, setError] = useState<DataError | null>(null);
  const words = typed.trim();
  useEffect(() => {
    if (words.length < 2) return setFound(null);
    let here = true;
    let timer: ReturnType<typeof setTimeout>;
    let told = false;
    const look = (): void => {
      findStops(ports, words, ['reference']).then(
        (stops) => {
          if (!here) return;
          // The one with exactly this number stands first.
          const sorted = [...stops].sort((a, b) => Number(b.reference.toLowerCase() === words.toLowerCase()) - Number(a.reference.toLowerCase() === words.toLowerCase()));
          setFound({ words, stops: sorted });
          setError(null);
          if (!told) tell(sorted[0] === undefined ? t('where.nothing', 'No delivery has this number.') : answerFor(t, say, sorted[0]));
          told = true;
          // The call goes on, and so does the van.
          timer = setTimeout(look, 30_000);
        },
        (caught: unknown) => here && setError(refusalOf(caught)),
      );
    };
    timer = setTimeout(look, 250);
    return () => {
      here = false;
      clearTimeout(timer);
    };
    // `tell` and `say` are new on each draw; what is asked depends on the words alone.
  }, [ports, words]);
  return (
    <PageFrame t={t} title={t('where.title', 'Where is it')} status={said} width="content" testId="deliveries-where">
      <div ref={box} className={`dvo dvo-${size}`}>
        <Look />
        <div className="dvo-search">
          <Icon name="search" size={18} />
          <input type="search" className="dvo-in" style={{ minHeight: 48, fontSize: 17, paddingInlineStart: 42 }} autoFocus aria-label={t('where.number', 'Number of the order')} placeholder={t('where.number', 'Number of the order')} value={typed} onChange={(event) => setTyped(event.target.value)} onKeyDown={(event) => event.key === 'Escape' && setTyped('')} />
        </div>
        {error === null ? null : <Refused title={t('where.failed', 'This could not be looked up.')}>{refusedWords(t, error)}</Refused>}
        {found === null || found.words !== words ? (
          words.length < 2 ? <p className="dvo-mut">{t('where.hint', 'Ask for the number of the order. Names and addresses are not shown here.')}</p> : null
        ) : found.stops.length === 0 ? (
          <section className="dvo-card">
            <Empty icon="search" title={t('where.nothing', 'No delivery has this number.')}>
              {t('where.nothing.body', 'It may not be packed yet, or it is collected or sent another way.')}
            </Empty>
          </section>
        ) : (
          found.stops.map((stop) => (
            <section key={stop.id} className="dvo-card dvo-col" style={{ padding: '16px 18px', gap: 8 }} data-found={stop.reference}>
              <div className="dvo-row dvo-wrap">
                <h2 className="dvo-h">
                  <Num strong>{stop.reference}</Num>
                </h2>
                <StopChip t={t} state={stop.state} recalled={stop.stage === 'stopped' && stop.state !== 'cancelled'} />
                <span className="dvo-mut dvo-grow dvo-end">
                  <bdi>{stop.town}</bdi>
                </span>
              </div>
              <p style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.35 }}>{answerFor(t, say, stop)}</p>
            </section>
          ))
        )}
      </div>
    </PageFrame>
  );
}
