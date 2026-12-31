# Offers & gift cards

Discounts, discount codes, vouchers, packs of uses, gift cards and store
credit for a business that already runs on its own tables. An order's
reductions are worked out, and what was used is recorded, in the same save
that writes the order — or the save writes nothing.

Nothing is fetched from anywhere and no account is needed.

## What it keeps

- **Offers**: a percent, an amount, a fixed price, a bonus item or a price by
  quantity, with the days, hours, minimums, groups and limits it is held to.
- **Codes** a customer types, each with its own limit and last day.
- **Vouchers and packs**: one use of a thing or an amount, or ten classes.
- **Gift cards and store credit**, with every row that put value on one or
  took it off. A card never goes below nothing.
- **What was applied** to each order line, as it read at that moment.
- **Points**, if you switch them on: members, what their orders earned them, the
  rewards they swap points for, levels, and the month each point ends in. Of
  somebody who left, the address and the mobile for a while where points were
  missing or swapped lately (see Leaving), and the rates that were in force.

## How your tables use it

An app says, in its own manifest, which of its tables is an order whose price
may be lowered, which a payment a card may make, and which a line that sells a
card or a voucher. Adminium asks this add-on what the reductions come to and
which rows a use, a payment or a sale makes, checks the answers and writes
them with the order. The add-on decides; Adminium reads and writes.

It attaches to no app in particular, and works with none at all: a card can be
issued, a voucher used and a code made from its own screens.

## The six shapes

`src/shapes/*.json` are the parts an app spells out on its own tables, under
its own column names: `discountable@1` (an order, its lines and its typed
codes), `card-payment@1`, `card-sale@1`, `voucher-sale@1`,
`card-sale-online@1` and `voucher-sale-online@1`. An app copies the files it adopts and holds its tables to
them with `shapeFit` (`src/testing/fit.ts`) in its own suite.

## Selling a gift card

A line sells a card in one of two ways.

**At a till** (`card-sale@1`). A cashier makes the card first and the line
names it (`gift_card_id`). When the order is paid, `issue` loads the card and
makes it active, and its mail goes out; when the order is cancelled, the
sale's reverse takes back what is still on the card, or what was written off
when the card was closed since, and tells staff to check when some of it was
spent.

**Online** (`card-sale-online@1`). Nobody can make a card for a shopper, and a
host is never handed the key of a row Offers makes, so the sale makes it. The
line carries what the card needs (`to_name`, `to_email`, `message`, `sender`,
`language`) and the amount, and two postings:

- `issue`, with three phases. **Reserve**, when the order is written: a card is
  made, inactive and holding nothing, for the recipient, and it names the line
  that made it (`gift_cards.source_table`, `source_row`). Cards paused, the
  least and the most a card is sold for, an address that is none and a message
  over 200 characters are refused here, before anything is paid. A name or a
  message is never refused for what is in it: the column takes plain text
  alone, so a digit in a name, a symbol, a link or a telephone number is left
  out.
  **Post**, when the order is paid: the card is loaded, made active and mailed
  once — what was judged at the reserve is not judged again. A post set off by
  a guest's own save is refused (`not-allowed`): a guest never pays by saving,
  the money is recorded by the payment's own path or by staff, and a card made
  active from the public door would be a card nobody paid for. A line that
  sold a card and finds none made in its round (posted again after a cancel,
  or a rule with no reserve) loads nothing and tells staff to check. **Reverse**, when
  the order is cancelled: a card whose order was never paid is cancelled
  (`void`) and nobody is told; a paid order's card is left for the recall.
- `recall`, named by the line itself (`{"row": true}`), fired by
  the same cancel. It takes the card's own lock — the one a payment by the
  card takes — so a spend and a recall take turns. It is refused (`used-up`,
  with what is left) when the card has paid for anything — read from its
  payments, not its balance, so a top-up since or a manager cancelling a spent
  card by hand hides nothing — or, still in use, holds less than the sale put
  on it: the order's money cannot then go back. A card cancelled or run out by
  its last day with nothing spent passes and stays as it is; what was written
  off then is set right (below). A card spent and
  then run out is refused like any spent card: staff refund by hand what they
  judge is owed. Otherwise what is on the card is written
  off, the card is cancelled with a reason (the host may map its own to
  `reason`), and a recipient who was sent the card gets the "cancelled" mail.

