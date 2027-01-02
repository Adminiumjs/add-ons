# @adminium/add-on-invoices

## 1.0.71

### Patch Changes

- 9910bee: **An invoice paid in part says what was given back.** If your app hands the invoice what was refunded (the slot `refunded`), it now has a row "Refunded" under the payments. With any other app nothing changes. The amount due is the one your app keeps. Only where it keeps none is it worked out, and then an invoice that was paid in full, or whose payments were all given back, doesn't ask for the money again.

  **A VAT ID is called a VAT ID.** On many invoices the customer's VAT ID was printed as "Tax number". The same was true of the payee's number on a self-billed statement.

  **A credit note without tax says so after your business stopped being a small one.** It used to carry no reason at all once the setting was switched off, and its e-invoice was held back. It now says that no VAT was charged. While the setting is on, it names § 19 UStG as before.

  A credit note can also name the customer's order number, as the invoice does.

  An invoice you already sent keeps the file it went out with. Only a copy drawn after something changed on it, such as a payment, has the new words. For app makers: `poNumber` is now a slot of `credit-note`, and `invoices/invoice@4` maps it.

- 8a02db2: **Points to check.** Invoices & Receipts and Earnings now tell you where the law or the tax office may ask something of your business: 15 points about invoices and 9 about shares and payouts. Each says what the add-on does, why it can matter, what we chose, and whether to ask a lawyer or a tax adviser. You find them in Studio, beside the legal texts. Nothing is blocked. They are our own research, not legal or tax advice.

  **Earnings prints a statement only for payees you write invoices for.** With "self billed" off, the paper was headed "Credit note" and didn't name the payee. Now there is none: those payees send you their own invoice.

  **A self-billed statement never calls the payee a small business.** In Invoices & Receipts the sentence about § 19 UStG could appear on it because your own business is one.

  Earnings needs Adminium 0.4.14 or newer from this version on. An older Adminium keeps the version it has.

## 1.0.70

### Patch Changes

- a8b2402: **Credit notes say which tax they give back.** In an app that uses the new kind of invoice, a credit note on a part of an invoice shows a line for each tax rate, with the tax in it, and your books get the same figures. It can take back one rate only, if that is what came back. Where you send e-invoices, it is one as well, with an original of its own that never changes.

  **Tax worked out once for each rate.** On new invoices of such an app the tax is worked out from all lines of a rate together, as most accounting programs do it, so the total no longer differs from theirs by a cent. Invoices you already sent stay exactly as they are.

  **Prices with four decimals, and a reference for the customer.** A litre at €1.5290 is printed as it is. An invoice can carry the reference your customer asked for, such as a Leitweg-ID for an authority in Germany.

  **Nothing is sent that can't become an e-invoice.** With e-invoices switched on, Adminium says what is missing before the invoice is sent: a postcode, or a VAT ID with a digit too few. The invoice stays a draft that you can put right. If a payment sends the invoice by itself, you can fill in what is still empty on it until the e-invoice is made.

  **Names in any alphabet.** A customer's name in Greek, Cyrillic or Chinese, an arrow or a tick no longer stops an e-invoice. The PDF writes them in Latin letters, or as "?", and says so; the data inside keeps them as you entered them. If a customer's name or address would read "???", the check before sending says so; you can send it all the same. A small invoice, or one to a private person or abroad, keeps every letter and is a web page to print instead of a PDF.

  Needs Adminium 0.4.33. For app makers: the new shape is `invoices/invoice@4`; `@1` to `@3` do not change.

- b9e3ee0: An app that works out itself what a credit note takes back can hand over its own figures: net, tax and tax rate of up to three parts. They are printed as they are. If they don't add up to the amount of the credit note, or a tax doesn't follow from its rate, the credit note is never made, with e-invoices or without, and says why. The tax may be off by the cents of rounding: one for each line of the invoice at that rate and one for each other credit note. Without them nothing changes.

  A credit note that maps an amount and the invoice's own figures, but neither the invoice's other credit notes (`credits`) nor figures of its own, is refused and says what to map. Before, it could be made out over the whole invoice.

- 8c8eed0: **An invoice shows what the delivery cost.** An app can hand over the delivery of an order: it is printed on its own row under the subtotal, so that the lines, the delivery and the tax come to the total. It can have a tax rate of its own. A credit note takes it back with the lines, and an e-invoice says it as a charge with its tax. Documents without a delivery stay exactly as they are. For app makers: the slots `delivery` and `deliveryTaxRate` on `invoice` and `credit-note`.

