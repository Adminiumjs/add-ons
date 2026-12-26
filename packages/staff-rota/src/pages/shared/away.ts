/**
 * SOMEBODY IS AWAY, WRITTEN DOWN BY A PLANNER: from which day to which one,
 * whole days or from an hour to an hour. Why is not asked, and there is no
 * room for it. The person has a row at each place they work at, so that the
 * lead of each place reads it.
 */
import { awayOnDay, type Absence } from '../../rules/index.ts';
import { dayIn } from '../../shared/time.ts';
import type { AddOnTranslate, DataFilter, DataRow, DataValue } from './host.ts';

export interface AwaySpan {
  first: string;
  last: string;
  /** Null for the whole day. */
  from: string | null;
  to: string | null;
}
/** One absence of a person, whatever places it stands at. */
export interface AwayRow extends Omit<Absence, 'personId'> {
  ids: readonly string[];
  /** Written here, and not by another app: only then it is taken back here. */
  byHand: boolean;
}
export interface AwayPorts {
  list: (table: string, filter?: readonly DataFilter[]) => Promise<readonly DataRow[]>;
  create: (table: 'away', values: Readonly<Record<string, DataValue>>) => Promise<DataRow>;
  update: (table: 'away', key: string, values: Readonly<Record<string, DataValue>>) => Promise<DataRow>;
}

const key = (id: string): DataValue => (/^\d+$/.test(id) ? Number(id) : id);
const part = (value: unknown): 'full' | 'am' | 'pm' => (value === 'am' || value === 'pm' ? value : 'full');
const time = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value.slice(0, 5) : undefined);
const by = (value: unknown): boolean => value === true || value === 1 || value === '1';

export function absenceIn(row: DataRow): Omit<Absence, 'personId'> & { byHand: boolean } {
  const [from, to] = [time(row['from_time']), time(row['to_time'])];
  return { first: dayIn(row['first_day']) ?? '', last: dayIn(row['last_day']) ?? '', firstPart: part(row['first_part']), lastPart: part(row['last_part']), ...(from === undefined ? {} : { from }), ...(to === undefined ? {} : { to }), byHand: by(row['by_hand']) };
}

/** What is wrong with it; null where it can be kept. */
export function awayBad(span: AwaySpan): 'days' | 'hours' | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(span.first) || !/^\d{4}-\d{2}-\d{2}$/.test(span.last) || span.last < span.first) return 'days';
  return span.first === span.last && span.from !== null && span.to !== null && span.to !== '24:00' && span.to <= span.from ? 'hours' : null;
}

export async function keepAway(ports: Pick<AwayPorts, 'create'>, memberIds: readonly string[], span: AwaySpan): Promise<void> {
  for (const id of memberIds) await ports.create('away', { member_id: key(id), first_day: span.first, last_day: span.last, ...(span.from === null ? {} : { from_time: span.from }), ...(span.to === null ? {} : { to_time: span.to }) });
}
export async function takeAwayBack(ports: Pick<AwayPorts, 'update'>, ids: readonly string[]): Promise<void> {
  for (const id of ids) await ports.update('away', id, { state: 'withdrawn' });
}

/** The same days at two places are one absence. The last ones first. */
export function absencesOf(rows: readonly DataRow[]): readonly AwayRow[] {
  const out = new Map<string, AwayRow>();
  for (const row of rows) {
    if (row['state'] !== 'active') continue;
    const one = absenceIn(row);
    const at = JSON.stringify(one);
    out.set(at, { ...one, ids: [...(out.get(at)?.ids ?? []), String(row['id'])] });
  }
  return [...out.values()].sort((a, b) => b.first.localeCompare(a.first) || b.last.localeCompare(a.last));
}

/** "Away", with the hours where it is not the whole day. */
export function awayWord(t: AddOnTranslate, away: Omit<Absence, 'personId'>, day: string): string {
  const [from, to] = awayOnDay(away, day);
  if (from === '00:00' && to === '24:00') return t('away.whole', 'Away');
  if (to === '24:00') return t('away.from', 'Away from {from}', { from });
  return from === '00:00' ? t('away.until', 'Away until {to}', { to }) : t('away.between', 'Away {from}–{to}', { from, to });
}
