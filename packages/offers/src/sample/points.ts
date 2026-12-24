/**
 * THE SAMPLE'S MEMBERS: eight people of an invented café, with four months of
 * points behind them. One has just joined, one is known by a mobile alone,
 * one has a reward not used yet, one stands below zero after a refund, one
 * brought in a whole team's coffees on one day, one is Gold and one Platinum.
 *
 * Nothing is typed as a sum: every order's points are the floor of what was
 * paid, every refund takes back only the difference, every swap takes from
 * the month that ends first — the ledger's own rule, walked here once more,
 * because adding sample data posts nothing.
 */
import { voucherName } from '../adjust/names.ts';
import type { Row } from './bundle.ts';

type When = [month: number, day: number, time: string];
type Did =
  | { did: 'bring'; at: When; points: number; ever: number }
  | { did: 'earn'; at: When; app: App; order: string; paid: number }
  | { did: 'return'; at: When; app: App; order: string; back: number }
  | { did: 'swap'; at: When; app: App; reward: Reward; used: When | null };
type App = 'pos' | 'ordering' | 'ecommerce-shop';
type Reward = 'croissant' | 'five' | 'latte' | 'bowl' | 'cups';

const REWARDS: Readonly<Record<Reward, { name: string; points: number; worth: 'thing' | 'amount'; value: number; app: App | null; active: boolean }>> = {
  croissant: { name: 'Croissant', points: 180, worth: 'thing', value: 380, app: 'pos', active: true },
  latte: { name: 'Latte', points: 250, worth: 'thing', value: 480, app: 'pos', active: true },
  five: { name: '$5.00 off', points: 250, worth: 'amount', value: 500, app: null, active: true },
  bowl: { name: 'Breakfast Bowl', points: 600, worth: 'thing', value: 1200, app: 'pos', active: true },
  cups: { name: 'Two Stoneware Cups', points: 1500, worth: 'thing', value: 2400, app: 'ecommerce-shop', active: false },
};
const LEVELS = [
  { key: 'silver', name: 'Silver', from: 0, group: null },
  { key: 'gold', name: 'Gold', from: 1000, group: 'regulars' },
  { key: 'platinum', name: 'Platinum', from: 2500, group: 'friends' },
] as const;

interface Person {
  key: string;
  name: string;
  mailed: boolean;
  mobile: string | null;
  joined: When;
  app: App;
  by: string;
  old?: string;
  did: Did[];
}
const till = (at: When, order: number, paid: number): Did => ({ did: 'earn', at, app: 'pos', order: `Ticket ${String(order)}`, paid });
const online = (at: When, order: number, paid: number): Did => ({ did: 'earn', at, app: 'ordering', order: `Order ${String(order)}`, paid });
const shop = (at: When, order: number, paid: number): Did => ({ did: 'earn', at, app: 'ecommerce-shop', order: `Order DC-${String(order)}`, paid });