- a60d287: **Fewer e-invoices are held back for a rounded price.** A unit price that is kept to four places, such as 36.20 without its tax, no longer stops an e-invoice, whatever the quantity. A price that does not belong to the amount is refused as before.

  On an invoice without tax, the reason that one line gives for itself is now in the data of the e-invoice too, not only on the page.

  The cents of rounding allowed on a credit note whose app says its own figures no longer count that note itself among the others.

- 19b5850: **Read an e-invoice you were sent.** A new page, "Read an e-invoice", opens a PDF or an XML file and shows the invoice inside it: who, what, how much, where the money goes, and the papers that came along. You can print it. It reads ZUGFeRD 2, Factur-X, XRechnung and Peppol. The file is opened in your browser; it is sent to nobody, and nothing of it is kept, so keep the file itself.

  The page has a permission of its own, `page:invoices-read:view`. An administrator sees it at once. Give it to other roles under **Roles & permissions**, as the page "Read an e-invoice".

  A short check says whether the sums come out and whether something German law asks for is missing. A sum that cannot be compared because a part of it is missing is named, and never passes as right. It is not the official check, and it cannot tell whose account a number is: compare it with an invoice you know before you pay.

  **The menu says "Invoices" in your language.** It was in English in every language.

## 1.0.69

## 1.0.68

## 1.0.67

### Patch Changes

- 8cc42ef: **E-invoices for businesses in Germany.** The PDF of an invoice can carry the invoice as data inside it (ZUGFeRD 2, profile EN 16931), which is what one business there has to send another: from 2027, or from 2028 with up to €800,000 of turnover a year. Your customer opens the same PDF as before. Turn it on under Settings, E-invoices; it begins today, or on a later day you choose. It works in the apps that are ready for it, and needs Adminium 0.4.29, which keeps the original of an invoice; on an older one the switch says so and everything stays as it is.

  **Every invoice then keeps one original.** The file your customer got is kept and stays the same for good, also if you turn e-invoices off again. To have a look first, choose a later day and turn it off before then. A payment or a cancellation shows on a copy that says so. An invoice that lacks something the law asks for is held back, and says what is missing. The same is asked before you send it, and a character the PDF cannot print is named with the line it stands in.

  **New on the page:** your VAT ID in the letterhead, your IBAN under "How to pay" when your text names no account (in an app that is ready), the sentence a small business (§ 19 UStG) has to print, and the unit of a line, such as "2.5 h", in an app that keeps one. Nothing changes on a document until you fill these in.

  **A period of service has room.** In some languages its days could run into the word beside them in the PDF; they now take two lines. Only invoices on which the words ran into each other look different.

  **More letters in the PDF.** Turkish and Baltic names, and the signs ≤ ≥ ≠, are printed. A document with one of them had only its print page before.

  **The rate of 0 % for small solar systems.** An app can say that an invoice is taxed at 0 % under § 12 (3) UStG. The page names the rate and the rule, and the e-invoice carries it as a rate, not as an exemption.

## 1.0.66

## 1.0.65

## 1.0.64

## 1.0.63

## 1.0.62

## 1.0.61

### Patch Changes

- e5452c8: **Invoices can go to your books.** Together with an accounting add-on, the invoices of an app built on this add-on can go to your bookkeeping, with their payments, refunds and credit notes. Not every app does so yet. Each kind has its own switch in Adminium, and all are off at first.

  **Needs Adminium 0.4.22.** On an older Adminium your invoices go on as they are: version 1.0.60 stays installed, keeps working and can still be installed. Update Adminium first, then this add-on.

  **The Invoices page has a new address:** `/add-ons/invoices/invoices` in place of `/add-ons/invoices/documents`. Adminium 0.4.22 leads old links and bookmarks on to it. The page now has a permission of its own: an administrator sees it as before, and you can give it to a role. If somebody works on this page through a role of your own, give that role the page "Invoices".

## 1.0.60

### Patch Changes

- 3ae6942: **A document with no currency writes its figures in its own language.** A German paper says 1.200,50 where it said 1,200.50, and still guesses no sign.

## 1.0.59

## 1.0.58

### Patch Changes

- c63ea94: **A paid invoice no longer says "How to pay".** It says the day it was paid and how, for example "Paid on Jul 24, 2026" and "Card". An invoice paid in part still says how to pay, with what is left as its first line. A total of 0.00 asks for nothing, a credit note no longer carries your payment details, and a statement with nothing open does not say how to pay. In eight languages, on the page and in the PDF.

  Invoices you have already sent stay the files they were. An invoice drawn again after a payment keeps its number, days, lines and totals, and says how it stands now.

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

