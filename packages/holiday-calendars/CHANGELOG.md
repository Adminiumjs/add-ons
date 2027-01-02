# @adminium/add-on-holiday-calendars

## 1.0.71

## 1.0.70

## 1.0.69

## 1.0.68

## 1.0.67

## 1.0.66

## 1.0.65

## 1.0.64

## 1.0.63

## 1.0.62

## 1.0.61

## 1.0.60

### Patch Changes

- 3b1b881: **2028, for every country and area.** Checked against each state's own list or act, with the one-off 17 June in Berlin.
- 3b1b881: **The public holidays of every German state.** Each of the sixteen states is an area of its own, with the nine national days and what its own act adds. A day that only some towns keep is never guessed: Bavaria has a set with and one without Mariä Himmelfahrt, Saxony and Thuringia one with and one without Fronleichnam, and Augsburg one of its own. The panel says which towns those are and where to look yours up.
- 3b1b881: **Add an area's days to the list the apps offer.** The panel says how many of the days on the screen your apps cannot offer yet, and adds them when you ask: a German state, or a year that came after you installed the add-on. An app that does not ask where you are offers the days of every area in the list, so add only your own.

## 1.0.59

### Patch Changes

- 493484d: **Tours and Clubs can use Holiday Calendars.** A closed day of either app can link to a public holiday.

## 1.0.58

## 1.0.57

## 1.0.56

## 1.0.55

### Patch Changes

- 3bde9ae: Attaches to Fitness Studio: a studio copies public holidays into its own closures, for one location or for all of them. Nothing else changes for the other apps.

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

### Patch Changes

- ea6b0d0: Holiday Calendars installs on Support Desk 0.2.0, whose closed days link to its holiday rows so the reply-time clock skips them. DHL no longer attaches to Support Desk, whose 0.2.0 line has no returns; detach it from Support Desk 0.1 before you update it.

## 1.0.44

### Patch Changes

- 59b3e55: Holiday Calendars' settings panel takes its words from Adminium when it hands its translator over, so a word changed in Studio › Translations shows in it, and so do this add-on's words for a language the server added. Numbers and years are still written by the add-on, in the reader's numerals. The changed words and the added languages reach them from Adminium 0.3.99; an older Adminium shows the add-on's own words, as before, so it installs on the same versions it did.

## 1.0.43

### Patch Changes

- 8e16077: Holiday Calendars carries its words in a `translations/` folder, where an Adminium that reads it lets the people who run it change them. It says the same words in the same eight languages as before, and its `src/i18n/strings.ts` is written from the folder.

## 1.0.42

## 1.0.41

## 1.0.40

## 1.0.39

## 1.0.38

### Patch Changes

- 02311a2: Holiday Calendars installs on People 0.2.0, the line that reads its holiday rows. People's 0.1.x line was never released, so no install loses its claim.

## 1.0.37

## 1.0.36

## 1.0.35

## 1.0.34

### Patch Changes

- e2b7270: Google reviews, a new add-on: a business's own Google reviews, loaded in the visitor's browser in a sandboxed page, never stored. Offers sells packs online (`voucher-sale-online@1`), sends a gift card on a date, and lets a signed-in customer read and spend what they hold without a code in the browser. Forms has a fifth hide reason, "The author asked", and the fourth now reads "Names someone who isn't on our team". Holiday Calendars attaches to Bookings.

## 1.0.33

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

### Patch Changes

- 0ad200b: Customiser: an app's role may now be given everything the set-up page reads and writes (the settings to read; the shop's bases, pieces, areas, ready-made designs and their parts, fonts, palettes, colours and features to add, change and remove, a base never removed), so a shop's owner opens the set-up without the Customiser designer role. The set-up adds the starter fonts' files into their rows the first time somebody who may change the fonts opens it. The order-line panel names each part of the design's own layout once, and a piece's proof shows a logo set to "Make it one colour" as the laser cuts it. A link to a design version is named by its number. Holiday Calendars' picker starts on the shop's own country: the set it already took, else its browser's time zone or language. `@adminium/add-on-host/testing` no longer exports `HOST_BEHAVIOURS`, which no host reads.

