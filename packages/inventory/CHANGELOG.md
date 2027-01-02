# @adminium/add-on-inventory

## 1.0.71

## 1.0.70

### Patch Changes

- 0a111d2: Shelves, pallets, numbered pieces and goods of others.

  - A place can be kept by shelves, with pallets and boxes that go where they are taken with all that lies on them. A page sets the shelves up and prints their labels; another, made for a phone or a hand scanner, puts things away and moves them.
  - A count can be of one shelf, one area or one batch, and takes down what lies there and is on no list.
  - An item can ask for the number of each piece, when it leaves or also when it comes. A number is found again with the day it came and the paper it left with.
  - Goods that belong to somebody else can be kept beside your own: received, put away, counted and used, with no value in your books and never offered to customers.
  - What an app sets aside names the app's row to the stockroom only where the app says so.
  - A shop that switches none of this on works as before; its menu has two more entries, Shelves and Find a number. Needs Adminium 0.4.33.

  Put right by this update, in shops that have had Inventory since before 1.0.65: "To order" and "Not covered" stood empty for stock that had not moved since then, and old batches used up long ago counted towards the warning about too many batches in one place. Nothing was wrong in the stock itself or its value.

## 1.0.69

## 1.0.68

### Patch Changes

- d81b9df: "Send draft orders at 17:00" asks again, as each order's turn comes, whether it is still marked to send by itself. An order unmarked a moment after 17:00 is no longer sent to the supplier.

## 1.0.67

## 1.0.66

## 1.0.65

### Patch Changes

- b3e03af: **Made here.** What you cook or build goes on the shelf with its batch, its best-before date and what it cost, and whoever waits for it is served at once. An item can say that it is made here: when it runs low, the stock manager is told how much to make, and no order is drafted. The new page **To make** lists what is low or waited for, and "Add to stock" books in what you made.

  **A batch can be stopped.** Mark a batch as waiting for a check or as stopped, everywhere or in one place: it stays on hand and is no longer available, so nothing sells it. The page of a batch shows where it lies and where the rest went, with the delivery, transfer or repair behind a movement, and says before the tap whose order it touches. An app's own orders and visits are named there only if the app says so. Until then the page says which app it was, when and how much, and that the app keeps the number: when you call a batch back, look there too. Everybody in the stockroom can stop a batch; the stock manager lets it go again.

  Good to know: always stop a batch on its own page. The owner of Adminium can untick "Stopped" by hand in the table of stock levels, and those goods are on sale again at once. Screens that show what is on hand, not what is available, show stopped goods too. When a customer brings goods of a stopped batch back, name the batch: without it they lie with the goods that have none, and can be sold. An app's own till may still sell a stopped batch if its staff name it; it is told so.

  **Taken in parts.** An app can take exactly this batch for exactly that job, in as many steps as the job needs; the rest stays set aside until the job is done.

  Needs Adminium 0.4.25 or later.

## 1.0.64

### Patch Changes

- e9585f1: **A word before an item has too many batches.** One sale can take from up to 1,000 batches that hold stock, all its items together. The stock manager is now told when an item reaches 800, and what to do about it: once, and again only after it fell below. Sold-out batches do not count.

## 1.0.63

### Patch Changes

- bf21156: **An item with a thousand batches still sells.** Every sale, delivery, transfer and hold read all the batches an item has ever had, sold-out ones too, and beyond 1,000 of them each save was refused, at a till as well. Batches that hold nothing no longer count. An item that was stuck sells again within about a quarter of an hour of the update, with nothing to do by hand: a new automation, "Sold-out batches", marks the ones sold out before it, once each.
- 751b3a6: **Stock can be set aside for one job or order**, by any app that asks for it. Nobody else sells, moves or picks it, and it is used up or given back later. A job may also wait for a part that is not there: the part goes on a draft order for its supplier with the job's number, reads ordered once the order is sent, and is set aside as soon as the delivery is booked in. The app is told what became of it: set aside, waiting, ordered and for which day, or let go.

  A new page, "Set aside and waiting", lists who has what. A manager can let one go there; whoever has waited longest for it gets it. Two new automations put what somebody waits for on a draft order and tell the stock manager. Both are on, and do nothing until an app sets stock aside.

  Apps that already use Inventory work as before.

## 1.0.62

## 1.0.61

## 1.0.60

## 1.0.59

### Patch Changes

