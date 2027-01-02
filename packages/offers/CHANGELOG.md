# @adminium/add-on-offers

## 1.0.71

### Patch Changes

- 1ed04ad: **"Last activity" on the Overview shows what moved money.** A refund that fell through could leave a line of 0.00 there. It stays in the card's own history and on the Activity page.

## 1.0.70

### Patch Changes

- 9ef15ea: Put right as soon as Adminium 0.4.33 or later runs, in shops that have had Offers since before 1.0.62: the day a member last swapped points, and the points lost by a member who left, were missing for older entries, so a later refund could give back the wrong number of points. A group's count of members could still include people who were taken out of it. Messages sent about a reward or about points are now found with the member's other data when somebody asks for theirs or asks to be forgotten.

## 1.0.69

### Patch Changes

- 46af4f7: **What Offers does to a gift card itself can go to your books.** Sold or topped up on the page of Offers, corrected, cancelled or run out: with Xero, QuickBooks or DATEV the switch "Takings of Offers & gift cards" is there now, and Compare holds what is left on your cards against what your books owe on them. Cards sold in an app still go with that app.

  - **Taken back after a card was closed, once and not twice.** A ticket or a top-up undone at the till, or money given back to a card that is taken again, after the card was cancelled or had run out: what was written off comes back for that much, and the app takes it off. The card stays closed. Without this, that money would leave the books twice.
  - Where a part had been spent, only the rest is found, and staff are told to check, as before.
  - Offers now needs Adminium 0.4.24 or later. Your cards and their balances stay as they are.
  - For apps of your own that can cancel a card's whole sale and then let it stand after all: the card gets back what still stands written off, and not what was refunded or undone in between.
  - A payment by card called off after all of it had gone back to the card: when that give-back fails later, the card keeps its money.

## 1.0.68

## 1.0.67

## 1.0.66

## 1.0.65

### Patch Changes

- c923332: A gift card that is partly spent can be refunded in part.

  - `recall` takes an `amount`: so much comes off the card in the save that gives the money back, at most what is left of what the sale put on it. Without an amount it cancels the whole card, as before.
  - A refund that does not go through puts the sum back on the card, once. A card it had cancelled is a card again, and its holder is sent it once more, or on its day if it is dated for a later one.
  - A payment called off gives a card that only a refund had ended its money back, and it can be used again. A card that a person cancelled, or that has run out, stays so: the money stands on it, and its history and the Look up page say so.
  - **Cancelled or expired cards that already hold money stay as they are.** To find them, open Gift cards and credit, set the status to void and expired and sort by balance; where the customer should still have the sum, give it back as money or on a new card and write that in the old card's note, because the old card cannot be used or topped up again.
  - A sale refunded after its card was cancelled by hand or ran out: the write-off is taken back for that much, so what is owed on gift cards goes down once. Value that others put on a card goes off it in a row of its own when the card's sale is cancelled.
  - In a card's history this is called "Sale refunded", apart from what was spent and from what a manager changed.

## 1.0.64

## 1.0.63

## 1.0.62

### Patch Changes

- ad235a4: **An order earns what it was promised.** When you change how many points an order gives, orders made before the change keep the old rate, once your app says when the order was made. Offers keeps its rates with their dates and listens to no figure it never had. **A refund can say how much of it is goods**, so shipping given back takes no points. Both start with the next version of the app.

  **Leaving with points missing is no fresh start any more.** Whoever leaves below zero and joins again with the same email or mobile, within a year, starts with what was missing. For that the email and the mobile are kept: for a year where points are missing, and otherwise until 60 days after the last swap. They are deleted by themselves after that, and at once when the person asks to be erased. The sample terms say so. **If you wrote your own terms, add it to them.**

  **A member reads why their points changed.** The reason you type when you give or take points is shown to the member from now on, and the page says so. Reasons typed before stay with your staff. A reward in the list has its name, never a ticket's number. On an install that has Offers already, whoever updates it is asked to allow the new read.

  Points brought in from a till by mistake can be taken back with what they counted for a level. Each row of a gift card says from now on how it was paid, for the books. The members list marks a member with more than five orders on a day without the exact number.

## 1.0.61

## 1.0.60

### Patch Changes

