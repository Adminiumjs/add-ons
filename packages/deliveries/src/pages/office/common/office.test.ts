/** The office's sums and saves, without a server: places, numbers, money, times, and what each act asks for. */
import { describe, expect, it } from 'vitest';

import type { AddOnTranslate } from '../../shared/host.ts';
import { answerFor } from '../where/Where.tsx';
import { jumped } from '../round/Compare.tsx';
import { moved } from '../round/StopList.tsx';
import { counted, historyOf } from '../stop/history.ts';
import { heedsOf } from './heed.ts';
import * as acts from './acts.ts';
import type { Ports, Values } from './ports.ts';
import { handoverIn, numbersOf, roundIn, shopIn, stopIn, tryIn, type Shop, type Stop } from './rows.ts';
import { sayIn } from './say.ts';
import { momentIn, timeAt } from './time.ts';
import { lineOf, sumOf } from './way.ts';

const words: AddOnTranslate = ((_key: string, english: string, args: Record<string, unknown> = {}) => english.replace(/\{(\w+)\}/g, (whole, name: string) => (name in args ? String(args[name]) : whole))) as AddOnTranslate;
const say = sayIn('en-GB', 'Europe/Berlin');
const stop = (id: number, more: Values = {}): Stop => stopIn({ id, reference: `R${String(id)}`, state: 'waiting', address_key: `DOOR${String(id)}`, town: 'Uslar', country: 'DE', ...more });
const shop: Shop = shopIn({ settings: null, vehicles: [], faults: [], drivers: [], depots: [], reasons: [{ id: 1, code: 'nobody_there', name: 'Nobody there', names: '{"de-DE":"Niemand da"}', again: true, active: true }] });

interface Asked {
  ports: Ports;
  saves: { keys: readonly string[]; values: Values; from: string }[];
  towns: unknown[];
}
function asked(more: Partial<Ports> = {}): Asked {
  const out: Asked = { saves: [], towns: [], ports: null as never };
  out.ports = {
    list: async () => [],
    few: async () => [],
    get: async () => null,
    create: async (_table, values) => ({ id: 9, ...values }),
    update: async (_table, key, values) => ({ id: Number(key), ...values }),
    changeEach: async (_table, keys, values, from) => (out.saves.push({ keys, values, from }), keys.map((key) => ({ key, ok: true }))),
    remove: async () => undefined,
    towns: async (items) => (out.towns.push(...items), items.map((one) => (one.town === 'Uslar' ? 77 : null))),
    link: async () => '',
    clock: async () => ({ told: true, zone: 'Europe/Berlin', guessed: false }),
    ...more,
  };
  return out;
}

describe('late messages an earlier version wrote', () => {
  it('are tied to their stop where it is still there, and asked for once', async () => {
    const saved: unknown[] = [];
    const { ports } = asked({
      list: async (table) => (table === 'late_acts' ? [{ id: 1, stop_ref: 11 }, { id: 2, stop_ref: 99 }, { id: 3, stop_ref: 11 }] : [{ id: 11 }]),
      update: async (table, key, values) => (saved.push([table, key, values]), {}),
    });
    await acts.linkLate(ports);
    expect(saved).toEqual([['late_acts', '1', { stop_id: 11 }], ['late_acts', '3', { stop_id: 11 }]]);
  });
});

