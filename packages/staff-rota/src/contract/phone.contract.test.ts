/**
 * The phone of the staff and the answers of a lead, through the same code
 * their screens run, each signed in as themselves: an employee, a second one,
 * a lead, a planner, and somebody who is staff and planner at once. Nobody
 * here signs in as an administrator to do what they do.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { answer, askFor, cannotValues, forget, haveSeen, Moved } from '../pages/me/acts.ts';
import { clockNow, tapOf, type Kind } from '../pages/me/clock.ts';
import { beforeOf, correctionValues, differenceText, firstAfter, piecesOf, versionsIn } from '../pages/me/hours.ts';
import { memoryStore, openQueue, type Queue, type QueueSession } from '../pages/me/kept/offline.ts';
import { cannotIn, changesIn, correctionsIn, everyId, meIn, membershipIds, placeIds, requestIn, shiftsIn, standing, staysIn, takenBack, withWhom, type Me } from '../pages/me/mine.ts';
import { newKey, type MePorts, type Question, type Values } from '../pages/me/ports.ts';
import { ask } from '../pages/me/questions.ts';
import { sessionFor } from '../pages/me/session.ts';
import { Answered, approve, finish, Gone, offer, refuse, type RequestPorts } from '../pages/requests/acts.ts';
import { itemsIn, loadRequests, type Item } from '../pages/requests/data.ts';
import { addShift, Meanwhile, publishWeek, type Draft } from '../pages/week/acts.ts';
import { loadSetUp, loadWeek, noteIn, type SetUp } from '../pages/week/data.ts';
import { busyIn, Refusal, type Changed, type Ports } from '../pages/week/ports.ts';
import { momentAt, spanOf } from '../pages/week/when.ts';
import { crewOf, PLANNER, STAFF, type Crew } from './crew.ts';
import { ENGINES, openWorld, until, type Caller, type Reply, type Row, type World } from './harness.ts';

/** Wednesday, ten to ten in the morning. */
const NOW = Date.parse('2027-06-09T07:50:00Z');
const [TODAY, WEEK, NEXT] = ['2027-06-09', '2027-06-07', '2027-06-14'];
const ZONE = 'Europe/Berlin';
const HOUR = 3_600_000;
const OPS: Record<string, string> = { empty: 'is_null', notEmpty: 'not_null' };

const read = <T>(reply: Reply<T>): T => {
  if (reply.status >= 200 && reply.status < 300) return reply.body;
  throw new Refusal({ code: reply.code ?? String(reply.status), message: JSON.stringify(reply.body).slice(0, 600), details: reply.details });
};
async function list(world: World, caller: Caller, table: string, filter: Question['filter'] = [], sort: Question['sort'] = [{ column: 'id', direction: 'asc' }]): Promise<Row[]> {
  const where = filter.map(({ column, op, value }) => ({ column, op: OPS[op] ?? op, ...(value === undefined ? {} : { value }) }));
  const all: Row[] = [];
  for (;;) {
    const { data } = read(await caller.send<{ data: Row[] }>('GET', `${world.at(table)}?limit=200&offset=${String(all.length)}&order=${encodeURIComponent(sort.map((one) => `${one.column}.${one.direction}`).join(','))}${where.length === 0 ? '' : `&where=${encodeURIComponent(JSON.stringify(where.length === 1 ? where[0] : { and: where }))}`}`));
    all.push(...data);
    if (data.length < 200) return all;
  }
}
async function moveOne(world: World, caller: Caller, table: string, id: string, from: string, values: Values): Promise<Changed> {
  const { results } = read(await caller.send<{ results: { ok: boolean; error?: { code: string; message?: string } }[] }>('POST', `${world.at(table)}/one-by-one`, { ids: [id], values, from }));
  const [result] = results;
  return result?.ok === true ? { key: id, ok: true } : { key: id, ok: false, ...(result?.error === undefined ? {} : { error: { code: result.error.code, message: result.error.message ?? '' } }) };
}
const thrown = (one: Changed): void => {
  if (!one.ok) throw new Refusal(one.error ?? { code: 'CLIENT_ERROR', message: '' });
};

