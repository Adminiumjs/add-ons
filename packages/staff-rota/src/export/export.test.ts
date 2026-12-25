/** The pay file, line by line: what is in it, what is left out, and what a second one says of the first. */
import { describe, expect, it } from 'vitest';

import { cell, csvOf, inOrder, isReplaced, payPlan, stretches, type Headings, type MadeFile, type Names, type PayInput, type PaySheet, type PayStay, type SentLine } from './index.ts';

const HOUR = 3_600_000;
const at = (day: string, hour: number): number => Date.parse(`${day}T00:00:00Z`) + hour * HOUR;
const stay = (id: string, sheetId: string, day: string, hours: number, more: Partial<PayStay> = {}): PayStay => ({ id, memberId: `m${sheetId[0]!}`, personId: `p${sheetId[0]!}`, sheetId, day, inAt: at(day, 8), outAt: at(day, 8 + hours), pause: 0, minutes: hours * 60, version: 1, ...more });
const sheet = (id: string, minutes: number, state: PaySheet['state'] = 'approved', more: Partial<PaySheet> = {}): PaySheet => ({ id, memberId: `m${id[0]!}`, personId: `p${id[0]!}`, placeId: '1', from: '2027-05-24', to: '2027-05-30', minutes, state, ...more });
const file = (id: string, more: Partial<MadeFile> = {}): MadeFile => ({ id, from: '2027-05-01', to: '2027-05-31', placeId: null, people: 1, minutes: 0, madeAt: 0, by: null, file: `ref${id}`, ...more });
const sent = (fileId: string, one: PayStay): SentLine => ({ fileId, memberId: one.memberId, stayId: one.id, version: one.version, day: one.day, inAt: one.inAt, outAt: one.outAt, pause: one.pause, minutes: one.minutes });
const input = (more: Partial<PayInput>): PayInput => ({ from: '2027-05-01', to: '2027-05-31', placeId: null, today: '2027-06-09', sheets: [], stays: [], sent: [], files: [], seesOpen: true, places: ['1'], ...more });
const [monday, tuesday] = ['2027-05-24', '2027-05-25'];

describe('what is in a pay file', () => {
  it('has the approved hours and names the days that are not', () => {
    const pay = payPlan(input({ sheets: [sheet('a1', 960), sheet('b1', 300, 'open')], stays: [stay('1', 'a1', monday, 8), stay('2', 'a1', tuesday, 8), stay('3', 'b1', monday, 5)] }));
    expect([pay.people, pay.minutes, pay.lines.map((one) => one.stayId), pay.open, pay.leftOut]).toEqual([1, 960, ['1', '2'], [{ from: '2027-05-24', to: '2027-05-30' }], 7]);
    expect(pay.changes).toEqual([]);
  });

  it('only the days asked for, out of a week that reaches over them', () => {
    const pay = payPlan(input({ from: tuesday, sheets: [sheet('a1', 960)], stays: [stay('1', 'a1', monday, 8), stay('2', 'a1', tuesday, 8)] }));
    expect([pay.minutes, pay.broken]).toEqual([480, false]);
  });

  it('a week that does not add up to its stays makes no file', () => {
    expect(payPlan(input({ sheets: [sheet('a1', 961)], stays: [stay('1', 'a1', monday, 8), stay('2', 'a1', tuesday, 8)] })).broken).toBe(true);
  });

  it('payroll, who is told of no open week, is told which days have nothing approved', () => {
    const pay = payPlan(input({ from: '2027-05-24', to: '2027-06-30', today: '2027-06-02', seesOpen: false, sheets: [sheet('a1', 480)], stays: [stay('1', 'a1', monday, 8)] }));
    expect([pay.open, pay.bare]).toEqual([[], [{ placeId: '1', days: [{ from: '2027-05-31', to: '2027-06-02' }] }]]);
  });
});

