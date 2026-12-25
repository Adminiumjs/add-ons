/** What was said about a stop, in the driver's language: on the screens, in the list of what waits, and in what the office gets if it is not taken. */
import type { AddOnTranslate } from '../shared/host.ts';
import type { Handed } from './acts.ts';
import type { Act, Stop } from './round.ts';
import type { Reason } from './use-driver.ts';

export function handedWords(t: AddOnTranslate, stop: Pick<Stop, 'name'>, how: Pick<Handed, 'kind' | 'byCustomer' | 'who' | 'where'>): string {
  if (how.kind === 'counter') return t('myRound.said.counter', 'Collected at the counter');
  if (how.kind === 'left') return t('myRound.said.left', 'Left here: {where}', { where: how.where ?? '' });
  if (how.kind === 'neighbour') return t('myRound.said.neighbour', 'A neighbour took it: {name}', { name: how.who ?? '' });
  return t('myRound.said.took', '{name} took it', { name: how.byCustomer === true ? stop.name : (how.who ?? '') });
}
export const failedWords = (t: AddOnTranslate, reason: string): string => (reason === '' ? t('myRound.said.failed', 'Could not deliver') : t('myRound.said.failedWhy', 'Could not deliver: {reason}', { reason }));

export function actWords(t: AddOnTranslate, stop: Stop, act: Act, reason: (id: string | null) => Reason | null): string {
  if (act.type === 'mistake') return t('myRound.said.mistake', 'Not handed over after all');
  if (act.type === 'try') return failedWords(t, reason(act.reasonId)?.name ?? '');
  return handedWords(t, stop, { kind: act.kind ?? 'door', byCustomer: act.byCustomer, who: act.who, where: act.where });
}
