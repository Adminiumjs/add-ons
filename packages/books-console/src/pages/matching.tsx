/** MATCHING: every line an app can have, and the account and tax code it goes to. Each choice is kept as it is made. */
import { useRef, useState, type ReactNode } from 'react';

import { useAsk, useAskAll } from '../ask.ts';
import { useDoors, type BooksLine, type BooksLists } from '../doors.ts';
import { ownWay } from '../format.ts';
import { Alert, Button, Combobox, EmptyState, Input, SegmentedControl, Select } from '../kit.ts';
import { codeGone, codesFor, fits, GROUPS, isMatched } from '../model.ts';
import { openLines, useAccounts } from '../parts/accounts.ts';
import { LookingAgain } from '../parts/again.tsx';
import type { AccountsHelp, BooksService } from '../service.ts';
import { Loading, NoView, OpenGate, Page, ReadOnly, usePath, useGo, useWhere, type OpenView } from '../parts/gate.tsx';
import { Chip, CopyButton, Heading, Icon, Card, Refusal, useWish } from '../parts/parts.tsx';
import { Sides } from '../parts/sides.tsx';
import { useTalk } from '../parts/talk.tsx';
import { codeName } from '../parts/words-of.tsx';
import type { WordKey } from '../words/index.ts';

export function MatchingPage({ service }: { service: BooksService }): ReactNode {
  const { t } = useTalk();
  const [where] = useWhere();
  return <OpenGate service={service} title={t('matching')}>{(view) => (where === 'example' ? <Example {...view} /> : <Matching {...view} />)}</OpenGate>;
}

const GROUP_WORDS: Readonly<Record<(typeof GROUPS)[number], WordKey>> = { sales: 'groupSales', debts: 'groupDebts', money: 'groupMoney' };