**A part of it refunded.** The app's refund row posts into `recall` too, with
`sale` mapped to its link to the line that sold the card and `amount` to the
sum that goes back:

```json
{ "id": "card-part", "into": { "addOn": "offers", "ledger": "value", "action": "recall" },
  "post": { "on": { "create": true } },
  "reverse": { "on": { "column": "state", "in": ["failed"] } },
  "only": { "column": "line_id", "set": true },
  "map": { "sale": "line_id", "amount": "amount" } }
```

- The sum comes off the card in the save that writes the refund, under the
  card's lock, once for a refund row. At most what is left of what the sale
  put on the card: a card's oldest money is spent first, and value somebody
  put on it later stays on it. More is refused (`used-up`, with what is left)
  and nothing is written.
- It is a row of its own kind (`recall`, "Sale refunded"), against the row
  that loaded the card: neither spending nor a manager's change, and `app` in
  the books. A second refund, and a cancel of the whole sale, see what is gone.
- With nothing left, the card is cancelled and its holder told, as when the
  sale is. (A card this sale only topped up stays.)
- The refund did not go through: `reverse` puts the sum back, once. **Trying it
  again takes a new refund row**: a row that failed never takes the sum a second
  time under this posting. An app whose failed refund can go through after all
  on the same row adds a second posting for that: `post` on `{ "column": "state",
  "in": ["done"], "from": ["failed"] }`, `reverse` on `{ "column": "state", "in":
  ["failed"], "from": ["done"] }`, with the same map. It is refused when the
  card no longer has the sum.
- **Every refund row of a card names the line that sold it**, also one that
  the app or Adminium writes by itself. With `only`, a row with no such link
  takes nothing off any card; without `only`, it is refused.
- A card cancelled or run out: what has come to it since comes off it like off
  any card. What was written off when it was closed may still go back with none
  of the sale's money spent, and is refused with some spent. Two rows say so,
  of one moment: a part of the write-off taken back (`write_off`, `ended` in the
  books) and the refund that takes it off (`app`). The card holds what it held
  and stays closed, and the books, which lost that money when the card was
  closed, do not lose it twice. The Look up page shows the two as one line. A
  refund that fails undoes both. A card past its last day that has not been
  closed yet still gives back what is on it.
- Once the whole sale is cancelled, what was on the card is owed to the buyer:
  its refunds pass and write nothing, and one that fails gives the card nothing
  back.
- An app whose cancelled sale can stand after all gives the whole recall a
  `reverse`. The card gets back what still stands written off by it: what was
  undone or refunded in between came out of that. Let a sale stand again only
  while its money has not gone back: a refund made after the cancel writes
  nothing on the card, so nothing there would hold it against the buyer.
- An app's own row undone after the card was closed goes the same way: a till's
  ticket or a top-up (`issue`, reversed), or money given back to a card that is
  taken again (`refund`, reversed). What was written off comes back for that much
  and the app's row takes it off, both with the note "Taken back after the card
  was closed.". It is never refused. What was spent is not there to be found, and
  staff are told to check.
- An empty `amount` is a recall of the whole card, as above: a refund row
  always names its sum.
- Offers keeps no currency beside a card: the sum is in the money the card is
  in. An app that takes several maps the sum in that one, or refuses.
- An Offers without this input refuses the save, so ask for the version that
  brought it.

**Money that comes to a closed card** — a payment called off or given back, a
refund that failed:

- A card that is cancelled only because a refund left nothing on it is a card
  again, with exactly that money. A holder who was told it was cancelled is
  sent it once more; one dated for a later day goes out on its day. Not after
  its whole sale was cancelled: then it stays cancelled.
- A card that a person cancelled stays cancelled, and one that has run out
  stays so. The money stands on it, its row in the history says "Came back
  after the card was closed.", the Look up page says so of a cancelled card,
  and staff who made the change are told to check. Nobody is mailed. The money
  leaves the card by a refund of its sale.

Every reverse of a save runs before its posts, so the two must fire on the
same cancel. **A host that does not post `recall` on that cancel — on a later
save, or not at all — leaves a paid, cancelled order's card alive**, with its
money given back.

