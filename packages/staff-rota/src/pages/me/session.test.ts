import type { QueueSessionResult } from '@adminium/add-on-contracts/runtime';
import { describe, expect, it } from 'vitest';

import { memoryStore, openQueue } from './kept/offline.ts';
import { sessionFor } from './session.ts';

const NOW = Date.parse('2027-06-09T07:58:00Z');
const tap = { kind: 'tap', op: { type: 'create' as const, table: 'taps', values: { member_id: 1, kind: 'in', said_at: new Date(NOW).toISOString() }, key: 'one-key' } };
const queueOver = (answers: ('lost' | 'refused')[]) => {
  const sent: string[] = [];
  const host = {
    connectionId: 'c',
    now: () => new Date(NOW),
    create: async (_table: string, _values: unknown, key: string) => {
      sent.push(key);
      const answer = answers.shift();
      if (answer === 'lost') return { state: 'unknown' };
      return answer === undefined ? { state: 'saved', row: { id: 1 } } : { state: 'refused', error: { status: 409, code: 'POSTING_REFUSED', message: 'No.', details: { reason: 'refused' } } };
    },
  } as unknown as QueueSessionResult;
  return { sent, queue: openQueue({ session: sessionFor(host), store: memoryStore(), online: () => true }) };
};

describe('how a press reaches Adminium', () => {
  it('an answer that got lost: it is sent again with the same key', async () => {
    const { sent, queue } = queueOver(['lost']);
    expect((await queue.add(tap)).line.state).toBe('waiting');
    await queue.send();
    expect([sent, queue.lines().filter((line) => line.state !== 'sent')]).toEqual([['one-key', 'one-key'], []]);
  });
  it('what the hours themselves refuse is a refusal, and stays with its reason', async () => {
    const { queue } = queueOver(['refused']);
    expect((await queue.add(tap)).line).toMatchObject({ state: 'refused', refusal: { code: 'POSTING_REFUSED' } });
  });
});
