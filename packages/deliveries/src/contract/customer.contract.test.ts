/**
 * WHAT THE CUSTOMER SEES, AGAINST A REAL ADMINIUM: the page behind the link
 * that came in the mail, opened by somebody with nothing but the link, and
 * every mail the add-on sends, with the clock moved so that they really go.
 * What is not there counts as much: no name, no street, no driver, nothing of
 * another customer, no second mail about one thing, and no word of a mistake.
 */
import { readFileSync } from 'node:fs';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { MAIL_LANGUAGES, MAIL_WORDS, type MailLanguage } from '../messages/words.ts';
import * as acts from '../pages/office/common/acts.ts';
import { stopIn } from '../pages/office/common/rows.ts';
import { putOn, takeOff } from '../shared/on-a-round.ts';
import { LINK_DAYS } from '../status/page.ts';
import { Caller, ENGINES, ok, type Row, until } from './harness.ts';
import { type Business, DAY, dayOf, handedOver, heard, HOUR, iso, NOW, open, put, round, T, typed, van } from './world.ts';

const MINUTE = 60_000;
const ORIGIN = 'https://shop.day-guests.dev';
const DAY_ONE = NOW + HOUR;

interface Value {
  kind: string;
  value: unknown;
  to?: unknown;
}
interface Page {
  name: string;
  phone: string | null;
  timezone?: string;
  status: { title: string; steps: { label: string; state: string; at: Value | null }[]; show: { label: string; value: Value }[]; lines: { labels: string[]; rows: (Value | null)[][] } | null };
}

