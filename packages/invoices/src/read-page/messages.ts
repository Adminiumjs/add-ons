/** This page's own words, handed to the host: the section `read` of the staff's words, in every language. */
import { registerMessages } from '@adminium/add-on-contracts/runtime/app';

import WORDS from '../../translations/staff/read.section';

export { WORDS };
export const t = registerMessages('invoices', WORDS);
