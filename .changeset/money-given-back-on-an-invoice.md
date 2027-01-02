---
"@adminium/add-on-invoices": patch
---

**An invoice paid in part says what was given back.** If your app hands the invoice what was refunded (the slot `refunded`), it now has a row "Refunded" under the payments. With any other app nothing changes. The amount due is the one your app keeps. Only where it keeps none is it worked out, and then an invoice that was paid in full, or whose payments were all given back, doesn't ask for the money again.

**A VAT ID is called a VAT ID.** On many invoices the customer's VAT ID was printed as "Tax number". The same was true of the payee's number on a self-billed statement.

**A credit note without tax says so after your business stopped being a small one.** It used to carry no reason at all once the setting was switched off, and its e-invoice was held back. It now says that no VAT was charged. While the setting is on, it names § 19 UStG as before.

A credit note can also name the customer's order number, as the invoice does.

An invoice you already sent keeps the file it went out with. Only a copy drawn after something changed on it, such as a payment, has the new words. For app makers: `poNumber` is now a slot of `credit-note`, and `invoices/invoice@4` maps it.