/** Months are counted from this one: −1 is last month; a day below zero is that many days ago. Money in cents. */
const PEOPLE: readonly Person[] = [
  { key: 'aisha', name: 'Aisha Bello', mailed: true, mobile: '0209120144', joined: [-4, 1, '08:41'], app: 'pos', by: 'Sam Rivera', old: '1003', did: [{ did: 'bring', at: [-4, 1, '08:41'], points: 2110, ever: 2710 }, till([-4, 1, '08:42'], 5188, 1530), till([-3, 10, '10:05'], 5544, 2240), { did: 'swap', at: [-3, 24, '09:12'], app: 'pos', reward: 'bowl', used: [-3, 24, '09:14'] }, till([-1, 12, '09:50'], 6204, 1890)] },
  { key: 'dana', name: 'Dana Whitfield', mailed: true, mobile: '0209120132', joined: [-4, 2, '07:55'], app: 'pos', by: 'Sam Rivera', old: '1001', did: [{ did: 'bring', at: [-4, 2, '07:55'], points: 1240, ever: 1490 }, till([-4, 18, '08:20'], 5301, 1430), online([-3, 9, '12:40'], 2044, 3150), { did: 'swap', at: [-3, 9, '12:44'], app: 'ordering', reward: 'five', used: [-3, 23, '12:10'] }, shop([-2, 21, '16:02'], 1031, 6200), { did: 'return', at: [-2, 28, '11:15'], app: 'ecommerce-shop', order: 'Order DC-1031', back: 2224 }, till([-1, 11, '08:05'], 6190, 930)] },
  { key: 'luis', name: 'Luis Romano', mailed: false, mobile: '0209120781', joined: [-4, 5, '09:30'], app: 'pos', by: 'Jordan Diaz', old: '1002', did: [{ did: 'bring', at: [-4, 5, '09:30'], points: 420, ever: 420 }, till([-2, 7, '09:14'], 5860, 1250)] },
  { key: 'grace', name: 'Grace Weber', mailed: true, mobile: '0209120670', joined: [-3, 2, '13:10'], app: 'pos', by: 'Alex Chen', old: '1088', did: [{ did: 'bring', at: [-3, 2, '13:10'], points: 390, ever: 390 }, till([-2, 15, '10:22'], 5931, 2180), { did: 'swap', at: [-1, 10, '08:31'], app: 'pos', reward: 'latte', used: null }] },
  { key: 'maya', name: 'Maya Chen', mailed: true, mobile: '0209120417', joined: [-3, 8, '19:26'], app: 'ordering', by: 'customer', did: [online([-3, 14, '12:15'], 2071, 4650), online([-3, 28, '12:20'], 2133, 5800), shop([-2, 12, '15:40'], 1027, 7400), till([-2, 26, '08:15'], 6031, 1190), online([-1, 2, '12:10'], 2290, 5280), online([-1, 9, '12:25'], 2318, 4520)] },
  { key: 'kwame', name: 'Kwame Boateng', mailed: true, mobile: '0209120555', joined: [-3, 11, '18:03'], app: 'ordering', by: 'customer', did: [online([-3, 20, '12:30'], 2098, 9200), online([-2, 4, '12:45'], 2155, 6150), online([-2, 18, '13:00'], 2211, 10730), { did: 'swap', at: [-2, 18, '20:14'], app: 'ordering', reward: 'five', used: [-2, 25, '12:31'] }, online([-2, 25, '12:35'], 2246, 2590), { did: 'return', at: [-2, 27, '10:05'], app: 'ordering', order: 'Order 2211', back: 5500 }] },
  { key: 'omar', name: 'Omar Said', mailed: true, mobile: '0209120263', joined: [-2, 3, '07:48'], app: 'pos', by: 'Jordan Diaz', old: '1140', did: [{ did: 'bring', at: [-2, 3, '07:48'], points: 95, ever: 95 }, till([-1, 1, '08:01'], 6077, 890), till([0, -3, '08:12'], 6241, 1420), till([0, -3, '09:47'], 6250, 2260), till([0, -3, '11:30'], 6262, 1980), till([0, -3, '12:58'], 6271, 3140), till([0, -3, '14:05'], 6279, 1760), till([0, -3, '15:36'], 6288, 2450)] },
  { key: 'elena', name: 'Elena Voss', mailed: true, mobile: '0209120909', joined: [0, -1, '09:20'], app: 'pos', by: 'Sam Rivera', did: [] },
];

const ref = (label: string) => ({ '@ref': label });
const at = ([month, day, time]: When) => (day < 0 ? { '@day': day, '@time': time } : { '@month': month, '@dom': day, '@time': time });
const money = (cents: number): string => (cents / 100).toFixed(2);
/** The day a month's points end. The oldest of the one known by a mobile end soon; the others later this year, one after the other. */
const ends = (person: Person, month: number) => ({ '@day': person.key === 'luis' && month === -4 ? 20 : 350 + month * 30 });

export interface PointsSample {
  rewards: Row[];
  levels: Row[];
  offers: Row[];
  groups: Row[];
  held: Row[];
  members: Row[];
  lots: Row[];
  vouchers: Row[];
  uses: Row[];
  applied: Row[];
  entries: Row[];
}

