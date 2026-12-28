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

import { Answer, read, same, textOf, wholeOf, written, yes, type Row, type Scalar } from './ledger.ts';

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

/** A person's row in a group as this answer leaves it: what was read, and what the answer has changed of it already. */
function standing(answer: Answer, people: readonly Row[], group: unknown, address: string | null): Row | undefined {
  const row = address === null ? undefined : people.find((one) => isOf(one, group, address));
  const change = row === undefined ? undefined : answer.rows.find((one) => one.op === 'update' && one.table === 'group_members' && same(one.key['id'], row['id']));
  return change?.op === 'update' ? { ...row, ...(change.set as Row) } : row;
}
/** How many times something of an app's or of ours holds a person in a group; null for somebody staff put there by hand. */
const holds = (row: Row): number | null => wholeOf(row['held']) ?? (yes(row['active']) ? null : 0);

/** A member's level gives a member price: they are in its group, counted beside whatever else holds them there. */
export function takeIn(answer: Answer, line: string, people: readonly Row[], group: unknown, address: string): void {
  const row = standing(answer, people, group, address);
  if (row === undefined) return answer.insert('group_members', line, { group_id: group as Scalar, email: address, active: true, held: 1 });
  const held = holds(row);
  if (held !== null) answer.also('group_members', line, row['id'] ?? null, { active: true, held: held + 1 });
}

/** The level that held a person in a group is theirs no more. Whatever else holds them there, or staff by hand, still does. */
export function letGo(answer: Answer, line: string, people: readonly Row[], group: unknown, address: string | null): void {
  const row = standing(answer, people, group, address);
  const held = row === undefined ? null : holds(row);
  if (row === undefined || held === null || held === 0) return;
  answer.also('group_members', line, row['id'] ?? null, held === 1 ? { active: false, held: 0 } : { held: held - 1 });
}

/** Somebody goes: what a level or a membership once put in a group and nothing holds there any more keeps no address of theirs. */
export function unname(answer: Answer, line: string, people: readonly Row[], address: string | null): void {
  for (const one of people) {
    const row = address === null || addressOf(one['email']) !== address ? undefined : standing(answer, people, one['group_id'], address);
    if (row !== undefined && !yes(row['active']) && holds(row) === 0 && wholeOf(row['held']) !== null) answer.also('group_members', line, row['id'] ?? null, { email: null });
  }
}
