/**
 * The `subscription-provider@1` conformance suite, run against the memberships
 * half and the fake Stripe's billing half (`testing/fake-billing.ts`), with a
 * driver that pays the sign-up page and bills the next period the way Stripe's
 * own test tools do.
 */
import { subscriptionProviderConformance } from '@adminium/add-on-host/testing';

import { createStripeSubscriptions } from './subscriptions.ts';
import { createFakeStripe } from './testing/fake-stripe.ts';

const credentials = { secret_key: 'rk_test_conformance0002', webhook_secret: 'whsec_conformance000000002' };
// Stripe keeps times in whole seconds: the clock the suite and the half read is held to them.
const now = () => Math.floor(Date.now() / 1000) * 1000;
const stripe = createFakeStripe({ now });

subscriptionProviderConformance({
  name: 'Card payments (Stripe Billing)',
  make: () => createStripeSubscriptions({ http: stripe.http, credentials, mode: 'test' }, { now }),
  credentials,
  mode: 'test',
  capabilities: { customers: true, cancelAtPeriodEnd: true, resume: true, changeNow: true, changeNeedsApproval: false, portal: true, endSignup: true },
  plan: { productKey: 'members', planKey: 'gold', name: 'Gold', amount: '12.00', currency: 'EUR', interval: 'month', intervalCount: 1, maxCycles: null },
  upgradeAmount: '20.00',
  unrepresentableAmount: '12.005',
  email: 'member@example.test',
  successUrl: 'https://club.example.test/join/done',
  cancelUrl: 'https://club.example.test/join',
  now,
  driver: {
    completeSignup: async (ref, outcome) => stripe.billing.completeSignup(ref, outcome),
    renew: async (ref, outcome) => stripe.billing.renew(ref, outcome),
    latestDelivery: (about) => stripe.billing.latestDelivery(about, credentials.webhook_secret),
  },
});