describe('places and numbers', () => {
  it('keeps the places the stops hold, and counts through where they hold none', () => {
    const line = [stop(1, { position: 2 }), stop(2, { position: 5 }), stop(3, { position: 9 })];
    expect(acts.placesFor(line, ['3', '1', '2'])).toEqual([2, 5, 9]);
    expect(acts.placesFor([stop(1), stop(2)], ['2', '1'])).toEqual([1, 2]);
    expect(acts.placesFor([stop(1, { position: 3 }), stop(2, { position: 3 })], ['1', '2'])).toEqual([1, 2]);
    // Those already driven to keep their places before the others.
    expect(acts.placesFor([stop(7, { position: 4 }), stop(1), stop(2)], ['2', '1'])).toEqual([5, 6]);
  });
  it('says the number the driver sees once the round is let out', () => {
    const line = [stop(1, { position: 1 }), stop(2, { position: 3 })];
    expect([...numbersOf({ state: 'planning' }, line).values()]).toEqual([1, 2]);
    expect([...numbersOf({ state: 'out' }, line).values()]).toEqual([1, 3]);
    expect([...numbersOf({ state: 'out' }, [stop(1, { position: 1 }), stop(2, { position: 1 })]).values()]).toEqual([1, 2]);
  });
  it('leaves one in doubt behind the door before it', () => {
    const ended = (id: number, time: string): Stop => stop(id, { position: id, run_id: 1, state: 'delivered', ended_at: `2027-03-11T${time}:00Z` });
    const all = [ended(1, '08:00'), ended(2, '08:10'), stop(3, { position: 3, run_id: 1, state: 'in_doubt' }), ended(4, '08:30'), stop(5, { position: 5, run_id: 1, state: 'on_way' })];
    const line = lineOf(shop, roundIn({ id: 1, name: 'Round 1', day: '2027-03-11', state: 'out', starts_at: '2027-03-11T08:00:00Z' }), all);
    expect(line.over.map((one) => one.id)).toEqual(['1', '2', '3', '4']);
    expect(line.open.map((one) => one.id)).toEqual(['5']);
  });
  it('moves one stop, and names those that stand elsewhere then', () => {
    expect(moved(['a', 'b', 'c', 'd'], 'd', 1)).toEqual(['a', 'd', 'b', 'c']);
    expect(moved(['a', 'b', 'c'], 'a', 2)).toEqual(['b', 'c', 'a']);
    expect([...jumped([1, 4, 2, 3])]).toEqual([4]);
    expect([...jumped([1, 2, 3])]).toEqual([]);
  });
});

describe('money and times', () => {
  it('adds up in whole cents', () => {
    expect(sumOf(['0.10', '0.20', null])).toBe('0.30');
    expect(sumOf(['18.5', '22', '-0.05'])).toBe('40.45');
    expect(sumOf([null, null])).toBeNull();
  });
  it('takes a window to another day with its time of day, over the change of the clocks too', () => {
    const [from, to] = [momentIn('Europe/Berlin', '2027-03-27', '10:00'), momentIn('Europe/Berlin', '2027-03-27', '12:00')];
    const next = acts.windowOn({ from, to, noWindow: false }, '2027-03-28', 'Europe/Berlin');
    expect(timeAt('Europe/Berlin', Date.parse(String(next['window_from'])))).toBe('10:00');
    expect(Date.parse(String(next['window_from'])) - from).toBe(23 * 3_600_000);
    expect(acts.windowOn({ from, to, noWindow: false }, '2027-03-27', 'Europe/Berlin')).toEqual({});
    expect(acts.windowOn({ from: null, to: null, noWindow: false }, '2027-03-28', 'Europe/Berlin')).toEqual({});
  });
  it('begins a window at a full or half hour, before the driver is there', () => {
    const at = momentIn('Europe/Berlin', '2027-03-12', '09:47');
    const { from, to } = acts.windowAround(at, 120);
    expect([timeAt('Europe/Berlin', from), timeAt('Europe/Berlin', to)]).toEqual(['08:30', '10:30']);
  });
  it('begins a round at eight, or at the next quarter of an hour where that has gone by', () => {
    const now = momentIn('Europe/Berlin', '2027-03-12', '09:47');
    const start = (day: string): string => timeAt('Europe/Berlin', acts.startOf(day, '2027-03-12', { zone: 'Europe/Berlin', now }));
    expect([start('2027-03-12'), start('2027-03-13')]).toEqual(['10:00', '08:00']);
  });
});

