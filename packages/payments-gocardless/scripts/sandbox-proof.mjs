#!/usr/bin/env node
/**
 * THIS ADD-ON AGAINST A REAL GOCARDLESS SANDBOX ACCOUNT.
 *
 *   npm run build
 *   node --env-file=<a file of yours> scripts/sandbox-proof.mjs
 *
 * The file holds `GOCARDLESS_SANDBOX_TOKEN`: an access token of a SANDBOX
 * account, with read-write access. Refunds must be switched on in it. Nothing
 * of the token is ever printed, and a live token is refused.
 *
 * It drives the BUILT file (`dist/server.js`), the way the engine does, once
 * in euros (SEPA) and once in pounds (Bacs), and moves the bank along with the
 * scenario simulators GoCardless has. It sets each debit up through the API
 * with a made-up payer and the test bank details GoCardless publishes. With
 * `--page` it prints the address of each payer's page instead, and waits ten
 * minutes for you to finish it.
 *
 * A REFUND needs a second run: GoCardless gives nothing back until seven days
 * after the charge. A run leaves one paid payment behind, and a run three weeks
 * later gives it back.
 *
 * It cancels every mandate it made but that one. Exit code 0: everything held.
 */
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const API = 'https://api-sandbox.gocardless.com';
const DAY_MS = 86_400_000;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** Every check, over a built server file, an HTTP client and a way to move the bank along. */
export async function prove({ module, http, token, simulate, finish, say, pause = wait, now = () => Date.now() }) {
  const credentials = { access_token: token, webhook_secret: 'not-used-by-this-script' };
  /** The next call that matches is not made: it is answered as by a GoCardless that is away. */
  let lost = null;
  const shaky = async (url, init = {}) => {
    if (lost === null || !lost.test(`${init.method ?? 'GET'} ${new URL(url).pathname}`)) return http(url, init);
    lost = null;
    return { status: 503, headers: { get: () => null }, text: async () => '{"error":{"message":"Away","errors":[]}}' };
  };
  const members = () => module.createSubscriptionProvider({ http: shaky, credentials, mode: 'test' });
  const payments = () => module.createPaymentProvider({ http, credentials, mode: 'test' });
  const run = `proof-${now().toString(36)}`;
  const tally = { passed: 0, failed: 0, skipped: 0 };
  const raw = async (path) => {
    const answer = await http(`${API}${path}`, { method: 'GET', headers: { authorization: `Bearer ${token}`, 'GoCardless-Version': '2015-07-06', accept: 'application/json' } });
    return JSON.parse(await answer.text());
  };
  const ok = (answer) => {
    if (answer?.ok === false) throw new Error(`${answer.code}: ${answer.providerMessage}`);
    return answer;
  };
  const hold = (what, condition) => {
    if (!condition) throw new Error(what);
  };
  const check = async (name, work) => {
    try {
      const note = await work();
      tally.passed += 1;
      say(`PASS  ${name}${note === undefined ? '' : `  (${note})`}`);
      return true;
    } catch (error) {
      tally.failed += 1;
      say(`FAIL  ${name}: ${String(error?.message ?? error).split(token).join('[the token]')}`);
      return false;
    }
  };
  const asked = (question, answer) => say(`ASKED ${question}: ${answer}`);
  /** Asks until an answer holds, for a minute. */
  const until = async (read, holds) => {
    for (let tries = 0; ; tries += 1) {
      const answer = ok(await read());
      if (holds(answer) || tries === 20) return answer;
      await pause(3_000);
    }
  };

  const pages = { successUrl: 'https://example.com/done', cancelUrl: 'https://example.com/back' };
  const list = async (path, name) => (await raw(path))[name] ?? [];
  const mandateOf = async (signupRef) => (await raw(`/billing_requests/${signupRef}`)).billing_requests.links.mandate_request_mandate;
  const letGo = async (mandate) => http(`${API}/mandates/${mandate}/actions/cancel`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'GoCardless-Version': '2015-07-06', 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ mandates: {} }) });

  if (!(await check('the token works, and the account may give money back', async () => {
    const answer = ok(await members().checkCredentials());
    hold(`missing: ${answer.missing.join('; ')}`, answer.missing.length === 0);
    hold('a live answer', answer.livemode === false);
  }))) return tally;

  for (const currency of ['EUR', 'GBP']) {
    const scheme = currency === 'GBP' ? 'Bacs' : 'SEPA';
    const mandates = [];
    const price = async (amount, maxCycles = null) => ok(await members().ensurePrice({ productKey: 'proof:members', planKey: 'one', name: 'Proof', amount, currency, interval: 'month', intervalCount: 1, maxCycles, idempotencyKey: `${run}-price` })).priceRef;
    const signup = async (label, more = {}) => ({ priceRef: await price('10.00'), quantity: 1, customerRef: null, customerEmail: `${run}-${currency}-${label}@example.com`, locale: currency === 'GBP' ? 'en-GB' : 'de-DE', firstChargeAt: null, joiningFee: null, ...pages, membershipId: `${run}-${currency}-${label}`, idempotencyKey: `${run}-${currency}-${label}`, ...more });
    const join = async (label, more) => {
      const started = ok(await members().startSignup(await signup(label, more)));
      await finish(started.signupRef, started.url, currency);
      const done = await until(() => members().signupStatus(started.signupRef), (one) => one.status === 'completed');
      hold(`the sign-up is ${done.status}`, done.status === 'completed');
      const mandate = await mandateOf(started.signupRef);
      mandates.push(mandate);
      return { ref: done.subscriptionRef, signupRef: started.signupRef, mandate };
    };
    const periods = (ref) => members().periods(ref, { since: null, cursor: null });
    const firstPeriod = async (ref) => {
      const { periods: rows } = await until(() => periods(ref), (one) => one.periods.length > 0);
      hold('no debit was made', rows.length > 0);
      return rows[0].periodRef;
    };
    /** The news of a payment, from the list the engine reads. */
    const news = async (half, since, holds) => {
      for (let tries = 0; tries < 12; tries += 1) {
        const found = ok(await half().listMissedEvents(`${new Date(since).toISOString()}|`)).events.find(holds);
        if (found !== undefined) return found;
        await pause(3_000);
      }
      return null;
    };
    /** The bank is moved along: a Bacs mandate is active before anything is taken from it, a SEPA one by its first debit. */
    const activate = async (mandate) => {
      if (currency === 'GBP') await simulate('mandate_activated', mandate);
    };

    await check(`${scheme}: a page asked for twice is one sign-up with two pages`, async () => {
      const input = await signup('twice');
      const first = ok(await members().startSignup(input));
      const again = ok(await members().startSignup({ ...input, knownRef: first.signupRef }));
      hold('two sign-ups were made', first.signupRef === again.signupRef);
      hold('an ended page still reads open', ok(await members().endSignup(first.signupRef)).status === 'expired');
      const other = ok(await members().startSignup(input));
      hold('an ended sign-up was handed out again', other.signupRef !== first.signupRef);
      ok(await members().endSignup(other.signupRef));
    });

    const first = now() + 20 * DAY_MS;
    let one = null;
    const joined = await check(`${scheme}: a member who starts later is charged first on that day, with the joining fee`, async () => {
      one = await join('later', { firstChargeAt: first, firstChargeFor: 'start', joiningFee: '5.00' });
      hold('a second subscription was made', ok(await members().signupStatus(one.signupRef)).subscriptionRef === one.ref);
      const state = ok(await members().status(one.ref));
      hold(`it reads ${state.status}`, state.status === 'delayed' && !state.foreign);
      hold('it is charged too early', state.firstChargeAt >= first - DAY_MS);
      const rows = ok(await periods(one.ref)).periods;
      hold('the joining fee is not there once', rows.filter((row) => row.kind === 'fee').length === 1);
      return `first debit ${new Date(state.firstChargeAt).toISOString().slice(0, 10)}`;
    });

    if (joined) {
      await check(`${scheme}: another price is taken from the next debit`, async () => {
        const dearer = await price('12.00');
        const change = ok(await members().changePrice(one.ref, { priceRef: dearer, quantity: 1, when: 'renewal', returnUrl: pages.successUrl, idempotencyKey: `${run}-change` }));
        hold('the price is the old one', change.subscription.priceRef === dearer && change.subscription.unitAmount === '12.00');
      });
      await check(`${scheme}: ended at once before the first day, nothing is ever taken`, async () => {
        hold('it runs on', ok(await members().cancel(one.ref, { at: 'now' })).status === 'ended');
        hold('a debit still waits', ok(await periods(one.ref)).periods.every((row) => row.state !== 'open'));
      });
    }

    await check(`${scheme}: a cancel taken back before the first debit asks for it and the joining fee again`, async () => {
      const early = await join('early', { joiningFee: '5.00' });
      const wanted = async () => ok(await periods(early.ref)).periods.filter((row) => row.state === 'open').map((row) => `${row.kind} ${row.amount} ${row.start}`).join(', ');
      await until(() => periods(early.ref), (answer) => answer.periods.length === 2);
      const before = await wanted();
      ok(await members().cancel(early.ref, { at: 'period_end' }));
      hold('a debit still waits', (await wanted()) === '');
      ok(await members().undoCancel(early.ref));
      hold(`it was ${before} and is ${await wanted()}`, before !== '' && before === (await wanted()));
    });

    /** What still waits to be debited, and what was asked for in all. */
    const waiting = async (ref) => {
      const rows = ok(await periods(ref)).periods;
      return { open: rows.filter((row) => row.state === 'open').map((row) => row.kind).sort().join(' '), rows: rows.length };
    };
    await check(`${scheme}: a joining fee whose call was lost is asked for by the next look, once`, async () => {
      lost = /^POST \/payments$/;
      const half = await join('fee-lost', { joiningFee: '5.00' });
      hold('no call was lost', lost === null);
      ok(await members().status(half.ref));
      const seen = await until(() => periods(half.ref), (answer) => answer.periods.length === 2);
      hold('the joining fee is not there once', seen.periods.filter((row) => row.kind === 'fee' && row.state === 'open').length === 1);
    });

    await check(`${scheme}: a cancel, a pause and their ends, one call of each lost, take nothing that was stopped and nothing twice`, async () => {
      const half = await join('half');
      await firstPeriod(half.ref);
      const twice = async (name, call, work, open, rows) => {
        lost = call;
        const first = await work();
        hold(`${name}: no call was lost`, lost === null);
        hold(`${name}: it was taken for done`, first.ok === false && first.retryable === true);
        ok(await members().status(half.ref));
        const between = await waiting(half.ref);
        ok(await work());
        const after = await waiting(half.ref);
        hold(`${name}: ${between.open || 'nothing'} waited after a look, ${after.open || 'nothing'} of ${after.rows} after asking again`, between.open === '' && after.open === open && after.rows === rows);
      };
      await twice('pause', /cancel$/, () => members().pause(half.ref), '', 1);
      await twice('resume', /^POST \/payments$/, () => members().resume(half.ref, { at: 'renewal', idempotencyKey: `${run}-half` }), 'period', 2);
      await twice('cancel', /^POST \/payments\/.*cancel$/, () => members().cancel(half.ref, { at: 'period_end' }), '', 2);
      await twice('undo', /^POST \/payments$/, () => members().undoCancel(half.ref), 'period', 3);
      lost = /^POST \/payments\/.*cancel$/;
      hold('cancel now: it was taken for done', (await members().cancel(half.ref, { at: 'now' })).ok === false && lost === null);
      hold('it runs on', ok(await members().status(half.ref)).status === 'ended');
      hold('a debit still waits', (await waiting(half.ref)).open === '');
    });

    await check(`${scheme}: the last of a set number of payments, stopped and wanted after all, is asked for once`, async () => {
      const last = await join('last', { priceRef: await price('10.00', 1) });
      await firstPeriod(last.ref);
      ok(await members().cancel(last.ref, { at: 'period_end' }));
      hold('a debit still waits', (await waiting(last.ref)).open === '');
      ok(await members().undoCancel(last.ref));
      ok(await members().status(last.ref));
      const after = await waiting(last.ref);
      hold(`${after.open || 'nothing'} of ${after.rows}`, after.open === 'period' && after.rows === 2);
    });

    await check(`${scheme}: a paid debit that failed late, asked for again and paid, is told as lost and then won`, async () => {
      const bought = await join('again');
      const charge = await firstPeriod(bought.ref);
      await activate(bought.mandate);
      await simulate('payment_late_failure', charge);
      const failed = await until(() => raw(`/payments/${charge}`), (answer) => answer.payments.status === 'failed');
      hold(`the debit is ${failed.payments.status}`, failed.payments.status === 'failed');
      const since = now();
      // For some seconds after a failure GoCardless says that it asks again by itself, on an account that never does.
      let answer = null;
      for (let tries = 0; tries < 10 && answer?.status !== 200; tries += 1) {
        await pause(3_000);
        answer = await http(`${API}/payments/${charge}/actions/retry`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'GoCardless-Version': '2015-07-06', 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ payments: {} }) });
      }
      hold(`GoCardless answered ${answer.status} to asking again${answer.status === 200 ? '' : `: ${(await answer.text()).slice(0, 400)}`}`, answer.status === 200);
      await simulate('payment_confirmed', charge);
      const told = await news(members, since, (event) => event.periodRef === charge && event.type === 'payments.confirmed');
      hold(`it is told as ${told?.kind} ${told?.dispute?.status}`, told?.dispute?.status === 'won');
      ok(await members().cancel(bought.ref, { at: 'now' }));
    });

    let paid = null;
    await check(`${scheme}: a member who starts now: the debit is made and paid`, async () => {
      paid = await join('now');
      paid.charge = await firstPeriod(paid.ref);
      const payment = (await raw(`/payments/${paid.charge}`)).payments;
      asked(`${scheme}: when is a payment made`, `on ${payment.created_at.slice(0, 10)} for ${payment.charge_date}`);
      await activate(paid.mandate);
      const since = now();
      await simulate('payment_paid_out', paid.charge);
      const list = await until(() => periods(paid.ref), (answer) => answer.periods[0]?.state === 'paid');
      hold(`the period is ${list.periods[0]?.state}`, list.periods[0]?.state === 'paid');
      const told = await news(members, since, (event) => event.periodRef === paid.charge && event.type === 'payments.confirmed');
      hold('nobody was told', told !== null && told.kind === 'period' && told.subscriptionRef === paid.ref);
    });

    if (paid?.charge !== undefined) {
      await check(`${scheme}: an end at the paid period's end stops the debits, and is taken back`, async () => {
        const before = (await raw(`/subscriptions/${paid.ref}`)).subscriptions;
        hold('no end', ok(await members().cancel(paid.ref, { at: 'period_end' })).cancelAtPeriodEnd === true);
        hold('it still charges', (await raw(`/subscriptions/${paid.ref}`)).subscriptions.status === 'paused');
        const back = ok(await members().undoCancel(paid.ref));
        hold('it still ends', back.cancelAtPeriodEnd === false && back.status === 'active');
        const after = (await raw(`/subscriptions/${paid.ref}`)).subscriptions;
        hold('its days have moved', before.upcoming_payments[0].charge_date === after.upcoming_payments[0].charge_date);
      });
      await check(`${scheme}: a pause, another price while it lasts, and its end`, async () => {
        hold('it is not paused', ok(await members().pause(paid.ref)).status === 'paused');
        const dearer = await price('12.00');
        const change = ok(await members().changePrice(paid.ref, { priceRef: dearer, quantity: 1, when: 'renewal', returnUrl: pages.successUrl, idempotencyKey: `${run}-paused` }));
        hold('the change ended the pause', change.subscription.status === 'paused' && change.subscription.unitAmount === '12.00');
        const state = ok(await members().resume(paid.ref, { at: 'renewal', idempotencyKey: `${run}-resume` }));
        hold(`it reads ${state.status} at ${state.unitAmount}`, state.status === 'active' && state.unitAmount === '12.00');
      });
      await check(`${scheme}: a paid debit that fails late is money that went back`, async () => {
        const since = now();
        await simulate('payment_late_failure', paid.charge);
        const told = await news(payments, since, (event) => event.paymentRef === paid.charge && event.kind === 'dispute');
        hold('it was not told as a lost dispute', told?.dispute?.status === 'lost');
        hold('its period still reads paid', ok(await periods(paid.ref)).periods[0].state === 'failed');
      });
      await check(`${scheme}: ended at once at the price it was changed to`, async () => {
        const state = ok(await members().cancel(paid.ref, { at: 'now' }));
        hold(`it reads ${state.status} at ${state.unitAmount}`, state.status === 'ended' && state.unitAmount === '12.00' && !state.foreign);
      });
    }

    await check(`${scheme}: a set number of payments, its last one made, runs on and can be ended`, async () => {
      const { ref, mandate } = await join('count', { priceRef: await price('10.00', 1) });
      const charge = await firstPeriod(ref);
      await activate(mandate);
      await simulate('payment_paid_out', charge);
      await until(() => periods(ref), (answer) => answer.periods[0]?.state === 'paid');
      const state = await until(() => members().status(ref), (answer) => answer.cancelAt !== null);
      hold(`it reads ${state.status}, ending ${state.cancelAt}`, state.status === 'active' && state.cancelAt !== null);
      ok(await members().cancel(ref, { at: 'period_end' }));
      hold('it runs on', ok(await members().cancel(ref, { at: 'now' })).status === 'ended');
    });

    for (const [name, why] of [['payment_failed', 'past_due'], ['payment_charged_back', 'dispute']]) {
      await check(`${scheme}: ${name.replace(/_/g, ' ')}`, async () => {
        const { ref, mandate } = await join(name);
        const charge = await firstPeriod(ref);
        await activate(mandate);
        const since = now();
        await simulate(name, charge);
        const list = await until(() => periods(ref), (answer) => answer.periods[0]?.state === 'failed');
        hold(`the period is ${list.periods[0]?.state}`, list.periods[0]?.state === 'failed');
        const state = ok(await members().status(ref));
        hold(`it reads ${state.status}`, state.status === 'past_due');
        const told = await news(members, since, (event) => event.periodRef === charge && /^payments\.(?:failed|charged_back)$/.test(event.type));
        hold(`it is told as ${told?.kind}`, told?.kind === (why === 'dispute' ? 'dispute' : 'period'));
        ok(await members().cancel(ref, { at: 'now' }));
      });
    }

    for (const name of ['mandate_cancelled', 'mandate_expired', ...(currency === 'GBP' ? ['mandate_failed'] : [])]) {
      await check(`${scheme}: ${name.replace(/_/g, ' ')} ends the membership`, async () => {
        const { ref, mandate } = await join(name);
        await firstPeriod(ref);
        const since = now();
        await simulate(name, mandate);
        const told = await news(members, since, (event) => event.subscriptionRef === ref && event.type === 'subscriptions.cancelled');
        hold('nobody was told', told?.kind === 'subscription');
        const state = ok(await members().status(ref));
        hold(`it reads ${state.status}`, state.status === 'ended' && state.endedAt !== null);
        hold('a debit still waits', ok(await periods(ref)).periods.every((row) => row.state === 'void'));
      });
    }

    await check(`${scheme}: a mandate moved to another bank goes on`, async () => {
      const { ref, mandate } = await join('moved');
      await firstPeriod(ref);
      await simulate('mandate_transferred', mandate);
      await pause(3_000);
      hold('it ended', ok(await members().status(ref)).status === 'active');
      ok(await members().cancel(ref, { at: 'now' }));
    });

    const buy = async (label, amount = '7.00') => {
      const page = ok(await payments().createCheckout({ payable: { reference: run, description: 'Proof', amount, currency, customerEmail: `${run}-${currency}-${label}@example.com`, locale: 'de-DE' }, methods: ['direct_debit'], ...pages, attemptId: `${run}-${currency}-${label}`, idempotencyKey: `${run}-${currency}-${label}` }));
      await finish(page.ref, page.url, currency);
      let state = null;
      for (let tries = 0; tries < 20 && state?.paymentRef == null; tries += 1) {
        state = ok(await payments().complete(page.ref, `${run}-${label}:${tries}`));
        if (state.paymentRef === null) await pause(3_000);
      }
      hold(`it reads ${state?.status}`, state?.status === 'processing');
      return { page: page.ref, payment: state.paymentRef, mandate: await mandateOf(page.ref) };
    };
    await check(`${scheme}: one payment: set up, asked for once, paid, and not given back too soon`, async () => {
      const bought = await buy('one');
      hold('another debit was made', ok(await payments().complete(bought.page, `${run}-again`)).paymentRef === bought.payment);
      await activate(bought.mandate);
      await simulate('payment_confirmed', bought.payment);
      const answer = await until(() => payments().status(bought.page), (state) => state.status === 'succeeded');
      hold(`it reads ${answer.status}`, answer.status === 'succeeded' && answer.amount === '7.00');
      const back = await payments().refund({ paymentRef: bought.payment, amount: '7.00', currency, reason: 'requested_by_customer', idempotencyKey: `${run}-${currency}-refund` });
      if (back.ok === false) {
        hold(`${back.code}: ${back.providerMessage}`, back.code === 'REFUND_REFUSED');
        asked(`${scheme}: what is a refund refused with`, back.providerMessage);
      }
    });
    await check(`${scheme}: one payment taken back by the payer`, async () => {
      const bought = await buy('back');
      mandates.push(bought.mandate);
      await activate(bought.mandate);
      await simulate('payment_charged_back', bought.payment);
      const answer = await until(() => payments().status(bought.page), (state) => state.status !== 'processing');
      hold('it still reads paid', answer.status === 'failed');
    });

    const due = (await list('/payments?limit=500', 'payments')).find((payment) => ['confirmed', 'paid_out'].includes(payment.status) && payment.currency === currency && payment.metadata?.adminium_ref?.startsWith('proof-') && payment.amount_refunded === 0 && Date.parse(payment.charge_date) + 7 * DAY_MS <= now());
    if (due === undefined) {
      tally.skipped += 1;
      asked(`${scheme}: can money be given back`, 'no payment of an earlier run is seven days old: run this again in three weeks');
    } else {
      await check(`${scheme}: a payment of an earlier run is given back, once`, async () => {
        // GoCardless gives back out of what has come in, and what payers took back goes off that, some of it a little later. A paid debit covers it first, with something to spare.
        const funds = async () => (await Promise.all((await list('/creditors', 'creditors')).map((creditor) => list(`/balances?creditor=${creditor.id}`, 'balances')))).flat().filter((row) => row.balance_type === 'confirmed_funds' && row.currency === currency).reduce((sum, row) => sum + row.amount, 0);
        const short = due.amount - (await funds());
        if (short > 0) {
          const cover = await buy('cover', ((short + 5_000) / 100).toFixed(2));
          await activate(cover.mandate);
          await simulate('payment_confirmed', cover.payment);
          const there = await until(funds, (amount) => amount >= due.amount);
          hold(`${there} is there after a debit that covers ${short}`, there >= due.amount);
          mandates.push(cover.mandate);
        }
        const input = { paymentRef: due.id, amount: (due.amount / 100).toFixed(2), currency, reason: 'requested_by_customer', idempotencyKey: `refund-${due.id}` };
        const back = ok(await payments().refund(input));
        hold('asked again it is another refund', ok(await payments().refund(input)).ref === back.ref);
        // It is not with the bank yet in its first seconds.
        await until(() => raw(`/refunds/${back.ref}`), (answer) => answer.refunds.status !== 'created');
        await simulate('refund_paid', back.ref);
        const state = await until(() => payments().refundStatus(back.ref), (answer) => answer.status !== 'pending');
        hold(`it reads ${state.status}`, state.status === 'succeeded');
        await letGo(due.links.mandate);
      });
    }
    for (const mandate of mandates) await letGo(mandate);
  }
  return tally;
}

