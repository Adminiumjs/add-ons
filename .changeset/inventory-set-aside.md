---
"@adminium/add-on-inventory": patch
---

**Stock can be set aside for one job or order**, by any app that asks for it. Nobody else sells, moves or picks it, and it is used up or given back later. A job may also wait for a part that is not there: the part goes on a draft order for its supplier with the job's number, reads ordered once the order is sent, and is set aside as soon as the delivery is booked in. The app is told what became of it: set aside, waiting, ordered and for which day, or let go.

A new page, "Set aside and waiting", lists who has what. A manager can let one go there; whoever has waited longest for it gets it. Two new automations put what somebody waits for on a draft order and tell the stock manager. Both are on, and do nothing until an app sets stock aside.

Apps that already use Inventory work as before.
