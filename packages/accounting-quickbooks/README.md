# QuickBooks Online

Sends what your apps sold to your own QuickBooks Online: each day's takings, your
invoices, their payments, credit notes and money given back. Each once. Nothing goes
until you turn it on.

It was proven at QuickBooks itself, with a British and an American practice company and
made-up sales. The sales tax that QuickBooks works out by itself in the United States was not
tried: companies made there after November 2017 have it. If it comes to another tax than the
document, sending stops after that document and the owner is told.

The guide: [English](docs/README.md)

## What it needs

- An app you make at Intuit yourself. It costs nothing there, but Intuit asks
  questions about it before it hands out the real keys. The page shows each step
  and what to copy.
- An address of your own that begins with `https` and has a name.
- In QuickBooks, *Custom transaction numbers* switched on.
- An account for each place money lies in between, such as "Cash in the till", of
  the type *Other current assets*.

## What it writes

| In your apps | In QuickBooks |
| --- | --- |
| a day's takings | one sales receipt to "Daily sales" that comes to zero: what was sold with its tax, and as minus lines where the money went |
| an invoice | an invoice, with the tax your app worked out |
| a payment | a payment on that invoice |
| a credit note | a credit memo, set against its invoice as far as that is unpaid |
| money given back | an invoice "Money back", because the customer owes it again; set against the credit memo where there is one |

QuickBooks wants a product or service on each line. So the add-on makes one for each
account you choose, named like the account with "(Adminium …)" after it.

A document in another currency goes in that currency, at the rate QuickBooks has for its
day. That needs *Multicurrency* there; without it, or without a rate, the document waits.

What is sold without tax goes without it: as untaxed lines in the United States, also
beside taxed ones, and without any tax where the company has none set up.

It creates and never changes or voids anything in QuickBooks. A customer who is there
under the same name is used as they are; one who was made inactive or merged there stops
no later invoice.

A customer removed in Adminium keeps their name, e-mail, address and tax number in
QuickBooks. The guide says what can be done there.

## What it may reach

`appcenter.intuit.com`, `oauth.platform.intuit.com`, `developer.api.intuit.com` and
`quickbooks.api.intuit.com`, and nothing else. Intuit has one permission for the whole
of the books and no smaller one; the add-on reads the company, its settings, accounts,
tax codes, customers and services, and the documents it sends. The sign-in and the
app's secret are kept sealed by Adminium; this code sees neither.

## For developers

The server half is a pure provider behind `accounting-provider@1`: no clock, no
Node module, and a client it is handed. `npm test` runs it against the stand-in
in `src/testing`. `npm run conformance` runs Adminium's own suite for the
contract, and `npm run contract` the built add-on in a built Adminium; both take
its checkout in `ADMINIUM_REPO`.

`npx vite build --mode practice` builds one that reaches only Intuit's practice
companies, into `dist-practice`. The released one cannot reach those, and the practice
one cannot reach real books.

QuickBooks and Intuit are trademarks of Intuit Inc. Adminium is not affiliated with
it. See [TRADEMARKS.md](TRADEMARKS.md).