**A card's amount is never a guest's value.** The line copies it from the
shop's own row (a price the shopper picks); a public entry that lets a guest
write it sells a card of any worth for whatever the order charges. The fit
check says so. A host that gives a
card's balance no page (`outbox.pages.app.balance`) still prints the mail's
"Ask at the counter for your balance."; a shop that sells cards online names
its balance page.

A shopper's line may carry `send_on`, the day the card is to be sent. It is
judged when the order is written: not a past day, not over a year ahead, and not
after the last day a card sold today would have.

Offers cannot tell from a payment whether the order it pays holds a gift card:
`spend` pays what the host maps to `due`. To keep a card from paying for a
card, map `due` to what is due for goods, or refuse card payments on such an
order with the posting's own `refuses`.

**What each row of a card is in the books** (`card_ledger.books_way`): `cash`,
`card` or `other` where it was sold or topped up on Offers' own page and paid that
way, `corrected` where a person changed the balance, `ended` where a card was
cancelled or ran out, `app` where an app's own row sold, spent or gave it back,
and `brought` where the value came from another till. Rows written before Offers kept this have
none: empty means unknown, and nobody guesses.

**Offers tells the books itself what it does to cards** (`books.cards` in the
manifest, from Adminium 0.4.24): what is sold or topped up on its own page,
with how it was paid, and what is corrected or ended. A sale, a payment or a
refund in an app is the app's to tell, so a card sold at the till is never
booked twice. Such a row names the app (`source_table`); a write-off, and a row
that sets one right, names the card, whoever asked for it. Each month Adminium
holds what is left on all cards against what the books owe on them.

## Printed cards sold at a counter

A shop that sells gift cards for cash in person — at a market stall, over a
counter — makes them in a batch: "so many cards, each worth so much"
(`card_batches`: `count` from 1 to 200, `amount`, `active`, `paid_by`, `note`).
The one save that writes the batch makes every card of it, or none
(`make-cards`), each with the batch it came from (`gift_cards.batch_id`) and
the value it carries (`gift_cards.face`). The least and the most a card is
sold for, and the switch that pauses cards, hold here as for any card.

- **Paid for already** (`active: true`, with how it was paid): each card is
  active at once and holds its amount, with the last day a card gets.
- **Paid for when sold** (`active: false`): each card is inactive and holds
  nothing until the counter sells it. Then the code on the card is typed or
  scanned into a new `card_activations` row (`card_code`, `paid_by`, `note`).
  Adminium finds the card by the code — the person holding the card needs no
  role that reads codes — and the ledger (`activate`) checks the code once
  more, loads exactly the printed value and makes the card active, its months
  starting that day. A card already active is refused as `used-up`, a
  cancelled one as `void`, one past its last day as `expired`, and a card made
  without a printed value as `not-valid`; a code nobody has is `unknown` on
  `card_code`.

The batch prints as `gift-card-sheet`: A4, ten cards the size of a business
card (85 × 55 mm) to a page with light crop marks, each with the business
name, "Gift card", its value, its code and its QR code, and either its last
day or, while unsold, that it is good once activated. `gift-card-sheet-one`
prints one card of a batch again, at the place on the sheet asked for
(`position`, 1 to 10). The codes are on the sheet only. The save that makes a
batch hands its maker one print of the sheet — the batch has a code of its own
(`GB-`) for exactly that — so a counter role that reads no code prints the
cards it just made, once; a role that reads codes prints them again.

An app gives a counter role of its own exactly this, and nothing that reads a
code: `card_batches` read and create, `gift_cards` read (with a `readable` list
that leaves out `code`), and `card_activations` read and create (`creatable`:
`card_code`, `paid_by`, `note`).

## Selling a pack online

`voucher-sale-online@1`. The line carries what the pack is (`sale_amount`,
`pack_name`, `pack_uses`, `pack_what`, a link to what it covers), all copied from
the shop's own row, and who holds it, from the signed-in customer. A guest
writes none of them; the fit check says so.

- `sell-pack`. **Reserve**, when the order is written: nothing is made, and
  everything is judged. A guest's order must have proved who is buying
  (`proved`: a column Adminium attests, or that only a verified, claimed create
  sets). **Post**, when it is paid: the pack is made, sold, in the holder's name,
  and its mail goes once. The holder's name is kept as plain text, without what
  does not fit, or left empty: a name never stops a paid order. An unpaid order
  that is cancelled has made nothing.
