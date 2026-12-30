/**
 * PUTTING A STOP ON A ROUND, AND TAKING IT OFF: the one place that knows which
 * saves that is. Every screen of the office goes through here.
 *
 * A stop never changes hands while the van is out with it, and Adminium holds
 * that on the row as it was and as it would be. So the round and the state are
 * written apart where the round is running: first the round while the stop is
 * still nobody's, then the state. Each entry is one save, in order; when one
 * is refused the rest is not made, and what stands is a stop the next try can
 * go on from.
 */
export type Save = Readonly<Record<string, string | number | boolean | null>>;
export interface StopNow {
  state: string;
  /** Its window, or the one it had: what is kept as it comes off. */
  from: number | null;
  to: number | null;
  /** The round it is on. */
  runId?: string | null;
}
export interface RoundNow {
  id: number | string;
  state: string;
}

/** Everything a stop has only while it is on a round. */
const OFF: Save = { run_id: null, position: null, comes_at: null, released_at: null, loaded_at: null, left_news_at: null, before: null, on_way_said_at: null, told_delivered: false, ended_at: null, outcome: null, ended_how: null, left_note: null };

/** `now` is an ISO moment; a round already let out, or already gone, has told its customers, so this one is told now. */
export function putOn(round: RoundNow, position: number, now: string): Save[] {
  const place = { run_id: round.id, position, comes_at: null, again_said: null };
  if (round.state === 'out') return [place, { state: 'planned', released_at: now, loaded_at: now, left_news_at: now }];
  return [{ ...place, state: 'planned', ...(round.state === 'ready' ? { released_at: now } : {}) }];
}

/**
 * Off its round and back among the stops that wait; `more` goes with it (the
 * day it comes again, and its window that day). With no more its window goes:
 * nobody comes then, and its customer would read it on. It is kept beside it.
 */
export function takeOff(stop: StopNow, more: Save = {}): Save[] {
  const window: Save = stop.from === null || stop.to === null ? {} : { window_from: null, window_to: null, kept_from: new Date(stop.from).toISOString(), kept_to: new Date(stop.to).toISOString() };
  // Missed there: that round still counts it.
  const missed: Save = stop.state === 'failed' && stop.runId != null ? { left_run_id: Number(stop.runId) } : {};
  return [...(stop.state === 'waiting' ? [] : [{ state: 'waiting' }]), { ...OFF, ...missed, ...window, ...more }];
}

/** To another round: off the one, on the other, with the window it has there. */
export function moveTo(stop: StopNow, round: RoundNow, position: number, now: string, window: Save): Save[] {
  const [first, ...rest] = putOn(round, position, now);
  return [...takeOff(stop), { ...first, ...window }, ...rest];
}

/** Rounds a stop can be put on. */
export const TAKES_STOPS = ['planning', 'ready', 'out'] as const;
/** Whether the office may take a stop off its round now: not while the van is out with it, unless it could not be delivered. */
export function comesOff(state: string, roundState: string | null): boolean {
  if (state === 'failed') return true;
  if (state === 'planned') return roundState !== 'out';
  return state === 'on_way' && roundState !== 'out';
}
