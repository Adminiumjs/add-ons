/** The suite of the checkout in ADMINIUM_REPO: what the next release will ask. */
// @ts-expect-error -- the config says where it is.
import { accountingProviderConformance } from 'adminium-conformance';

import { options } from '../testing/conformance.ts';

(accountingProviderConformance as (options: unknown) => void)(options);