- e605501: **Amounts read the same on every database.** On PostgreSQL the screens showed two noughts too many: €38.4000 where €38.40 was meant. Only what is shown changes; the amounts were always right.

## 1.0.58

### Patch Changes

- 7221e4d: **A count no longer takes a sale off twice.** When Inventory could not be asked for a moment, a sale of an item that may go below zero was saved all the same and worked out later. A count typed in between read the books without that sale, and the sale was taken off a second time afterwards. Typing a count now has such sales worked out first. If one cannot be worked out yet, the count is not saved, says how many rows it waits for and can be tried again in a moment. In eight languages.

  Where you say that staff may not hold more than there is, an order that is too large to be checked is refused too, instead of being saved to be checked later.

  A large order is worked out about twenty times faster: twenty dishes of twenty ingredients from five deliveries no longer run out of time on a slow computer.

  Inventory now needs Adminium 0.4.17 or later. Your items, stock and counts stay as they are.

## 1.0.57

## 1.0.56

## 1.0.55

## 1.0.54

### Patch Changes

- 06dcecf: Licensed under MIT from this version.

## 1.0.53

## 1.0.52

## 1.0.51

## 1.0.50

## 1.0.49

## 1.0.48

## 1.0.47

## 1.0.46

## 1.0.45

## 1.0.44

### Patch Changes

- 0211a19: Inventory carries its words in a `translations/` folder, where an Adminium that reads it lets the people who run it change them. The screens and the manifest say the same words in the same eight languages as before, except that the Value by place card now reads "Valued at average cost" under its title, so its words differ from the Stock value card's "at average cost" by more than a capital letter.

## 1.0.43

## 1.0.42

## 1.0.41

## 1.0.40

## 1.0.39

## 1.0.38

## 1.0.37

## 1.0.36

## 1.0.35

## 1.0.34

## 1.0.33

### Patch Changes

- d97fd22: Inventory answers stock words for a hold, so a shop told no tells the shopper how many are left; the staff setting now says it is about holds.

## 1.0.32

## 1.0.31

## 1.0.30

## 1.0.29

## 1.0.28

## 1.0.27

## 1.0.26

## 1.0.25

## 1.0.24

## 1.0.23

## 1.0.22

## 1.0.21

## 1.0.20

## 1.0.19

## 1.0.18

### Patch Changes

- 806631b: The starting rows of the `holidays` table (`seeds/holidays.json`) now ship in the Holiday Calendars package. 1.0.16 and 1.0.17 left the file out, so installing it, alone or with an app that includes it, stopped at the seeds stage (`APP_INSTALL_INCOMPLETE`). Every package now ships each file its manifest names, read from the manifest itself. Forms, Inventory and Offers ship the same files as before; their package lists the one sample file by name instead of the whole `seeds` folder.

## 1.0.17

## 1.0.16

### Patch Changes

- 9c9a52f: Built and tested against the published Adminium 0.3.43 packages (manifest, add-on contracts, public client, tokens, i18n and the dashboard's parts). Nothing changes for a shop.

## 1.0.15

## 1.0.14

### Patch Changes

- ae1423c: Inventory: a receipt now says whether its delivery came late. Each receipt keeps the day its purchase order expected the delivery ("Expected on", taken from the order when the receipt is made), the day it came in ("Received on", set when the receipt is posted), and "Late": 1 when it came after the expected day, 0 when it came on or before it. "Days late" says by how many days. A receipt with no order behind it, such as opening stock, says nothing in either, and neither does a receipt posted before this update, so it is never counted as on time. The sample's order now comes in two deliveries, one on the day expected and one two days late.

## 1.0.13

## 1.0.12

### Patch Changes

- 192042b: Offers gives Automations a step, "Issue a voucher": a rule says who it is for and what it is worth, and the voucher's own email carries the code. Offers and Inventory tell the assistant what their tables are and offer questions on their pages. Both need Adminium 0.3.22.

## 1.0.11

### Patch Changes

- ee8a401: Inventory: a count no longer runs its counter out of requests. Typing a line re-read six lists; it now re-reads the three a count can change, and a post that meets "too many requests" waits and goes on by itself.

## 1.0.10

## 1.0.9

## 1.0.8

### Patch Changes

- 7abe23e: Inventory: stock by place and by batch — received, counted, moved and ordered — and taken by the rows of your own tables in the same save. Works with no app. Eight languages, sample data, four automations, three roles.
