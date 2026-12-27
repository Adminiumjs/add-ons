/** THE OPEN BOOKS THEMSELVES: the first day, the sums that are entered once, stopping for a while, and closing them. */
import { useState, type ReactNode } from 'react';

import { useAsk, useAskAll } from '../ask.ts';
import { useDoors } from '../doors.ts';
import { Alert, Button, Checkbox, DateInput, Field, RadioCard, RadioGroup } from '../kit.ts';
import { accountOf } from '../model.ts';
import { Page, ReadOnly, usePath, useGo, type OpenView } from '../parts/gate.tsx';
import { Ask, Card, CopyButton, Facts, Heading, Icon, Money, Mono, Name, Refusal, reasonOf, useWish, wordFor } from '../parts/parts.tsx';
import { useTalk } from '../parts/talk.tsx';

export function Settings({ service, state, company, me }: OpenView): ReactNode {
  const talk = useTalk();
  const { t } = talk;
  const doors = useDoors();
  const go = useGo(service);
  const path = usePath(service);
  const askAll = useAskAll();
  const { busy, error, wish, clear } = useWish();
  const [startDay, setStartDay] = useState(company.startDay);
  const [closing, setClosing] = useState(false);
  const [anyway, setAnyway] = useState(false);
  const account = accountOf(state, service);
  const wentAlready = company.counts.sent > 0;
  // Written down on the evening before the first day, and never sent: they are for the owner to enter.
  const out = useAsk(company.counts['left-out'] > 0 ? `openings ${company.id}` : null, async () => {
    const found = [];
    for (let after: string | undefined, page = 0; page < 20; page += 1) {
      const next = await doors.entries(company.id, 'left-out', after);
      found.push(...next.entries);
      if (next.after === null) break;
      after = next.after;
    }
    // One that holds nothing says that nothing was open: there is nothing to enter.
    const sums = found.filter((one) => one.kind === 'opening');
    const held = await Promise.all(sums.map(async (one) => one.total !== 0 || (await doors.entry(one.id)).rows.length > 0));
    return sums.filter((_, at) => held[at]);
  });
  const old = company.questions.find((one) => one.question === 'old-invoices' && one.options.length > 1);
  const act = async (name: string, what: () => Promise<unknown>): Promise<boolean> => {
    const went = await wish(name, what);
    if (went) await askAll();
    return went;
  };
  const sums = out.data ?? [];
  return (
    <Page title={t('settings')} sub={`${service.name} · ${company.name}`} back={path('start')} width={760}>
      <ReadOnly me={me} />
      <Card>
        <div className="bc-row bc-wrap">
          <span className="bc-tile bc-accent"><Icon name="building-2" size={23} /></span>
          <div className="bc-wide"><h2 className="bc-mid bc-any"><Name>{company.name}</Name></h2><p className="bc-mut">{account?.address == null ? service.name : t('signedInAs', { s: service.name, n: account.address })}</p></div>
          {me.connect && service.kind === 'service' ? <Button loading={busy === 'sign-in'} onClick={() => void wish('sign-in', async () => window.location.assign((await doors.signIn(service.key)).url))}>{t('signInAgain')}</Button> : null}
        </div>
        {company.byFile && company.customer.length > 0 ? <Facts facts={[[t('customerAgreed'), new Intl.ListFormat(talk.tag).format(company.customer.map((one) => wordFor(talk, 'customer', one) ?? one))]]} /> : null}
      </Card>
      {error === undefined || closing ? null : <Refusal error={error} />}
      <Card>
        <Heading title={t('fromWhichDay')} text={t('nothingBefore')} />
        <div className="bc-row bc-wrap" style={{ alignItems: 'flex-end' }}>
          <div style={{ flex: '0 1 220px' }}><Field label={t('startDay')}><DateInput value={startDay} disabled={!me.manage || wentAlready} onChange={(event) => setStartDay(event.target.value)} /></Field></div>
          {me.manage && !wentAlready && startDay !== company.startDay && startDay !== '' ? <Button variant="primary" loading={busy === 'start-day'} onClick={() => void act('start-day', () => doors.startOn(company.id, startDay))}>{t('save')}</Button> : null}
        </div>
        {wentAlready ? <p className="bc-mut">{t('startStays')}</p> : null}
      </Card>
      {company.rules.every((one) => one.gear === 'off') ? (
        <Card>
          <Heading title={t('nextMatch')} text={t('nextMatchText')} {...(me.manage ? { action: <Button variant="primary" onClick={() => go('matching')}>{t('toMatching')}</Button> } : {})} />
        </Card>
      ) : null}
      {sums.length === 0 ? null : (
        <Card>
          <Heading
            title={t('sumsTitle', { n: sums.length })}
            text={t('sumsText', { d: talk.day(company.startDay), s: service.name })}
            action={<CopyButton label={t('copy')} text={sums.map((one) => `${one.number}\t${talk.money(one.total, one.currency)}`).join('\n')} />}
          />
          <Facts facts={sums.map((one) => [<div key="what"><b style={{ color: 'var(--fg)' }}>{t('openOrders')}</b><div className="bc-small">{t('openOrdersText')} · <Mono>{one.number}</Mono></div></div>, <Money key="sum" minor={one.total} currency={one.currency} strong />])} />
        </Card>
      )}
      {old === undefined ? null : (
        <Card>
          <Heading title={t('oldInvoices')} />
          <RadioGroup value={old.answer ?? ''} onValueChange={(answer) => (me.manage ? void act('old', () => doors.answer(company.id, old.question, answer, old.about)) : undefined)} aria-label={t('oldInvoices')}>
            <RadioCard value="look" title={t('oldLook')} disabled={!me.manage} />
            <RadioCard value="mine" title={t('oldMine')} disabled={!me.manage} />
          </RadioGroup>
        </Card>
      )}
      {me.manage ? (
        <Card>
          <div className="bc-row bc-wrap">
            <div className="bc-wide"><b>{t('pauseTitle')}</b><div className="bc-mut">{t('pauseText')}</div></div>
            {company.hold === 'paused' ? <Button variant="primary" loading={busy === 'go-on'} onClick={() => void act('go-on', () => doors.goOn(company.id, 'paused'))}>{t('goOn')}</Button> : <Button disabled={company.hold !== null} loading={busy === 'pause'} onClick={() => void act('pause', () => doors.pause(company.id))}>{t('pause')}</Button>}
          </div>
          <div className="bc-row bc-wrap bc-over" style={{ paddingTop: 14 }}>
            <div className="bc-wide"><b>{t('closeTitle')}</b><div className="bc-mut">{t('closeText')}</div></div>
            <Button onClick={() => { clear(); setAnyway(false); setClosing(true); }}>{t('closeBooks')}</Button>
          </div>
        </Card>
      ) : null}
      {closing ? (
        <Ask
          title={t('closeAsk', { c: company.name })}
          icon="landmark"
          tone="warn"
          yes={t('closeBooks')}
          busy={busy === 'close'}
          off={reasonOf(error) === 'no-answer-yet' && !anyway}
          error={error}
          onClose={() => setClosing(false)}
          onYes={() => void act('close', () => doors.close(company.id, anyway)).then((went) => {
            if (!went) return;
            setClosing(false);
            go('start');
          })}
        >
          <p style={{ fontSize: 14 }}>{t('closeAskText')}</p>
          {reasonOf(error) === 'no-answer-yet' ? (
            <div className="bc-row"><Checkbox id="bc-anyway" checked={anyway} onCheckedChange={setAnyway} /><label htmlFor="bc-anyway">{t('closeAnyway')}</label></div>
          ) : null}
        </Ask>
      ) : null}
      {company.hold !== null && company.hold !== 'paused' ? <Alert tone="info" title={t('holdFirst')} /> : null}
    </Page>
  );
}