function Matching(view: OpenView): ReactNode {
  const { service, company, me } = view;
  const talk = useTalk();
  const { t } = talk;
  const doors = useDoors();
  const go = useGo(service);
  const askAll = useAskAll();
  const lines = useAsk(`lines ${company.id}`, () => doors.lines(company.id));
  const lists = useAsk(me.manage && company.open ? `lists ${company.id}` : null, () => doors.lists(company.id));
  const { busy, error, wish } = useWish();
  /** One after the other: whoever types fast is at the next line before this one is answered. */
  const before = useRef<Promise<void>>(Promise.resolve());
  const [failed, setFailed] = useState<string | null>(null);
  const help = useAccounts(view, lines.data?.lines);
  if (lines.data === undefined) return lines.error === undefined ? <Loading title={t('matching')} /> : <NoView title={t('matching')} error={lines.error} again={lines.again} />;
  const all = lines.data.lines;
  const handOf = (line: BooksLine): string | null => service.file?.byHand(line, talk.tag) ?? null;
  // A file's codes are the add-on's own, and all of them are there.
  const gone = (line: BooksLine): boolean => service.kind === 'service' && lists.data !== undefined && codeGone(line, lists.data);
  const open = [...openLines(service, all, talk.tag), ...all.filter((one) => isMatched(one) && gone(one))];
  const needed = all.filter((one) => handOf(one) === null).length;
  const usual = open.flatMap((line) => {
    const one = help.usual(line);
    return one === null ? [] : [{ line: line.line, ...one }];
  });
  const keep = (line: BooksLine, account: string | null, taxCode: string | null): void => {
    before.current = before.current.then(async () => {
      const went = await wish(line.line, () => doors.match(company.id, [{ line: line.line, account, taxCode }]));
      setFailed(went ? null : line.line);
      if (went) await askAll();
    });
  };
  const accountOf = (id: string | null): string => {
    const found = lists.data?.accounts.find((one) => one.id === id);
    return id === null ? t('noAccountYet') : found === undefined ? id : [found.code, found.name].filter((one) => one !== null && one !== '').join(' ');
  };
  const codeOf = (line: BooksLine): string => (line.taxed ? (line.taxCode === null ? t('noCodeYet') : codeName(service, line.taxCode, lists.data?.taxCodes, talk)) : t('noTax'));
  const nameOf = (line: BooksLine): string => `${talk.line(line.line)}${line.words.app === null ? '' : ` · ${line.words.app}`}`;
  const forCopy = GROUPS.flatMap((group) => [`${t(GROUP_WORDS[group])}`, ...all.filter((one) => one.group === group).map((one) => `${nameOf(one)}\t${handOf(one) ?? `${accountOf(one.account)}\t${codeOf(one)}`}`), '']).join('\n');
  const cards = company.questions.find((one) => one.question === 'cards-tax');
  return (
    <Page title={t('matching')} sub={`${service.name} · ${company.name}`} actions={all.length === 0 ? undefined : <CopyButton label={t('copyList')} text={forCopy} head />}>
      {all.length === 0 ? (
        <Card><EmptyState title={t('noLines')} body={t('noLinesText')} /></Card>
      ) : open.length > 0 ? (
        <Alert tone="warn" title={t('soManyMatched', { a: needed - open.length, b: needed })} body={t('openLinesText')} />
      ) : (
        <Alert tone="pos" title={t('allMatched', { b: needed })} body={t('changeCounts')} />
      )}
      <LookingAgain company={company} />
      {usual.length === 0 || !me.manage || lists.data === undefined ? null : (
        <Card>
          <div className="bc-row bc-wrap">
            <p className="bc-wide">{help.usualText}</p>
            <Button loading={busy === 'usual'} onClick={() => void wish('usual', () => doors.match(company.id, usual)).then(async (went) => { setFailed(null); if (went) await askAll(); })}>{help.usualWord}</Button>
          </div>
          {busy === null && failed === null ? <Refusal error={error} /> : null}
        </Card>
      )}
      {lists.error === undefined ? null : (
        <div className="bc-row bc-wrap"><div className="bc-wide"><Refusal error={lists.error} /></div><Button onClick={() => void lists.again()}>{t('readAgain')}</Button></div>
      )}
      <ReadOnly me={me} />
      {GROUPS.map((group) => {
        const mine = all.filter((one) => one.group === group);
        if (mine.length === 0) return null;
        return (
          <section key={group} className="bc-card" aria-label={t(GROUP_WORDS[group])}>
            <h2 className="bc-h2" style={{ padding: '15px 20px 11px' }}>{t(GROUP_WORDS[group])}</h2>
            <table className="bc-lines">
              <thead><tr><th scope="col" style={{ width: '30%' }}>{t('inAdminium')}</th><th scope="col">{t('accountIn', { s: service.name })}</th><th scope="col" style={{ width: service.kind === 'file' ? '34%' : '24%' }}>{t('tax')}</th><th scope="col" style={{ width: 96 }}><span className="bc-hidden">{t('state')}</span></th></tr></thead>
              <tbody>
                {mine.map((line) => (
                  <Line key={line.line} line={line} lists={lists.data} group={group} name={nameOf(line)} shown={accountOf(line.account)} code={codeOf(line)} typed={company.byFile} hand={handOf(line)} refuse={help.refuse} gone={gone(line)} taxName={(id) => (service.file === undefined && service.ownCodes?.[id] === undefined ? null : codeName(service, id, lists.data?.taxCodes, talk))} may={me.manage && lists.data !== undefined} busy={busy === line.line} error={failed === line.line ? error : undefined} keep={(account, taxCode) => keep(line, account, taxCode)} />
                ))}
              </tbody>
            </table>
            {group === 'debts' && cards !== undefined ? <CardsTax {...view} /> : null}
            {group === 'money' ? <p className="bc-over bc-mut" style={{ padding: '13px 20px' }}><b style={{ color: 'var(--fg)' }}>{t('whyHolding')}</b> {t('whyHoldingText')}{service.holding === undefined ? null : <> {t(service.holding)}</>}</p> : null}
          </section>
        );
      })}
      {me.manage && lists.data !== undefined && service.kind === 'service' ? <p className="bc-mut">{t('notThere', { s: service.name })} <button type="button" className="bc-link" onClick={() => void lists.again()}>{t('readAgain')}</button></p> : null}
      {all.length === 0 ? null : (
        <div className="bc-row bc-wrap">
          <Button variant="primary" onClick={() => go('matching', 'example')}>{t('lookAtExample')}</Button>
          <span className="bc-mut">{t('everyKept')}</span>
        </div>
      )}
      {service.kind !== 'file' ? null : service.file === undefined || (help.Last === null && !me.connect) ? <p className="bc-mut">{t('adviserMustSay')}</p> : all.some(isMatched) ? help.Last : null}
      <span role="status" className="bc-hidden">{busy === null && error === undefined ? '' : busy === null ? t('wrongTitle') : t('saving')}</span>
    </Page>
  );
}

