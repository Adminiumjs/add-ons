/**
 * A NUMBERED PIECE, UNDONE IN ANY ORDER.
 *
 * Rows are undone in the order somebody notices a mistake, not in the order
 * they were written. Whatever the order, the piece must read as the rows that
 * still stand say: these walk one piece through the ledger's own answers.
 */
import type { PostingInput } from '@adminium/add-on-contracts';
import { describe, expect, it } from 'vitest';

import server from './server/index.ts';
import { call, lineFor } from './server/cases/world.ts';

type Row = Record<string, string | number | boolean | null>;

/** One piece, and the rows that name it: `+1` a delivery books it in, `-2` an order names it, `undo +1` that row is undone. */
function walk(...all: string[]): string[] {
  let piece: Row | undefined;
  return all.map((said, at) => {
    const undo = said.startsWith('undo ');
    const step = undo ? said.slice(5) : said;
    const input: PostingInput = call({
      ledger: 'floor',
      action: step.startsWith('+') ? 'number-in' : 'number-out',
      phase: undo ? 'reverse' : 'post',
      now: new Date(Date.UTC(2026, 9, 1, 9, at)).toISOString(),
      source: { table: step.startsWith('+') ? 'inventory:receipt_lines' : 'shop:order_lines', row: step.slice(1) },
      lines: [lineFor('L1', { item: 70, number: 'SN1' } as never)],
      reads: { items: [{ id: 70, name: 'Drill' }], known: piece === undefined ? [] : [structuredClone(piece)] } as never,
    });
    const answer = server.rows(input);
    expect(answer.refusals ?? []).toEqual([]);
    for (const row of answer.rows as unknown as { op: string; values?: Row; set?: Row }[]) piece = row.op === 'insert' ? { id: 900, left_at: null, came_at: null, ...row.values } : { ...piece, ...row.set };
    expect(String(piece?.['trail'] ?? '').length).toBeLessThanOrEqual(1000);
    return String(piece?.['state']);
  });
}

describe('a numbered piece', () => {
  it('named by mistake on one order and sold on another: the first corrected, it stays sold', () => {
    expect(walk('+1', '-1', '-2', 'undo -1')).toEqual(['here', 'gone', 'gone', 'gone']);
    expect(walk('+1', '-1', '-2', 'undo -1', 'undo -2').at(-1)).toBe('here');
    expect(walk('+1', '-1', '-2', 'undo -2').at(-1)).toBe('gone');
  });

  it('sold, back again, the sale undone and then its coming back: here, by the first delivery', () => {
    expect(walk('+1', '-1', '+2', 'undo -1', 'undo +2')).toEqual(['here', 'gone', 'here', 'here', 'here']);
  });

  it('two deliveries and two sales, undone from the end: here, then gone, then here', () => {
    expect(walk('+1', '-1', '+2', '-2', 'undo -2', 'undo +2', 'undo -1', 'undo +1').slice(4)).toEqual(['here', 'gone', 'here', 'undone']);
  });

  it('come in seven times and undone from the newest back: here until the last one', () => {
    const rounds = [1, 2, 3, 4, 5, 6, 7];
    const back = rounds.flatMap((n) => (n === 7 ? [`+${String(n)}`] : [`+${String(n)}`, `-${String(n)}`]));
    const undone = [...rounds].reverse().flatMap((n) => (n === 7 ? [`undo +${String(n)}`] : [`undo -${String(n)}`, `undo +${String(n)}`]));
    expect(walk(...back, ...undone).slice(back.length)).toEqual(['gone', 'here', 'gone', 'here', 'gone', 'here', 'gone', 'here', 'gone', 'here', 'gone', 'here', 'undone']);
  });

  it('its delivery undone while it is out: never booked in, and undone when it comes back', () => {
    expect(walk('+1', '-1', 'undo +1', 'undo -1')).toEqual(['here', 'gone', 'never_in', 'undone']);
  });

  it('undone, posted again and undone again', () => {
    expect(walk('+1', 'undo +1', '+1', 'undo +1', '+1', '-1', 'undo -1', '-1')).toEqual(['here', 'undone', 'here', 'undone', 'here', 'gone', 'here', 'gone']);
    // A row undone twice takes nothing back the second time.
    expect(walk('+1', '-1', '+2', 'undo -1', 'undo -1').at(-1)).toBe('here');
  });

  it('lent out sixty times: the list keeps what fits, and what the older steps made of it stays known', () => {
    const lent = Array.from({ length: 60 }, (_, n) => [`+${String(n + 1)}`, `-${String(n + 1)}`]).flat();
    expect(walk(...lent, 'undo -60', 'undo +60', 'undo +1').slice(-4)).toEqual(['gone', 'here', 'gone', 'gone']);
    // Every step still kept is undone, down to what stood before them.
    const all = walk(...lent, ...[...lent].reverse().map((step) => `undo ${step}`));
    expect(['here', 'gone']).toContain(all.at(-1));
  });
});
