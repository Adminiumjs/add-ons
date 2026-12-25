/** WHAT PEOPLE ASKED FOR, AND WHAT EACH YES WOULD MEAN: the shifts as they are now, the day they are on, and the warnings an exchange would bring. */
import { weekOf } from '../../shared/time.ts';
import type { Warning } from '../../rules/index.ts';
import type { DataRow } from '../shared/host.ts';
import { requestIn, type Request } from '../me/mine.ts';
import { candidatesFor, warningsIn, type Candidate } from '../week/check.ts';
import { loadWeek, shiftIn, type Member, type Note, type Place, type PlaceWeek, type SetUp, type Shift, type WeekData } from '../week/data.ts';
import { busyThen } from '../week/elsewhere.ts';
import type { Ports } from '../week/ports.ts';

export const keyIn = (id: string): string | number => (/^\d+$/.test(id) ? Number(id) : id);

/** A week of one place, with what a warning about it needs. */
export interface Around {
  data: WeekData;
  at: PlaceWeek;
}
export interface Loaded {
  requests: readonly Request[];
  shifts: ReadonlyMap<string, Shift>;
  weeks: readonly Around[];
  /** `<shift> <membership>`: who would have two shifts at once, at a place that cannot be read here. */
  busy: ReadonlySet<string>;
}

/** Requests about the shifts of these places. Somebody who leads one place and works at another reads their own from there too: those are not theirs to answer here. */
export async function loadRequests(ports: Ports, setUp: SetUp, rows: readonly DataRow[]): Promise<Loaded> {
  const all = rows.map(requestIn);
  const ids = [...new Set(all.flatMap((one) => [one.shiftId, ...(one.otherId === null ? [] : [one.otherId])]))];
  if (setUp.places.length === 0 || ids.length === 0) return { requests: [], shifts: new Map(), weeks: [], busy: new Set() };
  const placeOf = (id: string): Place | undefined => setUp.places.find((place) => place.id === id);
  const shifts = new Map((await ports.list('shifts', [{ column: 'id', op: 'in', value: ids.map(keyIn) as never }])).filter((row) => placeOf(String(row['place_id'])) !== undefined).map((row) => shiftIn(row, (id) => placeOf(id)!.zone)).map((shift) => [shift.id, shift]));
  const requests = all.filter((one) => shifts.has(one.shiftId));
  const wanted = new Map<string, Set<Place>>();
  for (const one of requests) {
    for (const id of [one.shiftId, one.otherId]) {
      const shift = id === null ? undefined : shifts.get(id);
      const place = shift === undefined ? undefined : placeOf(shift.placeId);
      if (shift === undefined || place === undefined) continue;
      const from = weekOf(shift.day, place.starts);
      wanted.set(from, (wanted.get(from) ?? new Set()).add(place));
    }
  }
  const weeks = (await Promise.all([...wanted].map(async ([from, places]) => {
    const data = await loadWeek(ports, setUp, [...places], from);
    return data.weeks.map((at): Around => ({ data, at }));
  }))).flat();
  const busy = new Set<string>();
  // A planner reads every place, and has the shift itself among the others.
  if (!setUp.reader.planner) {
    for (const place of setUp.places) {
      const asked = requests.flatMap((one) => exchange(one, shifts)).flatMap(({ shift, to }) => (to === null || shift.placeId !== place.id ? [] : [{ shiftId: shift.id, memberId: to, day: shift.day, startsAt: shift.startsAt, endsAt: shift.endsAt }]));
      if (asked.length === 0) continue;
      (await busyThen(ports, place.id, asked)).forEach((yes, i) => (yes ? busy.add(`${asked[i]!.shiftId} ${asked[i]!.memberId}`) : undefined));
    }
  }
  return { requests, shifts, weeks, busy };
}