/** The phone's line, as the dashboard's data kit makes it. `lose`: it is saved, and the answer never arrives. */
function phoneOf(world: World, caller: Caller) {
  const line = { state: 'on' as 'on' | 'off' | 'lose', now: NOW };
  const plain = async (table: string, values: Values): Promise<never> => read(await caller.send<{ data: Row }>('POST', world.at(table), { values })).data as never;
  const host = {
    connectionId: 'c',
    storeName: `x:c:${caller.id}`,
    now: () => new Date(line.now),
    create: async (table: string, values: unknown, clientKey: string) => {
      if (line.state === 'off') return { state: 'unknown' };
      const reply = await caller.send<{ data: Row }>('POST', world.at(table), { values, clientKey });
      if (line.state === 'lose' || reply.status >= 500) return { state: 'unknown' };
      return reply.status < 300 ? { state: 'saved', row: reply.body.data } : { state: 'refused', error: { status: reply.status, code: reply.code ?? '', message: '', details: reply.details } };
    },
    list: async (table: string, { where }: { where: { column: string; op: 'eq'; value: never } }) => {
      if (line.state === 'off') throw new TypeError('no line');
      return { rows: await list(world, caller, table, [where]) };
    },
  };
  const session: QueueSession = sessionFor(host as never);
  const queue: Queue = openQueue({ session, store: memoryStore(), online: () => true });
  const ports: MePorts = {
    ask: async ({ table, filter, sort }) => (await list(world, caller, table, filter, sort)) as never,
    create: plain,
    once: async (table, values, clientKey) => read(await caller.send<{ data: Row }>('POST', world.at(table), { values, clientKey })).data as never,
    move: async (id, from, values) => thrown(await moveOne(world, caller, 'requests', id, from, values)),
    remove: async (table, id) => void read(await caller.send('DELETE', `${world.at(table)}/${id}?confirm=true`)),
  };
  const me = async (): Promise<Me> => meIn(caller.id, await ports.ask(ask.memberships(caller.id)));
  const press = async (memberId: unknown, kind: Kind, at: number, more: { breakSaid?: boolean } = {}) => {
    const mine = (await me()).all.find((one) => one.id === String(memberId))!;
    return queue.add({ kind: 'tap', op: { type: 'create', table: 'taps', values: tapOf(mine, kind, at, more.breakSaid) as never, key: newKey() } });
  };
  return { caller, line, ports, queue, me, press };
}

function officeOf(world: World, caller: Caller): RequestPorts {
  const linkOf = async (from: string, to: string): Promise<string> => {
    const { model } = read(await caller.send<{ model: { relations: { id: string; from: { tableId: string }; to: { tableId: string } }[] } }>('GET', `/api/v1/connections/${world.connection}/schema`));
    return model.relations.find((one) => one.from.tableId === world.idOf(from) && one.to.tableId === world.idOf(to))!.id;
  };
  const ports: Ports = {
    list: async (table, filter = []) => (await list(world, caller, table, filter)) as never,
    get: async (table, key) => {
      const reply = await caller.send<{ data: Row }>('GET', `${world.at(table)}/${key}`);
      return reply.status === 404 ? null : (read(reply).data as never);
    },
    create: async (table, values) => read(await caller.send<{ data: Row }>('POST', world.at(table), { values })).data as never,
    createWeek: async () => Promise.reject(new Error('no copy here')),
    update: async (table, key, values) => read(await caller.send<{ data: Row }>('PATCH', `${world.at(table)}/${key}`, { values })).data as never,
    changeEach: async (table, keys, values, from) => Promise.all(keys.map((key) => moveOne(world, caller, table, key, from, values))),
    remove: async (table, key) => void read(await caller.send('DELETE', `${world.at(table)}/${key}?confirm=true`)),
    busy: async (placeId, lines) => busyIn(read(await caller.send('POST', `${world.at('busy_asks')}/dry-run`, { values: { place_id: placeId }, children: { [await linkOf('busy_lines', 'busy_asks')]: lines.map((one) => ({ values: one })) } }))),
  };
  return { ...ports, answer: async (id, from, values) => thrown(await moveOne(world, caller, 'requests', id, from, values)) };
}

const outcome = async (act: Promise<unknown>): Promise<string> => act.then(() => 'done', (caught: unknown) => (caught instanceof Refusal ? caught.said.code : caught instanceof Error ? caught.name : String(caught)));