- `recall-pack`, fired by the same cancel, under the pack's lock. It is refused
  (`used-up`) once any use stands, held or counted. A use given back no longer
  counts. Otherwise the pack is cancelled. Its `reverse` fires when the order is
  paid, so a cancel, a new payment and a second cancel each recall their pack.

**How long a pack lasts.** The first of these that the line gives: `valid_until`,
a date, the last day it can be used; `valid_days`, so many days after the day it
is paid; the place's own number of months (`pack_expiry_months`). A pack given
`valid_until` ends hard: a use given back after its last day does not bring it
back, where any other pack gets thirty days more. Staff can still change a
pack's last day by hand on the vouchers page.

**A pack good from a later day.** `usable_from`, a date: the pack is sold and
paid now and can be used from that day — for a buyer who did not ask to start
inside their withdrawal period. `valid_days` and the place's months are counted
from it. Used before, it is refused as `not-yet`, with the day in the refusal's
`name`; only its holder and staff are told so. A day that has come by the time
the pack is paid holds nothing back, and `at_once`, a yes, sets the day aside
(the buyer asked to start now, or bought at the counter). It may be a year ahead at most, and never
after `valid_until`. The holder's mail says the day, and so does what they read of the pack.

**A class the seller calls off.** A use given back after a pack's last day
gives the pack thirty days more; one given back before it moves nothing. When
it is the seller who called off, give `called_off` a yes on the give-back of
the posting into `redeem`: the pack is then
good for at least thirty days from the give-back, even when its last day is
today or near. A pack that lasts longer keeps its day, and one bound to a
membership's period still ends with it.

**A pack good at some places only.** `only_at`, text: the keys of the places
with commas between them (`north,harbour`), at most 40. It covers a line that sells what
the pack covers **and** carries one of those keys as a tag, so the app's price
rule names the line's place: `{ "column": "location_code", "as": "tag" }` in
`what`, a text column. A line at another place, or one that says none, is refused as
`not-for-these-items`. Map `everywhere` too, the pack's own yes or no: a pack
that is not good everywhere and names no place is then refused when the order
is written, never sold as good everywhere. With neither input a pack is good
everywhere, as before. A tag is compared by its text alone, so give the place
the only tag of a line, or keys no other tag has.

**A membership's credits.** An app that sells memberships makes a pack for each
paid period: `valid_until` the period's end (which Adminium writes as the
period's last day, on the venue's clock), `amount` 0, since the period's payment
is the sale, and `quiet`, so the holder gets no mail about the pack: the app's
own mail about the period tells them. A refunded period is recalled with
`even_if_used`: the uses taken stand, the rest is gone, and the recall is never
refused. A pack holds at most 50 uses, so a membership with no limit makes none.

