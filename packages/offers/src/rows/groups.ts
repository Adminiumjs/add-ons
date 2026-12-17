/**
 * A PERSON KEPT IN A GROUP WHILE SOMETHING OF THE APP'S HOLDS THEM THERE.
 *
 * `group-member` posts when a membership starts counting and reverses when it
 * stops: the person is in the group, by their address, for as long as one of
 * the app's rows holds them, so an offer limited to the group is a member
 * price. A row staff added by hand is theirs: a membership neither counts it
 * nor takes it away. Two memberships of one person in one group hold them
 * twice, and the first to end leaves them in.
 *
 * Nobody is told: joining a group sends no mail.
 */

import type { PostingInput } from '@adminium/add-on-contracts';

import { Answer, read, same, textOf, wholeOf, written, yes, type Row } from './ledger.ts';

const addressOf = (value: unknown): string | null => textOf(value)?.trim().toLowerCase() || null;
const isOf = (row: Row, group: unknown, address: string): boolean => same(row['group_id'], group) && addressOf(row['email']) === address;

export function groupMember(input: PostingInput, answer: Answer): void {
  const groups = read(input, 'group');
  const members = read(input, 'member');
  const ours = written(input, 'group_members');
  // How many this call already holds each person by, when two lines name the same one.
  const holding = new Map<string, number | 'by-hand'>();
  for (const line of input.lines) {
    const group = line.inputs['group'];
    const address = addressOf(line.inputs['email']);
    if (group === null || group === undefined || address === null || !groups.some((row) => same(row['id'], group))) {
      if (input.phase !== 'reverse') answer.note(line.line, 'not-linked');
      continue;
    }
    const key = `${String(group)} ${address}`;
    const member = members.find((row) => isOf(row, group, address));
    const before = holding.get(key) ?? (member === undefined ? null : wholeOf(member['held']) ?? (yes(member['active']) ? 'by-hand' : 0));
    if (input.phase === 'reverse') {
      // Only what this round counted is taken back: a person staff put in stays in.
      if (!ours.some((row) => isOf(row, group, address)) || member === undefined || before === 'by-hand' || before === null) continue;
      const left = Math.max(0, before - 1);
      holding.set(key, left);
      answer.update('group_members', line.line, member['id'] ?? null, left === 0 ? { active: false, held: 0 } : { held: left });
      continue;
    }
    // The same line posted again in its round holds nobody twice.
    if (ours.some((row) => isOf(row, group, address)) || before === 'by-hand') continue;
    if (member === undefined && before === null) {
      holding.set(key, 1);
      answer.insert('group_members', line.line, { group_id: group as string | number, email: address, active: true, held: 1 });
      continue;
    }
    const held = (before ?? 0) + 1;
    holding.set(key, held);
    if (member !== undefined) answer.update('group_members', line.line, member['id'] ?? null, { active: true, held });
  }
}