- ba738fa: **An app can show how points work without a copy of its own.** Offers answers its points settings on an app's key while points are on or ending: the name, how much earns how many, when points end, the terms, and whether somebody can join. Nothing else of the settings is said. On an install that has Offers already, whoever updates it is asked to allow the new read; an app that keeps its own copy goes on as before.
- 4575221: **A card printed with no currency set shows a plain figure.** With no currency said, a gift card or voucher writes the amount with two decimals as the paper's language does, and no sign.

## 1.0.59

### Patch Changes

- e605501: **Amounts read the same on every database.** On PostgreSQL the screens showed two noughts too many: €38.4000 where €38.40 was meant. Only what is shown changes; the amounts were always right.

## 1.0.58

### Patch Changes

- 7d07503: **Your address and tax number at the foot.** New fields in the settings of Offers & gift cards: your address lines, your tax number and the word before it. What you type there stands small at the foot of every gift card and voucher you print, and of every mail Offers sends. Leave them empty and everything looks as it did. An app that knows your business may fill them in once as a suggestion, and never changes what you typed. The small cards printed ten to a sheet have no room for it, and a mail you reworded yourself keeps your own foot.

  A voucher prints right after you issue it: that button could be refused before.

- c0ab3c6: **Points for your regulars.** Offers can now give points for orders and swap them for rewards. It is off until you switch it on, on the new **Points** page: how many points an order gives (by its money, or one stamp an order), what they buy (money off, from a smallest order on if you like, or a thing), levels with a member price of their own, when points end, and the terms your members say yes to. The new **Members** page finds a member by name, number, address or mobile, takes one in, undoes a reward nobody used, and joins two members that are one person. At the till a swap asks for the last digits of the mobile or the email; after ten wrong ones in a day no more are taken for that member until a manager lets them try again. A refund takes its points back by itself; rewards not used yet are undone first. Three mails: the welcome with your terms, a word a month before points end, and a word when a reward is taken at the counter. In eight languages.

  After two members are joined, both of their addresses go on finding the one who stays. The privacy page finds a member by email or mobile, hands out what is kept about them and erases it, and leaves only sums that are nobody's.

  Members with an account in one of your apps can join, swap, undo and leave by themselves, and read their own points, once that app shows it. The update asks you before it opens this.

  Orders give points once the app that rings them up says so: the Points page tells you which of your apps do.

  Offers now needs Adminium 0.4.17 or later. Your cards, vouchers, offers and their balances stay as they are.

## 1.0.57

## 1.0.56

## 1.0.55

### Patch Changes

- 9e39bf9: **Important if you sell packs.** Somebody whose name had a digit, a slash or a symbol in it ("Max Weber 2") could pay for a pack and get nothing: the money was recorded, but the order stayed open and no pack was made. The pack is now always made, and what does not fit is left out of the name. The names and the message on a gift card work the same way; before, such an order was refused. A gift message over 200 characters and an address that is none are still refused, before anything is paid.

  **If it happened to you:** look for orders with nothing left to pay that are not marked paid. If the order is still open, move it to paid after this update: the pack is made then, and its mail goes out. If the order was already let go or cancelled, it cannot be opened again: give the money back by hand.

- 05799c1: When you call off what a pack was used for (a class, say), the use goes back and the pack is then good for at least thirty days more, even when its last day is today. A customer's own cancel works as before. For apps that say so (`called_off`).
- 0045a60: Two new mails to whoever holds a pack: that it is running low, and the day it ends. Both are off until you switch them on in Offers' settings, where you also set at how many uses left and how many days before. Each goes once a pack, in eight languages, and can be reworded. An app that writes to its customers itself can keep them to itself.
- ef4cdb6: A signed-in customer's packs say which purchase they came from, so an app can show what is left on a pack beside that purchase.
- 5528808: A pack can be sold today and be good from a later day: its days are counted from that day, and its mail says when it starts. A pack can also be good at some of your locations only. For apps that say so (`usable_from`, `at_once`, `only_at`, `everywhere`); packs already sold work as before.

## 1.0.54

### Patch Changes

- 06dcecf: Licensed under MIT from this version.

## 1.0.53

## 1.0.52

## 1.0.51

## 1.0.50

## 1.0.49

## 1.0.48

### Patch Changes

- 864f8c9: Packs on one order are used the one that ends sooner first (its last day, then fewer uses left, then the order they came in), so an app can name every pack a member holds and Offers picks; a pack covers a line with no price, taking a use and nothing off.

## 1.0.47

### Patch Changes

