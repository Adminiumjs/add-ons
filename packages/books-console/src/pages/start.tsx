/** START: where everything stands, what needs the person, and the way in for whoever has no books here yet. */
import { type ReactNode } from 'react';

import { useAsk, useAskAll, useWatch } from '../ask.ts';
import { useDoors, type Entry } from '../doors.ts';
import { count, localDay } from '../format.ts';
import { Button, Skeleton } from '../kit.ts';
import { accountOf, headlineOf, lastMonthOf, ownerOf, spanOf, writerOf, type Beside } from '../model.ts';
import type { BooksService } from '../service.ts';
import { Gate, Page, ReadOnly, useGo, useWhere, type OpenView, type View } from '../parts/gate.tsx';
import { Big, Card, Chip, Icon, Money, Name, Refusal, useWish } from '../parts/parts.tsx';
import { HeadWord } from '../parts/look.tsx';
import { useTalk } from '../parts/talk.tsx';
import { holdWords, ruleLook, ruleName, whatIs, whyNot } from '../parts/words-of.tsx';
import { openLines } from '../parts/accounts.ts';
import { useLookingAgain } from '../parts/again.tsx';
import { Choose } from './choose.tsx';
import { CompanyPage, SetupPage } from './company.tsx';
import { Guide } from './guide.tsx';
import { Settings } from './settings.tsx';

export function StartPage({ service }: { service: BooksService }): ReactNode {
  const { t } = useTalk();
  const [where] = useWhere();
  return (
    <Gate service={service} title={t('accounting')}>
      {(view) => {
        const { company } = view.state;
        const owner = ownerOf(view.state, service);
        const mine = company !== null && company.open && owner.mine ? { ...view, company } : null;
        if (where === 'choose') return <Choose {...view} />;
        if (where === 'guide' && service.guide !== undefined) return <Guide {...view} guide={service.guide} />;
        if (where === 'setup' && service.file !== undefined) return <SetupPage {...view} file={service.file} />;
        if (where === 'company') return mine === null ? <CompanyPage {...view} /> : <Settings {...mine} />;
        if (company !== null && company.open && !owner.mine) return <Elsewhere {...view} name={owner.name} addOn={owner.key} />;
        return mine === null ? <Nothing {...view} /> : <Standing {...mine} />;
      }}
    </Gate>
  );
}

/** The books are open through another add-on: only one of them has them. */
function Elsewhere({ service, name, addOn }: View & { name: string; addOn: string | null }): ReactNode {
  const { t } = useTalk();
  const go = useGo({ key: addOn ?? service.key });
  return (
    <Page title={t('accounting')}>
      <Big tone="info" icon="landmark" title={t('elsewhere', { a: name })} text={t('elsewhereText')} action={addOn === null ? null : <Button variant="primary" onClick={() => go('start')}>{t('openOther', { a: name })}</Button>} />
    </Page>
  );
}

function Nothing({ service, state, me }: View): ReactNode {
  const { t } = useTalk();
  const go = useGo(service);
  const ready = service.kind === 'file' ? writerOf(state, service)?.company != null : accountOf(state, service)?.signedIn === true;
  const closed = state.company !== null && !state.company.open ? state.company.name : null;
  const points = [['arrow-right', t('pointOneWay')], ['calendar', t('pointStart')], ['circle-help', t('pointStays')]] as const;
  return (
    <Page title={t('accounting')} sub={t('noneTitle')}>
      <Card>
        <div className="bc-two" style={{ gap: 30, padding: 10, alignItems: 'center' }}>
          <div style={{ display: 'grid', gap: 12, justifyItems: 'start' }}>
            <h2 className="bc-big">{t('noneTitle')}</h2>
            <p style={{ fontSize: 14 }}>{t('noneText')}</p>
            {closed === null ? null : <p className="bc-mut">{t('closedBefore', { c: closed })}</p>}
            {me.manage ? (
              <div className="bc-row bc-wrap">
                <Button variant="primary" onClick={() => (ready ? go('start', 'company') : go('start', 'choose'))}>{ready ? t('toCompany') : t('chooseBooks')}</Button>
                {ready ? <Button variant="ghost" onClick={() => go('start', 'choose')}>{t('otherBooks')}</Button> : null}
              </div>
            ) : (
              <p className="bc-mut">{t('ownerConnects')}</p>
            )}
          </div>
          <ul style={{ display: 'grid', gap: 14 }}>
            {points.map(([icon, text]) => (
              <li key={icon} className="bc-row bc-top"><Icon name={icon} /><span>{text}</span></li>
            ))}
          </ul>
        </div>
      </Card>
    </Page>
  );
}

/** So many of what needs a person stand on the first page; the rest are one press away. */
const SHOWN = 5;

