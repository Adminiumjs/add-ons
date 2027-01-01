---
"@adminium/add-on-earnings": patch
---

**A payout no longer lowers the next statement.** A payout recorded on a statement was taken off that statement, and then off the payee's next one again. The next statement was too low by that payout. What a payee is owed (`owed` on the payee) was right all along. Statements issued before this version stay as they are: if a payee already has two or more, compare them with the payee's lines before you pay.

**One statement, one currency.** If a payee earned in several currencies, a statement added them up as one sum. It now takes the lines in its own currency and leaves the others for a statement of their own.

**A payout fits its statement.** A payout on another payee's statement, or in another currency than the statement, is refused.
