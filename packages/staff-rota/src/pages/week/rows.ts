/** The lines of a week's table: people, or jobs, and the line of what is missing. */
import type { AddOnTranslate } from '../shared/host.ts';
import { gapsIn } from './check.ts';
import type { Job, Member, PlaceWeek, SetUp, Shift } from './data.ts';

/** Where a shift is put: whose, or which job; what is left out stays as it is. */
export interface Target {
  memberId?: string | null;
  jobId?: string | null;
}
export interface Line {
  key: string;
  name: string;
  target: Target;
  member?: Member;
  /** Its place in the list, for its colour. */
  index: number;
  shifts: readonly Shift[];
}

export const jobTint = (setUp: SetUp, jobId: string | null): number => {
  const at = setUp.jobs.findIndex((job) => job.id === jobId);
  return at <= 0 ? 0 : ((at - 1) % 3) + 1;
};
export const jobNameOf = (setUp: SetUp, shift: Shift): string => setUp.jobs.find((job) => job.id === shift.jobId)?.name ?? shift.jobName ?? '';

export function linesOf(t: AddOnTranslate, setUp: SetUp, at: PlaceWeek, by: 'person' | 'job'): readonly Line[] {
  if (by === 'job') {
    const jobs: (Job | null)[] = [...setUp.jobs.filter((job) => job.active || at.shifts.some((shift) => shift.jobId === job.id)), ...(at.shifts.some((shift) => shift.jobId === null) || setUp.jobs.length === 0 ? [null] : [])];
    return jobs.map((job) => ({ key: job?.id ?? 'none', name: job?.name ?? t('week.noJob', 'No job'), target: { jobId: job?.id ?? null }, index: jobTint(setUp, job?.id ?? null), shifts: at.shifts.filter((shift) => shift.jobId === (job?.id ?? null)) }));
  }
  const people = setUp.members.filter((member) => member.placeId === at.place.id && (member.active || at.shifts.some((shift) => shift.memberId === member.id)));
  const gaps = gapsIn(at);
  return [
    ...(gaps.length === 0 ? [] : [{ key: 'open', name: t('week.open', 'Open'), target: { memberId: null }, index: 0, shifts: gaps }]),
    ...people.map((member, index) => ({ key: member.id, name: member.name, target: { memberId: member.id }, member, index, shifts: at.shifts.filter((shift) => shift.memberId === member.id) })),
  ];
}
