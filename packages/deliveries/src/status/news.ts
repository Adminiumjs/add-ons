/**
 * THE LINE UNDER THE STEPS of the customer's page: "3 stops before yours",
 * "Left with a neighbour", "Nobody opened the door". One column, worked out
 * from the row, whose value is a word of this list: the page and the mails
 * say it in the reader's language.
 *
 * HOW FINE IT IS. Whoever holds the link may look every minute. The number
 * then goes down by one as some stop before theirs ends, and that is all: not
 * whose, not where, not how it ended, nor whether one was called off. Above
 * ten it does not move at all, and before the van has left there is none.
 */
import { all, any, eq, oneOf, type Doc } from '../manifest/build.ts';
import { MANY_AHEAD, STAGE } from '../shared/stages.ts';

/** How a stop ended, as its customer reads it: by how it was handed over, or by the reason it was not. */
export const ENDS = {
  door: 'Handed over at the door',
  neighbour: 'Left with a neighbour',
  left: 'Left at your address',
  left_garage: 'Left at the garage door',
  left_terrace: 'Left on the terrace',
  left_shed: 'Left in the shed',
  counter: 'Collected at the counter',
  nobody_there: 'Nobody opened the door',
  wrong_address: 'We could not find the address',
  refused: 'It was not accepted',
  damaged: 'Something was damaged, so we did not hand it over',
  no_access: 'We could not get in',
  out_of_time: 'We did not get to you in time',
  called_back: 'The business called it back',
} as const;
/** The word for a reason the shop named itself: that one is for its own people. */
export const OTHER_END = { other: 'It could not be handed over' } as const;

const ahead = (count: number): string => (count === 0 ? 'Yours is the next stop' : count === 1 ? '1 stop before yours' : count === MANY_AHEAD ? 'More than 10 stops before yours' : `${count} stops before yours`);

/** Each value with its English. A number and "-b": so many before; a stage and "-s": no more to say than that; and "-d": it was on a round and has no day now; a word and "!": how it ended. */
export const NEWS: Readonly<Record<string, string>> = {
  ...Object.fromEntries(Array.from({ length: MANY_AHEAD + 1 }, (_, count) => [`${count}-b`, ahead(count)])),
  [`${STAGE.stopped}-s`]: 'The business called it off',
  [`${STAGE.onVan}-s`]: 'On the van',
  [`${STAGE.planned}-d`]: 'We will tell you the new day',
  ...Object.fromEntries(Object.entries({ ...ENDS, ...OTHER_END }).map(([how, words]) => [`${how}!`, words])),
};

const stage: Doc = { join: ['stage', '-s'] };
// Never from `outcome`: that may be a reason in the shop's own words, for its own people.
const ended: Doc = { join: ['ended_how', '!'] };
/** Waits, and nobody gave it a day or a window since it came off its round, where it was on one. */
const dayOpen = all(eq('state', 'waiting'), { isNull: 'again_said' }, { isNull: 'window_from' });
export const news: Doc = {
  if: [
    eq('stage', STAGE.stopped),
    stage,
    { if: [all(eq('stage', STAGE.onVan), eq('run_state', 'out')), { if: [{ isNull: 'before' }, stage, { join: ['before', '-b'] }] }, { if: [dayOpen, { if: [{ isNull: 'placed_at' }, ended, { join: ['stage', '-d'] }] }, ended] }] },
  ],
};

/** The same moment, or neither: hours are counted forwards only, so none or fewer is none. */
const kept = (told: string, now: string): Doc => ({ or: [{ lte: [{ hoursBetween: [told, now] }, 0] }, all({ isNull: told }, { isNull: now })] });
/** 1 where the day or the window is another than its customer was told. A window that was over as the round was let out is news to nobody. */
export const dayNews: Doc = {
  // Told that nobody comes, or its day gone by: whatever day it has now is new.
  if: [{ gt: [{ hoursBetween: ['window_to', 'released_at'] }, 0] }, 0, { if: [all({ isNull: 'told_off' }, { lte: [{ daysBetween: ['told_day', 'run_day'] }, 0] }, kept('told_from', 'window_from'), kept('told_to', 'window_to')), 0, 1] }],
};

/** A stop nobody touched is put away by itself so long after its day: that is news to nobody. */
const LONG_AGO_HOURS = 1000;
/**
 * 1 where its customer was told a day, nobody comes on it, and they do not know: called off, called back, or off its
 * round. On another round, let out or not yet, it is no news of this kind: the mail with the day says that one. What
 * happened at the door since they were told says more than this could.
 */
export const offNews: Doc = {
  if: [
    any({ isNull: 'told_at' }, { gte: [{ hoursBetween: ['told_at', 'ended_heard_at'] }, 0] }, { gte: [{ hoursBetween: ['told_at', 'closes_at'] }, LONG_AGO_HOURS] }, eq('told_off', 'said')),
    0,
    { if: [any(oneOf('state', 'withdrawn', 'cancelled'), all({ isNull: 'told_off' }, any(eq('state', 'waiting'), all(eq('recalled', true), oneOf('state', 'planned', 'on_way'))))), 1, 0] },
  ],
};
