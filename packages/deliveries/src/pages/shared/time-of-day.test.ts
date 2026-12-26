/** One clock on every screen: the office, the vans and the phone write the same time the same way, in every language. */
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { clockOf, windowOf } from '../driver/clock.ts';
import { sayIn as office } from '../office/common/say.ts';
import { sayIn as vans } from '../vans/common/say.ts';

const LANGUAGES = ['en-US', 'de-DE', 'da-DK', 'fr-FR', 'cs-CZ', 'ar-EG', 'zh-CN', 'zh-TW'];
const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const at = (hours: number, minutes: number): number => new Date(2027, 2, 11, hours, minutes).getTime();
const filesIn = (folder: string): string[] => readdirSync(folder, { withFileTypes: true }).flatMap((one) => (one.isDirectory() ? filesIn(join(folder, one.name)) : /(?<!\.test)\.tsx?$/.test(one.name) ? [join(folder, one.name)] : []));

describe('the time of day', () => {
  it.each(LANGUAGES)('is the same on every screen in %s', (locale) => {
    const [desk, yard] = [office(locale, ZONE), vans(locale, ZONE, '2027-03-11')];
    for (const [hours, minutes, typed] of [[0, 30, '00:30'], [8, 5, '08:05'], [14, 0, '14:00']] as const) {
      const phone = clockOf(at(hours, minutes), locale);
      expect(desk.time(at(hours, minutes))).toBe(phone);
      expect(yard.time(typed)).toBe(phone);
      expect(desk.moment(at(hours, minutes))).toContain(phone);
      const window = windowOf(at(hours, minutes), at(23, 0), locale);
      expect(desk.span(at(hours, minutes), at(23, 0))).toBe(window);
      expect(yard.span(typed, '23:00')).toBe(window);
    }
  });
  it('has 24 hours in English too', () => {
    const say = office('en-US', ZONE);
    expect([say.time(at(8, 5)), say.time(at(14, 0)), say.time(at(0, 30))]).toEqual(['08:05', '14:00', '00:30']);
  });
  it('says the day of each end of a window over midnight', () => {
    expect(office('en-US', ZONE).span(at(22, 0), at(25, 0))).toBe('Thu, Mar 11, 22:00 – Fri, Mar 12, 01:00');
  });
  it('is written by no screen in a way of its own', () => {
    const own = ['src/pages', 'demo'].flatMap((folder) => filesIn(resolve(process.cwd(), folder))).filter((file) => !file.includes(`${join('demo', 'dist')}`) && /hour: '(numeric|2-digit)'|timeStyle|formatRange|toLocaleTimeString/.test(readFileSync(file, 'utf8')));
    expect(own).toEqual([]);
  });
});
