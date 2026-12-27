/** MATCHING: every line an app can have, and the account and tax code it goes to. Each choice is kept as it is made. */
import { useState, type ReactNode } from 'react';

import { useAsk, useAskAll } from '../ask.ts';
import { useDoors, type BooksLine, type BooksLists } from '../doors.ts';
import { ownWay } from '../format.ts';
import { Alert, Button, Combobox, EmptyState, Input, SegmentedControl, Select } from '../kit.ts';
import { codesFor, fits, GROUPS, isMatched } from '../model.ts';
import type { BooksService } from '../service.ts';
import { Loading, NoView, OpenGate, Page, ReadOnly, usePath, useGo, useWhere, type OpenView } from '../parts/gate.tsx';
import { Chip, CopyButton, Heading, Icon, Card, Refusal, useWish } from '../parts/parts.tsx';
import { Sides } from '../parts/sides.tsx';
import { useTalk } from '../parts/talk.tsx';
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
  const [failed, setFailed] = useState<string | null>(null);
  if (lines.data === undefined) return lines.error === undefined ? <Loading title={t('matching')} /> : <NoView title={t('matching')} error={lines.error} again={lines.again} />;
  const all = lines.data.lines;
  const done = all.filter(isMatched).length;
  const keep = async (line: BooksLine, account: string | null, taxCode: string | null): Promise<void> => {
    const went = await wish(line.line, () => doors.match(company.id, [{ line: line.line, account, taxCode }]));
    setFailed(went ? null : line.line);
    if (went) await askAll();
  };
  const accountOf = (id: string | null): string => {
    const found = lists.data?.accounts.find((one) => one.id === id);
    return id === null ? t('noAccountYet') : found === undefined ? id : [found.code, found.name].filter((one) => one !== null && one !== '').join(' ');
  };
  const codeOf = (line: BooksLine): string => (line.taxed ? (lists.data?.taxCodes.find((one) => one.id === line.taxCode)?.name ?? line.taxCode ?? t('noCodeYet')) : t('noTax'));
  const nameOf = (line: BooksLine): string => `${talk.line(line.line)}${line.words.app === null ? '' : ` · ${line.words.app}`}`;
  const forCopy = GROUPS.flatMap((group) => [`${t(GROUP_WORDS[group])}`, ...all.filter((one) => one.group === group).map((one) => `${nameOf(one)}\t${accountOf(one.account)}\t${codeOf(one)}`), '']).join('\n');
  const cards = company.questions.find((one) => one.question === 'cards-tax');
  return (
    <Page title={t('matching')} sub={`${service.name} · ${company.name}`} actions={all.length === 0 ? undefined : <CopyButton label={t('copyList')} text={forCopy} head />}>
      {all.length === 0 ? (
        <Card><EmptyState title={t('noLines')} body={t('noLinesText')} /></Card>
      ) : done < all.length ? (
        <Alert tone="warn" title={t('soManyMatched', { a: done, b: all.length })} body={t('openLinesText')} />
      ) : (
        <Alert tone="pos" title={t('allMatched', { b: all.length })} body={t('changeCounts')} />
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
              <thead><tr><th scope="col" style={{ width: '30%' }}>{t('inAdminium')}</th><th scope="col">{t('accountIn', { s: service.name })}</th><th scope="col" style={{ width: '24%' }}>{t('tax')}</th><th scope="col" style={{ width: 96 }}><span className="bc-hidden">{t('state')}</span></th></tr></thead>
              <tbody>
                {mine.map((line) => (
                  <Line key={line.line} line={line} lists={lists.data} group={group} name={nameOf(line)} shown={accountOf(line.account)} code={codeOf(line)} typed={company.byFile} may={me.manage && lists.data !== undefined} busy={busy === line.line} error={failed === line.line ? error : undefined} keep={(account, taxCode) => void keep(line, account, taxCode)} />
                ))}
              </tbody>
            </table>
            {group === 'debts' && cards !== undefined ? <CardsTax {...view} /> : null}
            {group === 'money' ? <p className="bc-over bc-mut" style={{ padding: '13px 20px' }}><b style={{ color: 'var(--fg)' }}>{t('whyHolding')}</b> {t('whyHoldingText')}</p> : null}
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
      {service.kind === 'file' ? <p className="bc-mut">{t('adviserMustSay')}</p> : null}
      <span role="status" className="bc-hidden">{busy === null && error === undefined ? '' : busy === null ? t('wrongTitle') : t('saving')}</span>
    </Page>
  );
}

function Line({ line, lists, group, name, shown, code, typed, may, busy, error, keep }: { line: BooksLine; lists: BooksLists | undefined; group: string; name: string; shown: string; code: string; typed: boolean; may: boolean; busy: boolean; error: unknown; keep: (account: string | null, taxCode: string | null) => void }): ReactNode {
  const talk = useTalk();
  const { t } = talk;
  /** Chosen, and not kept yet: a taxed line is kept once both are known. */
  const [draft, setDraft] = useState<string | null>(null);
  const account = draft ?? line.account;
  const codes = lists === undefined ? [] : codesFor(line, lists);
  const none = line.taxed && lists !== undefined && codes.length === 0;
  const choose = (id: string | null): void => {
    if (id === null || id === '') {
      setDraft(null);
      if (line.account !== null) keep(null, null);
      return;
    }
    if (!line.taxed) return keep(id, null);
    const kept = codes.find((one) => one.id === line.taxCode) ?? (codes.length === 1 ? codes[0] : undefined);
    if (kept === undefined) return setDraft(id);
    setDraft(null);
    keep(id, kept.id);
  };
  const ok = isMatched(line) && draft === null;
  const by = lists?.accounts.filter((one) => fits(group, one.use)) ?? [];
  const other = lists?.accounts.filter((one) => !fits(group, one.use)) ?? [];
  const nameOf = (one: BooksLists['accounts'][number]): string => ownWay([one.code, one.name].filter((part) => part !== null).join(' '), talk.tag);
  const options = [...by.map((one) => ({ value: one.id, label: nameOf(one) })), ...other.map((one) => ({ value: one.id, label: nameOf(one), description: t('otherKind') }))];
  if (account !== null && !options.some((one) => one.value === account)) options.unshift({ value: account, label: typed ? account : t('accountGone', { a: account }) });
  return (
    <tr>
      <td><b>{talk.line(line.line)}</b><div className="bc-mut bc-small">{line.words.app ?? t('everyApp')}</div></td>
      <td>
        {!may ? <span className="bc-any">{shown}</span> : typed ? <Typed value={line.account ?? ''} label={t('accountFor', { l: name })} keep={choose} /> : <Combobox options={options} value={account} onValueChange={choose} emptyText={t('noSuchAccount')} placeholder={t('chooseAccount')} disabled={busy} error={!ok} aria-label={t('accountFor', { l: name })} />}
        {none ? <p className="bc-small bc-ink-warn" style={{ marginTop: 5 }}>{t('noCode', { p: line.rateBp === null ? '?' : talk.rate(line.rateBp) })}</p> : null}
        {error === undefined ? null : <div style={{ marginTop: 6 }}><Refusal error={error} /></div>}
      </td>
      <td>
        {!line.taxed ? <span className="bc-mut">{t('noTax')}</span> : !may ? <span>{code}</span> : (
          <Select
            aria-label={t('taxFor', { l: name })}
            value={line.taxCode ?? ''}
            disabled={busy || account === null || none}
            options={[{ value: '', label: t('chooseCode'), disabled: true }, ...codes.map((one) => ({ value: one.id, label: ownWay(one.rateBp === null ? one.name : `${one.name} · ${talk.rate(one.rateBp)}`, talk.tag) }))]}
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
  const document = now?.ok === true ? now.document : null;
  return (
    <Page title={t('matching')} sub={`${service.name} · ${company.name}`} back={back}>
      {found.data === null || document === null || document === undefined ? (
        <Card><EmptyState title={t('noExample')} body={now?.ok === false && now.say !== null ? now.say : t('noExampleText')} /></Card>
      ) : (
        <>
          <Card><Heading title={t('exampleTitle')} text={t('exampleText', { n: document.number, d: talk.day(document.day) })} action={<Chip tone="neutral">{t('notSent')}</Chip>} /></Card>
          <Sides document={document} company={company} service={service} />
        </>
      )}
      <div className="bc-row bc-wrap">
        <Button variant="primary" onClick={() => go('switches')}>{t('toSwitchesOn')}</Button>
        <Button variant="ghost" onClick={() => go('matching')}>{t('backToLines')}</Button>
      </div>
    </Page>
  );
}