describe.each(ENGINES)('what the customer sees, on %s', (engine) => {
  let b: Business;
  let now = NOW;
  let setAt = Date.now();
  let hour = 0;
  const reasons: Record<string, Row> = {};
  beforeAll(async () => {
    b = await open(engine, 24);
    ok(await b.world.root.send('PUT', '/api/v1/settings/email', { publicOrigin: ORIGIN }));
    await b.as(b.planner).set('settings', 1, { business_name: 'Milk & Bread', phone: '+49 8631 000000', reply_to: 'office@day-guests.dev' });
    for (const row of await b.as(b.planner).rows('fail_reasons')) reasons[String(row['code'])] = row;
  });
  afterAll(async () => b?.world.close());

  const office = () => b.as(b.planner);
  /** A round of its own hour, so that no van or driver is in two. */
  const newRound = async (more: Row = {}): Promise<Row> => {
    hour += 1;
    return round(b, await van(b), b.aliId, { number: hour, starts_at: iso(DAY_ONE + hour * HOUR), ends_at: iso(DAY_ONE + (hour + 1) * HOUR), ...more });
  };
  const customer = (name: string, more: Row = {}): Promise<Row> => typed(b, name, { email: `${name}@day-guests.dev`, window_from: iso(DAY_ONE + 2 * HOUR), window_to: iso(DAY_ONE + 4 * HOUR), ...more });
  const letOut = (run: Row): Promise<Row> => office().set('runs', run['id'], { state: 'ready' });
  const inYard = (run: Row): Promise<Row> => office().set('runs', run['id'], { state: 'planning' });
  const leave = (run: Row, at = now): Promise<Row> => b.as(b.ali).set('runs', run['id'], { state: 'out', left_said_at: iso(at) });
  const onWay = (stop: Row, at = now): Promise<Row> => b.as(b.ali).set('stops', stop['id'], { state: 'on_way', on_way_said_at: iso(at) });
  const offRound = async (stop: Row, more: Row = {}): Promise<void> => {
    for (const save of takeOff(stopIn((await office().row('stops', stop['id'])) as never), more as never)) await office().set('stops', stop['id'], { ...save });
  };

  const clock = async (at: number): Promise<void> => {
    now = at;
    await b.world.clock(at);
    setAt = Date.now();
  };
  /** What is due and has not gone, or reads as sent and has not come yet. */
  const waiting = async (): Promise<Row[]> => {
    const rows = await b.world.rows(T('messages'));
    const came = new Map<string, number>();
    // Not the invitation to sign in, which Adminium sends by itself.
    for (const { to, text } of await b.world.mails()) if (!text.includes('/reset/')) for (const one of to) came.set(one, (came.get(one) ?? 0) + 1);
    return rows.filter((row) => {
      if (row['status'] === 'queued') return row['due'] !== null && Date.parse(String(row['due'])) <= now;
      const to = String(row['to_email']);
      return row['status'] === 'sent' && rows.filter((one) => one['status'] === 'sent' && String(one['to_email']) === to).length > (came.get(to) ?? 0);
    });
  };
  /** Time goes by, and everything that was due has gone or was dropped. */
  const pass = async (minutes: number): Promise<void> => {
    // The server's clock ran on by itself since it was set last.
    await clock(now + Date.now() - setAt + minutes * MINUTE);
    await until(async () => ((await waiting()).length === 0 ? true : undefined), 'the mails', 150_000).catch(async (error: unknown) => {
      throw new Error(`${String(error)}: ${JSON.stringify((await waiting()).map((row) => [row['kind'], row['to_email'], row['due'], row['error']]))}`);
    });
  };
  const box = async (name: string): Promise<{ subject: string; html: string; text: string }[]> => (await b.world.mails()).filter((mail) => mail.to.includes(name.includes('@') ? name : `${name}@day-guests.dev`));
  const subjects = async (name: string): Promise<string[]> => (await box(name)).map((mail) => mail.subject);

  const linkIn = (html: string): string => {
    const found = /https:\/\/shop\.day-guests\.dev\/x\/status#[A-Za-z0-9_-]+/.exec(html)?.[0];
    if (found === undefined) throw new Error(`no link in ${html.slice(0, 1500)}`);
    return found;
  };
  /** The page as a stranger opens it: another browser, no session, only what stands behind the "#". */
  const visit = (link: string, language?: string) => new Caller(b.world.root.base).send<Page>('POST', '/x/status/api/open', { token: link.split('#')[1] ?? '', ...(language === undefined ? {} : { language }) });
  const read = async (link: string): Promise<{ steps: string[]; now: string | undefined; shown: Record<string, unknown>; goods: unknown[]; all: string }> => {
    const page = ok(await visit(link));
    return {
      steps: page.status.steps.map((step) => `${step.state}: ${step.label}`),
      now: page.status.steps.find((step) => step.state === 'now' || step.state === 'stopped')?.label,
      shown: Object.fromEntries(page.status.show.map((one) => [one.label, one.value.value])),
      goods: page.status.lines?.rows.map((row) => row.map((one) => one?.value ?? null)) ?? [],
      all: JSON.stringify({ ...page, words: undefined, messages: undefined }),
    };
  };
  const linkOf = async (name: string): Promise<string> => linkIn((await box(name)).at(-1)!.html);

  it('from the shelf to the door: each mail, and the page behind its link', async () => {
    const order = await b.world.make('counter_orders', { number: 'M-1042', ship_name: 'Anna Berger', address_line1: 'Lindenweg 4', zip: '84453', city: 'Mühldorf', ship_country: 'DE', phone: '+49 171 5550', email: 'berger@day-guests.dev', open: '38.40', note: 'Dog in the yard' });
    for (const [label, qty] of [['Oat milk', 2], ['Rye bread', 1]] as const) await b.world.make('counter_order_lines', { order_id: order['id'], label, qty });
    await b.world.set('counter_orders', order['id'], { status: 'packed' });
    const [stop] = (await b.world.rows(T('stops'))).filter((row) => row['reference'] === 'M-1042') as [Row];
    const run = await newRound();
    const before = await customer('neighbour', { name: 'Karl Kolbe', line1: 'Am Anger 9' });
    await put(b, before, run, 1);
    await office().set('stops', stop['id'], { window_from: iso(DAY_ONE + 2 * HOUR), window_to: iso(DAY_ONE + 4 * HOUR) });
    await put(b, stop, run, 2);
    await letOut(run);
    expect(await box('berger')).toEqual([]);
    await pass(3);

    const [planned] = await box('berger');
    expect(planned!.subject).toBe('Your delivery M-1042 comes on Thursday, March 4, 2027');
    expect(planned!.text).toMatch(/Planned between 11:00\sAM and 1:00\sPM\./);
    expect(planned!.text).toContain('Questions? Call +49 8631 000000.');
    const link = linkIn(planned!.html);
    const first = await read(link);
    expect(first.steps).toEqual(['done: Being prepared', 'now: Has a day', 'next: On its way to you', 'next: Delivered']);
    expect(first.shown).toEqual({ Day: '2027-03-04', 'Planned for': iso(DAY_ONE + 2 * HOUR), Number: 'M-1042', 'Questions? Call': '+49 8631 000000' });
    expect(first.goods.map((line) => (line as unknown[]).map((one) => (one === null ? null : String(Number.isNaN(Number(one)) ? one : Number(one)))))).toEqual([['Oat milk', '2', null, null], ['Rye bread', '1', null, null]]);

    await pass(40);
    await leave(run);
    expect((await read(link)).shown['How it stands']).toBe('1 stop before yours');
    await pass(5);
    await b.as(b.ali).make('handovers', handedOver(before, now));
    expect((await read(link)).shown['How it stands']).toBe('Yours is the next stop');
    await onWay(stop);
    const way = await read(link);
    expect([way.now, way.shown['How it stands']]).toEqual(['On its way to you', undefined]);
    await pass(2);
    await b.as(b.ali).make('handovers', handedOver(stop, now, { kind: 'left', by_customer: false, left_at: 'shed', left_where: 'Behind the blue bin', note: 'Dog bit me' }));
    const done = await read(link);
    expect([done.now, done.shown['How it stands'], done.shown['Where']]).toEqual(['Delivered', 'Left in the shed', 'Behind the blue bin']);
    await pass(3);
    expect(await subjects('berger')).toEqual(['Your delivery M-1042 comes on Thursday, March 4, 2027', 'Your delivery M-1042 is on the van', 'Your delivery M-1042 is on its way to you', 'Your delivery M-1042 has arrived']);
    expect((await box('berger')).at(-1)!.text).toMatch(/Left in the shed, \d+:\d\d\sAM\./);
    expect((await box('berger')).map((mail) => mail.html + mail.text).join()).not.toContain('blue bin');
    expect((await box('berger'))[2]!.text).toContain('Expected in the next 15 minutes.');

    // Of the person, the driver, the money and the people before them: nothing, on the page or in a mail.
    const everything = [first.all, way.all, done.all, ...(await box('berger')).flatMap((mail) => [mail.subject, mail.html, mail.text])].join('\n');
    for (const word of ['Berger', 'Lindenweg', '84453', 'Mühldorf', '5550', '38.40', '38,40', 'Dog', 'Driver person', 'Kolbe', 'Anger', 'neighbour']) expect(everything, word).not.toContain(word);
    // Each mail leads to a page that opens.
    for (const mail of await box('berger')) expect((await read(linkIn(mail.html))).now).toBe('Delivered');
    await heard(b, order, 'delivered', (row) => row['delivery_state'] === 'delivered');
  });

  it('says no more than ten, counts nobody who is called back, and is counted anew at the next door', async () => {
    const run = await newRound();
    const names = Array.from({ length: 13 }, (_, at) => `q${String(at + 1)}`);
    const stops: Row[] = [];
    for (const [at, name] of names.entries()) {
      stops.push(await customer(name, { email: null }));
      await put(b, stops[at]!, run, at + 1);
    }
    await letOut(run);
    await leave(run);
    const says = async (at: number): Promise<unknown> => (await b.world.row(T('stops'), stops[at - 1]!['id']))['news'];
    expect(await Promise.all([1, 2, 11, 12, 13].map(says))).toEqual(['0-b', '1-b', '10-b', '11-b', '11-b']);
    await b.as(b.ali).make('handovers', handedOver(stops[0]!, now));
    expect(await Promise.all([2, 11, 12, 13].map(says))).toEqual(['0-b', '9-b', '10-b', '11-b']);
    // Called back out there: its own page says so, and the next door counts without it.
    await office().set('stops', stops[2]!['id'], { recalled: true, changed_at: iso(now) });
    expect(await says(3)).toBe('0-s');
    await b.as(b.ali).make('tries', { stop_id: stops[1]!['id'], reason_id: reasons['nobody_there']!['id'], said_at: iso(now) });
    expect(await Promise.all([2, 4, 12, 13].map(says))).toEqual(['nobody_there!', '0-b', '8-b', '9-b']);
    // One added out there has no number until then, and says no wrong one.
    const late = await customer('q14', { email: null });
    await put(b, late, { ...run, state: 'out' }, 14, now);
    expect((await b.world.row(T('stops'), late['id']))['news']).toBe('2-s');
    await b.as(b.ali).make('handovers', handedOver(stops[3]!, now));
    expect((await b.world.row(T('stops'), late['id']))['news']).toBe('9-b');
    // A shop that does not show it.
    await office().set('settings', 1, { show_ahead: false });
    await b.as(b.ali).make('handovers', handedOver(stops[4]!, now));
    expect((await b.world.row(T('stops'), late['id']))['news']).toBe('2-s');
    await office().set('settings', 1, { show_ahead: true });
  });

  it('missed, a new day, brought again: four subjects, and what happens next', async () => {
    const run = await newRound();
    const stop = await customer('missed');
    const own = await customer('ownword');
    await put(b, stop, run, 1);
    await put(b, own, run, 2);
    await letOut(run);
    await pass(3);
    await leave(run);
    const [odd] = [await office().make('fail_reasons', { name: 'Kunde war unmöglich' })];
    await b.as(b.ali).make('tries', { stop_id: stop['id'], reason_id: reasons['nobody_there']!['id'], said_at: iso(now), note: 'Rang three times' });
    await b.as(b.ali).make('tries', { stop_id: own['id'], reason_id: odd!['id'], said_at: iso(now) });
    await pass(3);
    const link = await linkOf('missed');
    const page = await read(link);
    expect(page).toMatchObject({ now: 'Not delivered', shown: { 'How it stands': 'Nobody opened the door' } });
    expect(page.steps.join()).not.toContain(': Delivered');
    // A reason the shop named for its own people is not what the customer reads.
    const said = [(await read(await linkOf('ownword'))).all, ...(await box('ownword')).map((mail) => mail.html)].join();
    expect(said).toContain('It could not be handed over');
    expect(said).not.toContain('unmöglich');

    const again = dayOf(NOW + 4 * DAY);
    await offRound(stop, { again_on: again, window_from: iso(DAY_ONE + 4 * DAY), window_to: iso(DAY_ONE + 4 * DAY + 2 * HOUR) });
    expect(await read(link)).toMatchObject({ now: 'Being prepared', shown: { 'New day': again } });
    await pass(61);
    const second = await newRound({ day: again, starts_at: iso(NOW + 4 * DAY + hour * HOUR), ends_at: iso(NOW + 4 * DAY + (hour + 1) * HOUR) });
    await put(b, stop, second, 1);
    await letOut(second);
    await pass(3);
    expect(await subjects('missed')).toEqual([
      'Your delivery missed comes on Thursday, March 4, 2027',
      'We could not deliver missed',
      'We bring missed again on Monday, March 8, 2027',
      'Your delivery missed comes on Monday, March 8, 2027',
    ]);
    // On a round again, the day of the round says it, and only that.
    const planned = await read(link);
    expect([planned.now, planned.shown['Day'], planned.shown['New day']]).toEqual(['Has a day', again, undefined]);
    expect((await box('missed'))[1]!.text).toContain('Nobody opened the door.');

    // Let out within the hour: the mail with the window has said the day, and the other one is dropped.
    await offRound(own, { again_on: again, window_from: iso(DAY_ONE + 4 * DAY), window_to: iso(DAY_ONE + 4 * DAY + 2 * HOUR) });
    await pass(10);
    await inYard(second);
    await put(b, own, { ...second, state: 'planning' }, 2);
    await letOut(second);
    await pass(61);
    expect((await subjects('ownword')).slice(2)).toEqual(['Your delivery ownword comes on Monday, March 8, 2027']);
    // Two rounds of one stop let out in all that time, and its first customer heard nothing more.
    expect(await box('missed')).toHaveLength(4);
  });

  it('missed and off its round with no new day: no old window, and that there will be one', async () => {
    const run = await newRound();
    const [stop, twice] = [await customer('noday'), await customer('sameday')];
    await put(b, stop, run, 1);
    await put(b, twice, run, 2);
    await letOut(run);
    await pass(3);
    await leave(run);
    for (const one of [stop, twice]) await b.as(b.ali).make('tries', { stop_id: one['id'], reason_id: reasons['nobody_there']!['id'], said_at: iso(now) });
    const [link, other] = [await linkOf('noday'), await linkOf('sameday')];
    await offRound(stop);
    const page = await read(link);
    expect([page.now, page.shown['How it stands'], page.shown['Planned for'], page.shown['Day'], page.shown['New day']]).toEqual(['Being prepared', 'We will tell you the new day', undefined, undefined, undefined]);
    // The mail with the link says no old window either; the office still sees what the customer asked for.
    await office().set('stops', stop['id'], { asked_at: iso(now) });
    await pass(3);
    expect((await box('noday')).at(-1)!.subject).toBe('Where your delivery noday is');
    expect((await box('noday')).at(-1)!.text).not.toMatch(/Planned between|It comes on/);
    const at = iso(DAY_ONE + 2 * HOUR);
    expect(iso(stopIn((await office().row('stops', stop['id'])) as never).from!)).toBe(at);
    // Another window is news again, and so is a round.
    await office().set('stops', stop['id'], { window_from: iso(DAY_ONE + DAY), window_to: iso(DAY_ONE + DAY + HOUR) });
    expect((await read(link)).shown).toMatchObject({ 'Planned for': iso(DAY_ONE + DAY) });
    expect((await read(link)).shown['How it stands']).toBeUndefined();
    await offRound(twice);
    const next = await newRound();
    await put(b, twice, next, 1);
    expect((await read(other)).shown).toMatchObject({ Day: '2027-03-04', 'Planned for': at });
  });

  it('the shop’s number is asked once: page and mail say the same, and another number reaches the pages still open', async () => {
    const run = await newRound();
    const [open_, over] = [await customer('open'), await customer('over')];
    await put(b, open_, run, 1);
    await put(b, over, run, 2);
    await letOut(run);
    await pass(3);
    await leave(run);
    await b.as(b.ali).make('handovers', handedOver(over, now));
    await pass(3);
    const number = async (name: string): Promise<unknown> => (await read(await linkOf(name))).shown['Questions? Call'];
    expect([await number('open'), await number('over')]).toEqual(['+49 8631 000000', '+49 8631 000000']);
    await office().set('settings', 1, { phone: '+49 8631 999' });
    expect(await number('open')).toBe('+49 8631 999');
    expect([(await b.world.row(T('stops'), open_['id']))['settings_id'], (await b.world.row(T('stops'), over['id']))['settings_id']]).toEqual([1, null]);
    await office().set('stops', open_['id'], { asked_at: iso(now) });
    await pass(3);
    expect((await box('open')).at(-1)!.text).toContain('Questions? Call +49 8631 999.');
    await office().set('settings', 1, { phone: null });
    expect(await number('open')).toBeUndefined();
    await office().set('settings', 1, { phone: '+49 8631 000000' });
  });

  it('pressed by mistake reads "on its way", and nothing of a mistake', async () => {
    const run = await newRound();
    const stop = await customer('pressed');
    await put(b, stop, run, 1);
    await letOut(run);
    await pass(3);
    await leave(run);
    await b.as(b.ali).make('handovers', handedOver(stop, now));
    await pass(3);
    await b.as(b.ali).make('late_acts', { stop_ref: stop['id'], kind: 'try', why: 'mistake', words: 'Not handed over after all', said_at: iso(now) });
    await pass(3);
    const page = await read(await linkOf('pressed'));
    expect([page.now, page.shown['How it stands']]).toEqual(['On its way to you', undefined]);
    expect(page.all).not.toMatch(/mistake|check|doubt/i);
    expect((await subjects('pressed')).slice(1)).toEqual(['Your delivery pressed has arrived', 'Your delivery pressed has not arrived yet']);
  });

  it('a round planned back and forth writes to nobody twice', async () => {
    const run = await newRound();
    const [steady, moved, off] = [await customer('steady'), await customer('moved'), await customer('off')];
    for (const [at, stop] of [steady, moved, off].entries()) await put(b, stop, run, at + 1);
    // Let out by mistake and taken back within two minutes: nobody hears of it.
    await letOut(run);
    await inYard(run);
    await pass(3);
    expect([await box('steady'), await box('moved')]).toEqual([[], []]);
    await letOut(run);
    await pass(3);
    // Out of the round and in again, over the yard, twice.
    for (let turn = 0; turn < 2; turn += 1) {
      await inYard(run);
      await offRound(off);
      await put(b, off, { ...run, state: 'planning' }, 3);
      await letOut(run);
      await pass(3);
    }
    for (const name of ['steady', 'moved', 'off']) expect(await subjects(name), name).toHaveLength(1);
    // Another window is news, the first one again is news once more, and there and back within a moment is none.
    const ports = { update: (_table: string, id: string, values: Row) => office().set('stops', id, values) } as never;
    const window = async (from: number, to: number): Promise<unknown> => acts.changeWindow(ports, { id: String(moved['id']), releasedAt: 1 } as never, from, to, now);
    const [from, to] = [DAY_ONE + 2 * HOUR, DAY_ONE + 4 * HOUR];
    await window(from + HOUR, to + HOUR);
    await pass(3);
    expect(await box('moved')).toHaveLength(2);
    expect((await box('moved'))[1]!.text).toMatch(/between 12:00\sPM and 2:00\sPM/);
    await window(from, to);
    await window(from + HOUR, to + HOUR);
    await pass(3);
    expect(await box('moved')).toHaveLength(2);
    await window(from, to);
    await pass(3);
    expect(await box('moved')).toHaveLength(3);
    // Asked for by the office: it goes, however often it went.
    await acts.tellAgain(ports, { id: String(steady['id']) } as never, now);
    await pass(2);
    expect(await subjects('steady')).toEqual(['Your delivery steady comes on Thursday, March 4, 2027', 'Where your delivery steady is']);
    expect((await read(await linkOf('steady'))).now).toBe('Has a day');
  });

  it('one mail for a stop put on a van that is out, none to somebody who was removed', async () => {
    const run = await newRound();
    const [first, late, gone] = [await customer('first'), await customer('lateheard'), await customer('gone')];
    for (const [at, stop] of [first, late, gone].entries()) await put(b, stop, run, at + 1);
    await letOut(run);
    // Out of its details before the mail went: it goes nowhere, and neither does any after it.
    for (const message of (await office().rows('messages')).filter((row) => String(row['stop_id']) === String(gone['id']))) ok(await b.world.remove(T('messages'), message['id']), 200, 204);
    await office().make('removals', { stop_id: gone['id'] });
    // Told at half past, heard two hours later.
    await pass(3);
    await clock(now + 2 * HOUR);
    await leave(run, now - 2 * HOUR);
    await onWay(late, now - 1.5 * HOUR);
    const added = await customer('added', { window_from: iso(now + HOUR), window_to: iso(now + 3 * HOUR) });
    for (const save of putOn({ id: run['id'] as number, state: 'out' }, 5, iso(now))) await office().set('stops', added['id'], { ...save });
    await b.as(b.ali).make('handovers', handedOver(gone, now));
    await pass(3);
    await pass(3);
    expect(await subjects('lateheard')).toHaveLength(1);
    expect(await box('gone')).toEqual([]);
    expect(await subjects('added')).toEqual(['Your delivery added comes on Thursday, March 4, 2027']);
    expect((await b.world.rows(T('messages'))).filter((row) => String(row['stop_id']) === String(gone['id']) && row['to_email'] !== null)).toEqual([]);
  });

  it('writes to each in their own language, and shows them the page in it', async () => {
    const run = await newRound();
    const window = { window_from: iso(now + HOUR), window_to: iso(now + 3 * HOUR) };
    const stops = new Map<MailLanguage, Row>();
    for (const [at, tag] of MAIL_LANGUAGES.entries()) {
      const stop = await customer(`in-${tag.toLowerCase()}`, { language: tag, reference: `R ${String(at + 1)}`, ...window });
      stops.set(tag, stop);
      await put(b, stop, run, at + 1);
    }
    await letOut(run);
    await pass(3);
    await pass(35);
    await leave(run);
    await pass(5);
    for (const [at, [tag, stop]] of [...stops].entries()) {
      // One of them hears why not; the others where it was left.
      if (at === 0) await b.as(b.ali).make('tries', { stop_id: stop['id'], reason_id: reasons['nobody_there']!['id'], said_at: iso(now) });
      else await b.as(b.ali).make('handovers', handedOver(stop, now, { kind: 'left', by_customer: false, left_at: 'garage' }));
      expect(tag).not.toBe('en-US');
    }
    await pass(3);
    const label = (tag: string, english: string): string => (JSON.parse(readFileSync(new URL(`../../translations/manifest/${tag}.json`, import.meta.url), 'utf8')) as Record<string, string>)[english]!;
    const plain = (text: string): string => text.replace(/[\u2066-\u2069]/g, '').replace(/[\u00a0\u202f]/g, ' ');
    for (const [at, [tag, stop]] of [...stops].entries()) {
      const name = `in-${tag.toLowerCase()}`;
      const ref = `R ${String(at + 1)}`;
      const day = new Intl.DateTimeFormat(tag, { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(`${dayOf(now)}T12:00:00Z`));
      const words = (english: string): string => plain(MAIL_WORDS[english]![tag].replaceAll('{{stop.reference}}', ref).replaceAll('{{stop.run_day}}', day));
      const last = at === 0 ? 'We could not deliver {{stop.reference}}' : 'Your delivery {{stop.reference}} has arrived';
      expect((await subjects(name)).map(plain), tag).toEqual([words('Your delivery {{stop.reference}} comes on {{stop.run_day}}'), words('Your delivery {{stop.reference}} is on the van'), words(last)]);
      const how = label(tag, at === 0 ? 'Nobody opened the door' : 'Left at the garage door');
      const mail = (await box(name)).at(-1)!;
      expect(plain(mail.text), tag).toContain(plain(how));
      expect(mail.text + mail.subject, tag).not.toMatch(/\{\{|delivery|Questions/i);
      const page = ok(await visit(linkIn(mail.html)));
      expect([page.status.title, page.status.steps.find((step) => step.state === 'now' || step.state === 'stopped')?.label], tag).toEqual([label(tag, 'Your delivery'), label(tag, at === 0 ? 'Not delivered' : 'Delivered')]);
      expect(page.status.show[0], tag).toMatchObject({ label: label(tag, 'How it stands'), value: { value: how } });
      expect(stop['language']).toBe(tag);
    }
  });

  it('each switch keeps its own mails back, and no other', async () => {
    const off: Record<string, RegExp> = { tell_planned: /comes on|We bring/, tell_left: /on the van/, tell_next: /on its way/, tell_done: /has arrived/, tell_missed: /could not deliver/ };
    const ways = Object.keys(off);
    for (const way of ways) {
      const run = await newRound();
      const window = { window_from: iso(now + HOUR), window_to: iso(now + 3 * HOUR) };
      const [good, bad] = [await customer(`${way}-a`, window), await customer(`${way}-b`, window)];
      for (const [at, stop] of [good, bad].entries()) await put(b, stop, run, at + 1);
      await office().set('settings', 1, { [way]: false });
      await letOut(run);
      await pass(3);
      await pass(35);
      await leave(run);
      await pass(5);
      await onWay(good);
      await pass(2);
      await b.as(b.ali).make('handovers', handedOver(good, now));
      await b.as(b.ali).make('tries', { stop_id: bad['id'], reason_id: reasons['no_access']!['id'], said_at: iso(now) });
      await pass(3);
      await office().set('settings', 1, { [way]: true });
      const got = [...(await subjects(`${way}-a`)), ...(await subjects(`${way}-b`))];
      for (const [one, words] of Object.entries(off)) expect(got.some((subject) => words.test(subject)), `${way} off: ${one}`).toBe(one !== way);
    }
  });

  it('tells a driver of their round, once, and again when it is another', async () => {
    const [ali, mia] = await Promise.all([b.aliId, b.miaId].map(async (id) => ok(await b.world.root.send<{ users: { id: string; email: string }[] }>('GET', '/api/v1/users')).users.find((one) => one.id === id)!.email));
    const had = { ali: (await box(ali!)).length, mia: (await box(mia!)).length };
    const news = async (who: 'ali' | 'mia'): Promise<string[]> => (await subjects(who === 'ali' ? ali! : mia!)).slice(had[who]);
    const run = await newRound({ note: 'Key at the desk' });
    await put(b, await customer('fordriver', { email: null }), run, 1);
    await letOut(run);
    await inYard(run);
    await letOut(run);
    await pass(3);
    expect(await news('ali')).toEqual(['Your round on Thursday, March 4, 2027']);
    const [mail] = (await box(ali!)).slice(-1);
    expect(mail!.text).toMatch(/It starts at \d+:\d\d\s[AP]M\./);
    expect(mail!.text).toMatch(/Van: Van \d+/);
    expect(mail!.html).not.toContain('Berger');
    await inYard(run);
    await letOut(run);
    await pass(3);
    expect(await news('ali')).toHaveLength(1);
    await office().set('runs', run['id'], { vehicle_id: (await van(b))['id'] });
    await pass(3);
    expect(await news('ali')).toEqual(['Your round on Thursday, March 4, 2027', 'Your round on Thursday, March 4, 2027 has changed']);
    // Changed in the yard, let out later.
    await inYard(run);
    await office().set('runs', run['id'], { starts_at: iso(Date.parse(String(run['starts_at'])) + 10 * MINUTE) });
    await letOut(run);
    await pass(3);
    expect(await news('ali')).toHaveLength(3);
    // Somebody else's now: new to her, and with another van in the same breath still one mail.
    await office().set('runs', run['id'], { driver_id: b.miaId, vehicle_id: (await van(b))['id'] });
    await pass(3);
    expect([await news('ali'), await news('mia')].map((one) => one.length)).toEqual([3, 1]);
    expect(await news('mia')).toEqual(['Your round on Thursday, March 4, 2027']);
  });

  it('tells the shop what needs a planner', async () => {
    const had = (await box('office')).length;
    const news = async (): Promise<string[]> => (await subjects('office')).slice(had);
    const [bus, other] = [await van(b), await van(b)];
    await b.as(b.ali).make('vehicle_faults', { vehicle_id: bus['id'], text: 'Brakes grind', stops_use: true });
    await b.as(b.ali).make('vehicle_faults', { vehicle_id: other['id'], text: 'Wiper is worn', stops_use: false });
    const quick = await b.as(b.ali).make('vehicle_faults', { vehicle_id: other['id'], text: 'Tyre is flat', stops_use: true });
    await office().set('vehicle_faults', quick['id'], { state: 'fixed' });
    await b.as(b.ali).make('late_acts', { stop_ref: 1, kind: 'handover', why: 'already', words: 'Frau Berger', to_name: 'Berger', said_at: iso(now) });
    await b.as(b.ali).make('late_acts', { run_ref: 1, kind: 'start', why: 'over', said_at: iso(now) });
    await pass(3);
    expect((await news()).sort()).toEqual([`A driver’s message did not count`, `A van must not drive: ${String(bus['name'])}`]);
    const mails = (await box('office')).slice(had);
    expect(mails.map((mail) => mail.html).join()).not.toContain('Berger');
    expect(mails.find((mail) => mail.subject.startsWith('A van'))!.text).toContain('Brakes grind');
    expect(mails.find((mail) => mail.subject.startsWith('A driver'))!.text).toContain('Somebody else had said what became of this stop.');

    // Still out the next morning: one mail for each round that is.
    const open_ = (await b.world.rows(T('runs'))).filter((row) => row['state'] === 'out').length;
    expect(open_).toBeGreaterThan(0);
    await clock(Date.UTC(2027, 2, 5, 5, 0, 30));
    const unfinished = async (): Promise<string[]> => (await news()).filter((subject) => /is not finished/.test(subject));
    await until(async () => ((await unfinished()).length >= open_ ? true : undefined), 'the morning', 120_000);
    await pass(2);
    for (const mail of (await box('office')).slice(had).filter((one) => /is not finished/.test(one.subject))) expect(mail.text).toMatch(/Round \d+/);
    const still = (await b.world.rows(T('messages'))).filter((row) => row['kind'] === 'run_open' && row['status'] === 'sent');
    expect(new Set(still.map((row) => String(row['run_id']))).size).toBe(still.length);
    expect([still.length, (await unfinished()).length]).toEqual([open_, open_]);
  });

  it('says nothing of a hand-over that is heard of half a day later', async () => {
    const run = await newRound({ starts_at: iso(now + HOUR), ends_at: iso(now + 2 * HOUR) });
    const slow = await customer('slow', { window_from: iso(now + HOUR), window_to: iso(now + 3 * HOUR) });
    await put(b, slow, run, 1);
    await letOut(run);
    await pass(3);
    await leave(run);
    const then = now;
    await clock(now + 13 * HOUR);
    await b.as(b.ali).make('handovers', handedOver(slow, then));
    await pass(3);
    expect(await subjects('slow')).toHaveLength(1);
    expect((await b.world.row(T('stops'), slow['id']))['state']).toBe('delivered');
  });

  it('a link that is wrong, changed or over: one answer, and one page', async () => {
    const link = await linkOf('berger');
    const [address, token] = link.split('#') as [string, string];
    const answers = async (): Promise<unknown[]> => Promise.all([`${address}#${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`, `${address}#`, `${address}#nonsense`].map(async (one) => { const reply = await visit(one); return [reply.status, reply.body]; }));
    const dead = [404, { error: 'unavailable' }];
    expect(await answers()).toEqual([dead, dead, dead]);
    expect((await visit(link)).status).toBe(200);
    await clock(NOW + (LINK_DAYS - 1) * DAY);
    expect((await visit(link)).status).toBe(200);
    await clock(NOW + (LINK_DAYS + 1) * DAY);
    const over = await visit(link);
    expect([over.status, over.body]).toEqual(dead);
  });
});
