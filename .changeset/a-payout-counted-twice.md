---
"@adminium/add-on-earnings": patch
---

**A payout no longer lowers the next statement.** A payout recorded on a statement was taken off that statement, and then off the payee's next one again. The next statement was too low by that payout. What a payee is owed (`owed` on the payee) was right all along.

**Statements that came out too low: how to put them right.** Statements made before this version stay as they are. If a payee has two or more, look at the lines of the later ones: a payout line that carries the number of an earlier statement was taken off twice.

1. As an administrator, open the later statement and press Edit.
2. Switch on "Undo payouts taken off twice" and save. The payout leaves the statement, and its total and what is unpaid are right.
3. Record the payout of the rest on that same statement.
4. Give the payee the new paper: the sum on it has changed.

Do this for each statement that is too low. Don't pay the rest without naming a statement: that counts as an advance, and the payee's next statement takes it off again. If you made up for it with a correction already, leave the statement as it is, or the payee gets the money twice. Nothing of this happens by itself.

**One statement, one currency.** If a payee earned in several currencies, a statement added them up as one sum. It now takes the lines in its own currency and leaves the others for a statement of their own. A line that names no currency, because your app gives none or because it is older than the currency set in Adminium, goes on the payee's next statement, whatever its currency.

If your sales are in another currency than the one set in Adminium, name it on the statement and on its payouts: left empty, both are in Adminium's.

**A payout fits its statement.** A payout on another payee's statement, or in another currency than the statement, is refused.
