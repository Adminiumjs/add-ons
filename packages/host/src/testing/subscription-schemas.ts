/**
 * The `subscription-provider@1` Zod validators, COPIED from
 * `@adminium/add-on-contracts` (`src/subscription-provider.ts`) alongside the
 * types in `../contracts/subscription-provider.ts`. Test-only, like `schemas.ts`.
 */

import { z } from 'zod';

import {
  PERIOD_KINDS,
  PERIOD_STATES,
  PORTAL_WARNINGS,
  SIGNUP_STATUSES,
  SUBSCRIPTION_EVENT_KINDS,
  SUBSCRIPTION_PAUSERS,
  SUBSCRIPTION_STATUSES,
} from '../contracts/subscription-provider.ts';
import { credentialCheckSchema, currencyCodeSchema, decimalAmountSchema, paidWithSchema, refundStateSchema } from './payment-schemas.ts';

const ref = z.string().min(1).max(255);

const epochMs = z.number().int().nonnegative();

const url = z.string().url().max(2048);

export const customerEnsuredSchema = z
  .object({ ok: z.literal(true), customerRef: ref.nullable(), livemode: z.boolean() })
  .strict();

export const priceEnsuredSchema = z
  .object({ ok: z.literal(true), productRef: ref, priceRef: ref, cyclesEnforced: z.boolean(), livemode: z.boolean() })
  .strict();

export const signupStartedSchema = z
  .object({ ok: z.literal(true), signupRef: ref, url, expiresAt: epochMs.nullable() })
  .strict();

export const signupStateSchema = z
  .object({
    ok: z.literal(true),
    signupRef: ref,
    status: z.enum(SIGNUP_STATUSES),
    membershipId: ref.nullable(),
    subscriptionRef: ref.nullable(),
    customerRef: ref.nullable(),
    livemode: z.boolean(),
  })
  .strict()
  .refine((state) => state.status !== 'completed' || state.subscriptionRef !== null, 'a completed sign-up names its subscription');

/**
 * A quantity as the provider reports it. Adminium asks for 1 to 10,000; one
 * set in the provider's dashboard may be anything, and is read, not refused.
 */
const reportedQuantity = z.number().int().min(0).max(1_000_000);

export const pendingChangeSchema = z
  .object({
    priceRef: ref,
    quantity: reportedQuantity,
    waitsFor: z.enum(['payment', 'approval']),
    expiresAt: epochMs.nullable(),
  })
  .strict();

export const subscriptionStateSchema = z
  .object({
    ok: z.literal(true),
    subscriptionRef: ref,
    status: z.enum(SUBSCRIPTION_STATUSES),
    membershipId: ref.nullable(),
    customerRef: ref.nullable(),
    priceRef: ref,
    quantity: reportedQuantity,
    unitAmount: decimalAmountSchema.nullable(),
    currency: currencyCodeSchema,
    currentPeriodStart: epochMs.nullable(),
    currentPeriodEnd: epochMs.nullable(),
    firstChargeAt: epochMs.nullable(),
    cancelAtPeriodEnd: z.boolean(),
    cancelAt: epochMs.nullable(),
    pausedBy: z.enum(SUBSCRIPTION_PAUSERS).nullable(),
    failedAttempts: z.number().int().min(0).max(1000),
    discounted: z.boolean(),
    foreign: z.boolean(),
    delayedMethod: z.boolean(),
    pendingChange: pendingChangeSchema.nullable(),
    endedAt: epochMs.nullable(),
    livemode: z.boolean(),
  })
  .strict()
  .refine((state) => (state.currentPeriodStart === null) === (state.currentPeriodEnd === null), 'a period has both ends')
  .refine(
    (state) => state.currentPeriodStart === null || state.currentPeriodEnd === null || state.currentPeriodEnd > state.currentPeriodStart,
    'a period ends after it starts',
  )
  .refine((state) => (state.status === 'paused') === (state.pausedBy !== null), 'a paused subscription says who paused it')
  .refine((state) => (state.status === 'ended') === (state.endedAt !== null), 'an ended subscription says when');

