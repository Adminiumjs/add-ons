/**
 * The `subscription-provider@1` conformance suite, run against the memberships
 * half and the fake PayPal's subscriptions (`testing/fake-billing.ts`), with a
 * driver that approves the sign-up and charges the next period the way the
 * sandbox's own buyer and PayPal would.
 */
import { X509Certificate } from 'node:crypto';

import { subscriptionProviderConformance } from '@adminium/add-on-host/testing';

import { createPaypalSubscriptions } from './subscriptions.ts';
import { testChain } from './testing/certs.ts';
import { createFakePaypal } from './testing/fake-paypal.ts';

const credentials = { client_id: 'AconformanceMembers01', client_secret: 'EconformanceMembers01', webhook_id: 'WH0MEMBERS' };
// PayPal keeps times in whole seconds: the clock the suite and the half read is held to them.
const now = () => Math.floor(Date.now() / 1000) * 1000;
const chain = testChain();
const paypal = createFakePaypal({ now, clientId: credentials.client_id, clientSecret: credentials.client_secret, certPem: chain.chainPem, signingKeyPem: chain.leafKeyPem });
const trust = { anchors: [new X509Certificate(chain.rootPem)], intermediates: [] };

subscriptionProviderConformance({
  name: 'Wallet payments (PayPal subscriptions)',
  make: () => createPaypalSubscriptions({ http: paypal.http, credentials, mode: 'test' }, { now, trust }),
  credentials,
  mode: 'test',
  capabilities: { customers: false, cancelAtPeriodEnd: false, resume: false, changeNow: false, changeNeedsApproval: true, portal: false, endSignup: false },
  plan: { productKey: 'members', planKey: 'gold', name: 'Gold', amount: '12.00', currency: 'EUR', interval: 'month', intervalCount: 1, maxCycles: null },
  upgradeAmount: '20.00',
  unrepresentableAmount: '12.005',
  email: 'member@example.test',
  successUrl: 'https://club.example.test/join/done',
  cancelUrl: 'https://club.example.test/join',
  now,
  driver: {
    completeSignup: async (ref, outcome) => paypal.billing.completeSignup(ref, outcome),
    renew: async (ref, outcome) => paypal.billing.renew(ref, outcome),
    approveChange: async (ref) => paypal.billing.approveChange(ref),
    latestDelivery: async (about) => {
      const event = paypal.billing.latestEventAbout(about.subscriptionRef ?? about.signupRef ?? '');
      return event === null ? null : paypal.deliveryFor(event, credentials.webhook_id);
    },
  },
});
