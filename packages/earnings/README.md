# Earnings

Money owed to people who are not the business: instructors, affiliates and
partners. Each payment an app posts writes the business's own lines (the sale,
the VAT in it, the payment service's fee) and each payee's share by the rules
that name what was sold; a referrer's code adds their line. Refunds and
disputes, heard as dated money events, give back in proportion on every line
the payment made: a payee's line still held is refused, one already payable is
refunded. Finance issues statements, records payouts and adds corrections.

**No money moves through it.** A payout is a record of money sent another way
(a bank transfer, cash); Adminium holds no account, no key and no money.

## What it keeps

- `payees` — a name, a kind, a `code` a sale names them by, and their
  tax and bank details (country, tax number, IBAN). No payout is recorded
  before the tax number is in. `owed` is what their lines come to.
- `rules` — a payee's share of what is sold: the table and (optionally) the row
  it applies to, a percentage of the price less VAT (`net`), less VAT and the
  fee (`net-less-fee`) or of the whole (`gross`), the days a line is held, and
  the days it is in force. A `referral` rule is a referrer's own rate; without
  one, the setting `referral_percent` applies. A referrer's line is never
  payable before 14 days.
- `lines` — written by the ledger alone, never changed or removed. The one
  thing a line gains later is the statement it is filed on.
  A code no payee has writes a `flag` line with no money: `why` names the code
  and `basis` what was not credited. Filter the Lines page by `flag` to find
  them; give the payee that code, and add what is missing as a correction.
  A person whose row of the app links a payee (an affiliate) may read that
  payee's lines from the app's public side, when the app says so
  (`publicReads`): by `payee_id` alone, and never the line's source,
  reference, rule, reason or receipt (`publicRead`, Adminium 0.4.1).
  An app's sample payments, money events and credits post into the ledger
  as real ones would (`sample` on `sale`, `event` and `credit`, Adminium
  0.4.2): the lines are worked out by the same rules and leave with the
  sample. A payout, a correction and a statement are never a sample's.
- `statements` — numbered without gaps (`SB-0001`), filing a payee's open lines
  up to a day; `total` and `paid` follow the lines and payouts, and a payout
  never goes past what is unpaid. A payout that names its statement is taken
  off there and on no other; one that names none is an advance, and the next
  statement takes it off. A line still held is filed too: the hold says from
  which day a line should be paid (`payable_on`), and Adminium refuses no
  payout before it. One statement has one currency: where a payee earned in
  several, make one for each, with `currency` set, on its payouts too. Left
  empty, both are in the currency set in Adminium, and lines in another are
  never put on the statement. A line that names none belongs to the statement
  that files it first; with no currency in Adminium either, a statement takes
  the one its lines name, and is refused if they name two. `owed` adds the lines up whatever their currency. Printed by the Invoices add-on as
  a self-billed document in eight languages, for payees whose `self_billed` is on; a payee
  who sends an invoice of their own gets no paper (Invoices & Receipts would
  have headed it "Credit note"). VAT of the payee's own is not worked out.
- `payouts` and `corrections` — each posts its own line.

### Statements from before 1.0.71

Up to 1.0.70 a payout on a statement was taken off the payee's next statement
as well, which came out too low by it. Those statements stay as they are. To
put one right, an administrator edits it and switches on "Undo payouts taken
off twice" (`undo_double`): payouts that carry another statement's number
leave it, its `total` and `unpaid` follow, and the rest is paid on that
same statement. Its paper has to be given out again, as the sum has changed.

- Never pay the rest without a statement: that is an advance, and the next
  statement takes it off again.
- Compare with the payee's `owed` first. Where a correction or an advance made up
  for it already, leave the statement alone, or the payee gets it twice. After
  such a correction `owed` stays too high by that sum.
- On a statement with nothing to undo it is refused. The roles `finance` and
  `viewer` cannot change a statement at all.

## How an app feeds it

The app declares postings on its own tables into the `earnings` ledger:

- `sale` on its payments table (`{"create": true}`): `amount`, `vat`, `fee`,
  `currency`, `on`, `what` (the row sold: a course), `label`, `code` (the
  referrer's).
- `event` on its dated money events table (Adminium's `payments.events`):
  `kind`, `amount`, `at`, `payment`.
- `credit` on any row that owes a payee something (a member's monthly share):
  `code`, `amount`, `on`, `kind`, `label`.

`on` and `at` are read as a day. Map a date column where the row has one.

An instructor or affiliate sees only their own lines through the app's own
role: the app links its row for them to a payee (`rules.addOnLink`) and gives
the role a read of `lines` reached through that row (`host`). Every table says
what an app's role may be given of it (`appGrants`); the receipts, none.

## Points to check

Adminium lists them for the owner beside the legal texts (0.4.14): where the
law or the tax office may ask something, what the add-on does, why it can
matter and what we chose. They are our own research and no legal or tax advice;
nothing is blocked. They stand in `points` in `manifest.json`, in the eight
languages.
