import { describe, expect, it } from 'vitest';

import { momentOf, writtenOf } from './times.ts';

describe('a moment out of a row', () => {
  it('is what a calendar says, over leap years and centuries', () => {
    for (let day = Date.UTC(1999, 0, 1, 13, 5, 7); day < Date.UTC(2101, 0, 1); day += 86_400_000 * 7 + 3_723_457) expect([momentOf(new Date(day).toISOString()), writtenOf(day)], new Date(day).toISOString()).toEqual([day, new Date(day).toISOString()]);
  });
  it('reads each way the databases write it', () => {
    const at = Date.UTC(2028, 1, 29, 8, 0, 1);
    for (const text of ['2028-02-29T08:00:01Z', '2028-02-29 08:00:01', '2028-02-29T08:00:01.000Z', '2028-02-29 08:00:01+00', '2028-02-29T10:00:01+02:00', '2028-02-29 03:30:01-0430']) expect(momentOf(text), text).toBe(at);
    expect([momentOf('2028-02-29 08:00:01.25'), momentOf('2028-02-29'), momentOf(at)]).toEqual([at + 250, Date.UTC(2028, 1, 29), at]);
  });
  it('is none where nothing or nonsense is written', () => {
    for (const value of [null, undefined, '', 'soon', '2028-13-01', {}, true]) expect(momentOf(value)).toBeNull();
  });
});
