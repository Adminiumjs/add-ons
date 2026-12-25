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
import { all, eq, oneOf, type Doc } from '../manifest/build.ts';
import { MANY_AHEAD, STAGE } from '../shared/stages.ts';

/** How a stop ended, as its customer reads it: by how it was handed over, or by the reason it was not. */
export const ENDS = {
  door: 'Handed over at the door',
  neighbour: 'Left with a neighbour',
  left: 'Left at your address',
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

/** Each value with its English. A number and "-b": so many before; a stage and "-s": no more to say than that; a word and "!": how it ended. */
export const NEWS: Readonly<Record<string, string>> = {
  ...Object.fromEntries(Array.from({ length: MANY_AHEAD + 1 }, (_, count) => [`${count}-b`, ahead(count)])),
  [`${STAGE.stopped}-s`]: 'The business called it off',
  [`${STAGE.onVan}-s`]: 'On the van',
  [`${STAGE.delivered}-s`]: 'Handed over',
  [`${STAGE.failed}-s`]: OTHER_END.other,
  ...Object.fromEntries(Object.entries(ENDS).map(([how, words]) => [`${how}!`, words])),
};

const stage: Doc = { join: ['stage', '-s'] };
const ended: Doc = { join: ['outcome', '!'] };
// A condition takes eight at most.
const known: Doc = { or: [oneOf('outcome', 'door', 'neighbour', 'left', 'counter'), oneOf('outcome', ...Object.keys(ENDS).slice(4))] };
export const news: Doc = {
  if: [
    eq('stage', STAGE.stopped),
    stage,
    {
      if: [
        all(eq('stage', STAGE.onVan), eq('run_state', 'out')),
        { if: [{ isNull: 'before' }, stage, { join: ['before', '-b'] }] },
        { if: [known, ended, { if: [oneOf('state', 'delivered', 'failed'), stage, ended] }] },
      ],
    },
  ],
};

/** The same moment, or neither: hours are counted forwards only, so none or fewer is none. */
const kept = (told: string, now: string): Doc => ({ or: [{ lte: [{ hoursBetween: [told, now] }, 0] }, all({ isNull: told }, { isNull: now })] });
/** 1 where the day or the window is another than its customer was told. A window that was over as the round was let out is news to nobody. */
export const dayNews: Doc = {
  if: [{ gt: [{ hoursBetween: ['window_to', 'released_at'] }, 0] }, 0, { if: [all({ lte: [{ daysBetween: ['told_day', 'run_day'] }, 0] }, kept('told_from', 'window_from'), kept('told_to', 'window_to')), 0, 1] }],
};