function Line({ line, lists, group, name, shown, code, typed, hand, gone, refuse, taxName, may, busy, error, keep }: { line: BooksLine; lists: BooksLists | undefined; group: string; name: string; shown: string; code: string; typed: boolean; hand: string | null; gone: boolean; refuse: AccountsHelp['refuse']; taxName: (id: string) => string | null; may: boolean; busy: boolean; error: unknown; keep: (account: string | null, taxCode: string | null) => void }): ReactNode {
  const talk = useTalk();
  const { t } = talk;
  /** Chosen, and not kept yet: a taxed line is kept once both are known. */
  const [draft, setDraft] = useState<string | null>(null);
  /** An account that will not do: it stays in its field, with why, and is not kept. */
  const [wrong, setWrong] = useState<string | null>(null);
  const account = draft ?? line.account;
  const offered = lists === undefined ? [] : codesFor(line, lists);
  const codes = account === null ? offered : offered.filter((one) => refuse(line, account, one.id) === null);
  const none = line.taxed && lists !== undefined && offered.length === 0;
  const choose = (id: string | null): void => {
    if (id === null || id === '') {
      setDraft(null);
      setWrong(null);
      if (line.account !== null) keep(null, null);
      return;
    }
    const why = line.taxed ? offered.map((one) => refuse(line, id, one.id)) : [refuse(line, id, null)];
    const no = why.length === 0 || why.some((one) => one === null) ? null : why[0]!;
    setWrong(no);
    if (no !== null) return setDraft(null);
    if (!line.taxed) return keep(id, null);
    const mine = offered.filter((_, at) => why[at] === null);
    // Taken unasked only where nothing is to be decided: it has the line's own rate, or the account leaves no other.
    const only = mine.length === 1 && ((line.rateBp !== null && mine[0]!.rateBp === line.rateBp) || mine.length < offered.length) ? mine[0] : undefined;
    const kept = mine.find((one) => one.id === line.taxCode) ?? only;
    if (kept === undefined) return setDraft(id);
    setDraft(null);
    keep(id, kept.id);
  };
  const ok = isMatched(line) && !gone && draft === null && wrong === null;
  const by = lists?.accounts.filter((one) => fits(group, one.use)) ?? [];
  const other = lists?.accounts.filter((one) => !fits(group, one.use)) ?? [];
  const nameOf = (one: BooksLists['accounts'][number]): string => ownWay([one.code, one.name].filter((part) => part !== null).join(' '), talk.tag);
  const options = [...by.map((one) => ({ value: one.id, label: nameOf(one) })), ...other.map((one) => ({ value: one.id, label: nameOf(one), description: t('otherKind') }))];
  if (hand !== null) {
    return (
      <tr>
        <td><b>{talk.line(line.line)}</b><div className="bc-mut bc-small">{line.words.app ?? t('everyApp')}</div></td>
        <td colSpan={2} className="bc-mut">{hand}</td>
        <td><Chip tone="neutral">{t('byHand')}</Chip></td>
      </tr>
    );
  }
  if (account !== null && !options.some((one) => one.value === account)) options.unshift({ value: account, label: typed ? account : t('accountGone', { a: account }) });
  return (
    <tr>
      <td><b>{talk.line(line.line)}</b><div className="bc-mut bc-small">{line.words.app ?? t('everyApp')}</div></td>
      <td>
        {!may ? <span className="bc-any">{shown}</span> : typed ? <Typed key={line.account ?? ''} value={line.account ?? ''} label={t('accountFor', { l: name })} keep={choose} /> : <Combobox options={options} value={account} onValueChange={choose} emptyText={t('noSuchAccount')} placeholder={t('chooseAccount')} disabled={busy} error={!ok} aria-label={t('accountFor', { l: name })} />}
        {none ? <p className="bc-small bc-ink-warn" style={{ marginTop: 5 }}>{t('noCode', { p: line.rateBp === null ? '?' : talk.rate(line.rateBp) })}</p> : null}
        {wrong === null ? null : <p role="alert" className="bc-small bc-ink-danger" style={{ marginTop: 5 }}>{wrong}</p>}
        {error === undefined ? null : <div style={{ marginTop: 6 }}><Refusal error={error} /></div>}
      </td>
      <td>
        {!line.taxed ? <span className="bc-mut">{t('noTax')}</span> : !may ? <span>{code}</span> : (
          <Select
            aria-label={t('taxFor', { l: name })}
            value={gone ? '' : (line.taxCode ?? '')}
            disabled={busy || account === null || none}
            options={[{ value: '', label: t('chooseCode'), disabled: true }, ...codes.map((one) => ({ value: one.id, label: taxName(one.id) ?? ownWay(one.rateBp === null ? one.name : `${one.name} · ${talk.rate(one.rateBp)}`, talk.tag) }))]}
            onChange={(event) => {
              if (account === null) return;
              setDraft(null);
              keep(account, event.target.value);
            }}
          />
        )}
      </td>
      <td>{ok ? <span className="bc-row" style={{ gap: 6 }}><Icon name="circle-check" className="bc-ink-pos" /><span className="bc-hidden">{t('matched')}</span></span> : <Chip tone="warn">{t('open')}</Chip>}</td>
    </tr>
  );
}

