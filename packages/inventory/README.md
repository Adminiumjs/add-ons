# Inventory

Keeps stock for a business that already runs on its own tables: what is on
hand, where, in which batch, and what it cost. The rows of your own tables —
an order line, a visit, a booked room — take from it, hold it and give it back
in the same save that writes them, or the save writes nothing.

Nothing is fetched from anywhere and no account is needed.

## What it keeps

- **Items**, with a unit, a reorder level and an average cost.
- **Places** stock is kept in, and how much of each item is in each.
- **Batches**, with an expiry date where the item has one. The earliest
  expiry is used first.
- **Movements**: every change of a quantity, with what caused it.

## How your tables use it

An app says, in its own manifest, which of its rows use stock and when: a line
holds two bottles while its order is open, takes them when the order is paid
and gives them back when it is cancelled. Adminium asks this add-on which rows
that makes, checks the answer and writes it with the order. The add-on decides;
Adminium reads and writes.

An item that may go below zero is sold also while this add-on gives no answer;
Adminium works the sale out afterwards. A count needs those sales first, or
they would be taken off twice: typing a count has them worked out at once, and
while some still wait the count is not saved and says so. This needs Adminium
0.4.17 or later.

It attaches to no app in particular, and works with none at all: stock can be
received, counted and moved from its own screens.

## Set aside for one job

A row that wants a part for itself (a repair, a production order, a back-order)
posts into **`hold-item`** with an item and a quantity:

```json
"postings": [{
  "id": "part",
  "into": { "addOn": "inventory", "ledger": "stock", "action": "hold-item" },
  "reserve": { "on": { "to": ["wanted"] } },
  "post": { "on": { "to": ["fitted"] } },
  "reverse": { "on": { "to": ["given_back"] } },
  "map": { "item": "item_id", "quantity": "qty", "place": "place_id", "for": "job_number", "wait": { "value": true } },
  "heldUntil": "hold_until",
  "hears": { "part_state": "state", "part_got": "got", "part_due": "expected_on" },
  "receipt": "part_receipt"
}]
```

- **Setting aside** never promises what is not there, whatever the item says of going below zero. Of two
  jobs that ask at once for the last one, one gets it.
- **`batch`** keeps one exact batch or serial number; nothing else picks it.
- **`wait`**: a row that is short is not refused. It gets what there is and waits for the rest, oldest first.
  What is missing goes onto a draft order for the item's supplier, with `for` beside it (at most 80
  characters: a job's number, not a customer's name), and is set aside in the save that books the delivery
  in. A customer on a public page never waits, so none can make you order.
  A row Adminium itself makes afterwards (`issues`, a rule) may wait.
- **Give the quantity** when you make the row. One left to the column's default is not there yet when the
  posting is read, and the row is refused.
- **While Inventory cannot be asked for a moment**, a row staff or Adminium save is kept and asked for a little
  later, unless its item is set to "Stop when out": that one is refused, with "try again".
- **`heldUntil`** cannot move while something is held: give it a day far enough away, and let go when the job ends.

- **`hears`**: what became of the part, written back onto your row by Adminium whoever moved it: its state
  (`waiting`, `ordered`, `held`, `fulfilled`, `released`), how much of it is here, and the day the rest is
  expected. The columns may be empty, and nobody else writes them. `released` while the job still wants
  the part means that a manager let it go: ask for it again.

The page *Set aside and waiting* lists it all; a manager can let one go, and who waits longest gets it. "Use stock" and transfers leave
set-aside stock alone. A till or a visit that takes it all the same goes through, staff are told to look,
and *Stock by place* shows what is set aside but missing.

## Taken in parts, made here, and a batch stopped

Three more actions, from Adminium 0.4.25 on. A table of material taken for a job posts into **`take`**, a table
of what the job makes into **`make`**:

```json
"map": { "item": "item_id", "quantity": "qty", "batch": "batch_id", "place": "place_id", "held": "part_id", "kind": { "value": "consumed" } }
"map": { "item": "item_id", "quantity": "qty", "batch_code": "code", "expires": "best_before", "cost": "unit_cost", "place": "place_id", "state": "state", "unnamed": { "value": "-" } }
```

- **`take`** takes exactly this batch. `held` is a link to the row that set the material aside (`hold-item`), or
  empty: what was set aside goes down with each step, and the rest stays set aside until that row lets go. More
  than was set aside goes through; an item kept by batch needs its batch. Undone, the goods go back where they
  were, and back to the job.
- **`make`** puts goods on the shelf with their batch, their date and what they cost, once; a cost of 0 is a price.
  A second output with the same code joins its batch and its state; goods that wait for a check cannot join a batch
  that is clear, and are refused with `needs-batch`. Whoever waits for the item is served in the same save.
- **`batch-state`** says of a batch that it is `clear`, `waiting` (for a check) or `blocked`, everywhere or in one
  `place`. A batch that is not clear is on hand and not available: nothing picks it and no shop sells it. Work
  already done with it goes through with the note `blocked`, and so does a sale that finds only stopped goods;
  Inventory's own pages and a customer's row are refused, but for throwing it away. What was set aside without naming a batch moves to other batches while they last; the youngest waits.

**Whose paper a movement names is yours to say.** A movement of an app says what moved, and names no row of yours,
so a stockroom never learns whose visit or whose stay an item was used for. Where it may know, map `paper`
(`"paper": { "value": true }`; `use`, `use-item`, `hold`, `return`, `take`, `make`), or give a name in `for`: the page
of a batch then shows the order or the job beside the movement, as a link for whoever may open it. Without it the page
says which app it was, when and how much, and that the app keeps the number.
What is undone says what was said when it was booked.
**Never map `paper` or `for` on rows that are private, a patient's visit or a guest's stay: everybody in the stockroom
would see which one it was. And never set goods aside for such a row with `hold-item`: what it keeps always names its
row to the stockroom, with `for` or without. `hold` and `use-item` do not.**

Without an app, two screens do the same by hand. **Batches** opens one batch: what came in, what is here, where the
rest went, with the papers that may be named, and the button that stops it, which says before the tap whose order it
touches. Everybody in the stockroom may stop a batch; the stock manager lets it go, and a stopped batch can still be
written off, counted or sent back. **To make** lists the items marked *Made here* that are low or waited for, and
*Add to stock* books in what was made. Such an item is never put on a draft order: the stock manager is told how much
to make. Where the item's last goods came in from an app, the screen warns before the same goods are booked twice.

What a stop doesn't cover:

- The owner of Adminium can untick "Stopped" by hand in the table of stock levels, and the goods there are on sale
  again at once. The state of a batch itself can't be written by hand: stop it, and let it go, on its page.
- "On hand" counts stopped goods, "available" doesn't. A screen that reads only the first shows them as there.
- Goods of a stopped batch that come back without their batch named lie with the goods that have none, and can be sold.
- Staff of an app who name a stopped batch get it, and are told. Only Inventory's own pages and customers are refused.

## The file that decides

`dist/server.js` implements the `posting-rows@1` contract. It is one classic
script with no `import` and no `require`. It is pure: no clock, no randomness,
no network. The moment a posting is made is handed to it as text, so the same
input always gives the same answer.

## Building it

```bash
npm run build       # dist/server.js
npm test            # the manifest, the built bytes and the release sweep
```
