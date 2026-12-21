/**
 * The `subscription-provider@1` conformance suite, run against the memberships
 * half and the fake GoCardless, whose first debit is confirmed at once here so
 * that the suite need not wait. Its driver moves the clock to charge a period.
 */
import { subscriptionProviderConformance } from '@adminium/add-on-host/testing';

import { createGocardlessSubscriptions } from './subscriptions.ts';
import { DAY_MS } from './terms.ts';
import { createFakeGocardless } from './testing/fake-gocardless.ts';

const credentials = { access_token: 'made-up-token-for-the-suite', webhook_secret: 'made-up-secret-for-the-suite' };
let clock = Date.now();
const now = () => clock;
const gocardless = createFakeGocardless({ now, token: credentials.access_token, secret: credentials.webhook_secret, instant: true });

subscriptionProviderConformance({
  name: 'Bank debit payments (GoCardless)',
  make: () => createGocardlessSubscriptions({ http: gocardless.http, credentials, mode: 'test' }, { now }),
  credentials,
  mode: 'test',
  capabilities: { customers: false, cancelAtPeriodEnd: true, resume: false, changeNow: false, changeNeedsApproval: false, portal: false, endSignup: true },
  plan: { productKey: 'members', planKey: 'gold', name: 'Gold', amount: '12.00', currency: 'EUR', interval: 'month', intervalCount: 1, maxCycles: null },
  upgradeAmount: '20.00',
  unrepresentableAmount: '12.005',
  email: 'member@example.test',
  successUrl: 'https://club.example.test/join/done',
  cancelUrl: 'https://club.example.test/join',
  now,
  driver: {
    completeSignup: async (ref, outcome) => gocardless.finish(ref, outcome),
    renew: async (ref, outcome) => {
      gocardless.bank(ref, outcome === 'succeeds' ? 'confirmed' : 'failed');
      clock = gocardless.nextDay(ref) + 3 * DAY_MS;
      gocardless.catchUp();
    },
    latestDelivery: async (about) => {
      const event = gocardless.newest(about.subscriptionRef);
      return event === null ? null : gocardless.deliver([event]);
    },
  },
});
