---
"@adminium/add-on-invoices": patch
---

**An invoice shows what the delivery cost.** An app can hand over the delivery of an order: it is printed on its own row under the subtotal, so that the lines, the delivery and the tax come to the total. It can have a tax rate of its own. A credit note takes it back with the lines, and an e-invoice says it as a charge with its tax. Documents without a delivery stay exactly as they are. For app makers: the slots `delivery` and `deliveryTaxRate` on `invoice` and `credit-note`.