### Patch Changes

- 9e5623f: A new invoice shape, `invoices/invoice@3`: a refund on a paid invoice issues a numbered credit note and the invoice stays paid, with no balance and no pay link; each line carries its own tax rate or an exemption; an invoice takes the buyer's VAT number and a reverse-charge or exempt note, and prints the tax by rate and the mention the law asks for. A credit note can be self-billed (made out to the person you owe), and in German a correcting credit note is now titled "Rechnungskorrektur", while "Gutschrift" is kept for a self-billed one. Apps on `invoice@2` are unchanged.

## 1.0.47

## 1.0.46

## 1.0.45

## 1.0.44

### Patch Changes

- 7b30ae3: Invoices' row action and settings panel take their words from Adminium when it hands its translator over, so a word changed in Studio › Translations shows in them, and so do this add-on's words for a language the server added. Numbers are still written by the add-on, in the reader's numerals. The changed words and the added languages reach them from Adminium 0.3.99; an older Adminium shows the add-on's own words, as before, so it installs on the same versions it did.

## 1.0.43

### Patch Changes

- fefefec: Invoices carries its words in a `translations/` folder, the words printed on its documents among them, where an Adminium that reads it lets the people who run it change them. Its page, documents and manifest say the same words in the same eight languages as before. The names of its document kinds and their fields, which Adminium reads through the document contract, stay in the add-on.

## 1.0.42

### Patch Changes

- ee434ac: The Invoices page shows in the reader's language again. It loaded each language other than English as a file of its own, which Adminium does not serve for an add-on, so every reader saw it in English. The languages are now inside the page.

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

- ee63e70: Invoices gains a ninth kind, `packing-slip`: what goes in a parcel, printed for whoever packs it, with no money on it at all — the order's own number exactly as stored (`orderNumber`, never a number of its own or a series prefix), the day, whom it ships to and where, the delivery service, each line with its variant, SKU and quantity, and a note, in all eight languages, as a web page and a PDF on A4 or letter. A receipt can now map a `delivery`, printed on its own row under the subtotal so a stored total that includes it adds up on the page (and a reduction beside it prints exactly what was taken off), and the `payments` made for the sale, each live one printed on its own row under the total in its method's word — a gift card and a card — in place of the one row for what was received. A receipt that maps neither draws to the same bytes as before.

## 1.0.32

## 1.0.31

## 1.0.30

## 1.0.29

### Patch Changes

- 8d6d183: Invoices: a printed invoice's pay link now says the day it stops opening, under its code to scan: "Works until Friday, Nov 20, 2026", the day and its weekday in the invoice's own language. The day is the link's own expiry, given with the link by Adminium 0.3.61 or later, so a copy drawn again later says the same day; with an earlier Adminium the line is not printed and the rest of the page is unchanged. The invoice kind gains an optional date slot, `payUntil`, that Adminium fills beside the link.

## 1.0.28

## 1.0.27

## 1.0.26

## 1.0.25

## 1.0.24

## 1.0.23

## 1.0.22

## 1.0.21

## 1.0.20

### Patch Changes

- de98c9a: Stripe Payments and PayPal Payments are installed once for the whole server (`addOn.scope: "server"`): every database on it takes payments into the same provider account. Invoices & Receipts says where each template and invoice is listed ("Shown in"): chips on each card and row, a Workspace filter in All in one menu, the list cut to the tab's workspace in One at a time, the New modal offering only the templates listed there, a control in the editor that saves each change at once, and a note when the open document is not listed here. The payment providers need Adminium 0.3.49 or newer; Invoices draws "Shown in" on 0.3.49 and newer and installs on every release it did before.

## 1.0.19

## 1.0.18

## 1.0.17

## 1.0.16

### Patch Changes

