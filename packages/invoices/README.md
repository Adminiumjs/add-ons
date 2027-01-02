# Invoices & Receipts

Turns a record into a document somebody can keep: an **invoice**, a **quote**,
a **receipt**, a **credit note** or a **statement**, drawn as a web page in
every language and — where the built-in fonts can draw the language — as a PDF.

Nothing is fetched from anywhere and no account is needed. The sheet is drawn
from tables compiled into the bundle, and the figures are the deployment's own.

## Two ways to use it

**Map a table you already have.** You say which table holds the invoices and
which columns hold the customer, the dates and the lines. A document is drawn
from that, in the language you choose. It implements the `document-render@1`
contract, so Adminium's own document machinery — the stored mappings, the
record trigger, the render job — can drive it without knowing which
implementation it has.

**Build an app's tables on its shapes.** The add-on defines four shapes that an
app builds its own tables on (`addOn.shapes` in `manifest.json`):

- `invoices/invoice@1` — a document (numbered, sent, void), its lines and its
  payments;
- `invoices/invoice@2` — the same, and a payments part ready for payments taken
  online: a unique `payment_ref` (empty until Adminium records an online
  payment, never typed), the `provider` it came through, `refunded_amount`
  (`paid` counts each payment less what was refunded of it, so a refund reopens
  the balance), and for a card on the shop's own terminal its `approval_code`
  and `card_last4`; `method` gains `online`. The invoice's email and its
  reminders carry a pay button (`{{pay_url}}`), and the printed invoice its pay
  link and a code to scan while something is owed, with the day the link stops
  opening under them ("Works until Friday, Nov 20, 2026"; Adminium 0.3.61 or
  later gives the day, an earlier one prints no such line). An app moves from
  `@1` to `@2` in its own update; `@1` does not change;
