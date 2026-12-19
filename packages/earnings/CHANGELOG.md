# @adminium/add-on-earnings

## 1.0.49

### Patch Changes

- 7bf006e: A new add-on, Earnings: money owed to people who are not the business (instructors, affiliates, partners). An app posts each payment, and Earnings writes the business's own lines (the sale, the VAT in it, the service's fee), each payee's share by the rules that name what was sold, and a referrer's line by their code. Refunds and disputes, heard as dated money events, give back the same share of every line the payment made: a payee's line still held is refused, one already payable is refunded. Finance issues numbered statements (printed by Invoices as self-billed credit notes), records payouts made outside Adminium, and adds corrections. Lines are never changed or removed. An app's own roles may read a payee's lines through the app's row for that payee. No money moves through Adminium.
