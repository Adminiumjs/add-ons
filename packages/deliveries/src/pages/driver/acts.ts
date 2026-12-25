/**
 * WHAT A DRIVER SAYS, AS LINES OF THE WAITING LIST. Every act is a row of its
 * own with the time of the press; a correction names the row it corrects and
 * takes nothing away. An act that is not sent yet is named by its line, and
 * the list puts the row's number in when it is there. No line carries a
 * sentence: `lineWords` says each one to whoever looks at it.
 */
import { isoOf } from './clock.ts';
import type { NewLine, Row } from './kept/offline.ts';
import { correctsOf, type Goods, type HandKind, isHandedOver, type Meta, type Round, type Stop, type Why } from './round.ts';
import { newKey } from './ports.ts';
import type { LeftAt, NoProof } from '../../shared/doorstep.ts';

const keyIn = (id: string): string | number => (/^\d+$/.test(id) ? Number(id) : id);
const about = (stop: Stop, more: Partial<Meta> = {}): Record<string, unknown> => ({ run: stop.runId, stop: stop.id, n: stop.n, who: stop.name, ...more });
const filled = (values: Row): Row => Object.fromEntries(Object.entries(values).filter(([, value]) => value !== null && value !== undefined && value !== ''));

export const startRound = (run: Round, at: number): NewLine => ({
  kind: 'start',
  op: { type: 'act', table: 'runs', id: keyIn(run.id), action: 'out', from: 'ready', values: { left_said_at: isoOf(at) } },
  meta: { run: run.id },
});
export const finishRound = (run: Round, at: number): NewLine => ({
  kind: 'finish',
  op: { type: 'act', table: 'runs', id: keyIn(run.id), action: 'done', from: 'out', values: { back_said_at: isoOf(at) } },
  meta: { run: run.id },
});
export const driveThere = (stop: Stop, at: number): NewLine => ({
  kind: 'drive',
  op: { type: 'act', table: 'stops', id: keyIn(stop.id), action: 'on_way', from: 'planned', values: { on_way_said_at: isoOf(at) } },
  meta: about(stop),
});
export const pinIsWrong = (stop: Stop, note: string): NewLine => ({
  kind: 'pin',
  op: { type: 'update', table: 'stops', id: keyIn(stop.id), values: { pin_wrong: true, ...filled({ pin_note: note.trim().slice(0, 300) }) } },
  meta: about(stop),
});

/** Why less than all of something was handed over. */
export type Lacking = 'missing' | 'damaged' | 'notTaken';
export interface Lack {
  goods: Goods;
  /** How many were not handed over. */
  amount: number;
  why: Lacking;
}
export const lackOf = (goods: Goods): Lack => (goods.damaged > 0 ? { goods, amount: goods.damaged, why: 'damaged' } : { goods, amount: goods.short, why: goods.notTaken ? 'notTaken' : 'missing' });
/** Hidden from the list of what waits: it belongs to the hand-over sent right behind it. */
export const goodsLack = (stop: Stop, { goods, amount, why }: Lack): NewLine => ({
  kind: 'goods',
  op: { type: 'update', table: 'stop_items', id: keyIn(goods.id), values: { short: why === 'damaged' ? 0 : amount, damaged: why === 'damaged' ? amount : 0, not_wanted: why === 'notTaken' && amount > 0 } },
  meta: about(stop),
  quiet: true,
});

export interface Handed {
  kind: HandKind;
  byCustomer?: boolean;
  who?: string;
  leftAt?: LeftAt | null;
  /** Typed: the place itself, or where exactly at the one chosen. */
  where?: string;
  note?: string;
  noProof?: NoProof | null;
  shortPaid?: boolean;
}
const replaces = (stop: Stop, type: 'handover' | 'try'): Row => {
  const last = correctsOf(stop, type);
  if (last === null) return {};
  return { replaces_id: last.rowId === null ? { $line: last.lineId } : keyIn(last.rowId) };
};

export const handedOver = (stop: Stop, how: Handed, at: number): NewLine => ({
  kind: 'handover',
  op: {
    type: 'create',
    table: 'handovers',
    values: {
      stop_id: keyIn(stop.id), kind: how.kind, by_customer: how.byCustomer === true, short_paid: how.shortPaid === true, said_at: isoOf(at),
      ...filled({ left_at: how.leftAt, no_proof: how.noProof, to_name: how.who?.trim().slice(0, 120), left_where: how.where?.trim().slice(0, 200), note: how.note?.trim().slice(0, 500) }),
      ...replaces(stop, 'handover'),
    },
    key: newKey(),
  },
  meta: about(stop),
});

/** Said beside the stop, because Adminium has it as handed over and takes no other word on it from a driver. */
const beside = (stop: Stop, why: Why, at: number, more: Row = {}): NewLine['op'] => ({
  type: 'create',
  table: 'late_acts',
  values: { stop_ref: keyIn(stop.id), run_ref: keyIn(stop.runId), kind: 'try', why, said_at: isoOf(at), ...filled(more) },
  key: newKey(),
});
export const pressedByMistake = (stop: Stop, at: number): NewLine => ({ kind: 'mistake', op: beside(stop, 'mistake', at), meta: about(stop) });

export const notDelivered = (stop: Stop, how: { reasonId: string; note?: string; noProof?: NoProof | null }, at: number): NewLine => ({
  kind: 'try',
  op: isHandedOver(stop)
    ? beside(stop, 'not_after_all', at, { reason_ref: keyIn(how.reasonId), words: how.note?.trim().slice(0, 500), no_proof: how.noProof })
    : { type: 'create', table: 'tries', values: { stop_id: keyIn(stop.id), reason_id: keyIn(how.reasonId), said_at: isoOf(at), ...filled({ note: how.note?.trim().slice(0, 500), no_proof: how.noProof }), ...replaces(stop, 'try') }, key: newKey() },
  meta: about(stop, { reason: how.reasonId }),
});

/** Which act a picture is of, said so that it can be found when its line is no longer kept. */
export interface OfAct {
  line: string;
  table: 'handovers' | 'tries';
  stop: string;
  saidAt: string;
}
export const pictureOf = (stop: Stop, act: OfAct, kind: 'signature' | 'photo', held: string, bytes: number, at: number): NewLine => ({
  kind: 'picture',
  op: { type: 'create', table: 'proofs', values: { of: act, kind, file: held, said_at: isoOf(at) }, key: newKey() },
  meta: about(stop, { bytes, act: act.line }),
});

export interface Fault {
  vanId: string;
  text: string;
  mustStop: boolean;
  /** A picture held on the phone. */
  photo: string | null;
}
export const faultOf = (runId: string, { vanId, text, mustStop, photo }: Fault): NewLine => ({
  kind: 'fault',
  op: { type: 'create', table: 'vehicle_faults', values: { vehicle_id: keyIn(vanId), text: text.trim().slice(0, 500), stops_use: mustStop, ...filled({ photo }) }, key: newKey() },
  meta: { run: runId },
});