export const subscriptionPeriodSchema = z
  .object({
    periodRef: ref,
    kind: z.enum(PERIOD_KINDS),
    state: z.enum(PERIOD_STATES),
    amount: decimalAmountSchema,
    currency: currencyCodeSchema,
    joiningFee: decimalAmountSchema.nullable(),
    start: epochMs,
    end: epochMs,
    chargeRef: ref.nullable(),
    paidWith: paidWithSchema.nullable(),
    paidAt: epochMs.nullable(),
    failureMessage: z.string().max(2000).nullable(),
  })
  .strict()
  .refine((period) => (period.kind === 'fee' ? period.end === period.start : period.end > period.start), 'a period ends after it starts; a fee pays for no time')
  .refine((period) => period.state !== 'paid' || period.paidAt !== null, 'a paid period says when')
  .refine((period) => !/^0+(\.0+)?$/.test(period.amount), 'a zero-amount period is left out');

export const subscriptionPeriodsSchema = z
  .object({
    ok: z.literal(true),
    periods: z.array(subscriptionPeriodSchema).max(100),
    cursor: z.string().max(1024).nullable(),
    more: z.boolean(),
    livemode: z.boolean(),
  })
  .strict();

export const changeMadeSchema = z
  .object({ ok: z.literal(true), subscription: subscriptionStateSchema, approveUrl: url.nullable(), differenceRef: ref.nullable() })
  .strict();

export const changePreviewSchema = z
  .object({ ok: z.literal(true), amount: decimalAmountSchema, currency: currencyCodeSchema, periodEnd: epochMs })
  .strict();

export const portalEnsuredSchema = z
  .object({
    ok: z.literal(true),
    configurationRef: ref.nullable(),
    defaultWarnings: z.array(z.enum(PORTAL_WARNINGS)).max(PORTAL_WARNINGS.length),
  })
  .strict();

export const manageLinkSchema = z.object({ ok: z.literal(true), url: url.nullable() }).strict();

export const subscriptionEventSchema = z
  .object({
    ok: z.literal(true),
    eventId: ref,
    type: z.string().min(1).max(120),
    kind: z.enum(SUBSCRIPTION_EVENT_KINDS),
    signupRef: ref.nullable(),
    subscriptionRef: ref.nullable(),
    membershipId: ref.nullable(),
    periodRef: ref.nullable(),
    chargeRef: ref.nullable(),
    refundRef: ref.nullable(),
    declined: z.boolean(),
    dispute: z
      .object({
        status: z.enum(['open', 'won', 'lost', 'closed']),
        amount: decimalAmountSchema.nullable(),
        currency: currencyCodeSchema.nullable(),
        openedAt: epochMs.nullable().optional(),
      })
      .strict()
      .optional(),
    livemode: z.boolean(),
    occurredAt: epochMs,
  })
  .strict();

export const subscriptionMissedEventsSchema = z
  .object({
    ok: z.literal(true),
    events: z.array(subscriptionEventSchema).max(500),
    cursor: z.string().max(1024).nullable(),
    more: z.boolean(),
  })
  .strict();

export const SUBSCRIPTION_ANSWER_SCHEMAS = {
  checkCredentials: credentialCheckSchema,
  ensureCustomer: customerEnsuredSchema,
  ensurePrice: priceEnsuredSchema,
  startSignup: signupStartedSchema,
  signupStatus: signupStateSchema,
  endSignup: signupStateSchema,
  status: subscriptionStateSchema,
  periods: subscriptionPeriodsSchema,
  cancel: subscriptionStateSchema,
  undoCancel: subscriptionStateSchema,
  pause: subscriptionStateSchema,
  resume: subscriptionStateSchema,
  changePrice: changeMadeSchema,
  previewChange: changePreviewSchema,
  refund: refundStateSchema,
  refundStatus: refundStateSchema,
  ensurePortal: portalEnsuredSchema,
  manageLink: manageLinkSchema,
  readEvent: subscriptionEventSchema,
  listMissedEvents: subscriptionMissedEventsSchema,
} as const;

export type SubscriptionCall = keyof typeof SUBSCRIPTION_ANSWER_SCHEMAS;

/** Every call of the half, in the order above: the conformance suite and the engine's guard walk it. */
export const SUBSCRIPTION_CALLS = Object.keys(SUBSCRIPTION_ANSWER_SCHEMAS) as readonly SubscriptionCall[];
