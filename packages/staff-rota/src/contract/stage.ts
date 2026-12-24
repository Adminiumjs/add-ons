/** The cases played on a real Adminium: every row saved over HTTP, every tap from a phone sent by the person themselves. */
import type { Correction, Kind, Person, Row, Stage, TapMore } from '../cases/stage.ts';
import { berlinDay, dayBefore, instant, wall } from '../cases/stage.ts';
import { STAFF } from './crew.ts';
import { ok, until, type Caller, type World } from './harness.ts';

/** `clock`: the zone of the server's own clock, on which SQLite keeps every moment. */
export async function realStage(world: World, clock: 'UTC' | 'Europe/Berlin' = 'UTC'): Promise<Stage & { catchUp(): Promise<Row> }> {
  if ((await world.rows('settings')).length === 0) await world.make('settings', {});
  const zone = { time_zone: 'Europe/Berlin' };
  const places = { A: (await world.make('places', { name: 'A', ...zone }))['id'], B: (await world.make('places', { name: 'B', ...zone }))['id'] };
  const phones = new Map<string, Caller>();
  let now = 0;
  let sent = 0;
  const said = (value: unknown): unknown => {
    const found = typeof value === 'string' ? /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(:\d{2}(?:\.\d+)?)?$/.exec(value) : null;
    if (found === null) return value;
    return clock === 'UTC' ? `${found[1]!}T${found[2]!}${found[3] ?? ':00'}Z` : wall(`${found[1]!} ${found[2]!}`).replace(/:00\.000Z$/, `${(found[3] ?? ':00').slice(0, 3)}.000Z`);
  };
  const told = (row: Row): Row => Object.fromEntries(Object.entries(row).map(([name, value]) => [name, said(value)]));
  const of = async (table: string, column: string, value: unknown): Promise<Row[]> => (await world.rows(table)).filter((row) => String(row[column]) === String(value)).map(told);
  const weeks = new Map<string, unknown>();
  /** The week a shift stands in, at its place. */
  const weekOf = async (place: unknown, day: string): Promise<unknown> => {
    const monday = dayBefore(day, (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7);
    const key = `${String(place)} ${monday}`;
    if (!weeks.has(key)) weeks.set(key, (await world.make('weeks', { place_id: place, week_of: monday }))['id']);
    return weeks.get(key);
  };
  /** The person's own account, made when they first use their phone. */
  const phoneOf = async (member: unknown): Promise<Caller> => {
    const person = String((await world.row('members', member))['person_id']);
    const known = phones.get(person);
    if (known !== undefined) return known;
    const caller = await world.hire(STAFF);
    await world.set('people', person, { user_id: caller.id });
    phones.set(person, caller);
    return caller;
  };
  return {
    at: async (moment) => {
      now = Date.parse(moment);
      await world.clock(now);
      // What was to happen by itself: Adminium looks once a minute.
      await until(async () => ((await world.rows('stints')).map(told).some((stint) => stint['state'] === 'running' && stint['ask_at'] !== null && Date.parse(instant(stint['ask_at'])!) <= now) ? undefined : true), 'the questions of the evening', 150_000);
    },
    person: async (name, at = ['A'], under18Until) => {
      const person = await world.make('people', { short_name: name });
      const out: Person = { A: null, B: null };
      for (const place of at) {
        out[place] = (await world.make('members', { place_id: places[place], person_id: person['id'] }))['id'];
        if (under18Until !== undefined) await world.make('member_private', { member_id: out[place], under_18_until: under18Until });
      }
      return out;
    },
    shift: async (member, starts, ends) => {
      const place = (await world.row('members', member))['place_id'];
      return (await world.make('shifts', { week_id: await weekOf(place, berlinDay(starts)), place_id: place, state: 'assigned', member_id: member, day: berlinDay(starts), starts_at: starts, ends_at: ends }))['id'];
    },
    tap: async (member: unknown, kind: Kind, saidAt: string, more: TapMore = {}) => {
      const on = more.on ?? berlinDay(saidAt);
      const via = more.via ?? 'tablet';
      sent += 1;
      const values = { member_id: member, kind, said_at: saidAt, said_on: on, said_prev: dayBefore(on), via, break_said: more.breakSaid ?? false, late: more.late ?? false, ...(more.doubt === undefined ? {} : { doubt: more.doubt }), client_key: more.key ?? `case-${String(sent)}` };
      const reply = await world.save('taps', values, undefined, via === 'phone' ? await phoneOf(member) : world.root);
      return ok(reply).data['id'];
    },
    correct: async (member: unknown, ask: Correction) => {
      const row = await world.make('corrections', { member_id: member, ...(ask.stint === undefined ? {} : { stint_id: ask.stint }), what: ask.what ?? 'times', day: ask.day, ...(ask.in === undefined ? {} : { in_at: ask.in }), ...(ask.out === undefined ? {} : { out_at: ask.out }), break_minutes: ask.pause ?? 0, reason: ask.reason ?? 'Because' });
      await world.set('corrections', row['id'], { state: 'applied' });
      return row['id'];
    },
    approve: async (sheet) => void (await world.set('sheets', sheet, { state: 'approved' })),
    settings: async (values) => void (await world.set('settings', (await world.rows('settings'))[0]!['id'], values)),
    stints: async (member) => (await of('stints', 'member_id', member)).sort((a, b) => String(a['day']).localeCompare(String(b['day'])) || String(instant(a['in_at'])).localeCompare(String(instant(b['in_at'])))),
    versions: async (stint) => of('stint_versions', 'stint_id', stint),
    sheets: async (member) => (await of('sheets', 'member_id', member)).sort((a, b) => String(a['from_day']).localeCompare(String(b['from_day']))),
    member: async (member) => told(await world.row('members', member)),
    taps: async (member) => of('taps', 'member_id', member),
    catchUp: async () => ok(await world.root.send<Row>('POST', '/api/v1/ledgers/staff-rota/hours/catch-up', { connectionId: world.connection })),
  };
}
