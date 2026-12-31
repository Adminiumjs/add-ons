---
"@adminium/add-on-invoices": patch
---

A line whose unit price is kept to four places no longer stops an e-invoice when the quantity is large (up to about 10,000). The price in the data is then given to six places, so that it comes to the line's amount. A price that does not belong to the amount is refused as before.