/** Whose each shift would be after a yes. For one given away that is not known yet. */
export function exchange(request: Request, shifts: ReadonlyMap<string, Shift>): readonly { shift: Shift; to: string | null }[] {
  const [shift, other] = [shifts.get(request.shiftId), request.otherId === null ? undefined : shifts.get(request.otherId)];
  if (shift === undefined) return [];
  if (request.kind === 'take') return [{ shift, to: request.from }];
  if (request.kind === 'drop') return [{ shift, to: null }];
  return other === undefined ? [{ shift, to: request.to }] : [{ shift, to: request.to }, { shift: other, to: request.from }];
}

const aroundOf = ({ weeks }: Loaded, shift: Shift): Around | undefined => weeks.find(({ at }) => at.week?.id === shift.weekId);

/** What somebody's weeks would break after a yes that they do not break already. */
export function wouldBreak(setUp: SetUp, loaded: Loaded, moves: readonly { shift: Shift; to: string | null }[], personId: string, now: number): readonly Warning[] {
  const to = new Map(moves.map((move) => [move.shift.id, setUp.members.find((one) => one.id === move.to) ?? null]));
  const moved = (shift: Shift): Shift => {
    const member = to.get(shift.id);
    return member === undefined ? shift : { ...shift, memberId: member?.id ?? null, personId: member?.personId ?? null };
  };
  const found = new Map<string, Warning>();
  for (const around of new Set(moves.flatMap((move) => aroundOf(loaded, move.shift) ?? []))) {
    const { data, at } = around;
    const weeks = data.weeks.map((one): PlaceWeek => ({ ...one, shifts: one.shifts.map(moved) }));
    const elsewhere = new Set([...data.elsewhere].filter((id) => !to.has(id)));
    for (const { shift, to: member } of moves) if (loaded.busy.has(`${shift.id} ${member ?? ''}`)) elsewhere.add(shift.id);
    const before = new Set(warningsIn({ setUp, data, at, now }).map((one) => one.key));
    // They would hear of it now: so many days of notice are left.
    const told = moves.flatMap(({ shift, to: member }): Note[] => (member === null || shift.memberId === member ? [] : [{ id: `told ${shift.id}`, shiftId: shift.id, memberId: member, forWhom: 'person', what: 'changed', text: '', at: now, change: 'given', was: null }]));
    const after = warningsIn({ setUp, data: { ...data, weeks, around: data.around.map(moved), elsewhere, notes: [...data.notes, ...told] }, at: weeks.find((one) => one.place.id === at.place.id)!, now });
    // Told too late: of what changes hands here, and of nothing else.
    for (const one of after) if (one.personId === personId && (one.rule !== 'late' || one.shiftIds.some((id) => to.has(id))) && !before.has(one.key)) found.set(one.key, one);
  }
  return [...found.values()];
}

/** What the week says of a shift given away once somebody has it, which is the same for whoever gets it: too few days of notice. */
export const noticeOf = (setUp: SetUp, loaded: Loaded, shift: Shift, member: Member, now: number): readonly Warning[] => wouldBreak(setUp, loaded, [{ shift, to: member.id }], member.personId, now).filter((one) => one.rule === 'late');

export type Standing =
  /** Theirs to answer now. */
  | 'open'
  /** The colleague has not said yes yet. */
  | 'waits'
  /** About themselves: somebody else answers. */
  | 'own'
  /** The shifts are not whose they were: there is nothing left to say yes to. */
  | 'gone'
  /** Somebody said yes, and the week is still as it was. */
  | 'unfinished';
export interface Item {
  request: Request;
  standing: Standing;
  shift: Shift;
  other: Shift | null;
  from: Member | undefined;
  to: Member | undefined;
  /** Of a shift that is given away: who could have it. */
  candidates: readonly Candidate[];
}

/** Whether the shifts are still those that were asked about, and still whose they were. */
export function holds(request: Request, shift: Shift, other: Shift | null): boolean {
  if (request.kind === 'take') return shift.state === 'open' && shift.memberId === null;
  if (shift.state !== 'assigned' || shift.memberId !== request.from) return false;
  return request.kind === 'drop' || (other !== null && other.state === 'assigned' && other.memberId === request.to);
}

