/** SWITCHES: what may go to the books, and whether a person looks first. What only the owner knows is asked here, in plain words. */
import { useState, type ReactNode } from 'react';

import { useAsk, useAskAll } from '../ask.ts';
import { useDoors, type Gear, type Question, type Rule } from '../doors.ts';
import { Alert, Button, EmptyState, RadioCard, RadioGroup, SegmentedControl, Select, Switch } from '../kit.ts';
import type { BooksService } from '../service.ts';
import { OpenGate, Page, ReadOnly, type OpenView } from '../parts/gate.tsx';
import { Ask, Card, Chip, Icon, Refusal, useWish } from '../parts/parts.tsx';
import { useTalk } from '../parts/talk.tsx';
import { ruleLook, ruleName } from '../parts/words-of.tsx';

export function SwitchesPage({ service }: { service: BooksService }): ReactNode {
  const { t } = useTalk();
  return <OpenGate service={service} title={t('mayGo')}>{(view) => <Switches {...view} />}</OpenGate>;
}

function Switches({ service, company, me }: OpenView): ReactNode {
  const talk = useTalk();
  const { t } = talk;
  const doors = useDoors();
  const askAll = useAskAll();
  const { busy, error, wish, clear } = useWish();
  // Only who manages add-ons is told of all of them, so only there "no" means no. A server that counts these cards says it itself.
  const counted = company.cardsNotSent;
  const offers = useAsk(counted === undefined ? 'offers' : null, () => doors.hasOffers());
  const apart = counted === undefined && (offers.data === true || offers.error !== undefined || (offers.data === false && !me.connect));
  /** The switch that waits for an answer, and what it is to be turned to once it is there. */
  const [asking, setAsking] = useState<{ rule: Rule; question: Question; then: Gear | null } | null>(null);
  const [answer, setAnswer] = useState('');
  const may = me.manage && company.open;
  const act = async (name: string, what: () => Promise<unknown>): Promise<boolean> => {
    const went = await wish(name, what);
    if (went || asking !== null) await askAll();
    return went;
  };
  const askedOf = (rule: Rule): Question | undefined => company.questions.find((one) => one.needed !== null && one.question === `one-rate:${rule.rule.slice(rule.rule.indexOf(':') + 1)}`);
  const turn = (rule: Rule, gear: Gear): void => {
    const waits = company.questions.find((one) => rule.open.includes(one.question));
    if (gear !== 'off' && waits !== undefined) {
      clear();
      setAnswer('');
      setAsking({ rule, question: waits, then: gear });
      return;
    }
    void act(rule.rule, () => doors.turn(company.id, rule.rule, gear));
  };
  const plain = (word: string): Question | undefined => company.questions.find((one) => one.question === word);
  const [deposit, ends] = [plain('deposit-tax'), plain('day-ends')];
  const corrections = company.rules.find((one) => one.words.key === 'corrections');
  const reply = (question: Question, said: string): void => void act(question.question, () => doors.answer(company.id, question.question, said, question.about));
  const main = company.rules.filter((one) => one.words.key !== 'corrections');
  /** Invoices go, and no app here gives its days yet: said, so nobody looks for a switch that is not there. */
  const later = main.length > 0 && !main.some((one) => one.words.key === 'days');
  return (
    <Page title={t('mayGo')} sub={`${service.name} · ${company.name}`}>
      <ReadOnly me={me} />
      {asking === null ? <Refusal error={error} /> : null}
      {service.before === undefined || company.rules.some((one) => one.gear !== 'off') ? null : <Alert tone="info" title={t(service.before.title)} body={t(service.before.text)} />}
      {(counted ?? []).map((one) => <Alert key={one.place} tone="warn" title={one.say} />)}
      {apart ? <Alert tone="info" title={t('cardsApart')} body={t('cardsApartText')} /> : null}
      {main.length === 0 ? <Card><EmptyState title={t('noRules')} body={t('noRulesText')} /></Card> : (
        <section className="bc-card bc-flat">
          {main.map((rule) => {
            const look = ruleLook(rule);
            const question = askedOf(rule);
            const no = question?.answer != null && question.answer !== question.needed;
            const name = ruleName(rule, talk);
            return (
              <div key={rule.rule} className="bc-line" style={{ display: 'grid', gap: 11 }}>
                <div className="bc-row bc-wrap">
                  <Icon name={look.icon} size={19} className="bc-ink-neutral" />
                  <div className="bc-wide"><b style={{ fontSize: 14 }}>{name}</b><div className="bc-mut">{t(look.does)}{rule.sinceDay !== null && rule.sinceDay !== company.startDay ? ` ${t('fromDay', { d: talk.day(rule.sinceDay) })}` : ''}</div></div>
                  {no ? <Chip tone="neutral" icon="ban">{t('cannotGo')}</Chip> : (
                    <SegmentedControl
                      aria-label={name}
                      value={rule.gear}
                      disabled={!may || busy !== null}
                      onValueChange={(gear) => (gear === rule.gear ? undefined : turn(rule, gear as Gear))}
                      options={[{ value: 'off', label: t('gearOff') }, { value: 'first', label: t('gearFirst') }, { value: 'self', label: t('gearSelf') }]}
                    />
                  )}
                </div>
                {no ? (
                  <Alert tone="info" title={t('oneRateOnly')} body={t('oneRateNo')} action={may ? <Button size="sm" onClick={() => { clear(); setAnswer(question.answer ?? ''); setAsking({ rule, question, then: null }); }}>{t('hasChanged')}</Button> : undefined} />
                ) : question?.answer != null && question.saidBy !== null && question.saidAt !== null ? (
                  <p className="bc-mut bc-small" style={{ paddingInlineStart: 31 }}>
                    {t('oneRateSaid', { n: question.saidBy, d: talk.dayAt(question.saidAt) })}{' '}
                    {may ? <button type="button" className="bc-link" onClick={() => { clear(); setAnswer(question.answer ?? ''); setAsking({ rule, question, then: null }); }}>{t('hasChanged')}</button> : null}
                  </p>
                ) : null}
              </div>
            );
          })}
        </section>
      )}
      {later ? <Alert tone="info" title={t('takingsLater')} body={t('takingsLaterText')} /> : null}
      {corrections === undefined && deposit === undefined && ends === undefined ? null : <section className="bc-card bc-flat">
        {corrections === undefined ? null : (
          <Plain title={t('ruleCorrections')} text={t('correctionsText')}>
            <Switch aria-label={t('ruleCorrections')} checked={corrections.gear !== 'off'} disabled={!may || busy !== null} onCheckedChange={(on) => turn(corrections, on ? 'self' : 'off')} />
          </Plain>
        )}
        {deposit === undefined ? null : (
          <Plain title={t('depositTax')} text={t('depositTaxText')}>
            <Switch aria-label={t('depositTax')} checked={deposit.answer === 'yes'} disabled={!may || busy !== null} onCheckedChange={(on) => reply(deposit, on ? 'yes' : 'no')} />
          </Plain>
        )}
        {ends === undefined ? null : (
          <Plain title={t('dayEnds')} text={t('dayEndsText')}>
            <Select aria-label={t('dayEnds')} value={ends.answer ?? '0'} disabled={!may || busy !== null} options={ends.options.map((one) => ({ value: one, label: `0${one}:00` }))} onChange={(event) => reply(ends, event.target.value)} />
          </Plain>
        )}
      </section>}
      <span role="status" className="bc-hidden">{busy === null ? '' : t('saving')}</span>
      {asking === null ? null : (
        <Ask
          title={t('oneRateAsk', { a: asking.question.words.app ?? '' })}
          icon="percent"
          yes={t('save')}
          off={answer === ''}
          busy={busy === 'answer'}
          error={error}
          onClose={() => setAsking(null)}
          onYes={() => void act('answer', async () => {
            const { question, rule, then } = asking;
            await doors.answer(company.id, question.question, answer, question.about);
            if (then !== null && answer === question.needed) await doors.turn(company.id, rule.rule, then);
          }).then((went) => (went ? setAsking(null) : undefined))}
        >
          <p style={{ fontSize: 14 }}>{t('oneRateText')}</p>
          {service.file?.rateNote === undefined ? null : <p style={{ fontSize: 14 }}>{service.file.rateNote(talk.tag)}</p>}
          <RadioGroup value={answer} onValueChange={setAnswer} aria-label={t('oneRate')}>
            <RadioCard value="yes" title={t('oneRateYes')} description={t('oneRateYesText')} />
            <RadioCard value="no" title={t('oneRateMany')} description={t('oneRateManyText')} />
          </RadioGroup>
        </Ask>
      )}
    </Page>
  );
}

function Plain({ title, text, children }: { title: string; text: string; children: ReactNode }): ReactNode {
  return (
    <div className="bc-line bc-row bc-top">
      <div className="bc-grow"><b>{title}</b><div className="bc-mut">{text}</div></div>
      <div className="bc-fix">{children}</div>
    </div>
  );
}
