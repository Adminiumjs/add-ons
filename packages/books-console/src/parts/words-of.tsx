/** What a document is called, and what a switch and a stop say. */
import type { ReactNode } from 'react';

import type { Company, Entry, Rule } from '../doors.ts';
import type { WordKey } from '../words/index.ts';
import { Mono } from './parts.tsx';
import type { Talk } from './talk.tsx';

const KINDS: Readonly<Record<string, WordKey>> = { invoice: 'kindInvoice', credit: 'kindCredit', takings: 'kindTakings', payment: 'kindPayment', refund: 'kindRefund', opening: 'kindOpening' };

/** "Invoice INV-0141", "Takings of 14 June". */
export function whatIs(entry: Pick<Entry, 'kind' | 'number' | 'day'>, talk: Talk): ReactNode {
  return talk.say(KINDS[entry.kind] ?? 'kindOther', { n: <Mono>{entry.number}</Mono>, d: <bdi>{talk.day(entry.day)}</bdi> });
}
/** The same as text, for a title and a question. */
export const whatText = (entry: Pick<Entry, 'kind' | 'number' | 'day'>, talk: Talk): string => talk.t(KINDS[entry.kind] ?? 'kindOther', { n: `\u2068${entry.number}\u2069`, d: talk.day(entry.day) });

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
export function holdWords(company: Pick<Company, 'hold' | 'holdAbout' | 'holdSince' | 'name'>, service: string, talk: Talk): { title: string; text: string; tone: 'danger' | 'info' | 'warn'; icon: string; way: 'sign-in' | 'guide' | 'go-on' | 'none'; yes: WordKey } {
  const values = { s: service, c: company.name, n: company.holdAbout ?? '', d: company.holdSince === null ? '' : talk.dayAt(company.holdSince) };
  const of = (title: WordKey, text: WordKey, tone: 'danger' | 'info' | 'warn', icon: string, way: 'sign-in' | 'guide' | 'go-on' | 'none', yes: WordKey = 'goOn') => ({ title: talk.t(title, values), text: talk.t(text, values), tone, icon, way, yes });
  switch (company.hold) {
    case 'sign-in':
      return of('holdSignIn', 'holdSignInText', 'danger', 'log-in', 'sign-in');
    case 'setup':
      return of('holdSetup', 'holdSetupText', 'danger', 'circle-x', 'guide');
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
      return of('holdUnknown', 'holdUnknownText', 'warn', 'circle-alert', 'none');
  }
}
