/** Five steps with a usual answer in each. They may be left and come back to; done once, the same page is the settings. */
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { PageFrame, useSaid } from '../../shared/PageFrame.tsx';
import { useAccess, type AddOnTranslate } from '../../shared/host.ts';
import { Look } from '../../vans/common/look.tsx';
import { Btn, Icon, IconBtn, isTouch, Refused, useSize } from '../../vans/common/parts.tsx';
import type { Values } from '../../vans/common/ports.ts';
import { today, useSay } from '../../vans/common/say.ts';
import { useBusy, useLoad } from '../../vans/common/use-load.ts';
import { usePorts } from '../../vans/common/use-ports.ts';
import { dayPath, importPath, setupPath, useGo } from '../../vans/common/where.ts';
import { AT, lacks, loadSetup, saveSettings, stepOf, STEPS, type Lack, type Step } from '../common/acts.ts';
import type { StepProps } from './props.ts';
import { Business } from './Business.tsx';
import { Days } from './Days.tsx';
import { Maps } from './Maps.tsx';
import { Messages } from './Messages.tsx';
import { Proof } from './Proof.tsx';
import { Ready } from './Ready.tsx';
import { VansAndDrivers } from './VansAndDrivers.tsx';

export const stepName = (t: AddOnTranslate, step: Step | 'days'): string => {
  switch (step) {
    case 'business':
      return t('setup.step.business', 'Business and depot');
    case 'vans':
      return t('setup.step.vans', 'Vans and drivers');
    case 'proof':
      return t('setup.step.proof', 'Proof');
    case 'messages':
      return t('setup.step.messages', 'Messages');
    case 'maps':
      return t('setup.step.maps', 'Maps and addresses');
    case 'days':
      return t('setup.step.days', 'Days and areas');
  }
};
const isStep = (value: string | null): value is Step => (STEPS as readonly string[]).includes(value ?? '');

