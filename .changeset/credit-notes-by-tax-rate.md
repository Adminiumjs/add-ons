---
"@adminium/add-on-invoices": patch
---

**Credit notes say which tax they give back.** In an app that uses the new kind of invoice, a credit note on a part of an invoice shows a line for each tax rate, with the tax in it, and your books get the same figures. It can take back one rate only, if that is what came back. Where you send e-invoices, it is one as well, with an original of its own that never changes.

**Tax worked out once for each rate.** On new invoices of such an app the tax is worked out from all lines of a rate together, as most accounting programs do it, so the total no longer differs from theirs by a cent. Invoices you already sent stay exactly as they are.

**Prices with four decimals, and a reference for the customer.** A litre at €1.5290 is printed as it is. An invoice can carry the reference your customer asked for, such as a Leitweg-ID for an authority in Germany.

**Nothing is sent that can't become an e-invoice.** With e-invoices switched on, Adminium says what is missing before the invoice is sent: a postcode, or a VAT ID with a digit too few. The invoice stays a draft that you can put right. If a payment sends the invoice by itself, you can fill in what is still empty on it until the e-invoice is made.

**Names in any alphabet.** A customer's name in Greek, Cyrillic or Chinese, an arrow or a tick no longer stops an e-invoice. The PDF writes them in Latin letters, or as "?", and says so; the data inside keeps them as you entered them. If a customer's name or address would read "???", the check before sending says so; you can send it all the same. A small invoice, or one to a private person or abroad, keeps every letter and is a web page to print instead of a PDF.

Needs Adminium 0.4.33. For app makers: the new shape is `invoices/invoice@4`; `@1` to `@3` do not change.
