---
'@adminium/add-on-payments-stripe': patch
---

**A card reader that answers too late.** When Stripe says that a reader did not answer, the add-on takes the amount back. If that does not work either, it now looks at the payment again before it says anything: a card that was charged meanwhile counts as paid, and an amount that is still on the reader is followed, not forgotten.
