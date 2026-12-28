/** The suite as it was last published. `npm run conformance` takes the one of a checkout. */
import { accountingProviderConformance } from '@adminium/add-on-contracts/testing/accounting-provider';

import { options } from './testing/conformance.ts';

// The published words do not have `PLAN_LIMIT` and `SETTING_NEEDED` yet.
accountingProviderConformance(options as Parameters<typeof accountingProviderConformance>[0]);