**Which pack is used.** An order may name several packs, typed or held
(`held:<key>`, a member's own): Offers uses the one that ends sooner first, by
its last day (one with none comes last), then the one with fewer uses left, then
the order they came in. A later pack covers only what the earlier ones left; one
left with nothing to cover is not used and refuses nothing, so an app may name
every pack a member holds. A pack also covers a line with no price (a lesson a
membership's credit opens): it takes a use and takes nothing off, and the use is
recorded at the order's post as any other. A voucher for a thing is never spent
on a line with no price.

**A pack's money goes back through the cancel, and no other way.** A refund row
that does not cancel the order runs no recall, so the pack would stay usable. A
host keeps the refund of a pack sale behind the cancel.

## Member prices

A group is who an offer can be limited to, by their address. An app that sells
memberships keeps its members in a group while their membership counts, so an
offer limited to that group is a member price.

- `group-member` names the group (`group`, a link to `groups`; empty, and
  nobody is put anywhere) and the person's address (`email`). Its **post**,
  when the membership starts counting, puts them in the group; its
  **reverse**, when it stops, takes them out. Nobody is told.
- A person is in a group while their row's `active` says yes; a row stays when
  they leave, so the group still knows them when they come back. `held` counts
  what holds them: two memberships hold a person twice, and the first to end
  leaves them in.
- A row staff added by hand has no count and is theirs: no membership counts
  it or takes it away. Staff take anyone out by deleting their row.
- A group's `members` counts only those in it now.

## Points

Off until a manager writes the terms members say yes to and switches it on. An
order gives points by its money or by itself (a stamp card). Points are swapped
for a reward: money off, or a thing. A reward is an ordinary voucher in the
member's name, so everything that takes a voucher takes it. Points end with a
month, 36 months after they were earned unless you set another figure, and a
mail goes a month before.

**An app takes part with postings on its own rows**, into the ledger `points`:

- `points-earn`, from the order. **Post** when it is finished, **reverse** when
  that is undone. `base` is what counts (goods after discounts), `member` a link
  to `points_members` or `email` the address. The column behind `email` needs
  `normalize: "email"`: an address is compared as it is stored. Nobody becomes a
  member by an order. **`base` must stand still once the order is finished**: a
  column a posting reads cannot change while the posting stands. Never give it a
  figure that a later refund lowers; the refund has a posting of its own.
  **The rate the order was promised**, all of it optional: `rated_at` is the moment
  the order was made, a column the app stamps itself. Offers keeps its rates with
  the moments they began, and the order earns by the one in force then, however
  long it takes to finish. `rate`, `rate_by` and `rate_from` are `points_each`,
  `points_by` and `points_from` as the page showed them: they count where such a
  rate was in force at that moment or in the hour before it, for a page that was
  open while the rate changed. Any other figure is not listened to, and nothing
  is refused over it. Without `rated_at` today's rate counts.
  A rate is changed on the Points page, or by a script with a row in
  `points_rate_changes`: it sets the three figures and keeps the moment, in one
  save. Figures written into the settings themselves count from then on, but
  their moment is not kept.
- `points-return`, from the refund row, with `order`, `amount`, `order_base` and
  `order_total` (what the order came to, without gift cards sold on it). Where the
  app knows it, `goods` says how much of `amount` is for goods, and `order_goods`
  what all goods of the order cost the customer (left out: `order_base`): the
  points go back by the goods alone, so shipping given back takes none.
- `points-join`, `points-swap` (`kind`: `swap` or `undo`) and `points-close`
  (`kind`: `leave`), from a row of the app's own where a guest asks for it. A swap
  by a member's link needs `proof`: their address, or the last three digits of
  their mobile. Adminium counts the wrong ones: after ten for one member in a day,
  or twenty by one person in an hour, a swap is refused with `too-many-tries` and
  `retryAfterSeconds`, so an app needs words for that. A right one costs nothing.
  Whoever reads the member's details anyway is asked for no proof, and lets the
  others try again from the member's page. An app's role reads `points_members` and `points_rewards` through
  its grants and never writes `points_actions`, which is for this add-on's own
  screens. `points-join` also takes over a balance from before (`kept`, `ever`).
- `points-unbring`, from the row that made that `points-join`, takes it back:
  `points` off the balance, and `ever` off what counts for a level (left out: all
  the row brought). It needs a `reason`, and never puts anybody below nothing.

**An Offers that does not know an input or an action refuses the save.** The inputs
`rated_at`, `rate`, `rate_by`, `rate_from`, `goods`, `order_goods` and `said`, and
the action `points-unbring`, are newer than 1.0.60. An app that must also run beside
an older Offers keeps a posting without them, and lets a column of its own say
which of the two fires.

**Every entry says where it is from.** `source_label` is the order's number, or the
reward's name for a swap and an undo, and `app` is who sent it: an app that shows
the points of another app names the place, not a number nobody knows. `said` is
what was typed for the member to read. The reason of points given or taken on the
member's page is that; an app hands over `said` only where whoever types is told
who reads it. `reason` and who did it stay with the staff.

**What an app's own pages show** comes from Offers itself, on the app's key:
`settings` answers one row while points are on or ending (the name, by money or
by order, how many, from which sum, after how many months they end, how many
days before that somebody is told, and the terms), and none while they are off.
Somebody can join while `points_state` is `on` and `points_terms_version` is
filled. It has been there since 1.0.60: on an install that switched Offers on
before, whoever updates has to allow the new read, so an app that keeps a copy
of the row keeps it as its second answer.

**What a refund does.** The points of an order are always the rate on what is
still paid of it. Where they are spent already, rewards nobody used are undone,
the newest first. What is still missing leaves the member below nothing: the
next orders fill it, and nobody is asked for money. While a member is below
nothing, a reward they still hold rests (`vouchers.points_below`) and works
again once the points are there.

Points that had already ended unused are gone, and a refund does not ask for
them. A refund also never gives points.

**No sale fails because of points.** A member has at most 2,000,000,000 points.
An order that would give more gives what fits, and is finished like any other.
By hand, or by joining two members, more than that is refused.

**A refund made at the payment provider**, and not in Adminium, makes no row, so
its points stay until a manager takes them back by hand. By hand nobody is put
below nothing.

**Leaving** ends all points and takes the name, the address and the mobile off
the member and off what they asked for. Rewards they have already stay theirs,
unless they leave below nothing: then the ones not used are undone, the newest first,
until nothing is missing. In two cases the address and the mobile, and
nothing else that says who they are, stay with the row for a while
(`kept_until`):

- **For one year** where they leave below nothing. Whoever joins again with that
  address or that mobile starts with what was missing.
- **For 60 days after their last swap**, because an order may still be refunded
  whose points are spent. When it is, they stay for the year, counted from leaving.

After that day they are deleted without anybody doing a thing, and what was missing
is nobody's any more. An erasure deletes them at once. The row is no membership
meanwhile: its `state` is `left`, it earns nothing and swaps nothing. The sample
terms say this to the members. **Terms you wrote yourself should say it too.**

**Two members who are one person** are joined by a manager. Points, months and
rewards nobody used yet move to the one who stays. The other row stays as a sign:
its `state` is `left`, `merged_into` names the one who stays, and it keeps its
address, so orders still open and orders under the old address give their points
to the one who stays. An app that finds a member by an address follows
`merged_into`. A member others were joined into always has to be the one who
stays.

**Somebody asks to be erased.** Erasing an address on Adminium's privacy page
takes the name, the address and the mobile off the member with that address, off
their months, their groups, their rewards from points and the mails that wait. Somebody who left and
is still known (above) is found and erased the same way.
The sums stay and are nobody's. The address of somebody who was joined into
another member is erased by itself. Three things to know:

- A member known by a mobile alone is found, handed their data and erased by it.
  Where there is an address too, the mobile takes the mobile off, and the address
  the rest.
- Two people joined into one member have a row each, and each is told of their own
  only.
- What an app keeps of its own about joining or swapping is that app's to declare.

A level is reached by the points ever earned, less what refunds took back, and
can put its members in a group: that makes it a member price (above).

**A member's own page.** An app that signs its customers in by mail can show them
their points and let them act for themselves, on its own key and with nothing to
build in the app's tables. The owner of the shop is asked before that opens.

- `points_actions` takes `kind` (`join`, `swap`, `undo`, `leave`), `reward_id` for
  a swap, `voucher_id` for an undo, `name` and `language` for joining, and
  `client_key`, which is asked for: make a UUID for each press and send the same
  one again when no answer came, and the press counts once. The row keeps no address,
  so the second answer is a refusal where the first one went through: read the
  balance again before you tell anybody it failed. Adminium writes the proved address
  itself, so there is no `proof` here. Twenty a day for one person. Whatever is
  refused is answered with `PUBLIC_CARD_REFUSED` and no reason: compare the
  balance with the reward's points before you offer it.
- `points_members`, `points_lots` and `points_entries` answer with the person's own
  balance, months and history. `points_rewards` (those on offer) and
  `points_levels` answer anybody. Show a reward whose `app` is empty or yours.
- Somebody who was joined into another member goes on acting by the address they
  prove; the balance is read under the address of the one who stays.

## What a signed-in customer holds

Two reads on the app's key, for a verified session: the packs and vouchers held
in the address it proved, and the gift cards sent to it. Each shows a name, what
is left, the last day and the code's last four characters, and never a code. A
pack also names the line it was sold on (`sale_table`, `sale_row`), so an app
can show it beside its own purchase, `points_spent` says that a voucher came from
points and can be undone, and `uses_left` is empty until its first
use: read `uses_total` then. A card dated for a later day is neither listed nor spent online before that day.

To spend one, the page sends `held:<id>` where a code goes. Adminium finds a
voucher only if it has a holder, and Offers then holds it to the proved customer.
Staff who read the voucher may also name one from points that has no holder,
because its member gave a mobile and no address; any other voucher without a
holder is found by its code alone.
It finds a card only if the host's `lookup` names `held: "recipient_email"` and
that column holds the address the session proved. Anybody else is answered as
for a code nobody knows.

## Who reads a code

A card's code spends the card, so the two roles that work a counter read the
last four characters only. The manager reads every code. A person who holds a
second role with a plain read of the table reads it too: roles add up.

## The file that decides

`dist/server.js` implements the `posting-rows@1` and the `price-adjust@1`
contracts. It is one classic script with no `import` and no `require`. It is
pure: no clock, no randomness, no network. The moment of a save is handed to it
as text, so the same input always gives the same answer.

## The screens

An Overview and twelve lists come from the manifest. Six screens are code,
each its own file under `dist/pages/`: **Discounts** (make one and try it on
a sample order), **Issue** (a card, a voucher, a batch of codes or of printed
cards, and a printed card activated when it is sold), **Look up** (scan or
type a code, or an email address for credit) and **Offer rules** (say which of
your own tables takes discounts, takes a card, sells one),
**Points** (how they are earned, rewards, levels, terms) and **Members** (find
one, take one in, swap, undo, join two that are one person). Their words are in
`src/pages/strings/`, in eight languages; `node scripts/page-strings.mjs`
rewrites the English file from the screens' own source.

## Mail, print and the balance door

Ten emails: a gift card, credit, a voucher with a name on it, a reminder
before a card's last day, a word to a card's recipient when the shop
cancels it with its sale, two about a pack (below), and three about points: the
welcome with the terms, points that end in a month, and a reward taken at the
counter. A card dated for a day is sent that morning. A card
sold online is told to be typed at checkout; one sold at a till, shown at the
counter. A card
and a voucher are drawn by `dist/documents.js` (`document-render@1`), on a
page or on receipt paper, with the code in fours and as a QR picture; printed
cards of a batch, ten to a sheet of A4. The code is in the print and is kept
nowhere else.

**Who issues it** stands at the foot of a card, of a voucher and of every mail:
your address and your tax number with the word before it, as you type them in
Settings (`address_lines`, `tax_name`, `tax_number`): "VAT ID" and
"DE123456789". The number has a field of its own so that it stays in order
behind Arabic words. Empty is empty, on paper and in the mail. On paper the
name your mails are signed with comes first, where it is not the name at the
head. The cards of a sheet have no room for it. A mail whose words you changed
yourself keeps your foot.

The paper gets them from whoever prints. Offers' own screens hand them over;
an app that prints a card or a voucher itself sends `issuer`, `address`,
`taxName` and `taxNumber` as the print's `values`, each only when there is one.

**An app that knows the business may fill them in, once.** It reads the row of
`offers/settings`, and only when `address_lines`, `tax_name`, `tax_number` and
`foot_from` are all empty does it write the four in one save, `foot_from` being its own
key, with `seen` saying that the four were empty. Where somebody was faster
Adminium answers 409 and the app leaves it. `foot_from` stays, so what the owner
changes or empties afterwards is never filled in again. An app showing its
sample hands over nothing, and Offers' own sample leaves the four empty.

**Two mails about a pack**, to whoever holds it, each off until you switch it
on in Settings: that it is running low (at two uses left, or your own number),
and the day it ends (14 days before, or your own number). Each goes once a
pack. Neither goes for a pack that is used up, cancelled or past its last day,
for one nobody's address is on, or for a membership's own pack. A pack sold
before you switched them on is told of from its next use. A pack that lasts no
longer than the notice you set is not told of. Both can be reworded under
E-mail templates, like every other mail. An app that sends such mails itself
maps `own_reminders` to yes where it sells the pack, and Offers stays silent.

An app that serves customers may show a card's balance: by its code, or by the
link in the card's mail. Either answers the status, the balance and the last
day, and nothing more; a code that is not a usable card answers nothing, and
says no more than that.

## The sample

`seeds/offers.sample.json` is written by `node scripts/sample.mjs` from
`src/sample/bundle.ts`: six offers, twelve cards and credits, a batch of 200
vouchers, a month of orders that used them. The Overview's figures are sums over it.

## Building it

```bash
npm run build       # dist/server.js, dist/documents.js, dist/pages/*
npm test            # the manifest, the roles, the shapes, the screens, the built bytes and the release sweep
```
