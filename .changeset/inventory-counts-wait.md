---
'@adminium/add-on-inventory': patch
---

**A count no longer takes a sale off twice.** When Inventory could not be asked for a moment, a sale of an item that may go below zero was saved all the same and worked out later. A count typed in between read the books without that sale, and the sale was taken off a second time afterwards. Typing a count now has such sales worked out first. If one cannot be worked out yet, the count is not saved, says how many rows it waits for and can be tried again in a moment. In eight languages.

Where you say that staff may not hold more than there is, an order that is too large to be checked is refused too, instead of being saved to be checked later.

A large order is worked out about twenty times faster: twenty dishes of twenty ingredients from five deliveries no longer run out of time on a slow computer.

Inventory now needs Adminium 0.4.17 or later. Your items, stock and counts stay as they are.
