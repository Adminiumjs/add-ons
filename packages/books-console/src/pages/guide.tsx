/** THE GUIDE: the owner's own app at the service, its two texts, and the sign-in. One step is open at a time. */
import { useState, type ReactNode } from 'react';

import { useAsk } from '../ask.ts';
import { useDoors } from '../doors.ts';
import { count } from '../format.ts';
import { Alert, Button, Input } from '../kit.ts';
import { PRACTICE } from '../model.ts';
import type { BooksGuide } from '../service.ts';
import { Loading, NoView, Page, usePath, type View } from '../parts/gate.tsx';
import { Card, CopyButton, Heading, Icon, Mono, Refusal, useWish } from '../parts/parts.tsx';
import { useTalk } from '../parts/talk.tsx';

export function Guide({ service, state, me, guide }: View & { guide: BooksGuide }): ReactNode {
  const { t } = useTalk();
  const doors = useDoors();
  const title = t('connectTo', { s: service.name });
  const back = usePath(service)('start', 'choose');
  const signsIn = state.addOns.some((key) => key === service.key || key.startsWith(`${service.key}~`) || key === PRACTICE.service);
  const found = useAsk(me.connect && signsIn ? `connection ${service.key}` : null, () => doors.connection(service.key));
  const [pair, setPair] = useState({ clientId: '', clientSecret: '' });
  const [wrong, setWrong] = useState<'unknown' | 'not-asked' | null>(null);
  const [again, setAgain] = useState(false);
  const { busy, error, wish } = useWish();
  if (!me.connect) {
    return (
      <Page title={t('accounting')} sub={title} back={back} width={760}>
        <Alert tone="info" title={t('ownerMust')} body={t('ownerConnects')} />
      </Page>
    );
  }
  if (!signsIn) return <Page title={t('accounting')} sub={title} back={back} width={760}><Alert tone="info" title={t('noSignIn')} body={t('noSignInText')} /></Page>;
  if (found.data === undefined) return found.error === undefined ? <Loading title={title} back={back} /> : <NoView title={title} error={found.error} again={found.again} back={back} />;
  const { registered, install, redirectUri } = found.data;
  const done = registered && install === 'ready' && !again;
  const texts = { name: { label: t('appName'), value: 'Adminium' }, home: { label: t('companyAddress'), value: state.server.address ?? '' }, back: { label: t('backAddress'), value: redirectUri ?? '' } };
  const last = guide.steps.length + 2;
  const save = async (): Promise<void> => {
    setWrong(null);
    const went = await wish('save', async () => {
      const { known } = await doors.saveApp(service.key, { clientId: pair.clientId.trim(), clientSecret: pair.clientSecret.trim() });
      if (known !== true) return setWrong(known === null ? 'not-asked' : 'unknown');
      setPair({ clientId: '', clientSecret: '' });
      setAgain(false);
      return found.again();
    });
    if (!went) return;
  };
  return (
    <Page title={t('accounting')} sub={title} back={back} width={760}>
      {guide.walked === null ? <Alert tone="info" title={t('notWalked', { s: service.name })} body={t('notWalkedText')} /> : null}
      {guide.untried === undefined ? null : <Alert tone="info" title={t(guide.untried.title)} body={t(guide.untried.text)} />}
      {redirectUri === null ? <Alert tone="warn" title={t('noAddress')} body={t('noAddressText')} /> : null}
      {service.before === undefined ? null : <Alert tone="info" title={t(service.before.title)} body={t(service.before.text)} />}
      <ol style={{ display: 'grid', gap: 10 }}>
        {guide.steps.map((step, index) => (
          <Step key={step.title} at={index + 1} is={done ? 'done' : 'now'} title={t(step.title)}>
            <div className="bc-row bc-wrap" style={{ gap: 10 }}>
              <div style={{ flex: '1 1 240px', display: 'grid', gap: 8 }}>{step.say.map((key) => <p key={key}>{t(key)}</p>)}</div>
              {step.open === undefined ? null : <Button variant="primary" onClick={() => window.open(step.open!.url, '_blank', 'noopener')} iconLeft={<Icon name="external-link" size={15} />}>{t(step.open.label)}</Button>}
            </div>
            {step.copies?.map((which) => (texts[which].value === '' ? null : (
              <div key={which} style={{ display: 'grid', gap: 5 }}>
                <span style={{ fontWeight: 600 }}>{texts[which].label}</span>
                <div className="bc-row bc-wrap" style={{ gap: 8 }}>
                  <span className="bc-copy"><Mono>{texts[which].value}</Mono></span>
                  <CopyButton text={texts[which].value} label={`${t('copy')}: ${texts[which].label}`} shown={t('copy')} />
                </div>
              </div>
            )))}
            {step.note === undefined ? null : <p className="bc-mut">{t(step.note)}</p>}
          </Step>
        ))}
        <Step at={last - 1} is={done ? 'done' : 'now'} title={t('pasteTwo')}>
          <p>{t(guide.paste)}</p>
          {install === 'secret-refused' || install === 'cannot-read-keys' ? <Alert tone="warn" title={t('secretOld', { s: service.name })} body={t('secretOldText')} /> : null}
          <form
            style={{ display: 'grid', gap: 12 }}
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <Input label="Client ID" dir="ltr" autoComplete="off" value={pair.clientId} placeholder={t('pasteHere')} onChange={(event) => setPair({ ...pair, clientId: event.target.value })} />
            <Input label="Client secret" dir="ltr" type="password" autoComplete="off" value={pair.clientSecret} placeholder={t('pasteHere')} hint={t('sealed')} onChange={(event) => setPair({ ...pair, clientSecret: event.target.value })} />
            {wrong === 'unknown' ? <Alert role="alert" tone="danger" title={t('pairUnknown', { s: service.name })} body={t('pairUnknownText')} /> : null}
            {wrong === 'not-asked' ? <Alert role="alert" tone="warn" title={t('notAsked', { s: service.name })} body={t('notAskedText')} /> : null}
            <Refusal error={error} />
            <div><Button type="submit" variant="primary" loading={busy === 'save'} disabled={pair.clientId.trim() === '' || pair.clientSecret.trim() === ''}>{t('check')}</Button></div>
          </form>
        </Step>
        <Step at={last} is={done ? 'now' : 'later'} title={t('signIn')}>
          <p>{t('signInText', { s: service.name })}</p>
          {guide.choose === undefined ? null : <p>{t(guide.choose)}</p>}
          <Refusal error={error} />
          <div className="bc-row bc-wrap">
            <Button variant="primary" loading={busy === 'sign-in'} onClick={() => void wish('sign-in', async () => window.location.assign((await doors.signIn(service.key)).url))}>{t('signInTo', { s: service.name })}</Button>
            <Button variant="ghost" onClick={() => setAgain(true)}>{t('otherPair')}</Button>
          </div>
        </Step>
      </ol>
      {guide.troubles === undefined ? null : (
        <Card>
          <Heading title={t('goesWrong')} />
          <dl style={{ display: 'grid', gap: 12 }}>
            {guide.troubles.map(([what, then]) => <div key={what} style={{ display: 'grid', gap: 3 }}><dt style={{ fontWeight: 600 }}>{t(what)}</dt><dd className="bc-mut">{t(then)}</dd></div>)}
          </dl>
        </Card>
      )}
    </Page>
  );
}

function Step({ at, is, title, children }: { at: number; is: 'now' | 'done' | 'later'; title: string; children: ReactNode }): ReactNode {
  const { t, tag } = useTalk();
  return (
    <li className={`bc-card bc-row bc-top ${is === 'now' ? '' : 'bc-later'}`} style={{ padding: is === 'now' ? '18px 20px 20px' : '13px 20px', gap: 14 }}>
      <span className={`bc-step ${is === 'now' ? 'bc-now' : is === 'done' ? 'bc-pos' : 'bc-neutral'}`} aria-hidden="true">{is === 'done' ? <Icon name="check" size={15} /> : count(at, tag)}</span>
      <div className="bc-grow" style={{ paddingTop: 3, display: 'grid', gap: 13 }}>
        <h2 className="bc-h2">{title}{is === 'done' ? <span className="bc-hidden"> ({t('done')})</span> : null}</h2>
        {is === 'now' ? children : null}
      </div>
    </li>
  );
}