/** How long a yes may take to reach the week before anybody is asked to finish it: another lead may be at it this second. */
const FINISHES = 30_000;

export function itemsIn(setUp: SetUp, loaded: Loaded, now: number): readonly Item[] {
  const member = (id: string | null): Member | undefined => setUp.members.find((one) => one.id === id);
  return loaded.requests
    .flatMap((request): Item[] => {
      const shift = loaded.shifts.get(request.shiftId);
      const other = request.otherId === null ? null : (loaded.shifts.get(request.otherId) ?? null);
      if (shift === undefined || shift.startsAt <= now) return [];
      const [from, to] = [member(request.from), member(request.to)];
      const stands = holds(request, shift, other);
      const base = { request, shift, other, from, to };
      const around = aroundOf(loaded, shift);
      const candidates = (): readonly Candidate[] => (request.kind !== 'drop' || around === undefined ? [] : candidatesFor({ setUp, ...around, now }, shift).filter((one) => one.member.id !== request.from));
      if (request.state === 'approved') return !stands || request.answeredAt === null || now - request.answeredAt < FINISHES ? [] : [{ ...base, standing: 'unfinished', candidates: candidates() }];
      if (request.state !== 'asked' && request.state !== 'agreed') return [];
      const mine = [from, to].some((one) => one !== undefined && one.userId !== null && one.userId === setUp.reader.userId);
      if (mine) return [{ ...base, standing: 'own', candidates: [] }];
      if (!stands) return [{ ...base, standing: 'gone', candidates: [] }];
      if (request.kind === 'swap' && request.state === 'asked') return [{ ...base, standing: 'waits', candidates: [] }];
      return [{ ...base, standing: 'open', candidates: candidates() }];
    })
    .sort((a, b) => ORDER[a.standing] - ORDER[b.standing] || a.shift.startsAt - b.shift.startsAt || Number(a.request.id) - Number(b.request.id));
}
const ORDER: Readonly<Record<Standing, number>> = { unfinished: 0, open: 1, gone: 2, own: 3, waits: 4 };

/** Those who asked for the same open shift stand on one card. */
export function cardsOf(items: readonly Item[]): readonly (readonly Item[])[] {
  const out = new Map<string, Item[]>();
  for (const item of items) {
    const key = item.request.kind === 'take' && item.standing === 'open' ? `take ${item.shift.id}` : `one ${item.request.id}`;
    out.set(key, [...(out.get(key) ?? []), item]);
  }
  return [...out.values()];
}

/** The day a shift is on, at its place: how many come, what nobody has yet, and who is away. */
export function dayOf(setUp: SetUp, loaded: Loaded, shift: Shift): { come: number; open: number; away: readonly string[] } | null {
  const around = aroundOf(loaded, shift);
  if (around === undefined) return null;
  const { data, at } = around;
  const that = at.shifts.filter((one) => one.day === shift.day && one.state !== 'cancelled');
  const away = data.away.filter((one) => one.first <= shift.day && shift.day <= one.last).flatMap((one) => setUp.members.find((member) => member.id === one.memberId && member.placeId === shift.placeId && member.active)?.name ?? []);
  return { come: new Set(that.flatMap((one) => one.personId ?? [])).size, open: that.filter((one) => one.memberId === null).length, away: [...new Set(away)].sort((a, b) => a.localeCompare(b)) };
}

/** Somebody's minutes in the week of a shift, before it and with it, and what is agreed. */
export function hoursWith(setUp: SetUp, loaded: Loaded, shift: Shift, memberId: string, now: number): { before: number; after: number; agreed: number | null } | null {
  const around = aroundOf(loaded, shift);
  const found = around === undefined ? undefined : candidatesFor({ setUp, ...around, now }, shift).find((one) => one.member.id === memberId);
  return found === undefined ? null : { before: found.minutes - shift.minutes, after: found.minutes, agreed: found.agreed };
}
