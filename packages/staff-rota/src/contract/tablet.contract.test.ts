/**
 * THE SHARED TABLET, through the same addresses its own page and the lead's
 * page ask: connected with six digits, a start code, a PIN, a tap that makes
 * hours, wrong PINs that are noted and not lost, and who may look after it.
 */
import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { wall } from '../cases/stage.ts';
import { crewOf, type At, type Crew } from './crew.ts';
import { ENGINES, ok, openWorld, until, type Caller, type Row, type World } from './harness.ts';

const NOW = Date.parse(wall('2027-06-09 08:55'));
const DOOR = { addOn: 'staff-rota', door: 'clock' };
const QUERY = 'addOn=staff-rota&door=clock';
const MINUTE = 60_000;

interface Let {
  state: string;
  ticket?: string;
  acts?: { id: string; first: boolean; extra: boolean }[];
  at?: string;
}

/** What stands on the counter: it has a token and no session. */
class Tablet {
  token = '';
  private readonly base: string;
  constructor(base: string) {
    this.base = base;
  }
  async ask<T = Row>(what: string, body: Row, status = 200): Promise<T> {
    const reply = await fetch(`${this.base}/x/pin/api/${what}`, { method: 'POST', headers: { origin: this.base, 'content-type': 'application/json' }, body: JSON.stringify(what === 'pair' ? body : { device: this.token, ...body }) });
    const said = await reply.text();
    if (reply.status !== status) throw new Error(`${what}: ${String(reply.status)} ${said.slice(0, 500)}`);
    return JSON.parse(said) as T;
  }
  names = () => this.ask<{ place: string; digits: number; people: { key: string; name: string; here: boolean }[] | null }>('names', {});
  open = (person: unknown, pin: string) => this.ask<Let>('open', { person: String(person), pin });
  press = (ticket: string, act: string, at: number) => this.ask<Let>('act', { ticket, act, key: randomUUID(), saidAt: new Date(at).toISOString() });
}

/** What stands large: what fits the person now, and what is only offered now. The others stand smaller beside it. */
const large = (said: Let): string[] => said.acts!.filter((one) => one.first || one.extra).map((one) => one.id).sort();

