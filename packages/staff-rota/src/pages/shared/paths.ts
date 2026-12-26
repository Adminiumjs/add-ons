/** Where each screen of this add-on lives in the dashboard. */
const at = (ref: string): string => `/add-ons/staff-rota/staff-rota-${ref}`;

export const ME = at('me');
export const WEEK = at('week');
export const REQUESTS = at('requests');
export const CLEAR_UP = at('clear-up');
export const HOURS = at('hours');
export const PAY_FILE = at('pay-file');
export const PEOPLE = at('people');
export const TABLETS = at('tablets');
export const SETTINGS = at('settings');
export const OLD_HOURS = at('old-hours');
/** The generated lists. */
export const PLACES = '/p/staff-rota-places';
export const JOBS = '/p/staff-rota-jobs';
export const SHIFT_TEMPLATES = '/p/staff-rota-shift-templates';
export const MESSAGES = '/p/staff-rota-messages';
/** What follows a screen's own address: `<screen>/<rest>`. */
export const under = (screen: string, ...parts: readonly string[]): string => [screen, ...parts.map(encodeURIComponent)].join('/');
