/** Why a phone's message stands beside the stop and not on it. The first four are refusals. */
export const LATE_WHY = {
  already: 'Somebody else had said what became of this stop',
  moved: 'The round or the stop was no longer with this driver',
  over: 'The round had ended',
  other: 'Adminium did not take it',
  mistake: 'Handed over was pressed by mistake',
  not_after_all: 'Not handed over after all',
};
/** The two that take the driver's own hand-over back: the stop is in doubt until the office answers. */
const TAKES_BACK: readonly unknown[] = ['mistake', 'not_after_all'];
export const saysTakenBack = (why: unknown): boolean => TAKES_BACK.includes(why);