## 1.0.20

## 1.0.19

## 1.0.18

### Patch Changes

- 806631b: The starting rows of the `holidays` table (`seeds/holidays.json`) now ship in the Holiday Calendars package. 1.0.16 and 1.0.17 left the file out, so installing it, alone or with an app that includes it, stopped at the seeds stage (`APP_INSTALL_INCOMPLETE`). Every package now ships each file its manifest names, read from the manifest itself. Forms, Inventory and Offers ship the same files as before; their package lists the one sample file by name instead of the whole `seeds` folder.

## 1.0.17

### Patch Changes

- 8015a48: Add an England and Wales bank-holiday set (`GB`, region `england-and-wales`) for 2026 and 2027, with the substitute weekday the statute names when New Year's Day, Christmas Day or Boxing Day falls at the weekend, and its rows in the `holidays` seed (150 rows). Starting rows are written into an empty table only, so an install that already holds the table does not gain them.

## 1.0.16

### Patch Changes

- 67e1dc6: Keep the reviewed holidays as rows in a table of the add-on's own (`holidays`), filled at install, that an app's closures may link to and an app's role may read, and attach to Maker Shop and Print Shop on `^0.2.0`. Needs Adminium 0.3.28.

## 1.0.15

## 1.0.14

## 1.0.13

## 1.0.12

## 1.0.11

## 1.0.10

## 1.0.9

## 1.0.8

### Patch Changes

- 6edde71: Holiday Calendars also attaches to Clinic Desk and Online ordering at 0.3, and Barcode Labels to Point of Sale at 0.3, so an install that has one of them keeps it when the app is updated.

## 1.0.7

## 1.0.6

### Patch Changes

- e973000: Invoices & Receipts: a document's lines can carry the day each is for (`items.date`) and the choices made on them (`items.options`, a list of names). The names print under the line one after another, "Farro · Grilled chicken · Avocado", above any reduction; when any line has a day, the lines print it in a column before the description, or under the line on an 80 mm till roll. An invoice gains the period it covers (`serviceFrom`, `serviceTo`, printed as "Period of service", in German "Leistungszeitraum") and a `reference` printed beside its number. Each is optional, and a document that maps none of them draws to exactly the bytes it drew before. At most 40 names print under a line, then how many more. A day the calendar does not have, such as 2026-02-30, now prints as the app stored it on every day of a document, where before it failed the document or printed the day it rolled over to. Holiday Calendars attaches to online ordering (`ordering`, `^0.2.0`), which reads the days from the public setting and writes a closure row for each day on a staff click. A day of the business's own may have a name of at most 120 characters, what such a closure can hold.

## 1.0.5

## 1.0.4

## 1.0.3

### Patch Changes

- 775c6a7: Every add-on now needs Adminium 0.3.1 or later. That release checks the app versions an add-on attaches to, reads the invoice and quote shapes, and draws the letterhead's tax number, payment instructions and footer.
- 775c6a7: `addOn.attaches` now names the app versions that ship. Every range said `^1.0.0`, a major no app has reached: apps are 0.x and patch-only, so each range is now the minor line its app ships on — `^0.2.0` for Clinic Desk, `^0.1.0` for every other app.
- 775c6a7: Barcode Labels attaches to Point of Sale (`pos`, `^0.2.0`) for shelf labels: a label sheet can be drawn from a host's own barcode column mapped onto its `code` slot, with the symbology read from the number (thirteen digits are EAN-13, check digit still checked; anything else Code 128) and the entity word optional. Holiday Calendars attaches to the Client Portal (`clients`, `^0.2.0`), which reads the public `days` setting to take holidays out of a studio's working weeks; its README now maps a day onto Clinic Desk's closure row as `from_date`, `to_date`, `label`.

## 1.0.2

## 1.0.1

### Patch Changes

- `compatibility.minAdminiumVersion` now names the first Adminium release that can install this add-on. Every 1.0.0 file claimed 1.0.0, a version no Adminium release has reached.
