/**
 * THE FILE THAT DECIDES.
 *
 * Adminium asks this add-on one question, inside the save that needs the
 * answer: which lines does this payment, this money event, this payout make?
 * It is a plain function of what it is handed: nothing is read from anywhere,
 * no clock is looked at, and the same input always gives the same answer.
 * Adminium reads, checks the answer and writes; this file only decides.
 */
import { rows } from './rows.ts';

export default { rows };
