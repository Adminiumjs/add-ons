# @adminium/add-on-earnings

## 1.0.71

### Patch Changes

- 2df09dd: **A payout no longer lowers the next statement.** A payout recorded on a statement was taken off that statement, and then off the payee's next one again. The next statement was too low by that payout. What a payee is owed (`owed` on the payee) was right all along.

  **Statements that came out too low: how to put them right.** Statements made before this version stay as they are. If a payee has two or more, look at the lines of the later ones: a payout line that carries the number of an earlier statement was taken off twice.

  1. As an administrator, open the later statement and press Edit.
  2. Switch on "Undo payouts taken off twice" and save. The payout leaves the statement, and its total and what is unpaid are right.
  3. Record the payout of the rest on that same statement.
  4. Give the payee the new paper: the sum on it has changed.

  Do this for each statement that is too low. Don't pay the rest without naming a statement: that counts as an advance, and the payee's next statement takes it off again. Compare with the payee's `owed` first: if you made up for it already, with a correction or an advance, leave the statement as it is, or the payee gets the money twice. After such a correction `owed` stays too high by that sum. Nothing of this happens by itself.

  **One statement, one currency.** If a payee earned in several currencies, a statement added them up as one sum. It now takes the lines in its own currency and leaves the others for a statement of their own. A line that names no currency, because your app gives none or because it is older than the currency set in Adminium, goes on the payee's next statement, whatever its currency.

  If your sales are in another currency than the one set in Adminium, name it on the statement and on its payouts: left empty, both are in Adminium's.

  **A payout fits its statement.** A payout on another payee's statement, or in another currency than the statement, is refused.

- 8a02db2: **Points to check.** Invoices & Receipts and Earnings now tell you where the law or the tax office may ask something of your business: 15 points about invoices and 9 about shares and payouts. Each says what the add-on does, why it can matter, what we chose, and whether to ask a lawyer or a tax adviser. You find them in Studio, beside the legal texts. Nothing is blocked. They are our own research, not legal or tax advice.

  **Earnings prints a statement only for payees you write invoices for.** With "self billed" off, the paper was headed "Credit note" and didn't name the payee. Now there is none: those payees send you their own invoice.

  **A self-billed statement never calls the payee a small business.** In Invoices & Receipts the sentence about § 19 UStG could appear on it because your own business is one.

  Earnings needs Adminium 0.4.14 or newer from this version on. An older Adminium keeps the version it has.

## 1.0.70

## 1.0.69

## 1.0.68

## 1.0.67

## 1.0.66

## 1.0.65

## 1.0.64

## 1.0.63

## 1.0.62

## 1.0.61

## 1.0.60

## 1.0.59

## 1.0.58

## 1.0.57

### Patch Changes

- fdee6fb: A code that no payee has is no longer passed over in silence. Earnings writes a line of kind "flag" with no money: it names the code and what was not credited, and you find it on the Lines page. A sale with such a code is still written whole. The description and the guide now say that payouts are made outside Adminium and recorded here, and that a payout needs the payee's tax number.

## 1.0.56

## 1.0.55

## 1.0.54

### Patch Changes

- 06dcecf: Licensed under MIT from this version.

## 1.0.53

## 1.0.52

## 1.0.51

### Patch Changes

- d64a3c3: An app's sample rows post into Earnings as real ones would: `sale`, `event` and `credit` let a sample's payments, money events and credits post (`sample`), so a sample payment has its lines (the sale, its VAT and fee, each payee's share) worked out by the same rules, and the monthly check finds no difference that is not there. Those lines leave with the sample. A payout, a correction and a statement never come from a sample. Needs Adminium 0.4.2.

## 1.0.50

### Patch Changes

- 4e49c7e: A payee's own lines can be read by the person whose row of the app links that payee (an affiliate signed in to the app): `lines` opts in to a public read by its `payee_id` alone, of its date, kind, label, basis, amount, currency, payable day, statement and whether it is filed — never its source, reference, rule, reason or receipt. The app says through which of its rows (`publicReads`); nothing is written through it. Needs Adminium 0.4.1.
- bc68d30: A posting that hands over several lines of one row (a member's month, closed with a slice of its payment for each course the member learned in) writes a sale for every line, each by its own amounts and with that row as the source: each line's key is in its references, so they stay unique. A refund of that row gives back across all of its sales in proportion. A posting of one line writes exactly what it wrote before.

## 1.0.49

### Patch Changes

- 7bf006e: A new add-on, Earnings: money owed to people who are not the business (instructors, affiliates, partners). An app posts each payment, and Earnings writes the business's own lines (the sale, the VAT in it, the service's fee), each payee's share by the rules that name what was sold, and a referrer's line by their code. Refunds and disputes, heard as dated money events, give back the same share of every line the payment made: a payee's line still held is refused, one already payable is refunded. Finance issues numbered statements (printed by Invoices as self-billed credit notes), records payouts made outside Adminium, and adds corrections. Lines are never changed or removed. An app's own roles may read a payee's lines through the app's row for that payee. No money moves through Adminium.