describe('what is asked of Adminium', () => {
  it('finds places by the address book first and by the town after, and asks for each town once', async () => {
    const { ports, saves, towns } = asked({ list: async (table) => (table === 'addresses' ? [{ id: 1, address_key: 'DOOR1', place: '{"lat":51.6,"lng":9.6}' }] : []) });
    const line = [stop(1), stop(2), stop(3), stop(4, { town: 'Nowhere' }), stop(5, { place: '{"lat":1,"lng":1}' }), stop(6, { state: 'planned' })];
    expect(await acts.findPlaces(ports, line)).toBe(4);
    expect(towns).toEqual([{ town: 'Uslar', country: 'DE' }, { town: 'Nowhere', country: 'DE' }]);
    expect(saves.map((one) => [one.keys, one.from])).toEqual([[['1'], 'waiting'], [['2', '3'], 'waiting'], [['6'], 'planned']]);
    expect(saves[1]!.values).toEqual({ place: { placeId: 77 } });
  });
  it('asks nothing where every stop has its place', async () => {
    const { ports, towns } = asked({ list: async () => Promise.reject(new Error('asked')) });
    expect(await acts.findPlaces(ports, [stop(5, { place: '{"lat":1,"lng":1}' })])).toBe(0);
    expect(towns).toEqual([]);
  });
  it('tells a customer the new day only where they were told the first one', async () => {
    const { ports, saves } = asked();
    await acts.giveDay(ports, [stop(1), stop(2, { state: 'planned', released_at: '2027-03-11T08:00:00Z' })], '2027-03-12', 'Europe/Berlin');
    const of = (id: string): Values => Object.assign({}, ...saves.filter((one) => one.keys[0] === id).map((one) => one.values)) as Values;
    expect(of('1')).toEqual({ wanted_day: '2027-03-12' });
    expect(of('2')).toMatchObject({ state: 'waiting', again_on: '2027-03-12', again_said: '2027-03-12', run_id: null });
    expect(of('2')).not.toHaveProperty('wanted_day');
  });
  it('leaves no window standing where a stop came off, and gives it back with a day, a round or a press taken back', async () => {
    const window = { window_from: '2027-03-11T09:00:00.000Z', window_to: '2027-03-11T11:00:00.000Z' };
    const kept = { kept_from: window.window_from, kept_to: window.window_to };
    const none = { window_from: null, window_to: null };
    const after = async (act: (ports: Ports, one: Stop) => Promise<unknown>, row: Record<string, unknown> = {}): Promise<Values> => {
      const { ports, saves } = asked();
      await act(ports, stop(1, { state: 'failed', tries_count: 1, ...window, ...row }));
      return Object.assign({}, ...saves.map((one) => one.values)) as Values;
    };
    const off = { state: 'waiting', ...none, ...kept };
    expect(await after((ports, one) => acts.takeStopsOff(ports, [one]))).toMatchObject({ ...none, ...kept });
    const next = { window_from: '2027-03-12T09:00:00.000Z', window_to: '2027-03-12T11:00:00.000Z' };
    const to = (day: string) => (ports: Ports, one: Stop): Promise<unknown> => acts.giveDay(ports, [one], day, 'Europe/Berlin');
    expect(await after(to('2027-03-12'))).toMatchObject({ ...next, again_said: '2027-03-12' });
    expect(await after(to('2027-03-12'), off)).toMatchObject({ ...next, again_said: '2027-03-12' });
    expect(await after(to('2027-03-11'), off)).toMatchObject(window);
    const onto = (ports: Ports, one: Stop): Promise<unknown> => acts.putStops(ports, roundIn({ id: 1, day: '2027-03-12', state: 'planning' }), [], [one], { zone: 'Europe/Berlin', now: 0 });
    // From one round to another of the next day as well.
    for (const row of [off, { state: 'planned', tries_count: 0 }]) expect(await after(onto, row)).toMatchObject({ ...next, run_id: '1' });
    expect(await after((ports, one) => acts.undoPut(ports, [one]), { state: 'waiting' })).toMatchObject(window);
    expect(await after((ports, one) => acts.undoPut(ports, [one]), off)).toMatchObject({ ...none, ...kept });
  });
  it('saves only what stands elsewhere', async () => {
    const { ports, saves } = asked();
    await acts.setOrder(ports, [1, 2, 3].map((id) => stop(id, { position: id, state: 'planned' })), ['1', '3', '2']);
    expect(saves.map((one) => [one.keys[0], one.values['position']])).toEqual([['3', 2], ['2', 3]]);
  });
  it('takes back the time a stop was given where it comes earlier or later now, and keeps it where only the numbers moved', async () => {
    const { ports, saves } = asked();
    const line = [1, 2, 3].map((id) => stop(id, { position: id + 1, state: 'planned', comes_at: '2027-03-11T09:45:00Z' }));
    await acts.setOrder(ports, line, ['1', '3', '2']);
    expect(saves.map((one) => [one.keys[0], one.values])).toEqual([['3', { position: 3, comes_at: null }], ['2', { position: 4, comes_at: null }]]);
    saves.length = 0;
    await acts.setOrder(ports, line, ['1', '2', '3'], [1, 2, 3]);
    expect(saves.map((one) => one.values)).toEqual([{ position: 1 }, { position: 2 }, { position: 3 }]);
  });
  it('moves the time a stop was given along with the start of its round', async () => {
    const { ports, saves } = asked();
    const round = roundIn({ id: 1, name: 'Round 1', day: '2027-03-11', state: 'planning', starts_at: '2027-03-11T08:00:00Z', ends_at: '2027-03-11T16:00:00Z' });
    await acts.startAt(ports, round, Date.parse('2027-03-11T08:30:00Z'), [stop(1, { position: 1, state: 'planned', comes_at: '2027-03-11T09:45:00Z' }), stop(2, { position: 2, state: 'planned' })]);
    expect(saves.map((one) => [one.keys[0], one.values])).toEqual([
      ['1', { starts_at: '2027-03-11T08:30:00.000Z', ends_at: '2027-03-11T16:30:00.000Z' }],
      ['1', { comes_at: '2027-03-11T10:15:00.000Z' }],
    ]);
  });
  it('makes a save again that only stood in another one’s way, and gives up in the end', async () => {
    const said = (times: number): { ports: Ports; count: () => number } => {
      let turn = 0;
      return { count: () => turn, ports: asked({ changeEach: async (_table, keys) => keys.map((key) => ((turn += 1) <= times ? { key, ok: false, error: { code: 'WRITE_CONFLICT', message: '' } as never } : { key, ok: true })) }).ports };
    };
    const round = roundIn({ id: 1, name: 'Round 1', day: '2027-03-11', state: 'planning', starts_at: '2027-03-11T08:00:00Z' });
    const when = { zone: 'Europe/Berlin', now: Date.parse('2027-03-11T06:00:00Z') };
    const [soon, never] = [said(2), said(99)];
    expect((await acts.putStops(soon.ports, round, [], [stop(1)], when)).on).toHaveLength(1);
    expect(soon.count()).toBe(3);
    expect((await acts.putStops(never.ports, round, [], [stop(1)], when)).missed.map((one) => one.error.code)).toEqual(['WRITE_CONFLICT']);
    expect(never.count()).toBe(4);
  });
  it('says that somebody else was there first', async () => {
    const { ports } = asked({ changeEach: async (_table, keys) => keys.map((key) => ({ key, ok: false, error: { code: 'STATE_MOVE_REFUSED', message: '' } as never })) });
    await expect(acts.setOrder(ports, [stop(1, { position: 1 }), stop(2, { position: 2 })], ['2', '1'])).rejects.toBeInstanceOf(acts.Meanwhile);
    const { on, missed } = await acts.putStops(ports, roundIn({ id: 1, day: '2027-03-12', state: 'planning' }), [], [stop(1)], { zone: 'UTC', now: 0 });
    expect([on.length, missed.length]).toEqual([0, 1]);
  });
});

