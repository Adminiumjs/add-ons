---
'@adminium/add-on-offers': patch
---

A gift card that is partly spent can be refunded in part.

- `recall` takes an `amount`: so much comes off the card in the save that gives the money back, at most what is left of what the sale put on it. Without an amount it cancels the whole card, as before.
- A refund that does not go through puts the sum back on the card, once. A card it had cancelled is a card again, and its holder is sent it once more.
- In a card's history this is called "Sale refunded", apart from what was spent and from what a manager changed.
