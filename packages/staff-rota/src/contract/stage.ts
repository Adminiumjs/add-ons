/** The cases played on a real Adminium: every row saved over HTTP, every tap from a phone sent by the person themselves. */
import type { Correction, Kind, Person, Row, Stage, TapMore } from '../cases/stage.ts';
import { berlinDay, dayBefore, instant } from '../cases/stage.ts';
import { STAFF } from './crew.ts';
import { ok, until, type Caller, type World } from './harness.ts';

export async function realStage(world: World): Promise<Stage & { catchUp(): Promise<Row> }> {
  if ((await world.rows('settings')).length === 0) await world.make('settings', {});
  const zone = { time_zone: 'Europe/Berlin' };
  const places = { A: (await world.make('places', { name: 'A', ...zone }))['id'], B: (await world.make('places', { name: 'B', ...zone }))['id'] };
  const phones = new Map<string, Caller>();
  let now = 0;
  let sent = 0;
  const of = async (table: string, column: string, value: unknown): Promise<Row[]> => (await world.rows(table)).filter((row) => String(row[column]) === String(value));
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
      await until(async () => ((await world.rows('stints')).some((stint) => stint['state'] === 'running' && stint['ask_at'] !== null && Date.parse(instant(stint['ask_at'])!) <= now) ? undefined : true), 'the questions of the evening', 150_000);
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
    shift: async (member, starts, ends) => (await world.make('shifts', { place_id: (await world.row('members', member))['place_id'], member_id: member, day: berlinDay(starts), starts_at: starts, ends_at: ends }))['id'],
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
    member: async (member) => world.row('members', member),
    taps: async (member) => of('taps', 'member_id', member),
    catchUp: async () => ok(await world.root.send<Row>('POST', '/api/v1/ledgers/staff-rota/hours/catch-up', { connectionId: world.connection })),
  };
}