/** A made-up payer, and the test bank details GoCardless publishes for its sandbox. */
const PAYERS = {
  EUR: { address: { address_line1: 'Beispielweg 1', city: 'Berlin', postal_code: '10115', country_code: 'DE' }, bank: { iban: 'DE89370400440532013000' } },
  GBP: { address: { address_line1: '1 Example Street', city: 'London', postal_code: 'EC1V 7EN', country_code: 'GB' }, bank: { branch_code: '200000', account_number: '55779911', country_code: 'GB' } },
};

async function main() {
  const token = process.env.GOCARDLESS_SANDBOX_TOKEN ?? '';
  if (token === '') throw new Error('GOCARDLESS_SANDBOX_TOKEN is not set: run this with --env-file=<a file of yours>.');
  if (token.startsWith('live_')) throw new Error('This is a live token. The proof runs against a sandbox account only.');
  const http = async (url, init = {}) => {
    if (new URL(url).origin !== API) throw new Error('only the sandbox is called');
    const response = await fetch(url, { method: init.method ?? 'GET', headers: init.headers ?? {}, ...(init.body === undefined ? {} : { body: init.body }), redirect: 'manual', signal: AbortSignal.timeout(30_000) });
    return { status: response.status, headers: response.headers, text: () => response.text() };
  };
  const post = async (path, body) => {
    const response = await http(`${API}${path}`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'GoCardless-Version': '2015-07-06', 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) });
    return { status: response.status, text: await response.text() };
  };
  const say = (line) => console.log(line.split(token).join('[the token]'));
  const done = async (path, body) => {
    const answer = await post(path, body);
    if (answer.status >= 300) throw new Error(`${path.split('/').at(-1)} was refused: ${answer.status} ${answer.text.slice(0, 300)}`);
  };
  const simulate = (name, resource) => done(`/scenario_simulators/${name}/actions/run`, { data: { links: { resource } } });
  const statusOf = async (ref) => JSON.parse(await (await http(`${API}/billing_requests/${ref}`, { headers: { authorization: `Bearer ${token}`, 'GoCardless-Version': '2015-07-06' } })).text()).billing_requests?.status;
  const byHand = async (ref, url) => {
    say(`HAND  Finish this page within ten minutes, with the test bank details GoCardless publishes: ${url}`);
    for (const deadline = Date.now() + 600_000; Date.now() < deadline; await wait(3_000)) if ((await statusOf(ref)) === 'fulfilled') return;
    throw new Error('nobody finished the page in ten minutes');
  };
  const byApi = async (ref, _url, currency) => {
    const { address, bank } = PAYERS[currency];
    const act = (action, data) => done(`/billing_requests/${ref}/actions/${action}`, { data });
    await act('collect_customer_details', { customer: { given_name: 'Mira', family_name: 'Beispiel', email: 'payer@example.com' }, customer_billing_detail: address });
    await act('collect_bank_account', { account_holder_name: 'Mira Beispiel', ...bank });
    await act('confirm_payer_details', {});
    await act('fulfil', {});
  };
  const finish = process.argv.includes('--page') ? byHand : byApi;
  const module = await import(pathToFileURL(resolve(fileURLToPath(new URL('../dist/server.js', import.meta.url)))).href);
  const tally = await prove({ module, http, token, simulate, finish, say });
  say(`${tally.passed} passed, ${tally.failed} failed, ${tally.skipped} not reached`);
  process.exitCode = tally.failed === 0 ? 0 : 1;
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