describe.each(ENGINES)('the shared tablet: %s', (engine) => {
  let world: World;
  let crew: Crew;
  let tablet: Tablet;
  let settings: unknown;
  /** The clock of the server, which runs on from where it was set. */
  let from = { at: NOW, real: Date.now() };
  const now = (): number => from.at + (Date.now() - from.real);
  const clock = async (at: number): Promise<void> => {
    await world.clock(at);
    from = { at, real: Date.now() };
  };
  const id = (at: At): string => String(crew.id(at));
  const pins: Partial<Record<At, string>> = {};
  const startCode = async (at: At, by: Caller = crew.lena): Promise<{ code: string; told: boolean }> => ok(await by.send<{ data: { code: string; told: boolean } }>('POST', `/api/v1/pin-codes/${id(at)}/reset`, DOOR)).data;
  const choose = async (at: At, pin: string): Promise<Let> => {
    const { code } = await startCode(at);
    expect(await tablet.ask<Let>('setup', { person: id(at), code })).toEqual({ state: 'choose' });
    pins[at] = pin;
    return tablet.ask<Let>('setup', { person: id(at), code, pin });
  };
  const noted = async (by: Caller = crew.lena): Promise<{ id: string; why: string; act: string | null; person: { row: string; name: string } | null }[]> => ok(await by.send<{ data: never[] }>('GET', `/api/v1/pin-noted?${QUERY}`)).data;
  const taps = async (at: At): Promise<Row[]> => (await world.rows('taps')).filter((row) => String(row['member_id']) === id(at));

  beforeAll(async () => {
    world = await openWorld({ engine, file: 25, now: NOW });
    crew = await crewOf(world);
    settings = (await world.rows('settings'))[0]!['id'];
    tablet = new Tablet(world.root.base);
  });
  afterAll(async () => world?.close());

  it('is there for nobody until the business wants one', async () => {
    for (const caller of [crew.jon, crew.pat]) expect((await caller.send('GET', `/api/v1/pin-devices?${QUERY}`)).status).toBe(404);
    ok(await world.change('settings', settings, { tablet: true }, crew.pia));
  });

  it('is connected by who leads the place, or makes the rota, and by nobody else', async () => {
    const offer = (caller: Caller, place: 'A' | 'B') => caller.send<{ data: { code: string } }>('POST', '/api/v1/pin-devices', { ...DOOR, label: 'Counter', place: String(crew.places[place]['id']) });
    for (const caller of [crew.jon, crew.mia, crew.pat, crew.kai]) expect((await offer(caller, 'A')).status).toBe(404);
    expect((await offer(crew.lena, 'B')).status).toBe(404);
    ok(await offer(crew.pia, 'B'));
    const { code } = ok(await offer(crew.lena, 'A')).data;
    expect(code).toMatch(/^\d{6}$/);
    await tablet.ask('pair', { code: code === '111111' ? '111112' : '111111' }, 404);
    tablet.token = (await tablet.ask<{ token: string }>('pair', { code })).token;
    await tablet.ask('pair', { code }, 404);
    const seen = async (caller: Caller): Promise<string[]> => ok(await caller.send<{ data: { devices: { state: string; place: string }[] } }>('GET', `/api/v1/pin-devices?${QUERY}`)).data.devices.map((one) => `${one.place === String(crew.places.A['id']) ? 'A' : 'B'} ${one.state}`).sort();
    expect([await seen(crew.lena), await seen(crew.kai), await seen(crew.pia)]).toEqual([['A on'], ['B waiting'], ['A on', 'B waiting']]);
  });

  it('names who works at the place and who is there, and nothing else of anybody', async () => {
    const said = await tablet.names();
    expect([said.place, said.digits, said.people!.map((one) => one.name).sort()]).toEqual(['Mill Lane', 4, ['Jon B.', 'Kai W.', 'Lena P.', 'Mia K.', 'Olga S.']]);
    expect(said.people!.every((one) => !one.here)).toBe(true);
    ok(await world.change('settings', settings, { tablet_names: false }, crew.pia));
    expect((await tablet.names()).people).toBeNull();
    ok(await world.change('settings', settings, { tablet_names: true }, crew.pia));
  });

  it('a start code is made by the lead, told to whoever has an account, and is a PIN once', async () => {
    for (const caller of [crew.jon, crew.pat, crew.kai]) expect((await caller.send('POST', `/api/v1/pin-codes/${id('mia@A')}/reset`, DOOR)).status).toBe(404);
    const set = await choose('jon@A', '2580');
    expect([set.state, large(set), set.acts!.length]).toEqual(['set', ['in'], 4]);
    const { code, told } = await startCode('mia@A');
    expect(told).toBe(true);
    const mail = await until(async () => (await world.mails()).find((one) => one.to.includes(crew.mia.address) && /start code/i.test(one.subject)), 'the mail about a start code');
    expect(`${mail.text}${mail.html}`).not.toContain(code);
    expect((await startCode('olga@A')).told).toBe(false);
    await choose('mia@A', '1470');
    await choose('olga@A', '3690');
  });

  it('two people one after the other: each tap is the person’s own, from the moment it was pressed', async () => {
    for (const at of ['jon@A', 'olga@A'] as const) {
      const let_ = await tablet.open(id(at), pins[at]!);
      expect([let_.state, large(let_)]).toEqual(['open', ['in']]);
      const pressed = now();
      expect((await tablet.press(let_.ticket!, 'in', pressed)).state).toBe('done');
      // One PIN is one press.
      expect((await tablet.press(let_.ticket!, 'in', now())).state).toBe('over');
      const [tap, ...more] = await taps(at);
      // Olga was given two start codes, and her tap says that it goes back to the second.
      expect([more.length, tap!['kind'], tap!['via'], tap!['device'], Number(tap!['code_round']), String(tap!['said_on']).slice(0, 10), String(tap!['said_prev']).slice(0, 10)]).toEqual([0, 'in', 'tablet', 'Counter', at === 'olga@A' ? 2 : 1, '2027-06-09', '2027-06-08']);
      expect(Math.abs(Date.parse(String(tap!['said_at'])) - pressed)).toBeLessThan(2000);
      const [stay] = (await world.rows('stints')).filter((row) => String(row['member_id']) === id(at));
      expect([stay!['state'], Date.parse(String(stay!['in_at']))]).toEqual(['running', Math.floor(Date.parse(String(tap!['said_at'])) / MINUTE) * MINUTE]);
    }
    const said = await tablet.names();
    expect(said.people!.filter((one) => one.here).map((one) => one.name).sort()).toEqual(['Jon B.', 'Olga S.']);
    ok(await world.change('settings', settings, { who_is_in: false }, crew.pia));
    expect((await tablet.names()).people!.some((one) => one.here)).toBe(false);
    ok(await world.change('settings', settings, { who_is_in: true }, crew.pia));
  });

  it('offers a break and going to who is there, and "I had my break" only once one is due', async () => {
    const acts = async (): Promise<string[]> => large(await tablet.open(id('jon@A'), pins['jon@A']!));
    expect(await acts()).toEqual(['break', 'out']);
    await clock(Date.parse(wall('2027-06-09 15:40')));
    expect(await acts()).toEqual(['break', 'out', 'out-rested']);
    const let_ = await tablet.open(id('jon@A'), pins['jon@A']!);
    expect((await tablet.press(let_.ticket!, 'out-rested', now())).state).toBe('done');
    const [stay] = (await world.rows('stints')).filter((row) => String(row['member_id']) === id('jon@A'));
    expect([stay!['state'] === 'running', stay!['out_at'] !== null]).toEqual([false, true]);
    expect((await taps('jon@A')).map((row) => [row['kind'], Boolean(Number(row['break_said'] ?? 0))])).toEqual([['in', false], ['out', true]]);
  });

  it('a wrong PIN is noted for the lead, and after five the right one is as well', async () => {
    for (let i = 0; i < 5; i += 1) expect((await tablet.open(id('mia@A'), '9517')).state).toBe('noted');
    expect((await tablet.open(id('mia@A'), pins['mia@A']!)).state).toBe('noted');
    expect(await taps('mia@A')).toEqual([]);
    const list = await noted();
    expect([list.length > 0, list.every((one) => one.person?.name === 'Mia K.')]).toEqual([true, true]);
    expect(new Set(list.map((one) => one.why))).toEqual(new Set(['wrong', 'locked']));
    expect(ok(await crew.lena.send<{ data: { person: string; state: string }[] }>('GET', `/api/v1/pin-codes?${QUERY}`)).data.find((one) => one.person === id('mia@A'))!.state).toBe('locked');
    // Kai leads another place, and reads what is his to look after: nothing.
    expect(await noted(crew.kai)).toEqual([]);
    for (const caller of [crew.mia, crew.pat]) expect((await caller.send('GET', `/api/v1/pin-noted?${QUERY}`)).status).toBe(404);
    // The others go on meanwhile.
    expect((await tablet.open(id('olga@A'), pins['olga@A']!)).state).toBe('open');
  });

  it('the lead says that a noted press counts, and it is a tap with hours', async () => {
    const one = (await noted()).at(-1)!;
    expect((await crew.kai.send('POST', `/api/v1/pin-noted/${one.id}/settle`, { count: true, act: 'in' })).status).toBe(404);
    expect(ok(await crew.lena.send<{ data: { outcome: string } }>('POST', `/api/v1/pin-noted/${one.id}/settle`, { count: true, act: 'in' })).data.outcome).toBe('written');
    expect((await taps('mia@A')).map((row) => [row['kind'], row['via']])).toEqual([['in', 'tablet']]);
    expect((await world.rows('stints')).filter((row) => String(row['member_id']) === id('mia@A')).map((row) => row['state'])).toEqual(['running']);
    expect((await noted()).some((each) => each.id === one.id)).toBe(false);
  });

  it('after thirty wrong ones within an hour it says no longer which PIN is right, and the lead is told', async () => {
    await choose('kai@A', '7410');
    await until(async () => (await world.mails()).find((one) => one.to.includes(crew.kai.address)), 'the mail about his start code');
    const before = (await world.mails()).length;
    for (let i = 0; i < 40 && (await tablet.open(id('kai@A'), '9517')).state !== 'alike'; i += 1) {
      // A tablet takes only so many presses a minute.
      if (i % 15 === 14) await clock(now() + 2 * MINUTE);
    }
    expect((await tablet.open(id('olga@A'), pins['olga@A']!)).state).toBe('alike');
    const mail = await until(async () => (await world.mails()).slice(before).find((one) => one.to.includes(crew.lena.address)), 'the mail about many wrong PINs');
    expect(mail.subject).toContain('Counter');
    // Only who leads this place.
    expect((await world.mails()).filter((one) => one.subject === mail.subject).flatMap((one) => one.to)).toEqual([crew.lena.address]);
    const { devices } = ok(await crew.lena.send<{ data: { devices: { id: string; state: string }[] } }>('GET', `/api/v1/pin-devices?${QUERY}`)).data;
    expect((await crew.kai.send('POST', `/api/v1/pin-devices/${devices[0]!.id}/fine`, {})).status).toBe(404);
    ok(await crew.lena.send('POST', `/api/v1/pin-devices/${devices[0]!.id}/fine`, {}));
    expect((await tablet.open(id('olga@A'), pins['olga@A']!)).state).toBe('open');
  });

  it('a start code of somebody who left opens nothing, and a tablet that was taken away neither', async () => {
    ok(await world.change('members', crew.id('olga@A'), { active: false }, crew.pia));
    expect((await tablet.names()).people!.map((one) => one.name)).not.toContain('Olga S.');
    expect((await tablet.open(id('olga@A'), pins['olga@A']!)).state).toBe('noted');
    await clock(now() + 5 * MINUTE);
    ok(await world.change('settings', settings, { tablet: false }, crew.pia));
    await tablet.ask('names', {}, 503);
    ok(await world.change('settings', settings, { tablet: true }, crew.pia));
    const { devices } = ok(await crew.lena.send<{ data: { devices: { id: string }[] } }>('GET', `/api/v1/pin-devices?${QUERY}`)).data;
    ok(await crew.lena.send('DELETE', `/api/v1/pin-devices/${devices[0]!.id}`));
    await tablet.ask('names', {}, 404);
  });
});
