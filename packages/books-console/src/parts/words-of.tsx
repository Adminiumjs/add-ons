/** What a document is called, and what a switch and a stop say. */
import type { ReactNode } from 'react';

import type { BooksLists, Company, Entry, Rule } from '../doors.ts';
import type { WordKey } from '../words/index.ts';
import type { BooksService } from '../service.ts';
import { Mono, Name } from './parts.tsx';
import type { Talk } from './talk.tsx';

const KINDS: Readonly<Record<string, WordKey>> = { invoice: 'kindInvoice', credit: 'kindCredit', takings: 'kindTakings', payment: 'kindPayment', refund: 'kindRefund', opening: 'kindOpening' };

type Named = Pick<Entry, 'kind' | 'number' | 'day'> & Partial<Pick<Entry, 'app' | 'customer'>>;
/** Which sentence names an entry: a day by its app, an invoice by its customer, where that is known. */
const namedBy = ({ kind, app, customer }: Named): WordKey => (kind === 'takings' && app != null ? 'kindTakingsOf' : customer != null && kind in KINDS ? 'withCustomer' : (KINDS[kind] ?? 'kindOther'));
/** "Invoice INV-0141, Hotel am Markt", "Point of Sale, takings of 14 June". */
export function whatIs(entry: Named, talk: Talk): ReactNode {
  const values = { n: <Mono>{entry.number}</Mono>, d: <bdi>{talk.day(entry.day)}</bdi>, a: <Name>{entry.app}</Name>, c: <Name>{entry.customer}</Name> };
  const by = namedBy(entry);
  return talk.say(by, by === 'withCustomer' ? { ...values, w: talk.say(KINDS[entry.kind]!, values) } : values);
}
/** The same as text, for a title and a question. */
export const whatText = (entry: Named, talk: Talk): string => {
  const apart = (text: string): string => `\u2068${text}\u2069`;
  const values = { n: apart(entry.number), d: talk.day(entry.day), a: apart(entry.app ?? ''), c: apart(entry.customer ?? '') };
  const by = namedBy(entry);
  return talk.t(by, by === 'withCustomer' ? { ...values, w: talk.t(KINDS[entry.kind]!, values) } : values);
};

/** Why it is not in the books. What only the add-on that writes the files can say, it says itself; everything else is the server's sentence. */
export function whyNot({ file }: Pick<BooksService, 'file'>, said: { code: string | null; part: string | null; ref: string | null; say: string | null }, tag: string): string | null {
  const own = said.code === 'not-in-file' && said.part !== null ? file?.whyNot(said.part, said.ref, tag) : said.code === 'no-match' && said.ref !== null ? file?.byHand({ line: said.ref }, tag) : null;
  return own ?? said.say;
}

/** What a tax code is called: as the add-on says it, else as it is called in the books. */
export const codeName = ({ file, ownCodes }: Pick<BooksService, 'file' | 'ownCodes'>, id: string, codes: BooksLists['taxCodes'] | undefined, talk: Pick<Talk, 't' | 'tag'>): string => {
  const own = ownCodes?.[id];
  return file?.taxName(id, talk.tag) ?? (own === undefined ? undefined : talk.t(own)) ?? codes?.find((one) => one.id === id)?.name ?? id;
};

const RULES: Readonly<Record<string, { icon: string; does: WordKey }>> = {
  invoices: { icon: 'file-text', does: 'ruleInvoicesDoes' },
  days: { icon: 'shopping-bag', does: 'ruleDaysDoes' },
  corrections: { icon: 'pencil', does: 'ruleCorrectionsDoes' },
};
export const ruleLook = (rule: Pick<Rule, 'words'>): { icon: string; does: WordKey } => RULES[rule.words.key] ?? { icon: 'file-text', does: 'ruleDaysDoes' };
export function ruleName(rule: Pick<Rule, 'words' | 'rule'>, talk: Talk): string {
  if (rule.words.key === 'days') return talk.t('ruleDays', { a: rule.words.app ?? rule.rule });
  return rule.words.key === 'invoices' ? talk.t('ruleInvoices') : rule.words.key === 'corrections' ? talk.t('ruleCorrections') : rule.rule;
}

/** Why everything stands still, and what a person can do about it. */
export function holdWords(company: Pick<Company, 'hold' | 'holdAbout' | 'holdSay' | 'holdSince' | 'name'>, service: string, talk: Talk): { title: string; text: string; tone: 'danger' | 'info' | 'warn'; icon: string; way: 'sign-in' | 'guide' | 'go-on' | 'none'; yes: WordKey } {
  const values = { s: service, c: company.name, n: company.holdAbout ?? '', d: company.holdSince === null ? '' : talk.dayAt(company.holdSince) };
  const of = (title: WordKey, text: WordKey, tone: 'danger' | 'info' | 'warn', icon: string, way: 'sign-in' | 'guide' | 'go-on' | 'none', yes: WordKey = 'goOn') => ({ title: talk.t(title, values), text: talk.t(text, values), tone, icon, way, yes });
  switch (company.hold) {
    case 'sign-in':
      return of('holdSignIn', 'holdSignInText', 'danger', 'log-in', 'sign-in');
    case 'setup':
      return of('holdSetup', 'holdSetupText', 'danger', 'circle-x', 'guide');
    case 'setting':
      return of('holdSetting', 'holdSettingText', 'warn', 'sliders-horizontal', 'guide');
    case 'permission':
      return of('holdPermission', 'holdPermissionText', 'danger', 'log-in', 'sign-in');
    case 'company':
      return of('holdCompany', 'holdCompanyText', 'danger', 'building-2', 'sign-in');
    case 'switched-off':
      return of('holdSwitchedOff', 'holdSwitchedOffText', 'warn', 'circle-pause', 'none');
    case 'copied':
      return of('holdCopied', 'holdCopiedText', 'info', 'copy', 'go-on', 'takeOver');
    case 'restored':
      return of('holdRestored', 'holdRestoredText', 'warn', 'history', 'go-on');
    case 'away':
      return company.holdAbout === null ? of('holdAway', 'holdAwayText', 'warn', 'hourglass', 'go-on') : of('holdOther', 'holdOtherText', 'danger', 'copy', 'go-on', 'takeOver');
    case 'stopped':
      return of('holdStopped', 'holdStoppedText', 'danger', 'scale', 'go-on', 'rightGoOn');
    case 'paused':
      return of('holdPaused', 'holdPausedText', 'info', 'circle-pause', 'go-on');
    default:
      return { ...of('holdUnknown', 'holdUnknownText', 'warn', 'circle-alert', 'none'), ...(company.holdSay === null ? {} : { text: company.holdSay }) };
  }
}
