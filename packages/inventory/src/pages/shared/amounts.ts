/**
 * AMOUNTS A SCREEN ADDS UP TO SAY WHAT WILL HAPPEN.
 *
 * What Adminium decided is shown from the saved row. Before a tap a screen
 * also says what the tap will do, and that is a sum over rows it has read:
 * whole numbers of thousandths, the finest an amount is kept in, so nothing
 * is rounded on the way. None of it is ever sent.
 */
export const milli = (value: unknown): number => (value === null || value === undefined || value === '' ? 0 : Math.round(Number(value) * 1000));

/** Thousandths as a person reads them, in the reader's language: no padding zeros. */
export const amount = (thousandths: number, locale: string): string => new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(thousandths / 1000);

/** The same with its sign, for a list of what came and went. */
export const signed = (thousandths: number, locale: string): string => `${thousandths > 0 ? '+' : thousandths < 0 ? '\u2212' : ''}${amount(Math.abs(thousandths), locale)}`;

/** An amount with its unit, for a sentence or a button. What is counted by the piece is only its number: "12", never "12 each". */
export const measured = (figure: string, unit: string): string => (unit === '' || unit === 'each' ? figure : `${figure} ${unit}`);

export const text = (value: unknown): string => (value === null || value === undefined ? '' : String(value));
export const yes = (value: unknown): boolean => value === true || value === 1 || value === '1' || value === 'true';