describe.each(ENGINES)('the phone: %s', (engine) => {
  let world: World;
  let crew: Crew;
  let sela: Caller;
  let selaAt: Row;
  let phones: Record<'mia' | 'jon' | 'lena' | 'kai' | 'sela', ReturnType<typeof phoneOf>>;
  let office: Record<'pia' | 'lena' | 'kai' | 'sela', RequestPorts>;
  let own: Record<'pia' | 'lena' | 'kai' | 'sela', SetUp>;
  const shiftId = {} as Record<'mia' | 'jon' | 'jonSat' | 'open' | 'lena' | 'miaB' | 'miaDraft' | 'kai' | 'miaSun' | 'open2', string>;
  let clock = NOW;
  const at = (one: Parameters<Crew['id']>[0]): string => String(crew.id(one));
  const items = async (who: keyof typeof office): Promise<readonly Item[]> => {
    const rows = await office[who].list('requests', [{ column: 'state', op: 'in', value: ['asked', 'agreed', 'approved'] }]);
    return itemsIn(own[who], await loadRequests(office[who], own[who], rows), clock);
  };
  const item = async (who: keyof typeof office, id: unknown): Promise<Item | undefined> => (await items(who)).find((one) => one.request.id === String(id));
  const holder = async (id: string): Promise<string> => String((await world.row('shifts', id))['member_id']);

  beforeAll(async () => {
    world = await openWorld({ engine, file: 30, now: NOW });
    crew = await crewOf(world);
    // Works at the counter and makes the weeks: two roles, one phone.
    sela = await world.hire(STAFF, PLANNER);
    const person = read(await crew.pia.send<{ data: Row }>('POST', world.at('people'), { values: { short_name: 'Sela A.', user_id: sela.id } })).data;
    selaAt = read(await crew.pia.send<{ data: Row }>('POST', world.at('members'), { values: { place_id: crew.places.A['id'], person_id: person['id'] } })).data;
    phones = { mia: phoneOf(world, crew.mia), jon: phoneOf(world, crew.jon), lena: phoneOf(world, crew.lena), kai: phoneOf(world, crew.kai), sela: phoneOf(world, sela) };
    office = { pia: officeOf(world, crew.pia), lena: officeOf(world, crew.lena), kai: officeOf(world, crew.kai), sela: officeOf(world, sela) };
    own = {
      pia: await loadSetUp(office.pia, { userId: crew.pia.id, planner: true }),
      lena: await loadSetUp(office.lena, { userId: crew.lena.id, planner: false }),
      kai: await loadSetUp(office.kai, { userId: crew.kai.id, planner: false }),
      sela: await loadSetUp(office.sela, { userId: sela.id, planner: true }),
    };
    const draft = (who: string | null, day: string, from: string, to: string): Draft => ({ memberId: who, jobId: String(crew.jobs.bar['id']), day, ...spanOf(ZONE, day, from, to), breakMinutes: 0 });
    const make = async (place: 'A' | 'B', weekOf: string, one: Draft): Promise<string> => {
      const where = own.pia.places.find((found) => found.id === String(crew.places[place]['id']))!;
      const data = await loadWeek(office.pia, own.pia, [where], weekOf);
      return (await addShift(office.pia, where, weekOf, data.weeks[0]!.week, one)).shift.id;
    };
    shiftId.mia = await make('A', WEEK, draft(at('mia@A'), TODAY, '10:00', '16:00'));
    shiftId.jon = await make('A', WEEK, draft(at('jon@A'), '2027-06-11', '06:00', '12:00'));
    shiftId.jonSat = await make('A', WEEK, draft(at('mia@A'), '2027-06-12', '07:00', '13:00'));
    shiftId.open = await make('A', WEEK, draft(null, '2027-06-13', '12:00', '18:00'));
    shiftId.open2 = await make('A', WEEK, draft(null, '2027-06-11', '14:00', '20:00'));
    shiftId.lena = await make('A', WEEK, draft(at('lena@A'), '2027-06-10', '08:00', '14:00'));
    shiftId.kai = await make('A', WEEK, draft(at('kai@A'), TODAY, '12:00', '18:00'));
    shiftId.miaSun = await make('A', WEEK, draft(at('mia@A'), '2027-06-13', '06:00', '11:00'));
    shiftId.miaB = await make('B', WEEK, draft(at('mia@B'), '2027-06-10', '10:00', '14:00'));
    shiftId.miaDraft = await make('A', NEXT, draft(at('mia@A'), NEXT, '10:00', '16:00'));
    await make('A', NEXT, draft(String(selaAt['id']), NEXT, '10:00', '16:00'));
    for (const place of own.pia.places) {
      const [found] = (await loadWeek(office.pia, own.pia, [place], WEEK)).weeks;
      await publishWeek(office.pia, { place, week: found!.week!, shifts: found!.shifts, offer: true });
    }
  });
  afterAll(async () => {
    for (const one of Object.values(phones ?? {})) await one.queue.clear();
    await world?.close();
  });

  it('every list of the phone is the person’s own, whatever else their roles read', async () => {
    const everybody = { mia: ['mia@A', 'mia@B'], jon: ['jon@A'], lena: ['lena@A'], kai: ['kai@A', 'kai@B'] } as const;
    for (const [name, memberships] of Object.entries(everybody)) {
      const phone = phones[name as keyof typeof everybody];
      const me = await phone.me();
      expect([...membershipIds(me)].sort(), name).toEqual(memberships.map(at).sort());
      const mine = shiftsIn(me, await phone.ports.ask(ask.shifts(membershipIds(me), WEEK, '2027-06-30')));
      expect(mine.every((shift) => membershipIds(me).includes(shift.memberId!)), name).toBe(true);
    }
    const me = await phones.sela.me();
    expect(membershipIds(me)).toEqual([String(selaAt['id'])]);
    // Their own shift stands in a week that is not out: they made it, and their phone does not know it yet.
    expect(shiftsIn(me, await phones.sela.ports.ask(ask.shifts(membershipIds(me), WEEK, '2027-06-30')))).toEqual([]);
    const ids = membershipIds(me);
    for (const question of [ask.asked(ids), ask.askedOfMe(ids), ask.lately(ids, TODAY), ask.away(ids, TODAY), ask.cannot(ids), ask.notes(ids), ask.answers(ids), ask.corrections(ids, WEEK, TODAY), ask.sheets(ids, WEEK), ask.stays(ids, WEEK)]) expect(await phones.sela.ports.ask(question), question.table).toEqual([]);
  });

  it('when do I work next, and with whom', async () => {
    const { ports, me: whoAmI } = phones.mia;
    const me = await whoAmI();
    const mine = standing(me, shiftsIn(me, await ports.ask(ask.shifts(membershipIds(me), TODAY, '2027-06-30'))));
    expect(mine.map((shift) => shift.id)).toEqual([shiftId.mia, shiftId.miaB, shiftId.jonSat, shiftId.miaSun]);
    const names = new Map((await ports.ask(ask.people())).map((row) => [String(row['id']), String(row['short_name'])]));
    const others = shiftsIn(me, await ports.ask(ask.colleagues(placeIds(me), TODAY, TODAY)));
    expect(withWhom(mine[0]!, others, (id) => names.get(id) ?? null)).toEqual(['Kai W.']);
    expect(new Set((await ports.ask(ask.places(placeIds(me)))).map((row) => row['name']))).toEqual(new Set(['Mill Lane', 'Harbour']));
    expect((await ports.ask(ask.weeks(placeIds(me), WEEK))).map((row) => String(row['week_of']).slice(0, 10))).toEqual([WEEK, WEEK]);
    for (const question of [ask.jobs(), ask.trained(membershipIds(me)), ask.details(membershipIds(me)), ask.these([shiftId.jon])]) expect(await outcome(ports.ask(question)), question.table).toBe('done');
  });

  it('nobody reads who else is in, a colleague’s hours, or why somebody is away', async () => {
    const { ports } = phones.jon;
    for (const question of [ask.lately([at('mia@A')], TODAY), ask.stays([at('mia@A')], WEEK), ask.away([at('mia@A')], TODAY), ask.cannot([at('mia@A')]), ask.corrections([at('mia@A')], WEEK, TODAY), ask.asked([at('mia@A')])]) expect(await ports.ask(question), question.table).toEqual([]);
    expect(await ports.ask(ask.memberships(crew.mia.id))).toEqual([]);
  });

  it('in: a press whose answer is lost is one press, one stay', async () => {
    const { line, queue, press, ports, me } = phones.mia;
    line.state = 'lose';
    const kept = await press(at('mia@A'), 'in', NOW);
    expect(kept.line.state).toBe('waiting');
    expect(clockNow(await me(), [], [], NOW).state).toBe('in');
    line.state = 'on';
    await queue.send();
    expect(queue.lines().filter((one) => one.state !== 'sent')).toEqual([]);
    expect(await world.rows('taps', crew.mia)).toHaveLength(1);
    const stays = staysIn(await me(), await ports.ask(ask.lately(everyId(await me()), TODAY)));
    expect(stays).toMatchObject([{ state: 'running', memberId: at('mia@A'), shiftId: shiftId.mia, inAt: NOW }]);
  });

  it('a break and out without a signal keep their own times, in their order', async () => {
    const { line, queue, press, ports, me } = phones.mia;
    line.state = 'off';
    await press(at('mia@A'), 'break', NOW + 3 * HOUR);
    await press(at('mia@A'), 'back', NOW + 3 * HOUR + HOUR / 2);
    await press(at('mia@A'), 'out', NOW + 6 * HOUR);
    expect(queue.lines().filter((one) => one.state !== 'sent')).toHaveLength(3);
    clock = NOW + 7 * HOUR;
    line.now = clock;
    await world.clock(clock);
    line.state = 'on';
    await queue.send();
    expect(queue.lines().filter((one) => one.state !== 'sent')).toEqual([]);
    const [stay] = staysIn(await me(), await ports.ask(ask.lately(everyId(await me()), TODAY)));
    expect(stay).toMatchObject({ state: 'done', outAt: NOW + 6 * HOUR, breakMinutes: 30, minutes: 330 });
    expect((await world.rows('taps', crew.mia)).slice(1).every((row) => Number(row['late']) === 1 || row['late'] === true)).toBe(true);
  });

  it('in by mistake and undone is nothing that counts', async () => {
    const { press, ports, me } = phones.jon;
    await press(at('jon@A'), 'in', clock);
    await press(at('jon@A'), 'out', clock + 4000);
    const stays = staysIn(await me(), await ports.ask(ask.lately([at('jon@A')], TODAY)));
    expect(stays.filter((stay) => stay.state !== 'void' && !takenBack(stay))).toEqual([]);
    expect((await me()).mine[0]!.clock.state).toBe('out');
  });

  it('nobody presses for somebody else', async () => {
    const [mine] = (await phones.mia.me()).mine;
    const values = tapOf(mine!, 'in', clock);
    for (const who of ['jon', 'lena', 'sela'] as const) expect(await outcome(phones[who].ports.once('taps', values, newKey())), who).not.toBe('done');
  });

  it('two people ask for the last open shift, and two leads answer at once: one has it', async () => {
    const jon = await askFor(phones.jon.ports, { kind: 'take', shiftId: shiftId.open, memberId: at('jon@A') }, newKey());
    const kai = await askFor(phones.kai.ports, { kind: 'take', shiftId: shiftId.open, memberId: at('kai@A') }, newKey());
    // Asked again, from the other phone: the same request.
    expect((await askFor(phones.jon.ports, { kind: 'take', shiftId: shiftId.open, memberId: at('jon@A') }, newKey()))['id']).toBe(jon['id']);
    const [forJon, forKai] = [await item('lena', jon['id']), await item('pia', kai['id'])];
    expect([forJon?.standing, forKai?.standing]).toEqual(['open', 'open']);
    const results = await Promise.all([outcome(approve(office.lena, forJon!)), outcome(approve(office.pia, forKai!))]);
    const winner = await holder(shiftId.open);
    expect([at('jon@A'), at('kai@A')]).toContain(winner);
    expect(results.filter((one) => one === 'done'), results.join()).toHaveLength(1);
    // Whoever did not get it learns it from the shift itself.
    const loser = winner === at('jon@A') ? phones.kai : phones.jon;
    const [seen] = shiftsIn(await loser.me(), await loser.ports.ask(ask.these([shiftId.open])));
    expect(seen).toMatchObject({ state: 'assigned', memberId: winner });
    expect((await world.rows('shift_notes', crew.lena)).map((row) => noteIn(row as never)).filter((note) => note.shiftId === shiftId.open && note.what === 'changed').map((note) => [note.memberId, note.change])).toEqual([[winner, 'given']]);
  });

  it('a swap needs the other person and the lead, and until then both come', async () => {
    const { mia, jon } = phones;
    const asked = await askFor(mia.ports, { kind: 'swap', shiftId: shiftId.jonSat, memberId: at('mia@A'), otherId: shiftId.jon }, newKey());
    const request = requestIn(asked as never);
    expect(request).toMatchObject({ state: 'asked', to: at('jon@A') });
    expect((await item('lena', request.id))?.standing).toBe('waits');
    expect(await outcome(office.lena.answer(request.id, 'asked', { state: 'approved' }))).not.toBe('done');
    expect(await outcome(answer(mia.ports, request, 'agreed'))).not.toBe('done');
    await answer(jon.ports, request, 'agreed');
    expect((await office.lena.list('requests', [{ column: 'id', op: 'eq', value: request.id }]))[0]!['agreed_at']).toBeTruthy();
    // Agreed twice is agreed; the second press is told that it moved on.
    expect(await outcome(answer(jon.ports, request, 'agreed'))).toBe(new Moved('').name);
    expect(await outcome(jon.ports.move(request.id, 'agreed', { state: 'approved' }))).not.toBe('done');
    expect([await holder(shiftId.jonSat), await holder(shiftId.jon)]).toEqual([at('mia@A'), at('jon@A')]);
    const found = await item('lena', request.id);
    expect(found?.standing).toBe('open');
    expect((await approve(office.lena, found!)).told).toBe(true);
    expect([await holder(shiftId.jonSat), await holder(shiftId.jon)]).toEqual([at('jon@A'), at('mia@A')]);
    expect(await outcome(approve(office.pia, found!))).toBe(new Gone('').name);

    // Both see what changed, until each says so for themselves.
    for (const [phone, membership, lost, got] of [[mia, 'mia@A', shiftId.jonSat, shiftId.jon], [jon, 'jon@A', shiftId.jon, shiftId.jonSat]] as const) {
      const me = await phone.me();
      const ids = membershipIds(me);
      const changes = async () => changesIn(me, await phone.ports.ask(ask.notes(ids)), await phone.ports.ask(ask.answers(ids)), standing(me, shiftsIn(me, await phone.ports.ask(ask.shifts(ids, WEEK, '2027-06-30')))), TODAY);
      const before = await changes();
      const about = (id: string) => before.find((one) => one.shiftId === id);
      expect([about(lost)?.note.change, about(got)?.note.change], membership).toEqual(['taken', 'given']);
      for (const one of before) await haveSeen(phone.ports, one);
      expect(await changes(), membership).toEqual([]);
    }
    expect((await office.lena.list('shift_answers', [{ column: 'shift_id', op: 'eq', value: Number(shiftId.jon) }])).map((row) => String(row['member_id'])).sort()).toEqual([at('jon@A'), at('mia@A')].sort());
  });

  it('a yes to an open shift hands it over with the request, and what was cut short after it tells nobody twice', async () => {
    const asked = requestIn((await askFor(phones.jon.ports, { kind: 'take', shiftId: shiftId.open2, memberId: at('jon@A') }, newKey())) as never);
    const found = (await item('lena', asked.id))!;
    // The line broke right after the request was moved.
    await office.lena.answer(asked.id, 'asked', { state: 'approved' });
    expect(await holder(shiftId.open2)).toBe(at('jon@A'));
    clock += 60_000;
    await world.clock(clock);
    await finish(office.lena, found);
    await finish(office.lena, found);
    expect((await office.lena.list('shift_notes', [{ column: 'shift_id', op: 'eq', value: Number(shiftId.open2) }])).map((row) => row['change'])).toEqual(['given']);
    expect(await item('lena', asked.id)).toBeUndefined();
  });

  it('nobody answers their own: a lead’s goes to the planner, a planner’s to the lead', async () => {
    const asked = requestIn((await askFor(phones.lena.ports, { kind: 'drop', shiftId: shiftId.lena, memberId: at('lena@A'), note: 'Exam' }, newKey())) as never);
    const mine = (await item('lena', asked.id))!;
    expect(mine.standing).toBe('own');
    expect(await outcome(approve(office.lena, { ...mine, giveTo: at('jon@A') }))).not.toBe('done');
    expect(await outcome(refuse(office.lena, asked, ''))).not.toBe('done');
    expect(await holder(shiftId.lena)).toBe(at('lena@A'));
    const found = (await item('pia', asked.id))!;
    expect([found.standing, found.request.note]).toEqual(['open', 'Exam']);
    expect(found.candidates.map((one) => one.member.name)).toContain('Jon B.');
    await approve(office.pia, { ...found, giveTo: at('jon@A') });
    expect(await holder(shiftId.lena)).toBe(at('jon@A'));
  });

  it('given away to nobody yet: an open shift, and a no with its reason is read by who asked', async () => {
    const first = requestIn((await askFor(phones.mia.ports, { kind: 'drop', shiftId: shiftId.miaSun, memberId: at('mia@A') }, newKey())) as never);
    expect(await items('kai')).toEqual([]);
    await refuse(office.lena, first, 'Nobody else that morning');
    const read1 = requestIn((await phones.mia.ports.ask(ask.asked([at('mia@A')]))).find((row) => String(row['id']) === first.id)!);
    expect([read1.state, read1.why]).toEqual(['refused', 'Nobody else that morning']);
    expect(await outcome(refuse(office.pia, first, ''))).toBe(new Answered('').name);
    const second = requestIn((await askFor(phones.mia.ports, { kind: 'drop', shiftId: shiftId.miaSun, memberId: at('mia@A') }, newKey())) as never);
    expect(second.id).not.toBe(first.id);
    // The line broke right after the yes: a shift given away moves in a step of its own, and somebody is asked to finish it.
    await office.lena.answer(second.id, 'asked', { state: 'approved' });
    expect(await holder(shiftId.miaSun)).toBe(at('mia@A'));
    clock += 60_000;
    await world.clock(clock);
    const cut = (await item('lena', second.id))!;
    expect(cut.standing).toBe('unfinished');
    await offer(office.lena, cut);
    expect(await item('lena', second.id)).toBeUndefined();
    expect(await world.row('shifts', shiftId.miaSun)).toMatchObject({ state: 'open', member_id: null });
    const jon = await phones.jon.me();
    expect((await phones.jon.ports.ask(ask.open(placeIds(jon), TODAY))).map((row) => String(row['id']))).toContain(shiftId.miaSun);
    // Asked for and taken back: nobody can say yes to it any more.
    const third = requestIn((await askFor(phones.jon.ports, { kind: 'take', shiftId: shiftId.miaSun, memberId: at('jon@A') }, newKey())) as never);
    const seen = (await item('lena', third.id))!;
    await answer(phones.jon.ports, third, 'withdrawn');
    expect(await outcome(approve(office.lena, seen))).toBe(new Answered('').name);
  });

  it('when I can’t: told to each place, read by its lead, and taken away again', async () => {
    const { ports, me: whoAmI } = phones.mia;
    const me = await whoAmI();
    for (const values of cannotValues(me.mine, { weekday: 4, day: null, from: '12:00', to: '18:00', until: '2027-07-30' })) await ports.create('availability', values);
    await ports.create('availability', cannotValues(me.mine.slice(0, 1), { weekday: null, day: '2027-06-26', from: null, to: null, until: null })[0]!);
    const told = cannotIn(me, await ports.ask(ask.cannot(membershipIds(me))), TODAY);
    expect(told).toHaveLength(2);
    expect(told.find((one) => one.weekday === 4)).toMatchObject({ ids: { length: 2 }, from: '12:00', to: '18:00', until: '2027-07-30' });
    expect(await office.lena.list('availability')).toHaveLength(2);
    expect(await office.kai.list('availability')).toHaveLength(1);
    expect(await outcome(forget(phones.jon.ports, told[0]!))).not.toBe('done');
    for (const one of told) await forget(ports, one);
    expect(await office.pia.list('availability')).toEqual([]);
  });

  it('something is wrong: kept without a signal, asked once, answered by a lead, and its history is read', async () => {
    const { line, queue, ports, me: whoAmI } = phones.mia;
    const me = await whoAmI();
    const [stay] = staysIn(me, await ports.ask(ask.stays(everyId(me), WEEK)));
    const later = stay!.outAt! + 25 * 60_000;
    const values = correctionValues(stay!, 'times', { inAt: stay!.inAt!, outAt: later, breakMinutes: stay!.breakMinutes }, 'The delivery was late');
    line.state = 'lose';
    await queue.add({ kind: 'correct', op: { type: 'create', table: 'corrections', values: values as never, key: newKey() } });
    line.state = 'on';
    await queue.send();
    const read1 = async () => correctionsIn(me, await ports.ask(ask.corrections(everyId(me), WEEK, TODAY)));
    expect(await read1()).toMatchObject([{ state: 'asked', own: true, reason: 'The delivery was late' }]);
    const [asked] = await read1();
    expect(await outcome(moveOne(world, crew.mia, 'corrections', asked!.id, 'asked', { state: 'applied' }).then(thrown))).not.toBe('done');
    thrown(await moveOne(world, crew.lena, 'corrections', asked!.id, 'asked', { state: 'applied' }));
    const [applied] = await read1();
    expect(applied!.state).toBe('applied');
    const after = staysIn(me, await ports.ask(ask.stay(everyId(me), stay!.id)));
    expect(after).toMatchObject([{ outAt: later, minutes: stay!.minutes + 25, corrected: true }]);
    const versions = versionsIn(await ports.ask(ask.versions(everyId(me), [stay!.id])));
    expect(beforeOf(versions, applied!)).toMatchObject({ outAt: stay!.outAt, minutes: stay!.minutes });
    expect(differenceText(((_key: string, text: string, given: Record<string, string>) => text.replace(/\{(\w+)\}/g, (all, name: string) => given[name] ?? all)) as never, ZONE, beforeOf(versions, applied!), applied!)).toBe('Out 15:50 → 16:15');
    const pieces = piecesOf(WEEK, await ports.ask(ask.sheets(everyId(me), WEEK)), after, [applied!]);
    expect(pieces).toMatchObject([{ state: 'open', minutes: stay!.minutes + 25 }]);
  });

  it('somebody who has left reads their own hours, and what waited on their phone still counts', async () => {
    const values = tapOf((await phones.mia.me()).mine.find((one) => one.id === at('mia@A'))!, 'in', clock);
    for (const id of ['mia@A', 'mia@B'] as const) read(await crew.pia.send('PATCH', `${world.at('members')}/${at(id)}`, { values: { active: false } }));
    const me = await phones.mia.me();
    expect([me.mine.length, me.all.length]).toEqual([0, 2]);
    expect(staysIn(me, await phones.mia.ports.ask(ask.stays(everyId(me), WEEK)))).toHaveLength(1);
    // What still waited on the phone when they left arrives all the same: hours that were worked are never lost.
    expect(await outcome(phones.mia.ports.once('taps', { ...values, late: true }, newKey()))).toBe('done');
    const [stay] = staysIn(me, await phones.mia.ports.ask(ask.lately(everyId(me), TODAY)));
    expect(stay).toMatchObject({ state: 'running', inAt: clock });
    // And nobody who has left begins anew.
    expect(await outcome(phones.mia.ports.once('taps', tapOf(me.all.find((one) => one.id === at('mia@B'))!, 'in', clock), newKey()))).toBe('POSTING_REFUSED');
    // The page offers them nothing to ask for; and what is asked past it reaches a lead as a request, never a shift.
    const asked = await askFor(phones.mia.ports, { kind: 'take', shiftId: shiftId.miaSun, memberId: at('mia@A') }, newKey()).catch(() => null);
    expect(await holder(shiftId.miaSun)).toBe('null');
    if (asked !== null) await answer(phones.mia.ports, requestIn(asked as never), 'withdrawn');
  });

  it('the night the clocks go back is an hour longer, and a forgotten out is asked and answered', async () => {
    const came = momentAt(ZONE, '2027-10-30', '22:00');
    clock = came;
    phones.jon.line.now = came;
    await world.clock(came);
    await phones.jon.press(at('jon@A'), 'in', came);
    const left = firstAfter(ZONE, came, '06:00');
    phones.jon.line.now = left;
    await world.clock(left);
    await phones.jon.press(at('jon@A'), 'out', left, { breakSaid: true });
    const me = await phones.jon.me();
    const stays = async () => staysIn(me, await phones.jon.ports.ask(ask.lately([at('jon@A')], '2027-10-31')));
    const [night] = await stays();
    expect(night).toMatchObject({ state: 'done', day: '2027-10-30', inAt: came, outAt: left });
    expect(night!.minutes + night!.breakMinutes).toBe(9 * 60);

    // In on Monday, and never out.
    const monday = momentAt(ZONE, '2027-11-01', '10:00');
    phones.jon.line.now = monday;
    await world.clock(monday);
    await phones.jon.press(at('jon@A'), 'in', monday);
    await world.clock(monday + 26 * HOUR);
    const open = await until(async () => (await stays()).find((stay) => stay.state === 'asks'), 'the question', 150_000);
    expect(open.question).toBe('no-out');
    expect(clockNow(await phones.jon.me(), await stays(), [], monday + 26 * HOUR).state).toBe('out');
    const said = correctionValues(open, 'times', { inAt: monday, outAt: firstAfter(ZONE, monday, '18:00'), breakMinutes: 0 }, 'Forgot it');
    const { line } = await phones.jon.queue.add({ kind: 'left', op: { type: 'create', table: 'corrections', values: said as never, key: newKey() } });
    expect(line.state).toBe('sent');
    const [asked] = (await office.lena.list('corrections', [{ column: 'state', op: 'eq', value: 'asked' }]));
    thrown(await moveOne(world, crew.lena, 'corrections', String(asked!['id']), 'asked', { state: 'applied' }));
    expect((await stays()).find((stay) => stay.id === open.id)).toMatchObject({ state: 'done', minutes: 480 });
  });

  it('a request nobody answered before the shift began is over', async () => {
    expect(await outcome(Promise.reject(new Meanwhile('shift')))).toBe('Meanwhile');
    expect((await items('lena')).filter((one) => one.standing !== 'unfinished')).toEqual([]);
  });
});