- 40af639: Member prices: a new `group-member` posting keeps a person in a group, by their address, while a row of the app's holds them — a membership joins them when it starts counting and takes them out when it ends — so an offer limited to the group is a member price. A group's row now says whether the person is still in it (`active`) and how many memberships hold them (`held`); a row staff added by hand is left alone, and a group's count is of those in it now. Needs Adminium 0.4.0-rc.14.

## 1.0.46

### Patch Changes

- e5f5294: A pack can be bound to a membership's period: `sell-pack` takes `valid_until` (its last day, a hard end: a use given back after it does not bring the pack back), `valid_days`, and `quiet` (no mail of its own), and may then have no price; `recall-pack` takes `even_if_used` for a refunded period. Needs Adminium 0.4.0.

## 1.0.45

## 1.0.44

## 1.0.43

### Patch Changes

- d559bb0: Offers carries its words in a `translations/` folder, the words printed on its cards and vouchers among them, where an Adminium that reads it lets the people who run it change them. Its screens, documents and manifest say the same words in the same eight languages as before.

## 1.0.42

## 1.0.41

## 1.0.40

## 1.0.39

### Patch Changes

- fe35320: Offers makes printed gift cards in batches for a counter that sells them in person: one save of a `card_batches` row makes so many cards of one amount, active at once or inactive until each is sold, and a new `card_activations` row activates a sold card by the code typed or scanned, loading exactly its printed value. A batch prints as `gift-card-sheet` (ten business-card-size cards to an A4 page, with crop marks, in eight languages), and one card again as `gift-card-sheet-one`. The maker of a batch prints its sheet once whatever their role reads; the Issue sheet gains a printed-cards batch and an Activate tab, and an app's role can be granted all of it without reading a code.

## 1.0.38

## 1.0.37

## 1.0.36

## 1.0.35

## 1.0.34

### Patch Changes

- e2b7270: Google reviews, a new add-on: a business's own Google reviews, loaded in the visitor's browser in a sandboxed page, never stored. Offers sells packs online (`voucher-sale-online@1`), sends a gift card on a date, and lets a signed-in customer read and spend what they hold without a code in the browser. Forms has a fifth hide reason, "The author asked", and the fourth now reads "Names someone who isn't on our team". Holiday Calendars attaches to Bookings.
- 0f10fb4: "Delete my details" now reaches packs, gift cards and store credit. One with no balance left loses its holder's name and email. One with a balance keeps them so its holder can still use it, and loses them once it is used up or expires. Reminders stop for a kept gift card.

## 1.0.33

### Patch Changes

- 40a3b9c: Offers sells gift cards online. A shopper's line makes its own card: `issue` takes the recipient's name, address, message, the sender and a language, and gains a reserve phase — the card is made inactive when the order is written, loaded, made active and mailed once when it is paid, and cancelled when the order is given up unpaid. A new action, `recall`, named by the selling line and under the card's own lock, cancels a paid order's card while it is unspent and refuses with what is left when any of it was spent — read from the card's payments, so a top-up or a cancel by hand hides nothing — so a spent card's order cannot be refunded. A guest's own save never makes such a card active. The new `card-sale-online@1` shape carries both postings; a card sold online is told to be typed at checkout, and its recipient is mailed when the shop cancels it, in eight languages. A till's cards are sold, loaded and taken back as before.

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

## 1.0.13

## 1.0.12

### Patch Changes

- 192042b: Offers gives Automations a step, "Issue a voucher": a rule says who it is for and what it is worth, and the voucher's own email carries the code. Offers and Inventory tell the assistant what their tables are and offer questions on their pages. Both need Adminium 0.3.22.

## 1.0.11

## 1.0.10

### Patch Changes

- e0aa128: Money given back to a gift card from a payment, taken back after that payment itself was undone, is no longer taken off the card a second time. Undoing the payment already gave the card everything it took; in either order the card now ends with all of it. Before, voiding the payment first and the give-back second left the card short by what had been given back.

## 1.0.9

### Patch Changes

- a310355: Offers & gift cards: discounts, codes, vouchers, packs and gift cards, worked out and recorded in the same save as the order they belong to. An offer by itself or by a typed code; a staff discount with a reason and a ceiling for each role; a gift card sold, loaded, spent and given back to, with every movement kept. Works with no app, and fits an app's own orders, lines and payments. Eight languages, sample data, three roles.