/** A file's accounts cannot be asked for, so they are typed; what is typed is kept once the field is left. */
function Typed({ value, label, keep }: { value: string; label: string; keep: (account: string | null) => void }): ReactNode {
  const [text, setText] = useState(value);
  const done = (): void => {
    if (text.trim() !== value) keep(text.trim() === '' ? null : text.trim());
  };
  return <div style={{ maxWidth: 160 }}><Input aria-label={label} dir="ltr" autoComplete="off" maxLength={32} value={text} onChange={(event) => setText(event.target.value)} onBlur={done} onKeyDown={(event) => (event.key === 'Enter' ? done() : undefined)} /></div>;
}

/** When the tax on a gift card falls due. Asked here, because it decides where cards go. */
function CardsTax({ company, me }: OpenView): ReactNode {
  const { t } = useTalk();
  const doors = useDoors();
  const askAll = useAskAll();
  const { busy, error, wish } = useWish();
  const question = company.questions.find((one) => one.question === 'cards-tax')!;
  const options = [['used', t('whenUsed')], ['sold', t('whenSold')]] as const;
  return (
    <div className="bc-over" style={{ padding: '15px 20px', display: 'grid', gap: 9 }}>
      <b>{t('cardsAsk')}</b>
      <SegmentedControl
        aria-label={t('cardsTax')}
        value={question.answer ?? ''}
        disabled={!me.manage || !company.open || busy !== null}
        options={options.map(([value, label]) => ({ value, label }))}
        onValueChange={(answer) => (question.answer === answer ? undefined : void wish(answer, () => doors.answer(company.id, question.question, answer, question.about)).then((went) => (went ? askAll() : undefined)))}
      />
      <p className="bc-mut">{t('cardsText')}</p>
      <Refusal error={error} />
    </div>
  );
}

/** The newest day that waits, as it would stand in the books. Nothing is sent by looking at it. */
function Example({ service, company }: OpenView): ReactNode {
  const talk = useTalk();
  const { t } = talk;
  const doors = useDoors();
  const go = useGo(service);
  const found = useAsk(`example ${company.id}`, async () => {
    const waiting = await doors.entries(company.id, 'waiting');
    const days = waiting.entries.filter((one) => one.kind === 'takings');
    const newest = days.reduce<(typeof days)[number] | undefined>((best, one) => (best === undefined || one.day > best.day ? one : best), undefined) ?? waiting.entries[0];
    return newest === undefined ? null : doors.entry(newest.id);
  });
  const back = usePath(service)('matching');
  if (found.data === undefined) return found.error === undefined ? <Loading title={t('matching')} back={back} /> : <NoView title={t('matching')} error={found.error} again={found.again} back={back} />;
  const now = found.data?.now;
  const entry = now?.ok === true && found.data?.sides != null ? found.data.entry : null;
  return (
    <Page title={t('matching')} sub={`${service.name} · ${company.name}`} back={back}>
      {found.data === null || entry === null ? (
        <Card><EmptyState title={t('noExample')} body={now?.ok === false && now.say !== null ? now.say : t('noExampleText')} /></Card>
      ) : (
        <>
          <Card><Heading title={t('exampleTitle')} text={t('exampleText', { n: entry.number, d: talk.day(entry.day) })} action={<Chip tone="neutral">{t('notSent')}</Chip>} /></Card>
          <Sides view={found.data} company={company} service={service} />
        </>
      )}
      <div className="bc-row bc-wrap">
        <Button variant="primary" onClick={() => go('switches')}>{t('toSwitchesOn')}</Button>
        <Button variant="ghost" onClick={() => go('matching')}>{t('backToLines')}</Button>
      </div>
    </Page>
  );
}