describe('a second file', () => {
  const [one, two] = [stay('1', 'a1', monday, 8), stay('2', 'a1', tuesday, 8)];
  const first = { files: [file('10')], sent: [sent('10', one), sent('10', two)] };

  it('says what is new, what changed and what is gone, and adds up to the hours that count', () => {
    const changed = { ...one, outAt: one.outAt + HOUR / 2, minutes: 510, version: 2 };
    const fresh = stay('3', 'a1', '2027-05-26', 4);
    const pay = payPlan(input({ ...first, sheets: [sheet('a1', 750)], stays: [changed, fresh] }));
    expect(pay.lines.map((line) => [line.stayId, line.minutes, line.change, line.before])).toEqual([['1', 510, 'changed', 480], ['2', 0, 'removed', 480], ['3', 240, 'new', null]]);
    expect([pay.minutes, pay.changes.length, pay.replaces?.id]).toEqual([750, 3, '10']);
  });

  it('a third one says nothing of what the second said already', () => {
    const pay = payPlan(input({ files: [file('10'), file('11')], sent: [...first.sent, { ...sent('11', two), minutes: 0 }, sent('11', one)], sheets: [sheet('a1', 480)], stays: [one] }));
    expect(pay.lines.map((line) => [line.stayId, line.change])).toEqual([['1', '']]);
  });

  it('a stay that moved to another month is taken out of the one and new in the other', () => {
    const moved = { ...two, day: '2027-06-01', sheetId: 'a2' };
    const sheets = [sheet('a1', 480), sheet('a2', 480, 'approved', { from: '2027-06-01', to: '2027-06-06' })];
    expect(payPlan(input({ ...first, sheets, stays: [one, moved] })).lines.map((line) => [line.stayId, line.change, line.minutes])).toEqual([['1', '', 480], ['2', 'removed', 0]]);
    const june = payPlan(input({ from: '2027-06-01', to: '2027-06-30', ...first, sheets, stays: [one, moved] }));
    expect([june.minutes, june.lines.length]).toEqual([480, 1]);
  });

  it('hours that changed after approval stay as they were sent until somebody approves them again', () => {
    const changed = { ...one, minutes: 510, version: 2 };
    const pay = payPlan(input({ ...first, sheets: [sheet('a1', 990, 'changed')], stays: [changed, two] }));
    expect([pay.minutes, pay.changes.length]).toEqual([960, 0]);
    expect(pay.waiting).toEqual([expect.objectContaining({ personId: 'pa', sent: 960, now: 990 })]);
    // Never sent, and not approved: left out, and said so.
    const unsent = payPlan(input({ sheets: [sheet('a1', 990, 'changed')], stays: [changed, two] }));
    expect([unsent.minutes, unsent.waiting[0]?.sent, unsent.leftOut]).toEqual([0, null, 7]);
  });

  it('a file whose making was cut short was never sent', () => {
    const pay = payPlan(input({ files: [file('10', { file: '' })], sent: first.sent, sheets: [sheet('a1', 960)], stays: [one, two] }));
    expect([pay.changes.length, pay.replaces, pay.lines.every((line) => line.change === '')]).toEqual([0, null, true]);
  });

  it('takes the place only of one it covers whole', () => {
    const pay = payPlan(input({ from: '2027-05-10', files: [file('10')], sheets: [sheet('a1', 480)], stays: [one] }));
    expect([pay.replaces, pay.overlaps?.id]).toEqual([null, '10']);
    expect(isReplaced(file('10', { placeId: '1' }), [file('10', { placeId: '1' }), file('11')])?.id).toBe('11');
    expect(isReplaced(file('10'), [file('10'), file('11', { placeId: '1' })])).toBeNull();
  });
});

describe('the text of the file', () => {
  const names: Names = { staffNumber: (id) => (id === 'pa' ? '102' : id === 'pb' ? '11' : ''), name: (id) => (id === 'pb' ? '=HYPERLINK("http://x";"y")' : id), place: () => 'Markt', zone: () => 'Europe/Berlin', clock: (_zone, moment) => new Date(moment + 2 * HOUR).toISOString().slice(11, 16) };
  const headings: Headings = { number: 'Payroll number', name: 'Name', place: 'Place', day: 'Day', start: 'Start', end: 'End', pause: 'Break', hours: 'Hours', minutes: 'Minutes', change: 'Since the last file', before: 'Hours before', kinds: { new: 'new', changed: 'changed', removed: 'removed' } };
  const pay = payPlan(input({ sheets: [sheet('a1', 960), sheet('b1', 480)], stays: [stay('1', 'a1', monday, 8), stay('3', 'b1', monday, 8, { inAt: at(monday, 20), outAt: at(monday, 28) }), stay('2', 'a1', tuesday, 8)] }));

  it('everybody stands in one block, by payroll number, with one line for each stay', () => {
    expect(inOrder(pay.lines, names).map((line) => [line.personId, line.day])).toEqual([['pb', monday], ['pa', monday], ['pa', tuesday]]);
  });

  it('a night has the day it ended in its line, and the minutes add up', () => {
    const text = csvOf(pay.lines, headings, names, ';');
    const lines = text.slice(1).trimEnd().split('\r\n');
    expect(text.charCodeAt(0)).toBe(0xfeff);
    expect(lines[2]).toBe('102;pa;Markt;2027-05-24;2027-05-24 10:00;2027-05-24 18:00;0:00;8:00;480;;');
    expect(lines[1]).toContain(';2027-05-24;2027-05-24 22:00;2027-05-25 06:00;');
    expect(lines.slice(1).reduce((all, line) => all + Number(line.split(';').at(-3)), 0)).toBe(pay.minutes);
  });

  it('no cell can run as a formula, whatever somebody is called', () => {
    for (const bad of ['=1+1', '+1', '-1', '@SUM(A1)', ' =1+1', '\t=1+1', '\u00a0=1', '\ufeff=1', '"=1+1', "'=1", '＝1+1', '＋1', '|cmd', '%0A=1', 'Ann;=1+1', 'Ann, =1+1', 'Ann\n=1+1', 'Ann\r\n-1;=2']) {
      const written = cell(bad, ';');
      const read = written.startsWith('"') ? written.slice(1, -1).replaceAll('""', '"') : written;
      expect(written, bad).not.toMatch(/[\r\n\t]/);
      expect(read.startsWith("'") || !/^[\s"']*[=+\-@|%＝＋]/.test(read), bad).toBe(true);
    }
    expect(csvOf(pay.lines, headings, names, ';')).toContain(`"'=HYPERLINK(""http://x"";""y"")"`);
    expect([cell('Anna-Lena O’Neill'), cell('Müller, Jörg'), cell('0:00'), cell(-5)]).toEqual(['Anna-Lena O’Neill', '"Müller, Jörg"', '0:00', '-5']);
  });
});

it('days next to each other are one stretch, over the end of a month too', () => {
  expect(stretches(['2027-06-01', '2027-05-31', '2027-06-01', '2027-06-03'])).toEqual([{ from: '2027-05-31', to: '2027-06-01' }, { from: '2027-06-03', to: '2027-06-03' }]);
});
