/** THE NUMBERS A PLACE SET, read from the settings row: for the code that works out hours and for the warnings alike. */
export type Values = Readonly<Record<string, unknown>>;

/** The numbers for one person: a grown-up's, or somebody's under 18. */
export interface WorkNumbers {
  dayHours: number;
  /** Red over this; for somebody under 18 it counts the breaks. */
  dayHoursMost: number;
  weekHours: number;
  weekDays: number;
  restHours: number;
  break1After: number;
  break1Minutes: number;
  break2After: number;
  break2Minutes: number;
  /** A shorter piece is a break all the same, but does not count for the rule. */
  breakPiece: number;
  /** A break is asked about only from this many minutes over. */
  askAfter: number;
  longestWithoutBreak: number;
  /** Times of day somebody under 18 may work between; null for everybody else. */
  between: { from: string; to: string } | null;
}

export interface ClockNumbers {
  forgotAfterHours: number;
  forgotMostHours: number;
  lateOutHours: number;
}

/** A decimal arrives as text; an empty one, or none, is the number a new install starts with. */
export function numberIn(values: Values, name: string, otherwise: number): number {
  const value = values[name];
  if (value === null || value === undefined || value === '') return otherwise;
  const read = Number(value);
  return Number.isFinite(read) ? read : otherwise;
}
const textIn = (values: Values, name: string, otherwise: string): string => (typeof values[name] === 'string' && values[name] !== '' ? values[name] : otherwise);

export function workNumbers(values: Values, under18: boolean): WorkNumbers {
  const read = (name: string, otherwise: number): number => numberIn(values, name, otherwise);
  const both = { breakPiece: read('break_piece', 15), askAfter: read('break_ask_after', 5) };
  return under18
    ? {
        ...both,
        dayHours: read('y_day_hours', 8),
        dayHoursMost: read('y_day_with_breaks', 10),
        weekHours: read('y_week_hours', 40),
        weekDays: read('y_week_days', 5),
        restHours: read('y_rest_hours', 12),
        break1After: read('y_break_1_after', 4.5),
        break1Minutes: read('y_break_1_minutes', 30),
        break2After: read('y_break_2_after', 6),
        break2Minutes: read('y_break_2_minutes', 60),
        longestWithoutBreak: read('y_longest_without_break', 4.5),
        between: { from: textIn(values, 'y_from', '06:00'), to: textIn(values, 'y_to', '20:00') },
      }
    : {
        ...both,
        dayHours: read('day_hours', 8),
        dayHoursMost: read('day_hours_most', 10),
        weekHours: read('week_hours', 48),
        weekDays: 7,
        restHours: read('rest_hours', 11),
        break1After: read('break_1_after', 6),
        break1Minutes: read('break_1_minutes', 30),
        break2After: read('break_2_after', 9),
        break2Minutes: read('break_2_minutes', 45),
        longestWithoutBreak: read('longest_without_break', 6),
        between: null,
      };
}

export const clockNumbers = (values: Values): ClockNumbers => ({
  forgotAfterHours: numberIn(values, 'forgot_after_hours', 2),
  forgotMostHours: numberIn(values, 'forgot_most_hours', 12),
  lateOutHours: numberIn(values, 'late_out_hours', 16),
});

/** The break a length of work wants, in minutes: work is counted without its breaks. `over` lets that many minutes pass first. */
export function breakWanted(worked: number, numbers: WorkNumbers, over = 0): number {
  if (worked > numbers.break2After * 60 + over) return numbers.break2Minutes;
  if (worked > numbers.break1After * 60 + over) return numbers.break1Minutes;
  return 0;
}

/** The minutes of break that count for the rule: the pieces long enough. */
export const breakCounted = (pieces: readonly number[], numbers: WorkNumbers): number => pieces.filter((piece) => piece >= numbers.breakPiece).reduce((sum, piece) => sum + piece, 0);
