---
"@adminium/add-on-earnings": patch
---

An app's sample rows post into Earnings as real ones would: `sale`, `event` and `credit` let a sample's payments, money events and credits post (`sample`), so a sample payment has its lines (the sale, its VAT and fee, each payee's share) worked out by the same rules, and the monthly check finds no difference that is not there. Those lines leave with the sample. A payout, a correction and a statement never come from a sample. Needs Adminium 0.4.2.