- `invoices/invoice@3` — `@2`, with credit notes and tax per line. `paid` counts
  what was taken, so a refund never reopens the balance or the pay link; the
  invoice prints what was `refunded` under the payments. A fourth part, `credits`, holds
  the credit notes, numbered in their own series (`CN-`, from the settings
  `prefix_credit_note` and `number_start_credit_note`), stamped, locked from the
  moment they are made and never deleted; `credited` never goes past what was
  paid. Adminium writes one for each refund made online (one per refund, by its
  `refund_ref`); staff add one for money given back another way. Each line
  carries its own `tax_rate` (filled from the invoice's, else the default) or an
  `exempt_reason`; the invoice's `tax` is the sum of its lines' tax, or nothing
  under a `tax_note` (`reverse-charge`, which asks for the buyer's
  `buyer_tax_id`, or `exempt`), whose legal mention and `tax_note_text` print
  under the figures. The printed invoice shows each rate on the net it is
  charged on, and the credit notes issued against it; a credit note prints the
  invoice it corrects. `@2` does not change;
- `invoices/invoice@4` — `@3`, with what an e-invoice asks for (Adminium 0.4.33).
  Whom an invoice is for stands on the invoice itself, in parts:
  `buyer_street`, `buyer_postcode`, `buyer_city`, `buyer_country` (a code of two
  letters) and `buyer_private`, with the VAT ID in `buyer_tax_id`. Write them on
  the draft, then let staff check it, then send it: sending locks them. The name
  is the app's to map. `buyer_reference` (a Leitweg-ID, for an authority in Germany),
  `order_number`, `service_from` and `service_to` are the invoice's; a line has
  its own `unit` and `service_on`, and a price of up to four places (the
  line's amount divided by its quantity, rounded). The tax is
  worked out once for each rate, from all its lines together: Adminium writes
  `rate` into `tax_by` on a new invoice, and one from before keeps the tax its
  lines come to. A credit note may name the one rate it takes back in
  `tax_rate`; without one it takes its amount back as the invoice is divided.
  Either way it prints a line for each rate with the tax in it, the same the
  books are told, and can be an e-invoice with an original of its own. Give the
  credit notes the customer's name too: a credit note that names nobody is not
  drawn. An app with credit notes in a table of its own that works out itself
  what one takes back maps `net1`, `tax1` and `taxRate1` (and `2`, `3`). They are
  printed as they are, and the credit note is never made where they don't come to
  its `amount` or a tax is off its rate by more than the cents of rounding. Each
  tax is checked against the rate beside it, not whether the invoice had that
  rate at all: that is the app's to get right. One
  that maps an `amount` beside the invoice's figures needs either these or
  `credits`, all credit notes on the invoice: without, it is refused. An app moves from `@3` to `@4` in its own update: every new column may
  stay empty, and nothing already issued changes. `@3` does not change;
- `invoices/quote@1` — a document (sent, accepted, declined, withdrawn) and its
  lines.

Each invoice shape also says what the books need to know (`books`, Adminium
0.4.22): which invoices are issued and which are void, their net, tax and rate
(per line from `@3` on), what was paid, how and when, what was given back of it, and
the credit notes. With an accounting add-on, invoices of an app built on a shape
can then go to the books, once somebody switches that on. Nothing goes by itself.

On a table built on a shape, Adminium keeps the rules the shape declares: the
numbers run without gaps per series (`INV-`, `REC-`, and the quote series), each
line's amount, the tax and the total are worked out in the currency's own
decimals, the balance falls as payments are recorded, a sent invoice is locked,
and three reminders wait for each unpaid invoice until somebody sends them. The
documents print those stored figures as they are.

## Receipts from an app's own rows

An app can ship a document profile for the `receipt` kind on a table of its
own — a practice's payments, a till's tickets — rather than on a shape.

- **What it was for.** Besides the invoice it pays, a receipt can name the day
  of the service (`serviceDate`), who gave it or served at the till
  (`attendedBy`) and a reference the payer asked for (`reference`). Each is
  optional and printed beside the receipt number only when it holds a value.
- **How it was paid.** `paidWith` is read in the spellings apps store —
  `bank-transfer`, `transfer`, `bank_transfer`, `card`, `credit_card`,
  `debit_card`, `cheque`, `check`, `cash`, `gift_card`, `qr`, `other`, in any
  case — and printed in the document's language. Anything else prints exactly
  as the app wrote it.
- **Its number.** Left unmapped, Adminium's register numbers the receipt with
  bare digits; the page prints them after the receipt series' prefix (`REC-2`).
  A number with letters in it is the app's own and prints as it is.
- **A sale.** A receipt that maps `items` is drawn with its lines, even when it
  maps the amount received too. Map the stored `subtotal`, `tax` and `total`
  (the total before the tip) and they print as stored; a total below subtotal
  and tax prints the difference as a reduction.
- **Delivery.** A sale sent to the door maps `delivery`: printed on its own row
  under the subtotal (and under a reduction), above the tax. Map a stored total
  that includes it — the reduction is then what the total falls short of
  subtotal, delivery and tax together; with no stored total the delivery is
  added in. A delivery of nothing prints no row.
  An invoice has the same row, and so has a credit note. There `subtotal` is
  what the lines come to, without the delivery. `deliveryTaxRate` is needed only
  where the lines are not all taxed alike or the delivery is taxed differently;
  without it the delivery is taxed as the lines are. The data of an e-invoice
  says the delivery as a charge with its tax.
- **The payments made.** A receipt can map `payments` (number, day, method,
  amount, voided), the same list an invoice has. When any is not voided, each
  prints on its own row under the total in its method's word ("Gift card
  $50.00", "Card $167.00") in place of the one row for what was received, and
  the foot thanks the customer for what they come to. A receipt that maps
  neither draws exactly as before.

## The foot of an invoice, and what an issued invoice keeps

What an invoice asks for follows what is still open on it:

- **Nothing paid:** how to pay, the number to quote, and the pay link while
  there is one.
- **Paid in part:** the same, with what is left as its first line ("Still to
  pay: €518.80").
- **Paid:** no "How to pay". In its place the day of the last payment and each
  way it was paid ("Paid on Jul 24, 2026", "Card · Bank transfer"). A payment
  that does not say how leaves the way out; with no day known it says "Paid in
  full".
- **Nothing to pay:** a total of 0.00, or an invoice settled without a payment,
  has neither. So has a cancelled invoice, whose foot says when it was
  cancelled, and a credit note, which nobody owes.
- **A statement** says how to pay while its balance is above zero, and not when
  nothing is open or more was paid than owed.

The stored `balance` decides, else the total less the payments that are not
voided. The status an app stores is asked only where an invoice maps no figure
of what was paid.

What was given back stands under the payments made, as an amount below zero
("Refunded -€100.00"), only for an app that hands the invoice `refunded`,
beside `paid`. The amount due is the app's own `balance`, whatever the rows
above it come to. Without one it is the total less what was paid and kept, and
nothing once the invoice had been paid in full or every payment went back.

A credit note, whole or in part, says why it has no tax as its invoice did. If
only the setting for a small business said so and it has been switched off
since, it says that no VAT was charged, and not which rule that was.

**A file once drawn never changes.** What was mailed, printed or downloaded
stays the file it was, also after an update of this add-on, and an invoice
nothing has happened to is handed out from that same file. Drawn anew is only
an invoice whose own record changed, a payment, a credit note or a
cancellation, or whose language, paper or settings are others than before.
Then:

- as it was issued: its number, its days, whom it is for, its lines, its tax
  and its totals, all read from the invoice's own row, which is locked once it
  is sent;
- as it stands today: the payments, what is open, the foot described above, the
  credit notes, the mark of a cancelled invoice, and the business's letterhead,
  payment details and footer from Settings.

The mail that carries an invoice carries the file drawn as it is sent.

## Lines with a day, lines with choices, and invoices over several days

Three things a document's lines and an invoice can carry besides their figures.
Each is optional and prints only when it holds a value, so a document that maps
none of them is drawn exactly as before.

- **A day on each line.** `items` has a `date` column: the day a line is for, a
  night of a booking or a day of a hire. When any line has one, the lines print
  it in a column of its own before the description; on an 80 mm till roll it
  is the first small line under the description instead.
- **The choices made on a line.** `items` has an `options` column holding a
  list of names (`text[]`), from a list or from text with one name per line.
  They print under the line one after another, `Farro · Grilled chicken ·
  Avocado`, above any reduction. The middle dot is in the PDF's font.
- **The period an invoice covers.** An invoice has `serviceFrom` and
  `serviceTo`, two days printed as one row, "Period of service" (in German
  "Leistungszeitraum", which a German invoice must state). One mapped alone
  prints that day.
- **A reference on an invoice.** An invoice has `reference`, the slot the
  receipt already had: a number the document is quoted by besides its own, a
  room, a table or an order. It prints beside the invoice number.

What they do with odd values:

- A period whose two days are the same prints that one day; two days in the
  wrong order print as stored, first as first, rather than turned round.
- A day the calendar does not have (`2026-02-30`, `2026-13-01`) prints as the
  app stored it, here and in every other day on the document, instead of
  failing the document or printing the day it would roll over to.
- The Date column takes at most a quarter of the line; text that is not a day
  wraps inside it.
- At most 40 names print under a line, then how many more ("+1,960 more"). A
  true/false mapped as the names prints nothing.

A server with an older release of this add-on draws none of these and says
nothing about them, so an app that maps them should ask for release 1.0.6 or
later. A host that draws documents from its own record with this add-on's
button now prints any of its record's keys named like these slots
(`reference`, `serviceFrom`, `serviceTo`, and `date` or `options` on a line;
since 1.0.70 also `delivery` and `deliveryTaxRate`). `delivery` is an amount
that is NOT in `subtotal` but is in `total`: a record that means something else
by it should not hand it over.

## A signed copy of a handover

The `signed-copy` kind is the one document that holds no money: what a customer
signed on site when the work was handed over. An app maps a row of its own
sign-offs to it:

- `work` (what the work was, in the customer's words — the copy is named after
  it, so never an internal code), `site`, `doneOn`, and `signedAt` (a day and a
  time, printed as it was where the business is);
- `signerName`, `signerRole`, and `signature`: a column holding the signature
  as a PNG or JPEG file. Adminium hands the picture over (it needs Adminium
  0.3.35); the PDF draws it, transparency kept, and the web page shows it;
- `checks`, the words of each check one per line, and `check1` … `check5`, the
  answers (true or 1 prints "Yes", false or 0 prints "No"); a check is printed
  when its answer is set;
- `snags`: what was still to put right **when it was signed**, as a text the app
  writes into the sign-off as it is made — a JSON list of `{ "what", "by",
  "note" }` (`by` a `YYYY-MM-DD` day) or one snag a line. `[]` prints "Nothing
  was left to put right."; an empty text prints no list.

Every page of the PDF ends with a line saying what the copy is and the page's
number. Like every document here, the PDF draws Latin letters only; an Arabic or
Chinese copy is the web page, for printing.

## A packing slip

The `packing-slip` kind is what goes in a parcel, printed for whoever packs it,
and like the signed copy it holds no money: its outline has no slot a price, a
total or a currency could be mapped to. A shop maps an order to it:

- `orderNumber` (required) — the order's own number, printed exactly as stored.
  A packing slip takes no number of its own: it is in no series, nothing is
  added in front of a number of digits, and the file is named by the order
  (`packing-slip-NL-1066.pdf`);
- `issuedAt`, `shipToName` and `shipToLines` (whom the parcel is for and where),
  and `deliveryService` (how it goes), printed beside the order number;
- `items`, one row per line: `desc`, `variant` ("Ember, M"; empty prints an
  empty cell), `sku` and `qty`, under the headings Item, Variant, SKU and Qty;
- `notes`, printed under the lines — a gift message, say.

## What it records, and what it never does

**It records payments** — each one somebody enters against an invoice, with its
own receipt number, its date and how it was made — and the balance left after
them. A voided payment stays on file and stops counting.

**It moves no money.** It charges no card and holds no bank details but the
instructions you type for your clients to read. Adminium can take a payment
against an invoice built on this shape (`invoices/invoice@2`), through the
payment service the shop connects to its own account; the add-on itself still
moves no money. Every other payment is what a person records after the money
has arrived.

**It does not decide which column means what.** The host maps its own record
onto the outline's slot ids at the mount site, and this add-on validates that
mapping — see `subjectFromHost.ts`, which carries the argument at length.

## E-invoices

Businesses in Germany have to send each other e-invoices. Turned on in the
settings, the PDF of an invoice also carries the invoice as data, in the open
format ZUGFeRD 2 / Factur-X, profile EN 16931: a person reads it as before, an
accounting tool reads the data. It is an archive file (PDF/A-3) with its fonts
inside.

- It begins on the day it is turned on, or on a later day chosen there. Adminium
  then keeps ONE original of every invoice issued, the very file the customer
  got, for good, also where it is turned off again; a payment or a cancellation
  shows on a copy.
- Something missing that the law asks for stops the invoice before it is sent:
  Adminium refuses, says what is missing in the reader's language, and it stays a
  draft (from 0.4.33). Nothing is guessed: not a postcode out of an address
  line, not a unit, not why no tax is charged, not a VAT ID with a digit too few.
- An invoice that a payment or a rule sends cannot wait for anybody. It is sent,
  its e-invoice is held back, and what is still empty on it (the customer's
  details, the days of the work, the day it is due) can be filled in until the
  e-invoice is made. Something wrong on it stays; void it and write a new one.
- The PDF has Latin letters only. A name in Cyrillic or Greek is written in Latin
  letters there, an arrow becomes `->`, and for anything else, Chinese or a
  picture, there is a `?`; a line on the page says so. Where that is the customer's
  name or address, the check names the field and what it would read (`hints`, from
  0.4.33); it stops nothing. An invoice that has to be no e-invoice (up to 250 euros,
  to a private person or abroad) with such letters is the web page alone, without a PDF. The data inside keeps
  every letter as it was entered, and so does the web page.
- The app has to be ready for it: it says so by mapping the customer's country.
- An app built on `invoices/invoice@4` has all of it: it writes the buyer's
  details on the draft, asks for the check, and then sends the invoice. Nothing
  else has to be mapped but the name.
  Before sending, show both lists of the check (`POST /api/v1/apps/<key>/documents/check`):
  `reasons`, which stop it, and `hints`, which do not.
  A credit note on a part of an invoice then has an original too, with a number
  of its own and the invoice it corrects.
- What cancels a whole invoice is drawn from the invoice's own row, so it is an
  entry of the app's own (below). One that is mapped by half would say something
  else than the invoice did: it is refused, with what to map.
- An XRechnung, the plain XML file that authorities ask for, is not written yet.
- `scripts/check-einvoices.sh` holds the samples against the official checkers.

The cancellation of an `invoices/invoice@4`, whole. `invoices` and
`invoice_lines` are the app's tables, `client_name` the column its name is in:

```json
{
  "kind": "credit-note",
  "addOn": "invoices",
  "table": "invoices",
  "name": "Cancellation",
  "where": { "column": "status", "in": ["void"] },
  "mapping": {
    "references": { "column": "number" },
    "referenceDate": { "column": "issued_on" },
    "issuedAt": { "column": "voided_at" },
    "customerName": { "column": "client_name" },
    "customerLines": { "column": "buyer_street" },
    "customerPostcode": { "column": "buyer_postcode" },
    "customerCity": { "column": "buyer_city" },
    "customerCountry": { "column": "buyer_country" },
    "customerPrivate": { "column": "buyer_private" },
    "customerTaxNumber": { "column": "buyer_tax_id" },
    "buyerReference": { "column": "buyer_reference" },
    "poNumber": { "column": "order_number" },
    "serviceFrom": { "column": "service_from" },
    "serviceTo": { "column": "service_to" },
    "currency": { "column": "currency" },
    "taxName": { "column": "tax_name" },
    "taxRate": { "column": "tax_rate" },
    "taxNote": { "column": "tax_note" },
    "taxNoteText": { "column": "tax_note_text" },
    "taxBy": { "column": "tax_by" },
    "subtotal": { "column": "subtotal" },
    "tax": { "column": "tax" },
    "total": { "column": "total" },
    "items": {
      "collection": {
        "table": "invoice_lines",
        "via": "invoice_id",
        "orderBy": "position",
        "columns": {
          "desc": "description", "qty": "qty", "unit": "unit", "date": "service_on",
          "rate": "rate", "price": "rate", "discount": "discount", "discountKind": "discount_kind",
          "share": "share_pct", "amount": "amount",
          "taxRate": "tax_rate", "tax": "tax", "exemptReason": "exempt_reason"
        }
      }
    }
  }
}
```

## Reading an e-invoice you were sent

The page **Read an e-invoice** opens a PDF or an XML file and shows the invoice
inside it as a page to read and to print: who, what, how much, where the money
goes, and the papers that came along. It reads ZUGFeRD 2, Factur-X, XRechnung
and Peppol, invoices and credit notes.

- The file is opened in the browser and nowhere else. The page sends nothing
  and keeps nothing, and a test holds the built file to that. Keep the file you
  were sent yourself, in Germany for eight years.
- The page has a permission of its own, `page:invoices-read:view`. An
  administrator has it; other roles get it under **Roles & permissions**.
- A short check says whether the sums come out, and what is missing to compare
  them, whether the details German law asks for are there, and whether VAT IDs
  and IBANs have the right form. It is not the official check, and it cannot
  tell whose account a number is.
- Nothing in the file is left out without a word: what has no place of its own
  is listed under "Also in the file", and a value given twice is named.
- The file is a stranger's. It is read beside the page, in a worker that is ended
  after twenty seconds, and its text is only ever drawn as text. A file that is
  damaged, locked, too large or made to do harm is refused, with the reason.
  Attached papers are saved only if they are a PDF, a picture (PNG, JPEG), CSV
  or a spreadsheet (Excel, OpenDocument), and never opened here.
- It does not book, approve or pay an invoice.

## Points to check

Adminium lists them for the owner beside the legal texts: where the law or the
tax office may ask something, what the add-on does, why it can matter and what
we chose. They are our own research and no legal or tax advice; nothing is
blocked. They stand in `points` in `manifest.json`, in the eight languages.

## Settings

The letterhead (name, address lines, image, tax name and number), how your
clients pay you, the footer, the prefix and first number of each series, the
default tax rate and terms, and the three reminder ladders — gentle (7, 21, 45
days after the due date), standard (3, 14, 30) and firm (1, 7, 21). A default is
copied onto a document when it is created, so changing a setting never changes
a document already made.

## Languages

The document's chrome is written in all eight compiled locales (`words.ts`), and
figures are written the way the document's language writes them, with the
currency's own sign. PDF is drawn in the base-14 fonts, which cover Latin
scripts; an e-invoice brings its own fonts, with the same letters. A document in
a language they cannot draw — Arabic, both Chinese
scripts — gets the print copy, right to left where the language runs that way,
with the note "For this language, use Print and choose Save as PDF."

## Licence

MIT. The fonts inside an e-invoice are a cut version of Liberation Sans under the
SIL Open Font License 1.1: see `LICENSE-FONTS.txt`.
