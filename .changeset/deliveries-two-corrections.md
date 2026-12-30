---
'@adminium/add-on-deliveries': patch
---

On MySQL, an order whose address was corrected and that was saved again within the same second could be refused with "The add-on this depends on did not answer as it should". Both saves go through now.