- 9c9a52f: Built and tested against the published Adminium 0.3.43 packages (manifest, add-on contracts, public client, tokens, i18n and the dashboard's parts). Nothing changes for a shop.

## 1.0.15

## 1.0.14

### Patch Changes

- 4c3894a: Invoices & Receipts draws a new kind of document, the signed copy: what a customer signed on site when the work was handed over. It names the work, where and when it was done, the checks the customer was shown ("Yes" or "No"), what was still to put right at the moment of signing, the signature itself, who signed and when, and every page ends with a line saying what the copy is and the page's number. The signature is a picture the app's file column holds, handed over by Adminium 0.3.35 or later; the PDF now draws PNG pictures (transparency kept) and JPEG pictures, with no new dependency. As with every document here, the PDF draws Latin letters; an Arabic or Chinese copy is the web page, for printing.

## 1.0.13

### Patch Changes

- 22b3e47: Invoices & Receipts adds the shape `invoices/invoice@2` beside `@1`, for invoices paid online: its payments carry a unique payment reference, the service the payment came through, what was refunded of it (paid counts each payment less its refunds, so a refund reopens the balance), and a card's approval code and last four digits; `online` is a way to pay. The invoice email and its reminders carry a pay button, and a printed invoice its pay link and a code to scan while something is owed. `@1` is unchanged, so no app moves until its own update. The host's document contract learns the `qr` slot type Adminium already sends.

## 1.0.12

## 1.0.11

## 1.0.10

## 1.0.9

## 1.0.8

### Patch Changes

- 7abe23e: Invoices & Receipts draws a purchase order for a supplier, with or without prices, for the Inventory add-on.

## 1.0.7

### Patch Changes

- c34e4dc: The "Where to send it" field of an invoice, a quote and a receipt no longer says nothing is sent until somebody presses send. That is untrue for a document mapping set to email: it sends the document to this address when it is drawn. The help now says both, in all eight languages.

## 1.0.6

### Patch Changes

- e973000: Invoices & Receipts: a document's lines can carry the day each is for (`items.date`) and the choices made on them (`items.options`, a list of names). The names print under the line one after another, "Farro · Grilled chicken · Avocado", above any reduction; when any line has a day, the lines print it in a column before the description, or under the line on an 80 mm till roll. An invoice gains the period it covers (`serviceFrom`, `serviceTo`, printed as "Period of service", in German "Leistungszeitraum") and a `reference` printed beside its number. Each is optional, and a document that maps none of them draws to exactly the bytes it drew before. At most 40 names print under a line, then how many more. A day the calendar does not have, such as 2026-02-30, now prints as the app stored it on every day of a document, where before it failed the document or printed the day it rolled over to. Holiday Calendars attaches to online ordering (`ordering`, `^0.2.0`), which reads the days from the public setting and writes a closure row for each day on a staff click. A day of the business's own may have a name of at most 120 characters, what such a closure can hold.

## 1.0.5

### Patch Changes

- 475aefe: On an Arabic printed copy an amount reads as it is written, its currency beside its digits, instead of being turned around by the page's right-to-left direction.

## 1.0.4

### Patch Changes

- cf6e34d: Receipts drawn from an app's own rows print what the money was for. The receipt kind gains three optional slots — `serviceDate` (the day of a visit or a repair), `attendedBy` (who gave the service or served at the till) and `reference` (an insurer's claim number, an order number) — drawn beside the receipt number, on the page and in the PDF, only when the app maps them. A payment method is read in the spellings apps store (`transfer`, `bank_transfer`, `credit_card`, `check`, `gift_card`, `qr`, in any case) and anything else prints as the app wrote it. A receipt number that is only digits, as Adminium's register hands out, prints in the receipt series (`REC-2`, not `2`); a number with a prefix is left alone. A till's receipt that maps its lines keeps them when the amount charged is mapped too, and can map the ticket's stored subtotal, tax and total, with a reduction taken off the whole ticket printed as its own row.

  Barcode Labels explains its `count` slot in eight languages: left unmapped a sheet carries one label, or the number a request asks for, kept between one and 240.

## 1.0.3

### Patch Changes

- 775c6a7: Every add-on now needs Adminium 0.3.1 or later. That release checks the app versions an add-on attaches to, reads the invoice and quote shapes, and draws the letterhead's tax number, payment instructions and footer.
- e666d6e: Invoices & Receipts gives apps the shapes of an invoice and a quote to build on — gapless numbers, every line, the tax and the total in the currency's own decimals, payments and three held reminders — and draws quotes, receipts and statements with the business's tax number, how to pay and a footer.

## 1.0.2

### Patch Changes

- 1f493a1: The invoice manager and editor are the add-on's own page

  The surface moved out of Adminium itself: the add-on declares a page, and the
  host mounts it and gives it a navigation row. The floor rises to 0.2.12 — the
  first release whose host publishes the runtime this page calls — and the
  release tool will refuse to ship this until that version exists.

## 1.0.1

### Patch Changes

- First release. Invoices, receipts and credit notes drawn from your own records through the `document-render` contract. Needs Adminium 0.2.6 or later.
- `compatibility.minAdminiumVersion` now names the first Adminium release that can install this add-on. Every 1.0.0 file claimed 1.0.0, a version no Adminium release has reached.
