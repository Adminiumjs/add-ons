/**
 * SOMEBODY IS AWAY, said by another app: whose row they are there, and the
 * days. Why is not asked, and there is no input for it. One row for each
 * place they work at; somebody nobody here is linked to gets one row with the
 * name that was given, until it is said who they are.
 */
import type { PlannedRow, PostingInput, PostingOutput } from '@adminium/add-on-contracts';

import { dayIn } from '../shared/time.ts';
import { membersOf } from './read.ts';

const PARTS = ['full', 'am', 'pm'];

export function away(input: PostingInput): PostingOutput {
  if (input.phase === 'reverse') {
    const mine = input.reads['mine'] ?? [];
    const days = (row: Readonly<Record<string, unknown>>): string => JSON.stringify([dayIn(row['first_day']), dayIn(row['last_day']), row['first_part'], row['last_part']]);
    const same = new Set(mine.map(days));
    const linked = (input.reads['linked'] ?? []).filter((row) => (row['receipt_id'] ?? null) === null && same.has(days(row)));
    const rows = [...mine, ...linked].filter((row) => row['state'] === 'active').map((row): PlannedRow => ({ op: 'update', table: 'away', line: input.lines[0]?.line ?? '', key: { id: row['id'] as number }, set: { state: 'withdrawn' } }));
    return { rows };
  }
  const out: PostingOutput = { rows: [], refusals: [] };
  const members = membersOf(input).filter((member) => member.active);
  const people = input.reads['people'] ?? [];
  for (const line of input.lines) {
    const employee = line.inputs['employee'] as { table?: string; row?: string } | null;
    const [first, last] = [dayIn(line.inputs['first_day']), dayIn(line.inputs['last_day'])];
    if (employee === null || typeof employee !== 'object' || first === null || last === null || last < first) {
      out.refusals!.push({ line: line.line, reason: 'not-valid' });
      continue;
    }
    const part = (name: string): string => (PARTS.includes(String(line.inputs[name])) ? String(line.inputs[name]) : 'full');
    const days = { first_day: first, last_day: last, first_part: part('first_part'), last_part: part('last_part'), by_hand: false, person_table: employee.table ?? null, person_row: employee.row ?? null };
    const person = people.find((row) => String(row['source_table']) === employee.table && String(row['source_row']) === employee.row);
    const places = person === undefined ? [] : members.filter((member) => String(member.personId) === String(person['id']));
    if (places.length === 0) out.rows.push({ op: 'insert', table: 'away', line: line.line, values: { member_id: null, ...days, who: typeof line.inputs['who'] === 'string' ? line.inputs['who'].slice(0, 120) : null } });
    for (const member of places) out.rows.push({ op: 'insert', table: 'away', line: line.line, values: { member_id: member.id, ...days } });
  }
  return out.refusals!.length > 0 ? { rows: [], refusals: out.refusals! } : { rows: out.rows };
}
