---
"@adminium/add-on-invoices": patch
---

An app that works out itself what a credit note takes back can hand over its own figures: net, tax and tax rate of up to three parts. They are printed as they are. If they don't add up to the amount of the credit note, or a tax doesn't follow from its rate, the credit note is never made, with e-invoices or without, and says why. The tax may be off by the cents of rounding: one for each line of the invoice at that rate and one for each other credit note. Without them nothing changes.

A credit note that maps an amount and the invoice's own figures, but neither the invoice's other credit notes (`credits`) nor figures of its own, is refused and says what to map. Before, it could be made out over the whole invoice.
