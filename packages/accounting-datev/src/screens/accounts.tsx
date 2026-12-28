/** WHAT DATEV DOES WITH AN ACCOUNT, said while it is typed: a wrong one would book a wrong tax without a word. */
import type { AccountsHelp } from '@adminium/add-on-books-console';
import { Card, Checkbox, lineName, Refusal, useAskAll, useTalk, useWish, type BooksLine, type Company } from '@adminium/add-on-books-console/parts';
import type { ReactNode } from 'react';

import { accountProblem, codeOf, startAccount, type AccountProblem, type StartName } from '../charts.ts';
import { agreement, isAgreed, pairOf, readSettings, type Datev } from '../settings.ts';
import { useDatevSettings, useSettingsDoor } from './door.ts';
import { sayIn, useSay, type DatevWord, type Say } from './words.ts';

const WHY: Readonly<Record<AccountProblem, DatevWord>> = {
  'account-not-a-number': 'whyNotANumber',
  'account-length': 'whyLength',
  'account-of-a-customer': 'whyOfACustomer',
  'account-collective': 'whyCollective',
  'account-needs-more': 'whyNeedsMore',
  'account-other': 'whyOther',
  'account-adds-tax': 'whyAddsTax',
  'account-other-rate': 'whyOtherRate',
  'account-key-twice': 'whyKeyTwice',
  'account-without-tax': 'whyWithoutTax',
  'no-such-tax-code': 'whyNoCode',
};
const DOCUMENT: Readonly<Record<string, DatevWord>> = {
  'only-euro': 'docEuro',
  'before-the-business': 'docBefore',
  'number-empty': 'docNumberEmpty',
  'number-too-long': 'docNumberLong',
  'number-twice': 'docNumberTwice',
  'tax-does-not-fit': 'docTax',
  'nothing-in-it': 'docNothing',
  'too-large': 'docLarge',
  'reverse-charge': 'handReverse',
};
/** Why a document did not get into the file, by the writer's own code. */
export function whyNot(code: string, ref: string | null, tag: string): string | null {
  const say = sayIn(tag);
  const word = DOCUMENT[code] ?? WHY[code as AccountProblem];
  return word === undefined ? null : `${say(word, { a: ref ?? '', r: ref ?? '' })}${code in WHY ? ` ${say('docAccount')}` : ''}`;
}

const byName = (line: string): { key: string; rateBp: number | null } => lineName(line);
/** The customer pays this tax, and DATEV wants the number of each of them beside it. The file does not carry one, so nothing is guessed. */
export const byHand = (line: Pick<BooksLine, 'line'>, tag: string): string | null => (byName(line.line).key === 'reverse-charge' ? sayIn(tag)('handReverse') : null);

const percent = (bp: number, tag: string): string => new Intl.NumberFormat(/^ar\b/.test(tag) ? `${tag}-u-nu-latn` : tag, { style: 'percent' }).format(bp / 10_000);
export function taxName(id: string, tag: string): string | null {
  const code = codeOf(id);
  if (code === undefined) return null;
  const say = sayIn(tag);
  return code.key !== '' ? say('taxKey', { k: code.key, p: percent(code.rateBp, tag) }) : code.rateBp === 0 ? say('taxNone') : say('taxAuto', { p: percent(code.rateBp, tag) });
}

const SOLD = new Set(['sales', 'delivery', 'packs', 'memberships']);
/** The usual account of the chart, where there is one that is surely meant. Tips, rounding and what is free of tax are the adviser's to say. */
export function usualFor({ chart, digits }: Pick<Datev, 'chart' | 'digits'>, line: Pick<BooksLine, 'line'> & { taxed?: boolean }): { account: string; taxCode: string | null } | null {
  const { key, rateBp } = byName(line.line);
  const of = (start: StartName, taxCode: string | null): { account: string; taxCode: string | null } => ({ account: startAccount(chart, digits, start), taxCode });
  const rate = rateBp === 1900 ? '19' : rateBp === 700 ? '7' : null;
  if (SOLD.has(key)) return rate === null ? null : of(rate === '19' ? 'sales1900' : 'sales700', `auto-${rate}`);
  if (key === 'open' && line.taxed !== true) return of('advance', null);
  if (key === 'open') return rate === null ? null : of(rate === '19' ? 'advance1900' : 'advance700', `auto-${rate}`);
  if (key === 'cards') return line.taxed === true ? null : of('vouchers', null);
  if (key === 'cash') return of('till', null);
  return key === 'card' || key === 'transfer' || key === 'online' ? of('transit', null) : null;
}

/** Every pair of account and tax code the lines go to. */
export const pairsOf = (lines: readonly BooksLine[]): string[] => lines.filter((one) => one.account !== null && byHand(one, 'en-US') === null).map((one) => pairOf(one.account!, one.taxCode));

export function useAccounts(lines: readonly BooksLine[] | undefined, { company, may }: { company: Company; may: boolean }): AccountsHelp {
  const { tag, say } = useSay();
  const settings = useDatevSettings(may);
  const datev = settings.data == null ? null : readSettings(settings.data).datev;
  const here = datev === null || lines === undefined ? null : isAgreed(datev, pairsOf(lines));
  // The server says it to everybody; the settings themselves are told only to who may change them.
  const agreed = here === true ? true : (company.agreed?.holds ?? here);
  return {
    refuse: (line, account, taxCode) => byHand(line, tag) ?? whyOf(datev, account, taxCode, say),
    usual: (line) => (datev === null ? null : usualFor(datev, line)),
    usualWord: say('usualWord'),
    usualText: say('usualText', { c: `SKR ${datev?.chart ?? ''}` }),
    agreed,
    agreeFirst: { title: say('agreeFirst'), text: say('agreeFirstText') },
    // Not drawn for a moment as something only others may press.
    Last: agreed === null || (may && (settings.data === undefined || lines === undefined) && settings.error === undefined) ? null : <Tick by={company.agreed} agreed={agreed} {...(datev === null || lines === undefined ? {} : { change: { datev, lines } })} />,
  };
}
function whyOf(datev: Datev | null, account: string, taxCode: string | null, say: Say): string | null {
  const why = datev === null ? null : accountProblem(datev, account, taxCode);
  return why === null || datev === null ? null : say(WHY[why], { a: account, n: account.length, m: datev.digits });
}

/** The one thing nobody can check from here: whether these are the right accounts. */
function Tick({ change, agreed, by }: { change?: { datev: Datev; lines: readonly BooksLine[] }; agreed: boolean; by: Company['agreed'] }): ReactNode {
  const { say } = useSay();
  const talk = useTalk();
  const door = useSettingsDoor();
  const askAll = useAskAll();
  const { busy, error, wish } = useWish();
  const keep = (on: boolean): void => {
    if (change === undefined) return;
    void wish('agreed', () => door.save({ agreed_accounts: on ? agreement(change.datev, pairsOf(change.lines)) : '' })).then((went) => (went ? askAll() : undefined));
  };
  const who = agreed && by?.holds === true && by.by !== null && by.at !== null ? say('tickBy', { n: by.by, d: talk.dayAt(by.at) }) : change === undefined && !agreed ? say('tickOwner') : null;
  return (
    <Card label={say('tickTitle')}>
      <div className="bc-row bc-top">
        <Checkbox id="datev-agreed" checked={agreed} disabled={busy !== null || change === undefined} onCheckedChange={keep} />
        <div className="bc-grow"><label htmlFor="datev-agreed"><b>{say('tick')}</b></label>{who === null ? null : <p>{who}</p>}<p className="bc-mut">{say('tickText')}</p></div>
      </div>
      <Refusal error={error} />
    </Card>
  );
}
