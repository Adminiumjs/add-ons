/** Absences of somebody nobody here is linked to yet: say who it is once, and the rows are theirs, now and from then on. */
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { Combobox, useLocaleTag, type AddOnTranslate } from '../../shared/host.ts';
import { semicolon } from '../../shared/marks.ts';
import { useSaid } from '../../shared/PageFrame.tsx';
import { PEOPLE } from '../../shared/paths.ts';
import { dayIn } from '../../../shared/time.ts';
import { Btn } from '../../hours/parts.tsx';
import { spanIn } from '../../hours/say.ts';
import { Banner } from '../../week/parts.tsx';
import { here } from '../crew.ts';
import { maybeSame, shortOf } from '../names.ts';
import { useCrew } from '../use-crew.ts';
import { itIs, unknownAway, type Unknown } from './away.ts';
import { SetupFrame } from './frame.tsx';

export function AwayWho({ t }: { t: AddOnTranslate }): ReactNode {
  const read = useCrew(t);
  const span = spanIn(useLocaleTag());
  const [said, speak] = useSaid();
  const [found, setFound] = useState<readonly Unknown[] | null>(null);
  const [chosen, setChosen] = useState<Readonly<Record<string, string>>>({});
  const [trouble, setTrouble] = useState<string | null>(null);
  const { ports, allowed } = read;
  const load = useCallback((): Promise<void> => unknownAway(ports).then(setFound, () => setFound([])), [ports]);
  useEffect(() => {
    if (allowed) void load();
  }, [allowed, load]);

  return (
    <SetupFrame t={t} read={read} title={t('setup.awayWho.title', 'Away, but who?')} backTo={PEOPLE} said={said} testId="staff-rota-away-who">
      {(crew) => {
        const people = crew.people.filter((one) => one.active && here(one).length > 0);
        return (
          <>
            <p>{t('setup.awayWho.what', 'These absences came from another app, for somebody it knows and the rota does not. Say who it is once. Why somebody is away is not told here.')}</p>
            {trouble === null ? null : (
              <Banner tone="danger" icon="triangle-alert" alert>
                {trouble}
              </Banner>
            )}
            {found === null ? null : found.length === 0 ? (
              <Banner tone="pos" icon="check">
                {t('setup.awayWho.none', 'Nobody is missing: every absence has its person.')}
              </Banner>
            ) : (
              <ul className="srh-card">
                {found.map((one) => {
                  // The one with the same name stands there already; it still takes a press.
                  const guess = people.find((person) => one.who !== '' && maybeSame({ full: one.who, short: shortOf(one.who) }, { full: person.full, short: person.short }))?.id ?? null;
                  const value = chosen[one.key] ?? guess;
                  const person = people.find((each) => each.id === value);
                  return (
                    <li key={one.key} className="srh-q" data-part="unknown">
                      <div className="srh-row" style={{ gap: 14 }}>
                        <div className="srh-grow">
                          <b>{one.who === '' ? t('setup.awayWho.noName', 'Without a name') : one.who}</b>
                          <p className="srh-mut">{one.rows.map((row) => span(dayIn(row['first_day']) ?? '', dayIn(row['last_day']) ?? '', true)).join(semicolon(t))}</p>
                        </div>
                        <div style={{ width: 240, maxWidth: '100%' }}>
                          <Combobox options={people.map((each) => ({ value: each.id, label: each.short, ...(each.full === '' ? {} : { description: each.full }) }))} value={value} placeholder={t('setup.awayWho.choose', 'Who is it?')} aria-label={t('setup.awayWho.is', 'Who is {name}?', { name: one.who })} emptyText={t('setup.noneFound', 'Nobody by that name.')} onValueChange={(next) => setChosen((now) => ({ ...now, [one.key]: next ?? '' }))} />
                        </div>
                        <Btn
                          main
                          disabled={read.busy || person === undefined}
                          onClick={() =>
                            void read.run(() => itIs(ports, one, person!)).then(async (refused) => {
                              setTrouble(refused);
                              await load();
                              if (refused === null) speak(t('setup.awayWho.said', 'Kept: {who} is {name}.', { who: one.who, name: person!.short }));
                            })
                          }
                        >
                          {t('setup.awayWho.yes', 'That is who it is')}
                        </Btn>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        );
      }}
    </SetupFrame>
  );
}
