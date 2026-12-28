/**
 * THE TWO SETS OF NUMBERS TO START FROM. Each is a starting point somebody at
 * the business looks at and changes; neither is legal advice, and every place
 * they are offered says so (`ADVICE_IS_NONE`). A column the law of a country
 * says nothing about gets the number that never warns, and is named here.
 *
 * Germany: working hours act §3 to §5 and §11, young workers act §8, §11 to
 * §15, part-time act §12. United Kingdom: working time rules as GOV.UK gives
 * them (rest breaks, weekly hours, young workers, night work), read 2026-12-25.
 */
export type PresetKey = 'de' | 'uk';

/** The word that goes with every set of numbers: its key among the week's words, and its English. */
export const ADVICE_IS_NONE = { key: 'week.numbers.advice', english: 'A starting point, not legal advice. Please check these numbers for your business.' } as const;

/** By the names of the settings' own columns. */
export const PRESETS: Readonly<Record<PresetKey, Readonly<Record<string, number | string>>>> = {
  de: {
    day_hours: 8,
    day_hours_most: 10,
    week_hours: 48,
    rest_hours: 11,
    break_1_after: 6,
    break_1_minutes: 30,
    break_2_after: 9,
    break_2_minutes: 45,
    break_piece: 15,
    longest_without_break: 6,
    y_day_hours: 8,
    y_day_with_breaks: 10,
    y_week_hours: 40,
    y_week_days: 5,
    y_rest_hours: 12,
    y_break_1_after: 4.5,
    y_break_1_minutes: 30,
    y_break_2_after: 6,
    y_break_2_minutes: 60,
    y_longest_without_break: 4.5,
    y_from: '06:00',
    y_to: '20:00',
    notice_days: 4,
  },
  uk: {
    // No limit for one day: what eleven hours of rest leave of it.
    day_hours: 13,
    day_hours_most: 13,
    week_hours: 48,
    rest_hours: 11,
    break_1_after: 6,
    break_1_minutes: 20,
    // No longer break after more hours: the same one, after a day's length.
    break_2_after: 24,
    break_2_minutes: 20,
    // One break without interruption.
    break_piece: 20,
    longest_without_break: 6,
    y_day_hours: 8,
    // Nothing is said about a day with its breaks: what twelve hours of rest leave of it.
    y_day_with_breaks: 12,
    y_week_hours: 40,
    // Two days off a week.
    y_week_days: 5,
    y_rest_hours: 12,
    y_break_1_after: 4.5,
    y_break_1_minutes: 30,
    y_break_2_after: 24,
    y_break_2_minutes: 30,
    y_longest_without_break: 4.5,
    y_from: '06:00',
    y_to: '22:00',
    // No term is in force; a business that promises one types it.
    notice_days: 0,
  },
};
