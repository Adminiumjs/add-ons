/** What was said about a stop, in the driver's language: on the screens and in the list of what waits. None of it is ever sent or kept. */
import type { AddOnTranslate } from '../shared/host.ts';
import { leftPlace } from '../shared/names.ts';
import type { Handed } from './acts.ts';
import type { QueueLine } from './kept/offline.ts';
import { type Act, metaOf, saidIn, type Stop } from './round.ts';
import type { Reason } from './use-driver.ts';

export function handedWords(t: AddOnTranslate, stop: Pick<Stop, 'name'>, how: Pick<Handed, 'kind' | 'byCustomer' | 'who' | 'leftAt' | 'where'>): string {
  if (how.kind === 'counter') return t('myRound.said.counter', 'Collected at the counter');
  if (how.kind === 'left') return t('myRound.said.left', 'Left here: {where}', { where: leftPlace(t, { leftAt: how.leftAt ?? null, leftWhere: how.where ?? '' }) });
  if (how.kind === 'neighbour') return t('myRound.said.neighbour', 'A neighbour took it: {name}', { name: how.who ?? '' });
  return t('myRound.said.took', '{name} took it', { name: how.byCustomer === true ? stop.name : (how.who ?? '') });
}
export const failedWords = (t: AddOnTranslate, reason: string): string => (reason === '' ? t('myRound.said.failed', 'Could not deliver') : t('myRound.said.failedWhy', 'Could not deliver: {reason}', { reason }));

export function actWords(t: AddOnTranslate, stop: Pick<Stop, 'name'>, act: Act, reason: (id: string | null) => Reason | null): string {
  if (act.type === 'mistake') return t('myRound.said.mistake', 'Not handed over after all');
  if (act.type === 'try') return failedWords(t, reason(act.reasonId)?.name ?? '');
  return handedWords(t, stop, { kind: act.kind ?? 'door', byCustomer: act.byCustomer, who: act.who, leftAt: act.leftAt, where: act.where });
}

/** What a line of the waiting list says. */
export function lineWords(t: AddOnTranslate, line: QueueLine, reason: (id: string | null) => Reason | null): string {
  const { who = '', reason: why = null } = metaOf(line);
  switch (line.kind) {
    case 'start':
      return t('myRound.said.start', 'Round started');
    case 'finish':
      return t('myRound.said.finish', 'Round finished');
    case 'drive':
      return t('myRound.said.way', 'On its way');
    case 'pin':
      return t('myRound.pin.wrong', 'This pin is wrong');
    case 'fault':
      return t('myRound.fault.said', 'Fault: {text}', { text: String(line.op.values?.['text'] ?? '') });
    case 'mistake':
      return t('myRound.said.mistake', 'Not handed over after all');
    case 'try':
      return failedWords(t, reason(why)?.name ?? '');
    case 'handover':
      return actWords(t, { name: who }, saidIn(line), reason);
    default:
      return '';
  }
}
