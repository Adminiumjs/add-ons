/** WHICH COMPANY, AND FROM WHICH DAY ON: said once, before anything can go. Its name is typed by hand, so the wrong one of two is noticed. */
import { useState, type ReactNode } from 'react';

import { useAsk, useAskAll } from '../ask.ts';
import { useDoors } from '../doors.ts';
import { Alert, Button, Checkbox, DateInput, EmptyState, Field, Input, RadioCard, RadioGroup, Skeleton, useNavigate } from '../kit.ts';
import { accountOf, writerOf } from '../model.ts';
import { Page, usePath, useGo, type View } from '../parts/gate.tsx';
import { Card, Heading, Icon, Mono, Name, Refusal, reasonOf, useWish, wordFor } from '../parts/parts.tsx';
import { useTalk } from '../parts/talk.tsx';
import type { FileBooks } from '../service.ts';

export function CompanyPage(view: View): ReactNode {
  const { t } = useTalk();
  const { service, me } = view;
  const path = usePath(service);
  if (!me.manage) {
    return (
      <Page title={t('rightCompany')} back={path('start')} width={760}>
        <Alert tone="info" title={t('ownerMust')} body={t('ownerConnects')} />
      </Page>
    );
  }
  return service.kind === 'file' ? <ByFile {...view} /> : <ByAccount {...view} />;
}

/** What the tax adviser has to say first. The add-on that writes the files asks for it in its own words. */
export function SetupPage({ service, state, me, file }: View & { file: FileBooks }): ReactNode {
  const { tag } = useTalk();
  const go = useGo(service);
  const askAll = useAskAll();
  const writer = writerOf(state, service);
  const open = state.company?.open === true;
  return (
    <Page title={file.setupTitle(tag)} sub={writer?.company == null ? service.name : `${service.name} · ${writer.company.name}`} back={usePath(service)('start', ...(open ? ['company'] : ['choose']))} width={820}>
      <file.Setup open={open} may={me.connect} onDone={() => void askAll().then(() => go('start', 'company'))} />
    </Page>
  );
}

/** The start day, and the word that opens the books. */
function useStart(): { startDay: string; field: ReactNode } {
  const { t, today } = useTalk();
  const [startDay, setStartDay] = useState(`${today.slice(0, 7)}-01`);
  const field = (
    <Card>
      <Heading title={t('fromWhichDay')} text={t('nothingBefore')} />
      <div style={{ maxWidth: 220 }}>
        <Field label={t('startDay')}><DateInput value={startDay} onChange={(event) => setStartDay(event.target.value)} /></Field>
      </div>
    </Card>
  );
  return { startDay, field };
}

function ByAccount({ service, state }: View): ReactNode {
  const { t, tag } = useTalk();
  const doors = useDoors();
  const go = useGo(service);
  const askAll = useAskAll();
  const account = accountOf(state, service);
  const signedIn = account?.signedIn === true;
  const found = useAsk(signedIn ? `companies ${account.id}` : null, () => doors.companies(account!.id));
  const [picked, setPicked] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const { startDay, field } = useStart();
  const { busy, error, wish } = useWish();
  const back = usePath(service)('start', 'choose');
  const all = found.data?.companies ?? [];
  const company = all.find((one) => one.id === picked) ?? (all.length === 1 ? all[0] : undefined);
  const right = company !== undefined && typed.trim() === company.name.trim();
  const written = typed.trim() !== '' && !right;
  const about = (one: { country: string | null; currency: string | null }): string => [one.country === null ? null : countryIn(one.country, tag), one.currency].filter((part) => part !== null).join(' · ');
  if (!signedIn) {
    return (
      <Page title={t('rightCompany')} back={back} width={760}>
        <Card><EmptyState title={t('notSignedIn', { s: service.name })} body={t('notSignedInText')} actions={<Button variant="primary" onClick={() => go('start', service.guide === undefined ? 'choose' : 'guide')}>{t('openGuide')}</Button>} /></Card>
      </Page>
    );
  }
  return (
    <Page title={t('rightCompany')} sub={account.address === null ? service.name : t('signedInAs', { s: service.name, n: account.address })} back={back} width={760}>
      {found.data === undefined ? (
        found.error === undefined ? <Card><span role="status" className="bc-hidden">{t('loading')}</span><Skeleton height={26} width="50%" /><Skeleton height={36} /></Card> : <Refusal error={found.error} />
      ) : all.length === 0 ? (
        <Card><EmptyState title={t('noCompany')} body={t('noCompanyText', { s: service.name })} actions={<Button onClick={() => void found.again()}>{t('tryAgain')}</Button>} /></Card>
      ) : (
        <>
          {all.length === 1 ? null : (
            <Card>
              <Heading title={t('whichCompany')} />
              <RadioGroup value={picked ?? ''} onValueChange={(id) => { setPicked(id); setTyped(''); }} aria-label={t('whichCompany')}>
                {all.map((one) => <RadioCard key={one.id} value={one.id} title={one.name} description={about(one)} />)}
              </RadioGroup>
            </Card>
          )}
          <div className="bc-row bc-wrap">
            <p className="bc-mut">{t('otherCompany', { s: service.name })}</p>
            <Button variant="ghost" onClick={() => go('start', service.guide === undefined ? 'choose' : 'guide')}>{t('signInAgain')}</Button>
          </div>
          {company === undefined ? null : (
            <Card>
              <div className="bc-row">
                <span className="bc-tile bc-accent"><Icon name="building-2" size={23} /></span>
                <div className="bc-grow"><h2 className="bc-mid bc-any"><Name>{company.name}</Name></h2><p className="bc-mut">{about(company)}</p></div>
              </div>
              <div style={{ maxWidth: 380 }}>
                <Input label={t('typeName')} value={typed} autoComplete="off" onChange={(event) => setTyped(event.target.value)} {...(written ? { error: t('nameThere', { s: service.name, n: company.name }) } : {})} />
              </div>
            </Card>
          )}
          {field}
          <Refusal error={error} />
          <div className="bc-row bc-wrap">
            <Button
              variant="primary"
              disabled={!right || startDay === ''}
              loading={busy === 'open'}
              onClick={() => void wish('open', async () => {
                await doors.open({ accountId: account.id, company: company!.id, name: typed.trim(), startDay });
                await askAll();
              })}
            >
              {t('yesMine')}
            </Button>
            <Button variant="ghost" onClick={() => go('start')}>{t('later')}</Button>
          </div>
        </>
      )}
    </Page>
  );
}

