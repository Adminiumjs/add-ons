# @adminium/add-on-accounting-datev

## 1.0.71

## 1.0.70

## 1.0.69

## 1.0.68

### Patch Changes

- 0ac269e: **The menu names the bookkeeping.** With more than one of these add-ons installed, the menu showed "Accounting" several times and nobody could tell which was which. Each part of the menu now carries the name of its own: DATEV, Xero or QuickBooks Online. The pages in it are the same.

  **The pages say which apps give their daily takings:** Point of Sale (0.3.12 or newer) and Online Ordering (0.3.15 or newer). The other apps follow with their updates. DATEV's guide no longer says that a till with several tax rates cannot be written: Point of Sale gives each rate on its own.

## 1.0.67

## 1.0.66

### Patch Changes

- c776301: **Gift cards sold on the page of Offers can go into the files, and payments nobody entered no longer look like debts.** Both need Adminium 0.4.23, and an app or Offers that knows them. With an older one, everything stays as it was.

  - **Offers has a switch of its own** under Switches. What is sold, topped up, corrected or ended there goes in as one entry a day.
  - **Compare shows gift cards against your books**: what is left on the cards, what your books owe on them, and which app differs.
  - **Some apps ask whether you enter every payment.** If you say no, a sale goes in only as far as its payments are entered. Compare lists the rest, and each entry says what is missing from it.
  - A switch that waits for a question the pages do not know yet says so, and asks nothing wrong.

- 9381e60: **A day you left out has changed since? The page now shows what it was and what it is.** Under "Look at it first" stand the total, the tax and each changed line before and now, and what "Send" and "Leave it out" do: "Send" brings only the difference into your books, "Leave it out" brings nothing. This needs Adminium 0.4.25. With an older one, everything stays as it was.
- b361cbf: **A refund that handed out another sum than it says came back is told with its day.** The entry names the order, how much it differs and how it was booked, so that you can look whether the tax is right. This needs Adminium 0.4.29. With an older one, everything stays as it was.

## 1.0.65

## 1.0.64

## 1.0.63

## 1.0.62

### Patch Changes

- ecc8710: **Gift cards sold on the page of Offers can go into the files, and payments nobody entered no longer look like debts.** Both need Adminium 0.4.23, and an app or Offers that knows them. With an older one, everything stays as it was.

  - **Offers has a switch of its own** under Switches. What is sold, topped up, corrected or ended there goes in as one entry a day.
  - **Compare shows gift cards against your books**: what is left on the cards, what your books owe on them, and which app differs.
  - **Some apps ask whether you enter every payment.** If you say no, a sale goes in only as far as its payments are entered. Compare lists the rest, and each entry says what is missing from it.
  - A switch that waits for a question the pages do not know yet says so, and asks nothing wrong.
  - The note about gift cards of Offers no longer says that cards sold in an app go already: they come with the takings of that app.

## 1.0.61

### Patch Changes

- 2193a07: **A new add-on, Files for DATEV.** Once a month, your invoices and their payments become files your tax adviser can read into DATEV. You download them and pass them on. You ask your adviser a few questions first (they are ready to copy, in German), match each kind of sale and way of paying to an account, and tick that your adviser has looked at them. No file is made before that. What cannot go in is listed with its number and the reason.

  **DATEV's own checking program found nothing wrong with the files; no tax adviser has read one in yet.** Give yours one month first, and ask them to look at it.

  **Invoices today, daily takings later.** Today the files hold the invoices of an app that keeps them with the add-on Invoices & Receipts, with their credit notes. Not every app that uses this add-on does so yet. The daily takings of the apps follow with their updates. Until then, pass on your takings as you do now.

  Good to know:

  - **Once an app's daily takings can go, they go in only if everything sold there has the same tax rate.** Our till and shops keep one tax sum for each order. A café with 7% on food and 19% on drinks can send its invoices, not its days.
  - **Gift cards sold on the page of Offers itself are not in the files yet.** Cards sold in an app come with the takings of that app.
  - Invoices where the customer pays the tax, and anything that is not in euros, are left for you to enter by hand.
  - No name, address or tax number of a customer is written. An invoice's number goes in as it is.

  The pages and the guide are in eight languages. It connects to nothing and needs Adminium 0.4.22 or later.
