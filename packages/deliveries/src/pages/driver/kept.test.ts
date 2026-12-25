/**
 * WHAT IS KEPT ON THE PHONE AND SENT LATER, case by case: what the driver
 * does, what the line does, and what Adminium has in the end. The lists are
 * the ones the page runs; only Adminium is a small one.
 */
import { afterEach, describe, expect, it } from 'vitest';

import * as acts from './acts.ts';
import { memoryStore, type NewLine, type QueueLine, type QueueStore } from './kept/offline.ts';
import { type Lists, openLists, written } from './lists.ts';
import { BY_MISTAKE, comesBack, isOpen, metaOf, NOT_AFTER_ALL, NOT_TAKEN, type Round, type Rows, roundsOf, type Stop, stopsOf, sums } from './round.ts';
import { sessionFor, WHY } from './session.ts';
import { type Line, SmallAdminium } from './testing/small-adminium.ts';

const START = Date.UTC(2027, 2, 11, 8, 0, 0);
const photo = (): Blob => new Blob(['x'.repeat(2000)], { type: 'image/jpeg' });

class Phone {
  readonly adminium: SmallAdminium;
  stores = { acts: memoryStore(), pictures: memoryStore() };
  lists: Lists;
  at = START;
  constructor(stops = 4) {
    this.adminium = new SmallAdminium(stops);
    this.lists = this.start();
  }
  private start(): Lists {
    const host = this.adminium.session();
    return openLists(sessionFor(host, () => async (table, values) => {
      const saved = await host.create(table, values, `plain-${String(Math.random())}`);
      if (saved.state === 'saved') return saved.row;
      throw saved.state === 'unknown' ? new TypeError('no line') : Object.assign(new Error(), saved.error);
    }, (caught) => ({ code: String((caught as { code?: unknown }).code), message: '' })), this.stores);
  }
  line(line: Line): void {
    this.adminium.line = line;
  }
  /** The battery is empty, or the page was closed: only what the stores hold is there after it. */
  async dies(): Promise<void> {
    this.lists.stop();
    this.lists = this.start();
    await this.lists.acts.ready;
    await this.lists.pictures.ready;
  }
  rows(): Rows {
    const of = (table: string) => this.adminium.rows(table).filter((row) => !this.adminium.given.has(Number(row['run_id'] ?? row['id']))) as Rows['runs'];
    return { runs: of('runs'), stops: of('stops'), items: this.adminium.rows('stop_items') as Rows['items'], handovers: of('handovers'), tries: of('tries'), lateActs: this.adminium.rows('late_acts') as Rows['lateActs'] };
  }
  /** What the screens show, with the rows as they were before the line went. */
  known: Rows | null = null;
  round = (): Round => roundsOf(this.known ?? this.rows(), this.lists.acts.lines())[0]!;
  stops = (): Stop[] => stopsOf('1', this.known ?? this.rows(), this.lists.acts.lines());
  stop = (n: number): Stop => this.stops()[n - 1]!;
  say(line: NewLine): Promise<QueueLine> {
    this.at += 60_000;
    return written(this.lists.acts, line);
  }
  begin = () => this.say(acts.startRound(this.round(), this.at, 'Started'));
  end = () => this.say(acts.finishRound(this.round(), this.at, 'Finished'));
  drive = (n: number) => this.say(acts.driveThere(this.stop(n), this.at, 'On its way'));
  hand = (n: number, how: acts.Handed = { kind: 'door', byCustomer: true }) => this.say(acts.handedOver(this.stop(n), how, this.at, 'They took it'));
  fail = (n: number) => this.say(acts.notDelivered(this.stop(n), { reasonId: '7' }, this.at, 'Nobody there'));
  async picture(n: number, line: QueueLine): Promise<void> {
    const blob = photo();
    const held = await this.lists.pictures.hold(blob, { table: 'proofs', column: 'file', name: 'proofs.jpg' });
    const table = line.kind === 'try' ? 'tries' : 'handovers';
    await written(this.lists.pictures, acts.pictureOf(this.stop(n), { line: line.id, table, stop: String(this.stop(n).id), saidAt: String(line.op.values?.['said_at']) }, 'photo', held, blob.size, this.at));
  }
  async settle(): Promise<void> {
    for (let turn = 0; turn < 20; turn += 1) {
      await this.lists.acts.send();
      await this.lists.pictures.send();
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  waiting = (): string[] => [...this.lists.acts.lines(), ...this.lists.pictures.lines()].filter((line) => line.state === 'waiting' || line.state === 'sending').map((line) => line.kind);
  refused = (): QueueLine[] => this.lists.acts.lines().filter((line) => line.state === 'refused');
}

let phone: Phone;
afterEach(() => phone.lists.stop());

interface Case {
  name: string;
  does: (p: Phone) => Promise<unknown>;
  /** What is kept while there is no line. */
  waits?: string[];
  /** What Adminium heard, in its order. */
  heard: string[];
  then?: (p: Phone) => void;
}
const out = async (p: Phone): Promise<void> => {
  await p.begin();
  await p.settle();
  p.adminium.heard = [];
};
const cut = (p: Phone): void => {
  p.known = structuredClone(p.rows());
  p.line('off');
};

const CASES: Case[] = [
  {
    name: 'everything with a line goes at once',
    does: async (p) => (await out(p), await p.drive(1), await p.hand(1)),
    heard: ['stops:11:on_way', 'handovers:11'],
    then: (p) => expect(p.stop(1)).toMatchObject({ now: 'delivered', acts: [{ kind: 'door', byCustomer: true, heard: true }] }),
  },
  {
    name: 'without a line four acts wait, and go in the order they were done',
    does: async (p) => (await out(p), cut(p), await p.drive(1), await p.hand(1), await p.fail(2), await p.hand(3, { kind: 'neighbour', who: 'Kolbe' })),
    waits: ['drive', 'handover', 'try', 'handover'],
    heard: ['stops:11:on_way', 'handovers:11', 'tries:12', 'handovers:13'],
  },
  {
    name: 'the round itself is started and ended without a line',
    does: async (p) => (cut(p), await p.begin(), await p.hand(1), await p.hand(2), await p.hand(3), await p.fail(4), await p.end()),
    waits: ['start', 'handover', 'handover', 'handover', 'try', 'finish'],
    heard: ['runs:1:out', 'handovers:11', 'handovers:12', 'handovers:13', 'tries:14', 'runs:1:done'],
    then: (p) => expect(p.round().state).toBe('done'),
  },
  {
    name: 'the battery dies in the stairwell: all of it is still there',
    does: async (p) => (await out(p), cut(p), await p.hand(1), await p.fail(2), await p.dies()),
    waits: ['handover', 'try'],
    heard: ['handovers:11', 'tries:12'],
  },
  {
    name: 'the answer is lost, and the page closed: it is one hand-over',
    does: async (p) => (await out(p), p.line('lose'), await p.hand(1), await p.settle(), await p.dies()),
    waits: ['handover'],
    heard: ['handovers:11'],
    then: (p) => expect(p.adminium.rows('handovers')).toHaveLength(1),
  },
  {
    name: 'the answer to the start and to the drive is lost: neither is done twice',
    does: async (p) => (p.line('lose'), await p.begin(), await p.settle(), p.line('on'), await p.settle(), p.line('lose'), await p.drive(1), await p.settle(), await p.dies()),
    waits: ['drive'],
    heard: ['runs:1:out', 'stops:11:on_way'],
    then: (p) => expect(p.refused()).toEqual([]),
  },
  {
    name: 'a photo goes after what it is a photo of, and after the next doors',
    does: async (p) => {
      await out(p);
      cut(p);
      await p.picture(1, await p.hand(1, { kind: 'left', where: 'Garage' }));
      await p.hand(2);
    },
    waits: ['handover', 'handover', 'picture'],
    heard: ['handovers:11', 'handovers:12', 'POST /files', 'proofs:101'],
    then: (p) => expect(p.adminium.rows('proofs')[0]).toMatchObject({ handover_id: p.adminium.rows('handovers')[0]!['id'], kind: 'photo' }),
  },
  {
    name: 'a photo of a stop that could not be delivered belongs to the try',
    does: async (p) => (await out(p), await p.picture(1, await p.fail(1))),
    heard: ['tries:11', 'POST /files', 'proofs:101'],
    then: (p) => expect(p.adminium.rows('proofs')[0]).toMatchObject({ try_id: p.adminium.rows('tries')[0]!['id'] }),
  },
  {
    name: 'half of it taken: the amount goes before the hand-over it belongs to',
    does: async (p) => (await out(p), cut(p), await p.say(acts.goodsLack(p.stop(1), { goods: p.stop(1).goods[0]!, amount: 1, why: 'notTaken' }, '1 of 2 not taken')), await p.hand(1)),
    waits: ['goods', 'handover'],
    heard: ['stop_items:111', 'handovers:11'],
    then: (p) => {
      expect(p.adminium.rows('stop_items')[0]).toMatchObject({ short: 1, damaged: 0, item_note: NOT_TAKEN });
      expect(comesBack(p.stops())).toMatchObject([{ because: 'notTaken', goods: [{ name: 'Box', quantity: 1 }] }]);
    },
  },
  {
    name: 'a wrong press corrected before it was sent: both rows, the second names the first',
    does: async (p) => (await out(p), cut(p), await p.hand(1), await p.hand(1, { kind: 'neighbour', who: 'Kolbe' })),
    waits: ['handover', 'handover'],
    heard: ['handovers:11', 'handovers:11'],
    then: (p) => {
      const [first, second] = p.adminium.rows('handovers');
      expect(second).toMatchObject({ replaces_id: first!['id'], kind: 'neighbour' });
      expect(p.stop(1).last).toMatchObject({ kind: 'neighbour', who: 'Kolbe' });
      expect(p.stop(1).acts).toHaveLength(2);
    },
  },
  {
    name: 'a wrong reason corrected after it was sent',
    does: async (p) => (await out(p), await p.fail(1), await p.settle(), await p.say(acts.notDelivered(p.stop(1), { reasonId: '3' }, p.at, 'Refused'))),
    heard: ['tries:11', 'tries:11'],
    then: (p) => {
      expect(p.adminium.rows('tries')[1]).toMatchObject({ replaces_id: p.adminium.rows('tries')[0]!['id'], reason_id: 3 });
      expect(p.stop(1).last).toMatchObject({ type: 'try', reasonId: '3' });
    },
  },
  {
    name: 'nobody there, and there after all on the way back',
    does: async (p) => (await out(p), await p.fail(1), await p.settle(), await p.hand(1)),
    heard: ['tries:11', 'handovers:11'],
    then: (p) => expect(sums(p.stops())).toMatchObject({ delivered: 1, failed: 0, open: 3 }),
  },
  {
    name: 'pressed by mistake: the hand-over stays, the office is told, the stop is open again, and the next one corrects the first',
    does: async (p) => (await out(p), await p.hand(1), await p.settle(), await p.say(acts.pressedByMistake(p.stop(1), p.at, 'It was not handed over')), expect(isOpen(p.stop(1))).toBe(true), await p.settle(), expect(isOpen(p.stop(1))).toBe(true), await p.hand(1, { kind: 'counter' })),
    heard: ['handovers:11', 'late_acts:11', 'handovers:11'],
    then: (p) => {
      expect(p.adminium.rows('late_acts')[0]).toMatchObject({ why: BY_MISTAKE, kind: 'try' });
      expect(p.adminium.rows('handovers')[1]).toMatchObject({ replaces_id: p.adminium.rows('handovers')[0]!['id'] });
      expect(p.stop(1)).toMatchObject({ now: 'delivered', last: { kind: 'counter' } });
    },
  },
  {
    name: 'pressed by mistake, and then nobody is there: said beside it, and the stop counts as not delivered',
    does: async (p) => (await out(p), await p.hand(1), await p.say(acts.pressedByMistake(p.stop(1), p.at, 'It was not handed over')), await p.fail(1)),
    heard: ['handovers:11', 'late_acts:11', 'late_acts:11'],
    then: (p) => {
      expect(p.adminium.rows('late_acts')[1]).toMatchObject({ why: NOT_AFTER_ALL, words: 'Nobody there' });
      expect(p.stop(1).now).toBe('failed');
      expect(p.refused()).toEqual([]);
    },
  },
  {
    name: 'a van that must not drive is reported once, though the answer is lost',
    does: async (p) => (p.line('lose'), await p.say(acts.faultOf('1', { vanId: '5', text: 'Brakes', mustStop: true, photo: null }, 'Brakes')), await p.settle(), await p.dies()),
    waits: ['fault'],
    heard: ['vehicle_faults:Brakes'],
    then: (p) => expect(p.adminium.rows('vehicle_faults')).toHaveLength(1),
  },
];

describe('what is kept on the phone and sent later', () => {
  it.each(CASES)('$name', async ({ does, waits, heard, then }) => {
    phone = new Phone();
    await does(phone);
    if (waits !== undefined) {
      expect(phone.waiting()).toEqual(waits);
    }
    phone.line('on');
    phone.known = null;
    await phone.settle();
    expect(phone.waiting()).toEqual([]);
    expect(phone.adminium.heard.filter((one) => !one.startsWith('DELETE'))).toEqual(heard);
    then?.(phone);
  });
});

describe('what is not taken', () => {
  const lateOf = (p: Phone) => p.adminium.rows('late_acts');

  it('somebody else was first: the office gets what was said here, and the driver reads who', async () => {
    phone = new Phone();
    await out(phone);
    cut(phone);
    const line = await phone.hand(1);
    await phone.picture(1, line);
    await phone.hand(2);
    phone.adminium.put('handovers', { stop_id: 11, run_id: 1, by_name: 'Selin', said_at: new Date(START).toISOString() });
    phone.line('on');
    phone.known = null;
    await phone.settle();
    expect(phone.refused().map((one) => metaOf(one))).toMatchObject([{ why: 'already', by: 'Selin', n: 1, who: 'Customer 1' }]);
    expect(lateOf(phone)).toMatchObject([{ stop_ref: 11, run_ref: 1, kind: 'handover', words: 'They took it', why: WHY.already, said_at: line.op.values?.['said_at'] }]);
    // The next one goes on, the picture of what was not taken goes nowhere.
    expect(phone.adminium.heard).toEqual(['handovers:11', 'late_acts:11', 'handovers:12']);
    expect(phone.lists.pictures.lines()).toEqual([]);
  });

  it('the round was given to somebody else half way: everything said since then reaches the office', async () => {
    phone = new Phone();
    await out(phone);
    cut(phone);
    await phone.drive(1);
    await phone.hand(1);
    await phone.fail(2);
    phone.adminium.given.add(1);
    phone.line('on');
    await phone.settle();
    expect(phone.refused().map((one) => [one.kind, metaOf(one).why])).toEqual([['drive', undefined], ['handover', 'moved'], ['try', 'moved']]);
    expect(lateOf(phone).map((row) => [row['stop_ref'], row['kind'], row['words'], row['why']])).toEqual([[11, 'handover', 'They took it', WHY.moved], [12, 'try', 'Nobody there', WHY.moved]]);
  });

  it('the round was ended by the office already: nobody is told what is so anyway', async () => {
    phone = new Phone();
    await out(phone);
    cut(phone);
    await phone.end();
    phone.adminium.rows('runs')[0]!['state'] = 'done';
    phone.line('on');
    phone.known = null;
    await phone.settle();
    expect(lateOf(phone)).toEqual([]);
    expect(phone.round().state).toBe('done');
  });

  it('a message to the office waits like everything else, and the battery may die before it', async () => {
    phone = new Phone();
    await out(phone);
    cut(phone);
    await phone.hand(1);
    phone.adminium.put('handovers', { stop_id: 11, run_id: 1, by_name: 'Selin', said_at: new Date(START).toISOString() });
    phone.line('on');
    // The refusal is heard, and then the line is gone.
    const put = phone.stores.acts.put.bind(phone.stores.acts);
    phone.stores.acts.put = async (line) => {
      if (line.state === 'refused') phone.line('off');
      await put(line);
    };
    await phone.settle();
    expect(lateOf(phone)).toEqual([]);
    phone.stores.acts.put = put as QueueStore['put'];
    phone.line('on');
    await phone.dies();
    await phone.settle();
    expect(lateOf(phone)).toHaveLength(1);
  });
});

describe('a picture that takes long', () => {
  it('holds up no door: the next hand-over is there before the picture is', async () => {
    phone = new Phone();
    await out(phone);
    let go = (): void => undefined;
    phone.adminium.slow = new Promise((resolve) => (go = resolve));
    await phone.picture(1, await phone.hand(1, { kind: 'left', where: 'Garage' }));
    await phone.lists.acts.send();
    await new Promise((resolve) => setTimeout(resolve, 5));
    await phone.hand(2);
    await phone.hand(3);
    await phone.lists.acts.send();
    expect(phone.adminium.heard).toEqual(['handovers:11', 'handovers:12', 'handovers:13']);
    expect(phone.waiting()).toEqual(['picture']);
    go();
    await phone.settle();
    expect(phone.adminium.rows('proofs')).toHaveLength(1);
  });

  it('finds its hand-over on another day, when the line of that is no longer kept', async () => {
    phone = new Phone();
    await out(phone);
    const line = await phone.hand(1);
    await phone.settle();
    phone.adminium.slow = Promise.reject(Object.assign(new Error(), { name: 'NoAnswerError' }));
    phone.adminium.slow.catch(() => undefined);
    await phone.picture(1, line);
    await phone.stores.acts.remove(line.id);
    phone.adminium.slow = null;
    await phone.dies();
    await phone.settle();
    expect(phone.adminium.rows('proofs')[0]).toMatchObject({ handover_id: phone.adminium.rows('handovers')[0]!['id'] });
  });
});

describe('when the round is over', () => {
  it('leaves nothing on the phone once both lists are cleared', async () => {
    phone = new Phone(1);
    await out(phone);
    await phone.picture(1, await phone.hand(1, { kind: 'left', where: 'Garage' }));
    await phone.end();
    await phone.settle();
    expect(phone.waiting()).toEqual([]);
    await phone.lists.acts.clear();
    await phone.lists.pictures.clear();
    for (const store of Object.values(phone.stores)) expect([await store.lines(), await store.fileIds()]).toEqual([[], []]);
  });
});

describe('a database that keeps whole seconds', () => {
  it('shows what was said last, whichever table it is in', () => {
    phone = new Phone(1);
    const heard = '2027-03-11 08:00:01';
    const row = (id: number, said: string, more: Record<string, unknown>) => ({ id, received_at: heard, said_at: `2027-03-11 07:${said}`, ...more });
    const rows: Rows = {
      ...phone.rows(),
      handovers: [row(8, '10:00', { stop_id: 11, run_id: 1, kind: 'door' })] as never,
      lateActs: [row(1, '11:00', { stop_ref: 11, run_ref: 1, kind: 'try', why: BY_MISTAKE })] as never,
    };
    expect(stopsOf('1', rows, [])[0]!.now).toBe('open');
    const after: Rows = { ...rows, handovers: [...rows.handovers, row(9, '12:00', { stop_id: 11, run_id: 1, kind: 'neighbour', replaces_id: 8 }) as never] };
    expect(stopsOf('1', after, [])[0]).toMatchObject({ now: 'delivered', last: { kind: 'neighbour' } });
  });
});