function ByFile({ service, state, me }: View): ReactNode {
  const talk = useTalk();
  const { t } = talk;
  const doors = useDoors();
  const go = useGo(service);
  const navigate = useNavigate();
  const askAll = useAskAll();
  const writer = writerOf(state, service);
  const [typed, setTyped] = useState('');
  const [agreed, setAgreed] = useState<readonly string[]>([]);
  const { startDay, field } = useStart();
  const { busy, error, wish } = useWish();
  const back = usePath(service)('start', 'choose');
  const fields = writer?.customer ?? [];
  const needs = writer === undefined || writer.company === null || writer.problems.length > 0;
  if (needs && service.file !== undefined) return <SetupPage service={service} state={state} me={me} file={service.file} />;
  if (needs) {
    return (
      <Page title={t('rightCompany')} back={back} width={760}>
        <Card>
          <EmptyState title={t('settingsFirst', { s: service.name })} body={t('settingsFirstText')} actions={<Button variant="primary" onClick={() => void navigate({ to: `/add-on-settings/${encodeURIComponent(writer?.key ?? service.key)}` })}>{t('openSettings')}</Button>} />
          {writer === undefined || writer.problems.length === 0 ? null : <p className="bc-mut">{t('stillMissing', { l: new Intl.ListFormat(talk.tag).format(writer.problems.map((one) => one.setting)) })}</p>}
        </Card>
      </Page>
    );
  }
  const company = writer.company!;
  const right = typed.trim() === company.id;
  return (
    <Page title={t('rightCompany')} sub={t('fileFor', { s: service.name })} back={back} width={760}>
      <Card>
        <div className="bc-row">
          <span className="bc-tile bc-accent"><Icon name="building-2" size={23} /></span>
          <div className="bc-grow"><h2 className="bc-mid bc-any"><Name>{company.name}</Name></h2>{company.name === company.id ? null : <p className="bc-mut"><Mono>{company.id}</Mono></p>}</div>
          {service.file === undefined || !me.connect ? null : <Button onClick={() => go('start', 'setup')}>{t('change')}</Button>}
        </div>
        <div style={{ maxWidth: 380 }}>
          <Input label={t('typeCompany')} value={typed} autoComplete="off" onChange={(event) => setTyped(event.target.value)} {...(typed.trim() !== '' && !right ? { error: t('typedOther', { n: company.id }) } : {})} />
        </div>
      </Card>
      {fields.length === 0 ? (
        <Card><Heading title={t('customerNone')} text={t('numberAsIs')} /></Card>
      ) : (
        <Card>
          <Heading title={t('customerTitle')} text={t('customerText', { s: service.name })} />
          <ul style={{ display: 'grid', gap: 10 }}>
            {fields.map((one) => (
              <li key={one} className="bc-row">
                <Checkbox id={`bc-field-${one}`} checked={agreed.includes(one)} onCheckedChange={(on) => setAgreed(on ? [...agreed, one] : agreed.filter((other) => other !== one))} />
                <label htmlFor={`bc-field-${one}`}>{wordFor(talk, 'customer', one) ?? one}</label>
              </li>
            ))}
          </ul>
          <p className="bc-mut">{t('numberAsIs')}</p>
        </Card>
      )}
      {field}
      <Refusal error={error} />
      {reasonOf(error) === 'customer-fields' ? <div><Button onClick={() => void askAll().then(() => setAgreed([]))}>{t('readAgain')}</Button></div> : null}
      <div className="bc-row bc-wrap">
        <Button
          variant="primary"
          disabled={!right || startDay === '' || !fields.every((one) => agreed.includes(one))}
          loading={busy === 'open'}
          onClick={() => void wish('open', async () => {
            await doors.open({ addOn: writer.key, company: typed.trim(), startDay, customer: fields });
            await askAll();
          })}
        >
          {t('yesMine')}
        </Button>
        <Button variant="ghost" onClick={() => go('start')}>{t('later')}</Button>
      </div>
    </Page>
  );
}

function countryIn(code: string, tag: string): string {
  try {
    return new Intl.DisplayNames(tag, { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}
