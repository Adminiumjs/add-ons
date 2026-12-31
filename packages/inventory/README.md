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
- **Shelves and pallets**, in a place that is kept by them. Off until somebody
  switches it on for a place.
- **Numbered pieces**, for items that ask for the number of each piece.
- **Goods of others**, which lie here and are worth nothing in your books.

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
would see which one it was.** Since 1.0.70 this holds for `hold-item` too: what is set aside names its row to the
stockroom only with `paper` or `for`. Inventory still remembers the row, for its own code: `take` finds what was set
aside for a job either way. What an earlier version set aside keeps the name it had.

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

## Shelves and pallets

From Adminium 0.4.33 on. A place is kept by shelves once somebody says so on the page **Shelves**. What is in stock there
stays as it is and counts as not put away; every other place, and every app, goes on as before.

- A **shelf** has a code and a number on the walk through the place. Stock is taken expiry date first, then in the order
  of the walk; a shelf can be marked to be taken from before all others. The page adds shelves a row at a time (A-01 to
  A-24) and prints their labels as Code 128.
- A **pallet** or a **box** has a number of its own and stands on a shelf, or on none. What lies on it goes where it goes,
  to another place too, in one save: all of it, or the pallet stays where it is.
- A shelf or a pallet is taken out of use only when nothing lies on it, and can be used again later.
- **Put away and move** is made for a phone or a hand scanner: scan the thing, scan the shelf, press Enter.
- **A count** can be of one shelf, one area or one batch. What lies on a shelf and is on no list is written down beside it.
- Don't move goods while a count is open: what goes from a shelf already counted to one that is not is counted twice.
- Two counts may be open for the same shelf: the second books only what it says beyond the first. A count your app hands in with
  `count-item` is not told to an open sheet: post or cancel the sheet first, or the same difference is booked twice.
- A delivery's line may name its shelf. A transfer names the shelf it leaves and the one it reaches.
- A shelf never holds less than nothing. Only goods that are not put away can go below zero, for an item that may.
- What is undone finds its goods where they lie by then. A delivery, a transfer or a count is taken back from the shelves
  its goods were put on since; goods that come back to a shelf out of use, or a pallet that was carried away, are back in
  their place and not put away.
- Goods set aside **by batch** stay on their shelf until they are used, or go with their pallet inside the place.

An app may map `spot`, a link to `spots`, in `use-item`, `take` and `make`. Without it, goods are taken in the order above, and what
is made is not put away yet. A hold on goods names the batch, and the shelf is found when they leave.

## Numbered pieces

An item can ask for the number of each piece (**Asks for a number**): when it leaves, or when it comes and when it leaves. A delivery
of such an item is posted once there is a number for each piece. **Find a number** says whether a piece is here, when it
came and with which paper it left, and notes by hand what was never booked.

An app that sells or lends such pieces posts into the second ledger, **`floor`**:

```json
{ "id": "number", "into": { "addOn": "inventory", "ledger": "floor", "action": "number-out" },
  "post": { "on": { "to": ["handed_over"] } }, "reverse": { "on": { "to": ["returned"] } },
  "map": { "item": "item_id", "number": "serial_number" } }
```

- **`number-out`** notes that the piece left, **`number-in`** that it came. Numbers are kept in capitals, with no
  spaces and no dashes: give your column the rule `"normalize": "code"`. A number handed over in another spelling is refused.
- A number nobody booked in goes through with the note `number-unknown` and is kept, marked "never booked in"; with `strict` it is refused.
- A number that is here already cannot come in again: `number-known`. One that has left and is named again is told as `number-unknown`, and keeps the paper it left with.
- A number says nothing about how much is in stock. Take the piece out with `use-item` or `take` on the same row.

## Goods of others

An item whose **Where it comes from** is *Belongs to somebody else* names its owner. It is received, put away, counted and
used like any other, and nothing else: it has no cost and no value, no shop sees it as available, it is never put on an
order and never made. Whose it is can only change while none of it is here.

- An app that knows whose goods they are says so with `"theirs": { "value": true }`; `hold-item` refuses them without it (`not-ours`), and
  a use goes through with the note `not-ours`. A customer who buys through a link to such an item is told that there is none.
- **`owner`** (ledger `floor`) hands Inventory a row of your own customers as an owner; a new name there reaches every item by itself. Hand over
  businesses. A private person's name is not for the stockroom.
- **`adopt`** takes `owner`, `owner_number`, `asks_number` and `source` `theirs`, so that an article of your own table becomes such an item in one save.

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