export function SetupPage({ t, asked }: { t: AddOnTranslate; asked: string | null }): ReactNode {
  const ports = usePorts();
  const access = useAccess();
  const say = useSay();
  const go = useGo();
  const [size, width] = useSize();
  const law = access.canRead('windows') && access.canRead('closed_days') && access.canRead('areas');
  const { data, error, reload, retry } = useLoad(ports, 'setup', (from) => loadSetup(from, { law }));
  const { busy, trouble, clear, run } = useBusy(t, reload);
  const [said, sayIt] = useSaid();
  const going = useRef(false);
  const title = t('setup.title', 'Set-up');
  const days = asked === 'days' && data?.law != null;
  const ready = asked === 'ready';
  const step: Step = isStep(asked) ? asked : data === null ? 'business' : stepOf(data);
  // The address says where somebody is, so that going back in the browser goes one step back.
  useEffect(() => {
    if (data !== null && !isStep(asked) && !days && !ready) go(setupPath(data.settings.done ? 'business' : stepOf(data)), true);
  });
  // A new step begins at its top.
  useEffect(() => {
    if (typeof window.scrollTo === 'function' && document.documentElement.scrollTop > 200) window.scrollTo({ top: 0 });
    // On a narrow screen the steps lie in a row that scrolls: the present one is in sight.
    const here = document.querySelector<HTMLElement>('.dvv-steps [aria-current]');
    const row = here?.parentElement;
    if (here != null && row != null && typeof row.scrollTo === 'function' && row.scrollWidth > row.clientWidth) row.scrollTo({ left: here.offsetLeft - row.clientWidth / 2 + here.offsetWidth / 2 });
  }, [asked, data === null, width]);
  if (data === null) return <PageFrame t={t} title={title} testId="deliveries-setup" loading={error === null} error={error} onRetry={retry} />;

  const { settings } = data;
  const at = STEPS.indexOf(step);
  const missing = lacks(data);
  const first = !settings.done;
  const reached = settings.step ?? (isStep(asked) ? at + 1 : STEPS.indexOf(stepOf(data)) + 1);
  const save = (values: Values, words?: string): Promise<boolean> =>
    run(() => saveSettings(ports, settings, values)).then((ok) => {
      if (ok) sayIt(words ?? t('setup.saved', 'Saved'));
      return ok;
    });
  /** Where somebody stopped is kept, where the install keeps it, so that another day goes on from there. */
  const open = (to: Step): void => {
    clear();
    const number = STEPS.indexOf(to) + 1;
    if (first && settings.step !== null && number > settings.step) void save({ setup_step: number });
    go(setupPath(to));
  };
  const next = async (commit?: () => Promise<boolean>): Promise<void> => {
    if (going.current) return;
    going.current = true;
    try {
      if (commit !== undefined && !(await commit())) return;
      if (at < STEPS.length - 1) return open(STEPS[at + 1]!);
      if (first && !(await save({ setup_done: true, ...(settings.step === null ? {} : { setup_step: STEPS.length }) }))) return;
      go(setupPath('ready'));
    } finally {
      going.current = false;
    }
  };
  const props: StepProps = { t, say, now: today(), ports, data, busy, trouble, clear, run, save, go, first, sayIt };
  const foot = (commit?: () => Promise<boolean>): ReactNode => (
    <div className="dvv-foot">
      {first ? (
        <>
          {at === 0 ? null : <Btn onClick={() => open(STEPS[at - 1]!)}>{t('setup.back', 'Back')}</Btn>}
          <span className="dvv-grow" />
          {at === STEPS.length - 1 ? null : <Btn onClick={() => void (commit?.() ?? Promise.resolve(true)).then((ok) => ok && go(dayPath()))}>{t('setup.later', 'Later')}</Btn>}
          {/* Never shut while something is saved: leaving a field saves it, and the press that left it must count. */}
          <Btn look="p" {...(busy ? { icon: 'loader' } : {})} onClick={() => void next(commit)}>
            {at === STEPS.length - 1 ? t('setup.done', 'Done') : t('setup.next', 'Next')}
          </Btn>
        </>
      ) : (
        <span className="dvv-mut dvv-row" role="status">
          <Icon name={busy ? 'loader' : 'check'} size={15} />
          {busy ? t('setup.saving', 'Saving') : t('setup.savesItself', 'Every change is saved as you make it.')}
        </span>
      )}
    </div>
  );
  const Body = { business: Business, vans: VansAndDrivers, proof: Proof, messages: Messages, maps: Maps }[step];
  const did = (index: number): boolean => !first || (index < reached && index !== at);
  const lack = (one: Step): boolean => !first && missing.some((what) => AT[what] === one);

  return (
    <PageFrame t={t} title={title} testId="deliveries-setup" status={said}>
      <Look />
      <div ref={size} className={`dvv dvv-${width}${isTouch() ? ' dvv-touch' : ''}`}>
        <p className="dvv-mut">{first ? t('setup.lead', 'Everything has a usual answer already. You can leave and come back.') : t('setup.lead.done', 'What you change here counts from the next round on. What a customer was told stays as it is.')}</p>
        {trouble === null ? null : <Refused title={trouble} action={<IconBtn icon="x" look="g" label={t('shared.setup.close', 'Close')} onClick={clear} />} />}
        {!first && missing.length > 0 && !ready ? <Missing t={t} missing={missing} onOpen={(what) => open(AT[what])} /> : null}
        <div className="dvv-setup">
          <nav className="dvv-card dvv-steps first" aria-label={t('setup.steps', 'Steps')}>
            {STEPS.map((one, index) => {
              const here = one === step && !days && !ready;
              return (
                <button key={one} type="button" aria-current={here ? 'step' : undefined} aria-label={stepName(t, one)} onClick={() => open(one)}>
                  <i className={here ? '' : lack(one) ? 'lacks' : did(index) ? 'did' : ''}>{!here && lack(one) ? <Icon name="circle-alert" size={14} /> : !here && did(index) ? <Icon name="check" size={14} /> : say.number(index + 1)}</i>
                  <span className="w">{stepName(t, one)}</span>
                </button>
              );
            })}
            <hr />
            {data.law === null ? null : (
              <button type="button" aria-current={days ? 'step' : undefined} aria-label={stepName(t, 'days')} onClick={() => go(setupPath('days'))}>
                <i>
                  <Icon name="calendar-days" size={14} />
                </i>
                <span className="w">{stepName(t, 'days')}</span>
              </button>
            )}
            <button type="button" aria-label={t('setup.bringList', 'Bring a list')} onClick={() => go(importPath())}>
              <i>
                <Icon name="upload" size={14} />
              </i>
              <span className="w">{t('setup.bringList', 'Bring a list')}</span>
            </button>
          </nav>
          {ready ? (
            <Ready {...props} missing={missing} onOpen={(what) => open(AT[what])} />
          ) : (
            <section className="dvv-card dvv-step" aria-label={days ? stepName(t, 'days') : stepName(t, step)}>
              <header>
                {first && !days ? <span className="dvv-mut">{t('setup.stepOf', 'Step {n} of {all}', { n: say.number(at + 1), all: say.number(STEPS.length) })}</span> : null}
                <h2>{days ? stepName(t, 'days') : stepName(t, step)}</h2>
              </header>
              {days ? <Days {...props} law={data.law!} foot={foot} /> : <Body key={step} {...props} foot={foot} />}
            </section>
          )}
        </div>
      </div>
    </PageFrame>
  );
}