describe('what is said of a stop', () => {
  const at = '2027-03-12T09:30:00Z';
  it('says delivered only where somebody said so', () => {
    const answers = [
      stop(1, { state: 'delivered', outcome: 'neighbour', ended_at: at }),
      stop(2, { state: 'failed', outcome: 'nobody_there', ended_at: at }),
      stop(3, { state: 'planned', run_day: '2027-03-12', stage: 'on_van', window_from: at, window_to: '2027-03-12T11:30:00Z' }),
      stop(4, { state: 'withdrawn' }),
      stop(5, { again_on: '2027-03-15' }),
      stop(6),
      stop(7, { state: 'on_way', run_day: '2027-03-12' }),
      // Its first try was yesterday; today it is to come.
      stop(8, { state: 'planned', run_day: '2027-03-12', outcome: 'nobody_there', ended_at: at, tries_count: 1 }),
    ].map((one) => answerFor(words, say, one));
    expect(answers[0]).toMatch(/^A neighbour took it, Fri,? 12 Mar/);
    expect(answers[1]).toMatch(/^Nobody there, .*It has no new day yet\.$/);
    expect(answers[2]).toMatch(/10:30.*12:30/);
    expect(answers[3]).toBe('It is not being delivered.');
    expect(answers[4]).toMatch(/^It is to come on Mon,? 15 Mar/);
    expect(answers[5]).toBe('It has no day yet.');
    expect(answers[6]).toBe('The driver is on the way there now.');
    expect(answers[7]).toMatch(/^It is to come on Fri,? 12 Mar/);
    for (const answer of answers.slice(2)) expect(answer).not.toMatch(/took|handed|left there|deliver(y|ed) at/i);
  });
  it('counts the last word nobody corrected, and strikes the one before', () => {
    const first = handoverIn({ id: 1, stop_id: 1, kind: 'door', by_customer: true, said_at: at, received_at: at });
    const second = handoverIn({ id: 2, stop_id: 1, kind: 'neighbour', to_name: 'Herr Kolbe', by_office: true, replaces_id: 1, said_at: at, received_at: '2027-03-12T10:00:00Z' });
    expect(counted([first, second])).toBe(second);
    expect(counted([])).toBeNull();
    const failed = tryIn({ id: 1, stop_id: 1, reason_id: 1, by_office: true, said_at: at, received_at: '2027-03-12T10:05:00Z' });
    const story = historyOf(words, say, shop, { stop: stop(1, { state: 'failed', name: 'Anna' }), round: null, beside: [], items: [], said: [first, failed], messages: [], proofs: [], lates: [], removals: [], follows: [] });
    expect(story.map((one) => [one.words, one.gone])).toEqual(expect.arrayContaining([['Anna took it', true], ['Nobody there', false]]));
  });
  it('tells the mails to the customer, and not the one to the shop about a late word', () => {
    const mail = (id: string, kind: string, to: string) => ({ id, kind, to, status: 'sent', at: Date.parse(at), why: '' }) as never;
    const story = historyOf(words, say, shop, { stop: stop(1, { email: 'anna@day-guests.dev' }), round: null, beside: [], items: [], said: [], messages: [mail('1', 'done', 'anna@day-guests.dev'), mail('2', 'late', 'office@day-guests.dev')], proofs: [], lates: [], removals: [], follows: [] });
    expect(story.filter((one) => one.icon === 'mail').map((one) => [one.words, one.sub])).toEqual([['Mail sent: delivered', 'anna@day-guests.dev']]);
  });
});

