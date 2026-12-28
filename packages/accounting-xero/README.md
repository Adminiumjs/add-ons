# Xero

Sends what your apps sold to your own Xero: each day's takings, your invoices,
their payments, credit notes and money given back. Each once. Nothing goes until
you turn it on.

> **Not released yet, and unproven with the real service.** So far it was tried only
> against a stand-in written from the pages Xero publishes. It is in no release of these
> add-ons, and comes out once Xero itself has answered.

The guide: [English](docs/README.md) · [Deutsch](docs/de-DE/README.md)

## What it needs

- An app you make at Xero yourself, as the owner of the organisation. It costs
  nothing there. The page shows each step and the two addresses to copy.
- An address of your own that begins with `https`.
- An account in Xero for each place money lies in between, such as "Cash in the
  till", with *Enable payments to this account* ticked.

## What it writes

| In your apps | In Xero |
| --- | --- |
| a day's takings | one sales invoice to "Daily sales" that comes to zero: what was sold with its tax, and as minus lines where the money went |
| an invoice | an approved sales invoice, with the tax your app worked out |
| a payment | a payment on that invoice |
| a credit note | a credit note, set against its invoice as far as that is unpaid |
| money given back | paid out of the credit note where one is left over; otherwise a sales invoice "Money back", because the customer owes it again |

It creates and never changes or voids anything in Xero. A customer who is there
under the same name is used as they are.

## What it may reach

`login.xero.com`, `identity.xero.com` and `api.xero.com`, and nothing else. It
asks for invoices, payments, contacts, and to read settings. It asks for no
reports, no bank lines, no files and no payroll. The sign-in and the app's
secret are kept sealed by Adminium; this code sees neither.

## For developers

The server half is a pure provider behind `accounting-provider@1`: no clock, no
Node module, and a client it is handed. `npm test` runs it against the stand-in
in `src/testing`. `npm run conformance` runs Adminium's own suite for the
contract, and `npm run contract` the built add-on in a built Adminium; both take
its checkout in `ADMINIUM_REPO`.

Xero is a trademark of Xero Limited. Adminium is not affiliated with it. See
[TRADEMARKS.md](TRADEMARKS.md).