function Standing(view: OpenView): ReactNode {
  const { service, state, company, me } = view;
  const talk = useTalk();
  const { t } = talk;
  const go = useGo(service);
  const doors = useDoors();
  const askAll = useAskAll();
  const { busy, error, wish } = useWish();
  const { counts } = company;
  const looking = useLookingAgain(company);
  const on = company.rules.filter((one) => one.gear !== 'off');
  const needs = useAsk(counts['needs-you'] > 0 && looking === 0 ? `entries needs-you ${company.id}` : null, () => doors.entries(company.id, 'needs-you'));
  const looks = useAsk(counts.waiting > 0 ? `entries waiting ${company.id}` : null, () => doors.entries(company.id, 'waiting'));
  const lines = useAsk(`lines ${company.id}`, () => doors.lines(company.id));
  // The last month against the books: what no entry says must not be hidden behind "all sent".
  // The server keeps the newest it was asked for, which costs a large shop seconds: one of today is not made again.
  const month = lastMonthOf(company.startDay, talk.today);
  const span = spanOf(month, company.startDay);
  const kept = company.compared !== null && company.compared.from === span.from && company.compared.to === span.to && localDay(company.compared.at) === talk.today ? company.compared : null;
  const proof = useAsk(kept === null && on.length > 0 && span.from <= talk.today && counts.sent > 0 ? `proof ${company.id} ${span.from}` : null, async () => {
    const { apps, say, undated } = await doors.proof(company.id, span, 1);
    const sum = (list: 'differ' | 'tried'): number => apps.reduce((all, app) => all + app.whole[list].count, 0);
    return { at: Date.now(), say, counts: { differ: sum('differ'), tried: sum('tried'), undated: undated.count } };
  });
  const compared = kept ?? proof.data;
  const beside: Beside | undefined = compared?.counts;
  const comparedAt = compared === undefined ? null : t('comparedAt', { m: talk.month(month), d: talk.dayAt(compared.at), t: talk.timeAt(compared.at) });
  const unmatched = openLines(service, lines.data?.lines ?? [], talk.tag).length > 0;
  const open = on.length === 0 ? 0 : openLines(service, lines.data?.lines ?? [], talk.tag).length;
  const moving = counts['on-its-way'] > 0;
  const { again } = useAsk('state', (some) => some.state());
  useWatch(moving && !company.byFile, again, 20);

  const headline = headlineOf(company, open, lines.data === undefined ? undefined : beside);
  const last = company.last?.sentAt == null ? null : { d: talk.dayAt(company.last.sentAt), t: talk.timeAt(company.last.sentAt) };
  const lastText = last === null ? undefined : t('lastSent', last);
  const home = service.home === undefined ? null : <Button onClick={() => window.open(service.home, '_blank', 'noopener')} iconLeft={<Icon name="external-link" size={15} />}>{t('openService', { s: service.name })}</Button>;
  const act = async (name: string, what: () => Promise<unknown>): Promise<void> => {
    if (await wish(name, what)) await askAll();
  };
  const toFiles = <Button onClick={() => go('files')}>{t('toFiles')}</Button>;
  const top = ((): ReactNode => {
    switch (headline) {
      case 'stopped': {
        const { title, text: said, tone, icon, way, yes } = holdWords(company, service.name, talk);
        // Which setting it is, only the service's own words say.
        const text = company.hold === 'setting' && service.before !== undefined ? `${t(service.before.text)} ${said}` : said;
        const action = way === 'none' ? null : way === 'go-on' ? (
          me.manage ? <Button variant="primary" loading={busy === 'go-on'} onClick={() => void act('go-on', () => doors.goOn(company.id, company.hold!))}>{t(yes)}</Button> : null
        ) : me.connect ? (
          way === 'guide' ? <Button variant="primary" onClick={() => go('start', 'guide')}>{t('openGuide')}</Button> : <Button variant="primary" loading={busy === 'sign-in'} onClick={() => void wish('sign-in', async () => window.location.assign((await doors.signIn(service.key)).url))}>{t('signInTo', { s: service.name })}</Button>
        ) : null;
        const server = company.hold === 'copied' || company.holdAbout !== null ? ` ${t('thisServer', { a: state.server.address ?? state.server.name, n: state.server.name })}` : '';
        const waits = counts.waiting + counts['needs-you'] + counts['on-its-way'];
        return <Big tone={tone} icon={icon} title={title} text={`${text}${server}${waits === 0 ? '' : ` ${t('soManyWait', { n: waits })}`}${way !== 'none' && action === null ? ` ${t('ownerMust')}` : ''}`} action={action} />;
      }
      case 'needs':
        if (looking > 0) return <Big tone="neutral" icon="clock" title={t('againTitle', { n: looking })} text={t('againText')} />;
        return <Big tone="warn" icon="circle-alert" title={t('needYou', { n: counts['needs-you'] })} text={last === null ? t('notInBooksYet', { k: counts['needs-you'] + counts.waiting + counts['on-its-way'] }) : t('sentAndNot', { n: counts.sent, k: counts['needs-you'] + counts.waiting + counts['on-its-way'], ...last })} />;
      case 'look':
        return <Big tone="info" icon="eye" title={counts.waiting > 0 ? t('toLookAt', { n: counts.waiting }) : t('somethingToSee')} text={counts.waiting > 0 ? t('toLookAtText') : t('somethingToSeeText')} />;
      case 'moving':
        if (company.byFile) return <Big tone="accent" icon="file-text" title={t('nextFiles', { n: counts['on-its-way'] })} text={t('nextFilesText')} action={toFiles} />;
        return <Big tone="neutral" icon="send" title={t('onTheWay', { n: counts['on-its-way'] })} text={t('onTheWayText', { s: service.name })} />;
      case 'off':
        return <Big tone="accent" icon="sliders-horizontal" title={t('allOff')} text={t('allOffText')} action={<Button variant="primary" onClick={() => go(unmatched ? 'matching' : 'switches')}>{unmatched ? t('toMatching') : t('toSwitches')}</Button>} />;
      case 'no-app':
        // Nothing to switch on, so nothing to press either.
        return <Big tone="neutral" icon="clock" title={t('noRules')} text={t('noRulesText')} />;
      case 'nothing-yet':
        return <Big tone="neutral" icon="clock" title={t('nothingYet')} text={t('nothingYetText')} />;
      case 'all-sent':
        if (company.byFile) return <Big tone="pos" icon="file-check" title={t('allInFiles')} text={t('allInFilesText')} action={toFiles} />;
        return <Big tone="pos" icon="circle-check" title={t('allSent')} text={lastText} action={home} />;
      default:
        return (compared === undefined && proof.error === undefined) || (lines.data === undefined && lines.error === undefined) ? <Card><div role="status"><b>{t('comparing')}</b><p className="bc-mut">{t('comparingMonth')}</p></div><Skeleton height={26} width="40%" /></Card> : <Big tone="neutral" icon="circle-check" title={t('nothingWaits')} text={t('nothingWaitsText')} action={home} />;
    }
  })();

  // Where nothing but an account is missing, choosing accounts puts all of them right at once.
  const first = open > 0 && needs.data !== undefined && needs.data.entries.length > 0 && needs.data.entries.every((one) => one.code === 'no-match');
  const accounts = open > 0 ? [<Todo key="lines" icon="arrow-left-right" tone="warn" title={t('openLines', { n: open })} text={t('openLinesText')}><Button variant={first ? 'primary' : 'secondary'} onClick={() => go('matching')}>{t('toMatching')}</Button></Todo>] : [];
  // The first of them is the one to press; the others are as quiet as what can wait.
  const entryRow = (entry: Entry, at: number): ReactNode => {
    const look = entry.state === 'prepared';
    return (
      <Todo key={entry.id} icon={look ? 'eye' : 'circle-alert'} tone={look ? 'info' : 'warn'} title={look && entry.kind === 'takings' ? talk.say(entry.app === null ? 'dayToLookAt' : 'dayOfApp', { w: talk.weekday(entry.day), d: talk.day(entry.day), a: <Name>{entry.app}</Name> }) : whatIs(entry, talk)} text={<>{<Money minor={entry.total} currency={entry.currency} decimals={entry.decimals} strong />}{entry.say === null ? null : <>. {whyNot(service, entry, talk.tag)}</>}</>}>
        <Button variant={look || first || at > 0 ? 'secondary' : 'primary'} onClick={() => go('documents', 'entry', entry.id)}>{look ? t('lookAtIt') : t('seeWhat')}</Button>
      </Todo>
    );
  };
  const asked = company.questions.filter((one) => one.needed !== null && one.answer === null && on.some((rule) => rule.waits.includes(one.question)));
  const todos: ReactNode[] = [
    ...(first ? accounts : []),
    ...(needs.data?.entries ?? []).slice(0, SHOWN).map(entryRow),
    ...(counts['needs-you'] > SHOWN && looking === 0 ? [<Todo key="needs" icon="circle-alert" tone="warn" title={t('allThatNeed', { n: counts['needs-you'] })}><Button onClick={() => go('documents', 'in', 'needs-you')}>{t('seeAll')}</Button></Todo>] : []),
    ...(first ? [] : accounts),
    ...(asked.length > 0 ? [<Todo key="asked" icon="circle-help" tone="warn" title={t('askedTitle')} text={t('askedText')}><Button onClick={() => go('switches')}>{t('toSwitches')}</Button></Todo>] : []),
    ...(looks.data?.entries ?? []).slice(0, SHOWN).map(entryRow),
    ...(counts.waiting > SHOWN ? [<Todo key="looks" icon="eye" tone="info" title={t('allToLookAt', { n: counts.waiting })}><Button onClick={() => go('documents', 'in', 'waiting')}>{t('seeAll')}</Button></Todo>] : []),
    ...(counts.changed > 0 ? [<Todo key="changed" icon="pencil" tone="warn" title={t('changedSince', { n: counts.changed })} text={t('changedSinceText')}><Button onClick={() => go('documents', 'in', 'changed')}>{t('seeAll')}</Button></Todo>] : []),
    ...(beside !== undefined && beside.differ + beside.tried + beside.undated > 0 ? [<Todo key="beside" icon="scale" tone="warn" title={t('besideTitle')} text={<>{compared?.say}<div className="bc-small">{comparedAt}</div></>}><Button onClick={() => go('documents', 'compare', month)}>{t('compare')}</Button></Todo>] : []),
    ...(company.trouble !== null && company.hold === null ? [<Todo key="trouble" icon="hourglass" tone="info" title={t('slow', { s: service.name })} text={t('slowText')} />] : []),
  ];

  return (
    <Page title={t('accounting')} sub={`${service.name} · ${company.name}`} actions={<Button variant="ghost" onClick={() => go('start', 'company')} iconLeft={<Icon name="settings" size={15} />}><HeadWord>{t('settings')}</HeadWord></Button>}>
      {top}
      <Refusal error={error} />
      {needs.data === undefined && needs.error === undefined && counts['needs-you'] > 0 ? <Card><Skeleton height={18} /><Skeleton height={18} width="70%" /></Card> : null}
      {todos.length === 0 ? null : <section className="bc-card bc-flat" aria-label={t('forYou')}><ul>{todos}</ul></section>}
      <div className="bc-three">
        <Stat label={t('statSent')} value={counts.sent} hint={t('since', { d: talk.day(company.startDay) })} onOpen={() => go('documents', 'in', 'sent')} />
        <Stat label={t('statNotYet')} value={counts['needs-you'] + counts.waiting + counts['on-its-way']} hint={t(company.byFile ? 'statFileText' : 'statNotYetText', { a: counts['needs-you'], b: counts.waiting, c: counts['on-its-way'] })} onOpen={() => go('documents')} />
        <Stat label={t('listOut')} value={counts['left-out']} hint={t('statOutText')} onOpen={() => go('documents', 'in', 'left-out')} />
      </div>
      {comparedAt === null || (beside !== undefined && beside.differ + beside.tried + beside.undated > 0) ? null : <p className="bc-mut bc-small">{comparedAt}: {compared?.say} <button type="button" className="bc-link" onClick={() => go('documents', 'compare', month)}>{t('compare')}</button></p>}
      {company.rules.length === 0 ? null : <section className="bc-card bc-flat" aria-label={t('switches')}>
        <ul>
          {company.rules.filter((one) => one.words.key !== 'corrections').map((rule) => {
            const look = ruleLook(rule);
            return (
              <li key={rule.rule} className="bc-line bc-row" style={{ paddingBlock: 11 }}>
                <Icon name={look.icon} className="bc-ink-neutral" />
                <div className="bc-grow"><b>{rule.words.app === null ? ruleName(rule, talk) : <Name>{rule.words.app}</Name>}</b><div className="bc-mut">{t(rule.words.key === 'days' ? 'ruleDaysHere' : look.does)}</div></div>
                {rule.gear === 'self' ? <Chip tone="pos">{t('gearSelfSays')}</Chip> : rule.gear === 'first' ? <Chip tone="info">{t('gearFirstSays')}</Chip> : <Chip tone="neutral">{t('gearOff')}</Chip>}
              </li>
            );
          })}
        </ul>
      </section>}
      <ReadOnly me={me} />
    </Page>
  );
}

function Stat({ label, value, hint, onOpen }: { label: string; value: number; hint: string; onOpen: () => void }): ReactNode {
  const { tag } = useTalk();
  return (
    <Card>
      <div>
        <button type="button" className="bc-link" onClick={onOpen}>{label}</button>
        <div className="bc-big bc-f">{count(value, tag)}</div>
        <div className="bc-mut bc-small">{hint}</div>
      </div>
    </Card>
  );
}

export function Todo({ icon, tone, title, text, children }: { icon: string; tone: 'warn' | 'info'; title: ReactNode; text?: ReactNode; children?: ReactNode }): ReactNode {
  return (
    <li className="bc-line bc-row bc-top bc-wrap">
      <Icon name={icon} size={19} className={`bc-ink-${tone}`} style={{ marginTop: 1 }} />
      <div className="bc-wide"><b style={{ fontSize: 14 }}>{title}</b>{text === undefined ? null : <div className="bc-mut">{text}</div>}</div>
      {children === undefined ? null : <div className="bc-acts bc-row">{children}</div>}
    </li>
  );
}