describe('what speaks against a round', () => {
  const FRI = '2027-03-12';
  const set = shopIn({
    settings: { id: 1, open_days: '12345', window_minutes: 120 },
    vehicles: [], faults: [], depots: [], reasons: [],
    drivers: [{ id: 1, user_id: 'ali', name: 'Ali Kaya', active: true, days: '1234' }, { id: 2, user_id: 'mia', name: 'Mia Bode', active: true, away_from: '2027-03-10', away_to: '2027-03-12' }],
    windows: [{ id: 1, starts: '08:00', ends: '12:00' }, { id: 2, starts: '13:00', ends: '17:00' }],
    closed: [{ id: 1, day: '2027-03-26', name: 'Good Friday' }],
    areas: [{ id: 1, name: 'Solling', postcodes: '3717*', days: '5', active: true }, { id: 2, name: 'Weser', postcodes: '37194', days: '2', active: true }],
  });
  const at = (day: string, driverId: string | null, ...postcodes: string[]) => heedsOf(set, { day, driverId }, postcodes.map((postcode) => ({ postcode })));
  it('says nothing of a round that fits', () => {
    expect(at(FRI, null, '37170', '')).toEqual([]);
  });
  it('says the day, the driver and the areas, each once', () => {
    expect(at('2027-03-13', null)).toEqual([{ what: 'weekday' }]);
    expect(at('2027-03-26', null, '37194')).toEqual([{ what: 'closed', name: 'Good Friday' }]);
    expect(at(FRI, 'ali', '37194', '37194', '10115')).toEqual([{ what: 'offDay', driver: 'Ali Kaya' }, { what: 'areaDay', count: 2, areas: ['Weser'] }, { what: 'noArea', count: 1 }]);
    expect(at(FRI, 'mia')).toEqual([{ what: 'away', driver: 'Mia Bode', until: FRI }]);
    expect(at('2027-03-15', 'mia')).toEqual([]);
  });
  it('gives the fixed window a time falls into, the nearest where it falls into none, and one round the time where there are none', () => {
    const time = (clock: string): number => momentIn('Europe/Berlin', FRI, clock);
    expect(acts.windowAt(set, time('09:40'), 'Europe/Berlin')).toEqual({ from: time('08:00'), to: time('12:00'), off: false });
    expect(acts.windowAt(set, time('12:20'), 'Europe/Berlin')).toEqual({ from: time('08:00'), to: time('12:00'), off: true });
    expect(acts.windowAt({ ...set, law: { ...set.law, windows: [] } }, time('10:00'), 'Europe/Berlin')).toEqual({ from: time('09:00'), to: time('11:00'), off: false });
  });
});
