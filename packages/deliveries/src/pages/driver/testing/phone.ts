/** A phone for the page's tests: a round in the world of the stand-in host, and a small Adminium behind it that hears what is sent. */
import dataKit from '@adminium/add-on-contracts/runtime/data';

import { seed, world } from '../../testing/host.tsx';
import { SmallAdminium } from './small-adminium.ts';

type Row = Record<string, unknown>;
export const PERSON = 'ali';
export let adminium = new SmallAdminium(0);
let visit = 0;

/** The world's lists as the small Adminium has them now, without what is no longer this driver's. */
export function sync(): void {
  for (const [table, rows] of Object.entries(adminium.tables)) {
    const items = table === 'stop_items' ? new Set((adminium.tables['stops'] ?? []).filter((stop) => !adminium.given.has(Number(stop['run_id']))).map((stop) => stop['id'])) : null;
    seed(table, rows.filter((row) => (items === null ? !adminium.given.has(Number(table === 'runs' ? row['id'] : row['run_id'])) : items.has(row['stop_id']))) as never);
  }
}

const NAMES = ['Anna Berger', 'Oliver Brandt', 'Café Morgenrot', 'Mira Novak'];
const STREETS = ['Ahornbogen 7', 'Birkenstieg 2', 'Alte Kelterei 3', 'Am Mühlbach 11'];
const REASONS: [string, string, boolean, boolean][] = [['nobody_there', 'Nobody there', true, false], ['refused', 'Refused', false, false], ['damaged', 'Damaged', true, true]];

/** Four stops on the round "North", ready or on the road. */
export function newRound(state: 'ready' | 'out' = 'out', shop: Row = {}): void {
  visit += 1;
  adminium = new SmallAdminium(4);
  Object.assign(adminium.tables['runs']![0]!, { state, driver_id: PERSON, vehicle_id: 5, starts_at: '2027-03-11T07:00:00Z', stops_done: 0, stops_failed: 0, ...(state === 'out' ? { left_said_at: '2027-03-11T07:05:00Z' } : {}) });
  for (const [at, stop] of adminium.tables['stops']!.entries()) {
    Object.assign(stop, { name: NAMES[at], line1: STREETS[at], postcode: '37170', town: 'Uslar', country: 'DE', phone: '+49 5571 000000', reference: String(1042 + at), note: at === 0 ? 'Ring twice, the bell is weak' : '', amount_open: at === 2 ? '38.40' : null, currency: 'EUR', window_from: '2027-03-11T12:00:00Z', window_to: '2027-03-11T14:00:00Z', has_mail: at !== 2, place: { lat: 51.6 + at / 100, lng: 9.6 }, changed_at: null });
  }
  adminium.tables['vehicles'] = [{ id: 5, name: 'Green van', plate: 'NOM-K 214', has_bar: false, active: true }];
  adminium.tables['fail_reasons'] = REASONS.map(([code, name, again, photo], at) => ({ id: 7 + at, code, name, names: null, again, needs_photo: photo, position: at, active: true }));
  adminium.tables['settings'] = [{ id: 1, business_name: 'Sollinger Kiste', phone: '+49 5571 111', proof_door: 'name', proof_left: 'photo', amount_shown: true, ...shop }];
  world.splat = '';
  sync();
}

const after = <T,>(call: Promise<T>): Promise<T> => call.finally(sync);
Object.assign(dataKit as object, {
  useQueueSession: () => {
    const session = adminium.session();
    return {
      ...session,
      storeName: `adminium-queue:add-on.deliveries:c1:v${String(visit)}:${PERSON}`,
      connectionId: `c1:v${String(visit)}`,
      create: (...given: Parameters<typeof session.create>) => after(session.create(...given)),
      update: (...given: Parameters<typeof session.update>) => after(session.update(...given)),
      act: (...given: Parameters<typeof session.act>) => after(session.act(...given)),
    };
  },
});

// A fault goes through the host's plain save: it keeps no key.
const plainWrite = (dataKit as unknown as { useWrite: (table: string) => Record<string, unknown> }).useWrite;
Object.assign(dataKit as object, {
  useWrite: (table: string) => (table === 'vehicle_faults' ? { ...plainWrite(table), create: async (values: Row) => after(Promise.resolve({ row: adminium.put(table, { state: 'open', ...values }) })) } : plainWrite(table)),
});
