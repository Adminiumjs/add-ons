/**
 * WHAT THE TAX ADVISER HAS TO SAY FIRST. Nothing is chosen beforehand that
 * only they can know. The two shared accounts are filled in with the chart's
 * own as a start, and say so.
 */
import { Alert, Button, Card, CopyButton, DateInput, Field, Heading, Input, Refusal, SegmentedControl, Select, Skeleton, useWish } from '@adminium/add-on-books-console/parts';
import { useState, type ReactNode } from 'react';

import { startAccount, type Chart } from '../charts.ts';
import type { FileSettings } from '../contract.ts';
import { readSettings, type SettingProblem } from '../settings.ts';
import { useDatevSettings, useSettingsDoor } from './door.ts';
import { LETTER } from './letter.ts';
import { useSay, type DatevWord, type Say } from './words.ts';

const NAMES = ['adviser_number', 'client_number', 'account_digits', 'year_month', 'chart', 'first_day', 'day_account', 'customers_account'] as const;
type Name = (typeof NAMES)[number];
type Form = Readonly<Record<Name, string>>;
const formOf = (settings: FileSettings): Form => Object.fromEntries(NAMES.map((name) => [name, settings[name] == null ? '' : String(settings[name])])) as Form;

/** The accounts the two shared ones begin with, once the chart and the digits are known. */
const usual = (form: Form): { day_account: string; customers_account: string } | null => {
  const digits = Number(form.account_digits);
  return (form.chart !== '03' && form.chart !== '04') || digits < 4 ? null : { day_account: startAccount(form.chart as Chart, digits, 'day'), customers_account: '1'.padEnd(digits + 1, '0') };
};

const WRONG: Readonly<Record<SettingProblem, DatevWord>> = { missing: 'wrongMissing', 'not-a-number': 'wrongDigits', 'out-of-range': 'wrongRange', length: 'wrongLength', 'not-a-customer': 'wrongCustomer', 'not-a-day': 'wrongDay', 'not-here': 'wrongHere' };
function wrongOf(name: Name, code: SettingProblem, form: Form, say: Say): string {
  const digits = Number(form.account_digits) + (name === 'customers_account' ? 1 : 0);
  return say(code === 'out-of-range' && name === 'adviser_number' ? 'wrongAdviser' : code === 'out-of-range' && name === 'client_number' ? 'wrongClient' : WRONG[code], { a: form[name], n: form[name].length, m: digits });
}

export function Setup({ onDone, open, may }: { onDone: () => void; open: boolean; may: boolean }): ReactNode {
  const { say } = useSay();
  const held = useDatevSettings(may);
  if (!may) return <Alert tone="info" title={say('ownerOnly')} />;
  if (held.data === undefined) return held.error === undefined ? <Card><Skeleton height={26} width="50%" /><Skeleton height={36} /><Skeleton height={36} /></Card> : <Refusal error={held.error} />;
  return <Ask held={held.data ?? {}} open={open} onDone={onDone} />;
}

function Ask({ held, open, onDone }: { held: FileSettings; open: boolean; onDone: () => void }): ReactNode {
  const { tag, say } = useSay();
  const door = useSettingsDoor();
  const [form, setForm] = useState(() => formOf(held));
  const [tried, setTried] = useState(false);
  const { busy, error, wish } = useWish();
  const set = (some: Partial<Form>): void =>
    setForm((before) => {
      const next = { ...before, ...some };
      const [was, is] = [usual(before), usual(next)];
      if (is === null) return next;
      // An account somebody typed stays; one that was only the start of another chart follows it.
      const follow = (name: 'day_account' | 'customers_account'): string => (before[name] === '' || before[name] === was?.[name] ? is[name] : next[name]);
      return 'chart' in some || 'account_digits' in some ? { ...next, day_account: follow('day_account'), customers_account: follow('customers_account') } : next;
    });
  const { problems } = readSettings(form);
  const wrong = (name: Name): { error?: string } => {
    const found = tried ? problems.find((one) => one.setting === name) : undefined;
    return found === undefined ? {} : { error: wrongOf(name, found.code as SettingProblem, form, say) };
  };
  const save = (): void => {
    setTried(true);
    if (problems.length > 0) return;
    void wish('save', () => door.save({ ...form, account_digits: Number(form.account_digits), year_month: Number(form.year_month) })).then((went) => (went ? onDone() : undefined));
  };
  const month = new Intl.DateTimeFormat(tag, { month: 'long' });
  const choose = { value: '', label: say('choose'), disabled: true };
  const text = (name: Name, label: DatevWord, hint: DatevWord, locked = false): ReactNode => (
    <Input label={say(label)} hint={say(hint)} dir="ltr" autoComplete="off" maxLength={12} disabled={locked} value={form[name]} onChange={(event) => set({ [name]: event.target.value.trim() })} {...wrong(name)} />
  );
  return (
    <>
      <Card>
        <Heading title={say('askTitle')} text={/^de\b/.test(tag) ? say('askText') : `${say('askText')} ${say('askGerman')}`} action={<CopyButton label={say('askCopy')} text={LETTER} />} />
      </Card>
      <Card>
        <div className="bc-two" style={{ gap: 16 }}>
          {text('adviser_number', 'adviser', 'adviserHint', open)}
          {text('client_number', 'client', 'clientHint', open)}
          <Field label={say('yearStarts')} {...wrong('year_month')}><Select value={form.year_month} options={[choose, ...Array.from({ length: 12 }, (_, at) => ({ value: String(at + 1), label: month.format(new Date(2027, at, 1)) }))]} onChange={(event) => set({ year_month: event.target.value })} /></Field>
          <Field label={say('digits')} hint={say('digitsHint')} {...wrong('account_digits')}><Select value={form.account_digits} options={[choose, ...[4, 5, 6, 7, 8].map((n) => ({ value: String(n), label: String(n) }))]} onChange={(event) => set({ account_digits: event.target.value })} /></Field>
        </div>
        {open ? <p className="bc-mut">{say('locked')}</p> : null}
        <div style={{ display: 'grid', gap: 7, justifyItems: 'start' }}>
          <b>{say('whichChart')}</b>
          <SegmentedControl aria-label={say('whichChart')} value={form.chart} options={[{ value: '03', label: 'SKR 03' }, { value: '04', label: 'SKR 04' }]} onValueChange={(chart) => set({ chart })} />
          {wrong('chart').error === undefined ? null : <p role="alert" className="bc-small bc-ink-danger">{wrong('chart').error}</p>}
        </div>
      </Card>
      <Card>
        <Heading title={say('sharedTitle')} text={say('sharedText')} />
        <div className="bc-two" style={{ gap: 16 }}>
          {text('day_account', 'dayAccount', 'dayAccountHint')}
          {text('customers_account', 'customersAccount', 'customersAccountHint')}
        </div>
      </Card>
      <Card>
        <Heading title={say('newTitle')} text={say('newText')} />
        <div style={{ maxWidth: 220 }}><Field label={say('firstDay')} {...wrong('first_day')}><DateInput value={form.first_day} onChange={(event) => set({ first_day: event.target.value })} /></Field></div>
      </Card>
      <Alert tone="info" title={say('notReadTitle')} body={say('notReadText')} />
      <Refusal error={error} />
      <div className="bc-row bc-wrap">
        <Button variant="primary" loading={busy === 'save'} onClick={save}>{say('save')}</Button>
        {tried && problems.length > 0 ? <span role="alert" className="bc-ink-danger">{say('soManyMissing', { n: problems.length })}</span> : null}
      </div>
    </>
  );
}
