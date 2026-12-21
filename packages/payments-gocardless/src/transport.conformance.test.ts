/**
 * The `payment-provider@1` conformance suite, run against the payment half and
 * the fake GoCardless. The driver sets the debit up as the payer does and then,
 * because a debit is taken in two steps, takes the engine's own: `complete`.
 */
import { paymentProviderConformance, type PaymentAmountCase } from '@adminium/add-on-host/testing';

import { createFakeGocardless } from './testing/fake-gocardless.ts';
import { createGocardlessProvider } from './transport.ts';

const credentials = { access_token: 'made-up-token-for-the-suite', webhook_secret: 'made-up-secret-for-the-suite' };
const now = () => Date.now();
const gocardless = createFakeGocardless({ now, token: credentials.access_token, secret: credentials.webhook_secret });
const make = () => createGocardlessProvider({ http: gocardless.http, credentials, mode: 'test' }, { now });

const AMOUNTS: readonly PaymentAmountCase[] = [
  { amount: '120.00', currency: 'EUR', expect: 'exact' },
  { amount: '120.005', currency: 'EUR', expect: 'refused' },
  { amount: '0.30', currency: 'EUR', expect: 'exact' },
  { amount: '45.50', currency: 'GBP', expect: 'exact' },
  { amount: '12000', currency: 'JPY', expect: 'refused' },
  { amount: '20.00', currency: 'USD', expect: 'refused' },
];

const debit = async (ref: string): Promise<string> => {
  gocardless.finish(ref);
  const state = await make().complete(ref, `${ref}:capture:0`);
  if (!state.ok || state.paymentRef === null) throw new Error('no debit was asked for');
  return state.paymentRef;
};

paymentProviderConformance({
  name: 'Bank debit payments (GoCardless)',
  make,
  credentials,
  mode: 'test',
  payable: { reference: 'OR-1042', description: 'Pack of ten', amount: '120.00', currency: 'EUR', customerEmail: 'mia@example.test', locale: 'de-DE' },
  methods: ['direct_debit'],
  amounts: AMOUNTS,
  successUrl: 'https://pay.example.test/pay/return',
  cancelUrl: 'https://pay.example.test/pay/cancel',
  driver: {
    pay: async (ref, outcome) => {
      gocardless.move(await debit(ref), outcome === 'succeeds' ? 'confirmed' : 'failed');
    },
    payLate: async (ref) => {
      await debit(ref);
    },
    settle: async (ref) => {
      const state = await make().status(ref);
      if (state.ok) gocardless.move(state.paymentRef!, 'confirmed');
    },
    failRefund: async (ref) => {
      gocardless.moveRefund(ref, 'bounced', 'failed');
    },
    latestDelivery: async (ref) => {
      const event = gocardless.newest(ref);
      return event === null ? null : gocardless.deliver([event]);
    },
  },
});
