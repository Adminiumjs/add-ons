---
"@adminium/add-on-offers": patch
---

Offers makes printed gift cards in batches for a counter that sells them in person: one save of a `card_batches` row makes so many cards of one amount, active at once or inactive until each is sold, and a new `card_activations` row activates a sold card by the code typed or scanned, loading exactly its printed value. A batch prints as `gift-card-sheet` (ten business-card-size cards to an A4 page, with crop marks, in eight languages), and one card again as `gift-card-sheet-one`. The maker of a batch prints its sheet once whatever their role reads; the Issue sheet gains a printed-cards batch and an Activate tab, and an app's role can be granted all of it without reading a code.