export function lackWords(t: AddOnTranslate, what: Lack): { title: string; body: string } {
  switch (what) {
    case 'van':
      return { title: t('setup.lack.van', 'No van yet.'), body: t('setup.lack.van.body', 'A round needs one before it can be let out.') };
    case 'vanBarred':
      return { title: t('setup.lack.barred', 'No van may drive.'), body: t('setup.lack.barred.body', 'Each one has a fault it must not leave with.') };
    case 'driver':
      return { title: t('setup.lack.driver', 'No driver has an account.'), body: t('setup.lack.driver.body', 'A round can be put together, but not let out.') };
    case 'depot':
      return { title: t('setup.lack.depot', 'The depot has no address.'), body: t('setup.lack.depot.body', 'No order of stops can be suggested, because nobody knows where the round begins.') };
    case 'business':
      return { title: t('setup.lack.business', 'The business has no name.'), body: t('setup.lack.business.body', 'Customers read it above their delivery and in every mail.') };
    case 'phone':
      return { title: t('setup.lack.phone', 'There is no phone number.'), body: t('setup.lack.phone.body', 'A customer who is not at home, and a driver at a closed door, have nobody to call.') };
    case 'mail':
      return { title: t('setup.lack.mail', 'Adminium sends no mail yet.'), body: t('setup.lack.mail.body', 'Customers hear nothing until the owner sets up sending mail.') };
    case 'clock':
      return { title: t('setup.lack.clock', 'It is not sure that your customers read the right times.'), body: t('setup.lack.clock.body', 'No round is let out before that.') };
    case 'address':
      return { title: t('setup.lack.address', 'Mails go out without a link.'), body: t('setup.lack.address.body', 'Adminium does not know the address customers reach it at. It is set under Settings, Email.') };
    case 'phones':
      return { title: t('setup.lack.phones', 'Whose phones the drivers use is not answered.'), body: t('setup.lack.phones.body', 'Their own phones need an agreement.') };
  }
}
export function Missing({ t, missing, onOpen }: { t: AddOnTranslate; missing: readonly Lack[]; onOpen: (what: Lack) => void }): ReactNode {
  const [all, showAll] = useState(false);
  const shown = all ? missing : missing.slice(0, 3);
  return (
    <section className="dvv-card dvv-missing" aria-label={t('setup.missing', 'Still missing')}>
      <h3>{t('setup.missing', 'Still missing')}</h3>
      <ul>
        {shown.map((what) => {
          const words = lackWords(t, what);
          return (
            <li key={what}>
              <Icon name="circle-alert" size={17} />
              <span className="dvv-grow" style={{ minWidth: 200 }}>
                <b>{words.title}</b> <span className="dvv-mut">{words.body}</span>
              </span>
              <Btn onClick={() => onOpen(what)}>{t('setup.missing.do', 'Do it now')}</Btn>
            </li>
          );
        })}
      </ul>
      {missing.length > shown.length ? (
        <button type="button" className="dvv-link" onClick={() => showAll(true)}>
          {t('setup.missing.more', 'And {n} more', { n: missing.length - shown.length })}
        </button>
      ) : null}
    </section>
  );
}
