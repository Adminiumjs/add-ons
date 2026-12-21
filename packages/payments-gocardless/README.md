# Bank debit payments

> **Not released yet.** It has not been run against a GoCardless sandbox
> account. Until it has, a release of this repository leaves it out
> (`heldBack` in its `package.json`).

**Connects to GoCardless.** Members pay by direct debit from their bank
account: SEPA in euros, Bacs in pounds. They set it up once on the GoCardless
page, and each payment is recorded in Adminium once the bank confirms it.

Adminium is software you run. You are the seller: the GoCardless account, the
access token and the money are yours. Adminium is not a party to any payment
and takes nothing of one. A payer types their bank details on the GoCardless
page and nowhere else, so nothing of them reaches your server.

## What it needs

- A **GoCardless account** of your own (a sandbox account for testing).
- **Refunds switched on** in it. GoCardless switches them off for a new
  account. Until they are on, no membership and no payment can be started: a
  member who withdraws from a contract must get their money back.
- An **access token** with read-write access, made in GoCardless under
  Developers. It can collect from every mandate your account holds, so keep it
  in Adminium and nowhere else. If it ever leaks, or somebody who saw it
  leaves, make a new one, save it here, and then revoke the old one.
- A **webhook endpoint** in GoCardless, also under Developers, with the address
  Adminium shows, and its **secret**. It must be https. GoCardless sends every
  event to it; there is nothing to tick.

Set it up under **Payments** in Adminium, in the sandbox first. Both values are
kept encrypted, per mode, and either can be replaced without disconnecting.

## What is different from a card

- **The money takes days.** A debit goes to the bank a few days after it is
  asked for and is confirmed about two working days after it was taken. Until
  then a payment reads as processing. Something bought this way, a pack for
  example, is usable once it is paid; do not offer it for a class tonight.
- **A confirmed debit can still come back.** A bank may report a failure late,
  and a payer may have a SEPA debit returned for eight weeks without a reason.
  Adminium shows both as a **dispute that was lost**: the payment is recorded
  as given back, and a membership loses the time it paid for.
- **GoCardless tells the payer before each debit.** It sends that notice
  itself.
- **Refunds wait.** GoCardless refuses one until seven days after the charge,
  five times a payment at most, and never for more than your GoCardless
  balance. Adminium says which of these it was. Money that is owed sooner goes
  back by bank transfer.

## Memberships

- The member sets up a mandate on the GoCardless page; the subscription is made
  from it at once. The first debit is taken as soon as the mandate allows, or
  on the member's start date where they did not ask to start early. A joining
  fee is a debit of its own on the same day.
- **Cancelling** at the end of the paid period stops the next debit, and can be
  taken back until then. A debit that has already gone to the bank is still
  collected, and the member keeps the time it pays for.
- **Pausing** keeps the days that are paid for and can be taken back while they
  last. After that the member signs up again: a debit cannot be taken at once.
- **A price change** is taken from the next debit that has not been made yet,
  for a price with the same period, ten times at most.
- **A failed debit** is not tried again by itself unless your GoCardless
  account does that. You can retry it in GoCardless; Adminium hears of it.
- **A new bank account is a new sign-up.** GoCardless has no page for a member
  to change it.

## One payment

A payment sets up a mandate as well, and one debit is asked for with it. A page
makes one debit and never a second, also when that one fails. The mandate stays
in your GoCardless account afterwards; nothing else is ever collected with it
by Adminium, and you can cancel it there.

## How webhooks are read

Each delivery's signature is checked on your server over the exact bytes
received. A delivery says only what to look at: Adminium then asks GoCardless
how it stands. One delivery can hold many events. The most serious is handled
at once and the others from the GoCardless events list, on Adminium's next
look, within the hour while a payment waits and within a day otherwise.

## Trying it on a sandbox account

```bash
npm run build
node --env-file=/path/to/your.env scripts/sandbox-proof.mjs   # GOCARDLESS_SANDBOX_TOKEN=…
```

## Trademarks

GoCardless is a trademark of GoCardless Ltd, named here only to say which
service this add-on connects to. Adminium is not affiliated with GoCardless.
See [TRADEMARKS.md](./TRADEMARKS.md).

## Licence

MIT.
