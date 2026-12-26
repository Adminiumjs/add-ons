/**
 * "PRESSED BY MISTAKE", AGAINST A REAL ADMINIUM. From the moment the driver
 * says so nobody reads "delivered": not the office, not the shop's order, not
 * the counter, not the customer. Nothing is mailed on it, and what had gone
 * already is taken back by a second mail.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SETTLES_MINUTES } from '../messages/table.ts';
import { Caller, ENGINES, ok, type Row, until } from './harness.ts';
import { type Business, handedOver, heard, HOUR, iso, NOW, open, put, round, T, typed, van, yes } from './world.ts';

describe.each(ENGINES)('a hand-over in doubt, on %s', (engine) => {
  let b: Business;
  let reason: Row;
  let now = NOW;
  let hour = 0;
  beforeAll(async () => {
    b = await open(engine, 21);
    [reason] = (await b.as(b.planner).rows('fail_reasons')).filter((row) => row['code'] === 'refused') as [Row];
  });
  afterAll(async () => b?.world.close());

  const out = async (stops: Row[]): Promise<Row> => {
    const office = b.as(b.planner);
    const run = await round(b, await van(b), b.aliId, { starts_at: iso(NOW + hour * HOUR), ends_at: iso(NOW + (hour + 1) * HOUR) });
    hour += 1;
    for (const [at, stop] of stops.entries()) await put(b, stop, run, at + 1);
    await office.set('runs', run['id'], { state: 'ready' });
    return b.as(b.ali).set('runs', run['id'], { state: 'out', left_said_at: iso(now) });
  };
  const wrong = (stop: Row, more: Row = {}, who: Caller = b.ali): Promise<Row> => b.as(who).make('late_acts', { stop_ref: stop['id'], kind: 'try', why: 'mistake', words: 'Not handed over after all', said_at: iso(now), ...more });
  const stateOf = async (stop: Row): Promise<unknown> => (await b.world.row(T('stops'), stop['id']))['state'];

  it('is not delivered for anybody until it is answered', async () => {
    const made = await b.world.make('counter_orders', { number: 'D1', ship_name: 'Anna Berger', address_line1: 'Lindenweg 4', zip: '84453', city: 'Mühldorf', ship_country: 'DE' });
    await b.world.make('counter_order_lines', { order_id: made['id'], label: 'Box', qty: 1 });
    await b.world.set('counter_orders', made['id'], { status: 'packed' });
    const [stop] = (await b.world.rows(T('stops'))).filter((row) => row['reference'] === 'D1') as [Row];
    const run = await out([stop, await typed(b, 'D2')]);
    const [ali, office] = [b.as(b.ali), b.as(b.planner)];
    const first = await ali.make('handovers', handedOver(stop, now));
    await heard(b, made, 'delivered', (row) => row['delivery_state'] === 'delivered' && Number(row['delivery_stage']) === 4 && row['delivered_at'] !== null);

    // The page behind the customer's link, opened by somebody with nothing but the link.
    ok(await b.world.root.send('PUT', '/api/v1/settings/email', { publicOrigin: 'https://shop.day-guests.dev' }));
    const { model } = ok(await b.world.root.send<{ model: { tables: { id: string; name: string }[] } }>('GET', `/api/v1/connections/${b.world.connection}/schema`));
    const { data } = ok(await b.world.root.send<{ data: { link: string } }>('POST', '/api/v1/status-links', { connection: b.world.connection, table: model.tables.find((table) => table.name === T('stops'))!.id, row: String(stop['id']) }));
    /** Where the page says it is, and when it ended. */
    const page = async (): Promise<unknown[]> => {
      const { status } = ok(await new Caller(b.world.root.base).send<{ status: { steps: { label: string; state: string }[]; show: { label: string; value: { value: unknown } }[] } }>('POST', '/x/status/api/open', { token: data.link.split('#')[1] }));
      return [status.steps.find((step) => step.state === 'now')?.label, status.show.find((one) => one.label === 'When')?.value.value ?? null];
    };
    expect(await page()).toEqual(['Delivered', iso(now)]);

    await wrong(stop, { run_ref: run['id'] });
    expect(await office.row('stops', stop['id'])).toMatchObject({ state: 'in_doubt', ended_at: null, outcome: null, stage: 3 });
    expect(await b.as(b.reader).row('stops', stop['id'])).toMatchObject({ state: 'in_doubt', ended_at: null, outcome: null, stage: 3 });
    await heard(b, made, 'in doubt', (row) => row['delivery_state'] === 'in_doubt' && Number(row['delivery_stage']) === 3 && row['delivered_at'] === null && row['delivery_note'] === null);
    expect(await b.world.row(T('runs'), run['id'])).toMatchObject({ stops_done: 0, stops_open: 1 });
    expect(await page()).toEqual(['On its way to you', null]);

    // The driver does not answer their own doubt: not by hand, not with a try, and not with the hand-over that is there.
    for (const values of [{ state: 'delivered' }, { state: 'failed' }, { state: 'on_way' }, { told_delivered: true }] as Row[]) expect(await ali.trySet('stops', stop['id'], values), JSON.stringify(values)).not.toBe('ok');
    expect(await ali.tryMake('tries', { stop_id: stop['id'], reason_id: reason['id'], said_at: iso(now) })).not.toBe('ok');
    expect(await stateOf(stop)).toBe('in_doubt');
    // The office does, with a row that says so.
    await office.make('handovers', { stop_id: stop['id'], kind: 'counter', by_office: true, said_at: iso(now), replaces_id: first['id'] });
    await heard(b, made, 'delivered again', (row) => row['delivery_state'] === 'delivered' && row['delivery_note'] === 'counter' && row['delivered_at'] !== null);
    expect(await b.world.row(T('runs'), run['id'])).toMatchObject({ stops_done: 1, stops_open: 1 });
    // A hand-over of the office's is not the driver's to take back.
    await wrong(stop);
    expect(await stateOf(stop)).toBe('delivered');
  });

  it('nobody takes back what is not theirs, by the number of a stop', async () => {
    const [mine, open_] = [await typed(b, 'E1'), await typed(b, 'E2')];
    await out([mine, open_]);
    const ali = b.as(b.ali);
    await ali.make('handovers', handedOver(mine, now));
    await wrong(mine, {}, b.mia);
    for (const number of [null, 987_654, open_['id']]) await wrong({ id: number });
    // A message about something that was not taken takes nothing back.
    await ali.make('late_acts', { stop_ref: mine['id'], kind: 'handover', why: 'already', said_at: iso(now) });
    expect([await stateOf(mine), await stateOf(open_)]).toEqual(['delivered', 'planned']);
    // Nor does a try of the driver's on a stop that is delivered.
    expect(await ali.tryMake('tries', { stop_id: mine['id'], reason_id: reason['id'], said_at: iso(now) })).not.toBe('ok');
    expect(await stateOf(mine)).toBe('delivered');
  });

  it('mails nothing on it, and takes back what had gone', async () => {
    const names = ['unsent', 'again', 'sent', 'twice', 'not', 'met'] as const;
    const stops = Object.fromEntries(await Promise.all(names.map(async (name) => [name, await typed(b, name, { email: `${name}@day-guests.dev` })] as const))) as Record<(typeof names)[number], Row>;
    const [ali, office] = [b.as(b.ali), b.as(b.planner)];
    await out(names.map((name) => stops[name]));
    /** The subjects about what became of it, in the order they came. */
    const got = async (name: string): Promise<string[]> =>
      (await b.world.mails()).filter((mail) => mail.to.includes(`${name}@day-guests.dev`)).flatMap((mail) => (/has arrived/.test(mail.subject) ? ['arrived'] : /not arrived/.test(mail.subject) ? ['not after all'] : /could not deliver/.test(mail.subject) ? ['missed'] : []));
    const asked = async (): Promise<Record<string, string[]>> => Object.fromEntries(await Promise.all(names.map(async (name) => [name, await got(name)] as const)));
    /** Past the moment they wait: every mail has gone or was dropped, and these have come. */
    const settled = async (want: Partial<Record<(typeof names)[number], string[]>>): Promise<void> => {
      now += (SETTLES_MINUTES * 60 + 30) * 1000;
      await b.world.clock(now);
      const is = async (): Promise<boolean> => (await b.world.rows(T('messages'))).every((row) => row['status'] !== 'queued' || Date.parse(String(row['due'])) > now) && Object.entries(want).every(([name, mails]) => JSON.stringify(last[name]) === JSON.stringify(mails));
      let last: Record<string, string[]> = {};
      await until(async () => ((last = await asked()), (await is()) ? true : undefined), 'the mails', 280_000).catch(async (error: unknown) => {
        const rows = (await b.world.rows(T('messages'))).filter((row) => ['done', 'undone', 'missed'].includes(String(row['kind'])));
        throw new Error(`${String(error)}: ${JSON.stringify(last)} ${JSON.stringify(rows.map((row) => [row['to_email'], row['kind'], row['status'], row['due'], row['error'], row['skip_reason']]))}`);
      });
    };
    const hand = (name: (typeof names)[number], more: Row = {}): Promise<Row> => ali.make('handovers', handedOver(stops[name], now, more));

    const firsts = { unsent: await hand('unsent'), again: await hand('again') };
    for (const name of ['sent', 'twice', 'not'] as const) Object.assign(firsts, { [name]: await hand(name) });
    await wrong(stops.unsent);
    await wrong(stops.again);
    await hand('again', { kind: 'left', left_where: 'Porch', replaces_id: firsts.again['id'] });
    await settled({ unsent: [], again: ['arrived'], sent: ['arrived'], twice: ['arrived'], not: ['arrived'], met: [] });
    expect(yes((await b.world.row(T('stops'), stops.sent['id']))['told_delivered'])).toBe(true);

    for (const name of ['sent', 'twice', 'not'] as const) await wrong(stops[name], { why: name === 'not' ? 'not_after_all' : 'mistake' });
    // Handed over all the same a moment later: the customer knows already.
    await hand('twice', { replaces_id: (firsts as Record<string, Row>)['twice']!['id'] });
    // The mail had gone in the very moment it was doubted, and says so only now.
    await hand('met');
    await wrong(stops.met);
    await office.set('stops', stops.met['id'], { told_delivered: true });
    await settled({ unsent: [], again: ['arrived'], sent: ['arrived', 'not after all'], twice: ['arrived'], not: ['arrived', 'not after all'], met: ['not after all'] });

    // The office answers: it was handed over, or it was not.
    await office.make('handovers', { ...handedOver(stops.sent, now), by_office: true, replaces_id: (firsts as Record<string, Row>)['sent']!['id'] });
    await office.make('tries', { stop_id: stops.not['id'], reason_id: reason['id'], by_office: true, said_at: iso(now) });
    await settled({ unsent: [], sent: ['arrived', 'not after all', 'arrived'], not: ['arrived', 'not after all', 'missed'], met: ['not after all'] });
    expect(await stateOf(stops.unsent)).toBe('in_doubt');
    // Three rounds of mails, and on SQLite each may take Adminium three of its minutes.
  }, 900_000);
});
