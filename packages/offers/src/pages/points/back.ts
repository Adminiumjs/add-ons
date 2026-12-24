/**
 * WHAT THE POINTS GIVE BACK, as money: the one sentence an owner sets the
 * whole thing by. Worked out from the rate and the rewards, never kept.
 */
import type { DataRow } from '../shared/host.ts';

export interface Rate {
  by: 'money' | 'order';
  /** Points for each 1 spent, or for each order. */
  each: number;
  /** The smallest order that earns. */
  from: number;
}

export interface Reward {
  id: string;
  row: DataRow;
  name: string;
  points: number;
  thing: boolean;
  /** What it is worth to a guest: money off, or the thing's price; null where nobody knows the price. */
  worth: number | null;
  /** The app its thing is sold in; null for money off, which works everywhere. */
  app: string | null;
  active: boolean;
  /** Its thing is not there any more. */
  gone: boolean;
}

/** What a round hundred spent gives back, where this is what every point goes on. Null where it cannot be said. */
export function backOf(worth: number | null, points: number, rate: Rate): number | null {
  if (worth === null || !(points > 0) || !(rate.each > 0)) return null;
  if (rate.by === 'money') return ((100 * rate.each) / points) * worth;
  if (!(rate.from > 0)) return null;
  return (worth / (Math.ceil(points / rate.each) * rate.from)) * 100;
}

/** The reward in use that gives back most, by what a point is worth. */
export function dearest(rewards: readonly Reward[]): Reward | null {
  let best: Reward | null = null;
  for (const reward of rewards) {
    if (!reward.active || reward.gone || reward.worth === null || reward.points <= 0) continue;
    if (best === null || reward.worth / reward.points > (best.worth ?? 0) / best.points) best = reward;
  }
  return best;
}

/** From what to what the other rewards in use give back. */
export function range(rewards: readonly Reward[], rate: Rate, but?: string): { least: number; most: number } | null {
  const backs = rewards.filter((reward) => reward.active && !reward.gone && reward.id !== but).flatMap((reward) => backOf(reward.worth, reward.points, rate) ?? []);
  return backs.length === 0 ? null : { least: Math.min(...backs), most: Math.max(...backs) };
}

/** A reward that gives back more than twice what the next one does, or a tenth of what is spent where it is the first. */
export const tooMuch = (back: number | null, others: { most: number } | null): boolean => back !== null && (others === null ? back > 10 : back > others.most * 2);

/** The points a reward would cost to give back about what the others do (two in a hundred where it is the first), as a round figure. */
export function suggested(worth: number | null, rate: Rate, others: { least: number; most: number } | null): number | null {
  if (worth === null || !(worth > 0) || !(rate.each > 0)) return null;
  if (rate.by === 'order' && !(rate.from > 0)) return Math.ceil(10 * rate.each);
  const back = others === null ? 2 : (others.least + others.most) / 2;
  if (rate.by === 'order') return Math.max(1, Math.ceil(Math.round((worth / back) * 100) / rate.from)) * Math.ceil(rate.each);
  const exact = ((worth * 100) / back) * rate.each;
  const step = exact >= 100 ? 50 : exact >= 20 ? 10 : 1;
  return Math.max(1, Math.ceil(exact / step - 1e-9) * step);
}

/** The last day points earned in a month count: the end of the same month, so many months on. Null: they never end. */
export function endOf(day: string, months: number): string | null {
  if (months <= 0) return null;
  const [year = 0, month = 1] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + months + 1, 0)).toISOString().slice(0, 10);
}
export function nextMonth(day: string): string {
  const [year = 0, month = 1] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
}
