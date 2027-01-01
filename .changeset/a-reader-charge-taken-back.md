---
"@adminium/add-on-payments-stripe": patch
---

**A charge taken back from the card reader is looked up once more when Stripe doesn't answer in time.** If the cancel had worked, or the card was quicker, the till now says so at once. Before, it showed an error and had to ask again.
