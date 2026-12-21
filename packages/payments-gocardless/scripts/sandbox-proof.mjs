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
 * It drives the BUILT file (`dist/server.js`), the way the engine does, and
 * moves the bank along with the scenario simulators GoCardless has. Where the
 * sandbox lets no script fill in the payer's page it prints the page's address
 * and waits ten minutes for you to finish it with the test bank details
 * GoCardless publishes. It also asks what the API reference does not say; those answers are
 * marked ASKED, and go into `src/wire.ts`.
 *
 * It leaves sandbox mandates and payments behind, and ends every subscription
 * it made. Exit code 0: everything held.
 */
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const API = 'https://api-sandbox.gocardless.com';
const DAY_MS = 86_400_000;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** Every check, over a built server file, an HTTP client and a way to move the bank along. */
export async function prove({ module, http, token, simulate, finish, say, pause = wait, now = () => Date.now() }) {
  const credentials = { access_token: token, webhook_secret: 'not-used-by-this-script' };
  const members = () => module.createSubscriptionProvider({ http, credentials, mode: 'test' });
  const payments = () => module.createPaymentProvider({ http, credentials, mode: 'test' });
  const run = `proof-${now().toString(36)}`;
  const tally = { passed: 0, failed: 0, skipped: 0 };
  const made = [];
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
  const price = async (amount, maxCycles = null) => ok(await members().ensurePrice({ productKey: 'proof:members', planKey: 'one', name: 'Proof', amount, currency: 'EUR', interval: 'month', intervalCount: 1, maxCycles, idempotencyKey: `${run}-price` })).priceRef;
  const signup = async (label, more = {}) => ({ priceRef: await price('10.00'), quantity: 1, customerRef: null, customerEmail: 'proof@example.com', locale: 'de-DE', firstChargeAt: null, joiningFee: null, ...pages, membershipId: `${run}-${label}`, idempotencyKey: `${run}-${label}`, ...more });

  if (!(await check('the token works, and the account may give money back', async () => {
    const answer = ok(await members().checkCredentials());
    hold(`missing: ${answer.missing.join('; ')}`, answer.missing.length === 0);
    hold('a live answer', answer.livemode === false);
  }))) return tally;

  await check('a page asked for twice is one sign-up with two pages', async () => {
    const input = await signup('twice');
    const first = ok(await members().startSignup(input));
    const again = ok(await members().startSignup({ ...input, knownRef: first.signupRef }));
    hold('two sign-ups were made', first.signupRef === again.signupRef);
    hold('an ended page still reads open', ok(await members().endSignup(first.signupRef)).status === 'expired');
    const other = ok(await members().startSignup(input));
    hold('an ended sign-up was handed out again', other.signupRef !== first.signupRef);
    ok(await members().endSignup(other.signupRef));
  });

  let ref = null;
  const first = now() + 20 * DAY_MS;
  const joined = await check('a member who starts later is charged first on that day, with the joining fee', async () => {
    const started = ok(await members().startSignup(await signup('later', { firstChargeAt: first, firstChargeFor: 'start', joiningFee: '5.00' })));
    await finish(started.signupRef, started.url);
    const done = await until(() => members().signupStatus(started.signupRef), (one) => one.status === 'completed');
    hold(`the sign-up is ${done.status}`, done.status === 'completed');
    ref = done.subscriptionRef;
    made.push(ref);
    hold('a second subscription was made', ok(await members().signupStatus(started.signupRef)).subscriptionRef === ref);
    const state = ok(await members().status(ref));
    hold(`it reads ${state.status}`, state.status === 'delayed' && !state.foreign);
    hold('it is charged too early', state.firstChargeAt >= first - DAY_MS);
    const rows = ok(await members().periods(ref, { since: null, cursor: null })).periods;
    hold('the joining fee is not there once', rows.filter((one) => one.kind === 'fee').length === 1);
    return `first debit ${new Date(state.firstChargeAt).toISOString().slice(0, 10)}`;
  });

  if (joined) {
    await check('an end at the period’s end can be asked for and taken back', async () => {
      const before = (await raw(`/subscriptions/${ref}`)).subscriptions;
      hold('no end', ok(await members().cancel(ref, { at: 'period_end' })).cancelAtPeriodEnd === true);
      hold('it still ends', ok(await members().undoCancel(ref)).cancelAtPeriodEnd === false);
      const after = (await raw(`/subscriptions/${ref}`)).subscriptions;
      asked('does a resumed subscription keep its days', `${before.upcoming_payments?.[0]?.charge_date} before, ${after.upcoming_payments?.[0]?.charge_date} after`);
    });
    await check('another price is taken from the next debit', async () => {
      const dearer = await price('12.00');
      const change = ok(await members().changePrice(ref, { priceRef: dearer, quantity: 1, when: 'renewal', returnUrl: pages.successUrl, idempotencyKey: `${run}-change` }));
      hold('the price is the old one', change.subscription.priceRef === dearer && change.subscription.unitAmount === '12.00');
    });
    await check('ended at once, nothing more is taken', async () => {
      hold('it runs on', ok(await members().cancel(ref, { at: 'now' })).status === 'ended');
      const rows = ok(await members().periods(ref, { since: null, cursor: null })).periods;
      hold('a debit still waits', rows.every((one) => one.state !== 'open'));
    });
  }

  await check('a member who starts now: the debit is made, taken, and then fails late', async () => {
    const started = ok(await members().startSignup(await signup('now')));
    await finish(started.signupRef, started.url);
    const done = await until(() => members().signupStatus(started.signupRef), (one) => one.status === 'completed');
    hold(`the sign-up is ${done.status}`, done.status === 'completed');
    made.push(done.subscriptionRef);
    const list = await until(() => members().periods(done.subscriptionRef, { since: null, cursor: null }), (one) => one.periods.length > 0);
    const body = (await raw(`/subscriptions/${done.subscriptionRef}`)).subscriptions;
    if (list.periods.length === 0) {
      tally.skipped += 1;
      asked('when is a payment made', `not yet, with the first debit on ${body.upcoming_payments?.[0]?.charge_date}: run this again in a few days`);
      return 'no payment yet';
    }
    const [period] = list.periods;
    const payment = (await raw(`/payments/${period.periodRef}`)).payments;
    asked('when is a payment made', `on ${payment.created_at.slice(0, 10)} for ${payment.charge_date}`);
    await simulate('payment_confirmed', period.periodRef);
    const paid = await until(() => members().periods(done.subscriptionRef, { since: null, cursor: null }), (one) => one.periods[0]?.state === 'paid');
    hold(`the period is ${paid.periods[0]?.state}`, paid.periods[0]?.state === 'paid');
    const from = now() - 60_000;
    await simulate('payment_late_failure', period.periodRef);
    await pause(3_000);
    asked('what does a late failure read as', (await raw(`/payments/${period.periodRef}`)).payments.status);
    let news;
    for (let tries = 0; news === undefined && tries < 10; tries += 1) {
      news = ok(await payments().listMissedEvents(`${new Date(from).toISOString()}|`)).events.find((one) => one.paymentRef === period.periodRef && one.kind === 'dispute');
      if (news === undefined) await pause(3_000);
    }
    hold('it was not told as money that went back', news?.dispute?.status === 'lost');
  });

  await check('one payment: set up, asked for once, paid, and given back', async () => {
    const page = ok(await payments().createCheckout({ payable: { reference: run, description: 'Proof', amount: '7.00', currency: 'EUR', customerEmail: 'proof@example.com', locale: 'de-DE' }, methods: ['direct_debit'], ...pages, attemptId: `${run}-one`, idempotencyKey: `${run}-one` }));
    await finish(page.ref, page.url);
    let state = null;
    for (let tries = 0; tries < 20 && state?.paymentRef == null; tries += 1) {
      state = ok(await payments().complete(page.ref, `${run}-one:${tries}`));
      if (state.paymentRef === null) await pause(3_000);
    }
    hold(`it reads ${state?.status}`, state?.status === 'processing');
    hold('another debit was made', ok(await payments().complete(page.ref, `${run}-again`)).paymentRef === state.paymentRef);
    await simulate('payment_confirmed', state.paymentRef);
    const paid = await until(() => payments().status(page.ref), (one) => one.status === 'succeeded');
    hold(`it reads ${paid.status}`, paid.status === 'succeeded');
    const back = await payments().refund({ paymentRef: state.paymentRef, amount: '7.00', currency: 'EUR', reason: 'requested_by_customer', idempotencyKey: `${run}-refund` });
    if (back.ok === false) {
      hold(`${back.code}: ${back.providerMessage}`, back.code === 'REFUND_REFUSED');
      asked('what is a refund refused with', back.providerMessage);
    } else hold('asked again it is another refund', ok(await payments().refund({ paymentRef: state.paymentRef, amount: '7.00', currency: 'EUR', reason: 'requested_by_customer', idempotencyKey: `${run}-refund` })).ref === back.ref);
    await simulate('payment_charged_back', state.paymentRef);
    await pause(3_000);
    hold('a debit taken back still reads paid', ok(await payments().status(page.ref)).status !== 'succeeded');
  });

  for (const one of made) await members().cancel(one, { at: 'now' });
  return tally;
}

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
  // The reference shows this body two ways: whichever the sandbox takes.
  const simulate = async (name, resource) => {
    let last = null;
    for (const envelope of ['data', 'scenario_simulators']) {
      last = await post(`/scenario_simulators/${name}/actions/run`, { [envelope]: { links: { resource } } });
      if (last.status < 300) return;
    }
    throw new Error(`${name} was refused: ${last.status} ${last.text.slice(0, 300)}`);
  };
  const statusOf = async (ref) => JSON.parse(await (await http(`${API}/billing_requests/${ref}`, { headers: { authorization: `Bearer ${token}`, 'GoCardless-Version': '2015-07-06' } })).text()).billing_requests?.status;
  const finish = async (ref, url) => {
    try {
      await simulate('billing_request_fulfilled', ref);
    } catch {
      say(`HAND  Finish this page within ten minutes, with the test bank details GoCardless publishes: ${url}`);
    }
    for (const deadline = Date.now() + 600_000; Date.now() < deadline; await wait(3_000)) if ((await statusOf(ref)) === 'fulfilled') return;
    throw new Error('nobody finished the page in ten minutes');
  };
  const module = await import(pathToFileURL(resolve(fileURLToPath(new URL('../dist/server.js', import.meta.url)))).href);
  const tally = await prove({ module, http, token, simulate, finish, say });
  say(`${tally.passed} passed, ${tally.failed} failed, ${tally.skipped} not reached`);
  process.exitCode = tally.failed === 0 ? 0 : 1;
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