export function samplePoints(code: (n: number) => string): PointsSample {
  const out: PointsSample = { rewards: [], levels: [], offers: [], groups: [], held: [], members: [], lots: [], vouchers: [], uses: [], applied: [], entries: [] };
  Object.entries(REWARDS).forEach(([key, reward], position) =>
    out.rewards.push({ '@label': `reward:${key}`, name: reward.name, points: reward.points, worth: reward.worth, value: money(reward.value), ...(reward.worth === 'thing' ? { what: 'item' } : {}), source_table: '', source_row: reward.worth === 'thing' ? key : '', ...(reward.app === null ? {} : { app: reward.app }), min_spend: '0', not_alone: reward.worth === 'thing', valid_days: 30, active: reward.active, position: position + 1 }),
  );
  LEVELS.forEach((level, position) => out.levels.push({ '@label': `level:${level.key}`, name: level.name, from_points: level.from, ...(level.group === null ? {} : { group_id: ref(`group:${level.group}`) }), position: position + 1 }));
  out.groups.push({ '@label': 'group:friends', name: 'Friends of the house' });
  for (const [group, name, value] of [['regulars', 'Regulars, member price', '5'], ['friends', 'Friends of the house, member price', '10']] as const) {
    out.offers.push({ '@label': `offer:${group}`, name, public_name: { 'en-US': 'Member price', 'de-DE': 'Mitgliederpreis', 'fr-FR': 'Prix membre', 'da-DK': 'Medlemspris', 'cs-CZ': 'Členská cena', 'ar-EG': 'سعر الأعضاء', 'zh-CN': '会员价', 'zh-TW': '會員價' }, gives: 'percent', value, trigger: 'automatic', applies_to: 'order', group_id: ref(`group:${group}`), first_order_only: false, budget_open: true, combinable: false, status: 'active', used_up: false });
  }

  let vouchers = 300;
  for (const [index, person] of PEOPLE.entries()) {
    const member = `member:${person.key}`;
    const lots = new Map<number, number>();
    const orders = new Map<string, { paid: number; back: number; has: number; month: number }>();
    const entries: Row[] = [];
    const byDay = new Map<string, number>();
    let ever = 0;
    let last: { at: When; app: App } | null = null;
    const put = (month: number, points: number): void => void lots.set(month, (lots.get(month) ?? 0) + points);
    const write = (did: Did, month: number, points: number, counts: number, more: Row): void => {
      put(month, points);
      ever += counts;
      entries.push({ member_id: ref(member), lot_id: ref(`lot:${person.key}:${String(-month)}`), points, counts, source_table: '', source_row: '', at: at(did.at), by: 'Sample', ...more });
    };
    for (const did of person.did) {
      const month = did.at[0];
      if (did.did === 'bring') write(did, month, did.points, did.ever, { kind: 'bring', app: 'pos' });
      else if (did.did === 'earn') {
        const points = Math.floor(did.paid / 100);
        orders.set(did.order, { paid: did.paid, back: 0, has: points, month });
        write(did, month, points, points, { kind: 'earn', base: money(did.paid), rate: '1', per: 'money', app: did.app, source_row: did.order.replace(/^\D+/, ''), source_label: did.order });
        last = { at: did.at, app: did.app };
        const on = did.at.slice(0, 2).join(' ');
        byDay.set(on, (byDay.get(on) ?? 0) + 1);
      } else if (did.did === 'return') {
        const order = orders.get(did.order)!;
        order.back += did.back;
        const target = Math.max(0, Math.floor((order.paid - order.back) / 100));
        const points = target - order.has;
        order.has = target;
        write(did, order.month, points, points, { kind: 'return', base: money(-did.back), rate: '1', per: 'money', app: did.app, source_row: did.order.replace(/^\D+/, ''), source_label: did.order });
      } else {
        const reward = REWARDS[did.reward];
        const label = `voucher:points:${person.key}`;
        let rest = reward.points;
        const took: string[] = [];
        for (const [from, left] of [...lots].sort(([a], [b]) => a - b)) {
          const part = Math.min(rest, Math.max(0, left));
          if (part === 0) continue;
          rest -= part;
          took.push(`2001-${String(12 + from).padStart(2, '0')}:${String(part)}`);
          write(did, from, -part, 0, { kind: 'swap', app: did.app, source_label: reward.name, voucher_id: ref(label) });
        }
        if (rest > 0) throw new Error(`${person.key} has not the points for ${reward.name}`);
        const made = code((vouchers += 1));
        out.vouchers.push({ '@label': label, code: made, code_last4: made.slice(-4), uses_total: 1, status: did.used === null ? 'issued' : 'used', issued_at: at(did.at), worth: reward.worth, ...(reward.worth === 'thing' ? { what: 'item', source_table: '', source_row: did.reward, units: 1 } : { value: money(reward.value) }), public_name: reward.name, expires_on: did.used === null ? { '@day': 24 } : { '@month': did.at[0], '@dom': 28 }, quiet: true, points_member_id: ref(member), points_reward_id: ref(`reward:${did.reward}`), points_spent: reward.points, points_lots: took.join(',') });
        if (did.used !== null) {
          const use = { kind: 'voucher', voucher_id: ref(label), source_table: '', source_row: `points-${person.key}`, amount: money(reward.value), at: at(did.used) };
          out.uses.push({ ...use, source_label: reward.name, uses: 1, state: 'counted' });
          out.applied.push({ ...use, source_line: '1', name: voucherName({ worth: reward.worth, sold: false, name: reward.name }), typed: true });
        }
      }
    }
    const level = [...LEVELS].reverse().find((one) => ever >= one.from)!;
    const email = person.mailed ? `${person.key}@daybreak.example` : null;
    const many = [...byDay].find(([, orders_]) => orders_ > 5);
    if (level.group !== null && email !== null) out.held.push({ group_id: ref(`group:${level.group}`), email, member_key: `sample:p${String(index + 1)}` });
    out.members.push({
      '@label': member,
      ...(email === null ? {} : { email, member_key: `sample:p${String(index + 1)}` }),
      ...(person.mobile === null ? {} : { mobile: person.mobile }),
      name: person.name,
      joined_at: at(person.joined),
      joined_in: person.app,
      joined_by: person.by,
      terms_version: '2026-01-01',
      ...(person.old === undefined ? {} : { old_number: person.old }),
      level_id: ref(`level:${level.key}`),
      ...(level.group === null ? {} : { group_id: ref(`group:${level.group}`) }),
      ...(last === null ? {} : { last_at: at(last.at), last_app: last.app }),
      ...(many === undefined ? {} : { many_on: { '@day': Number(many[0].split(' ')[1]) }, many_orders: many[1] }),
    });
    for (const month of [...lots.keys()].sort((a, b) => a - b)) out.lots.push({ '@label': `lot:${person.key}:${String(-month)}`, member_id: ref(member), month: `2001-${String(12 + month).padStart(2, '0')}`, ends_on: ends(person, month) });
    out.entries.push(...entries);
  }
  return out;
}
