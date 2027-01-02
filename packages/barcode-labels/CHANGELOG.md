# @adminium/add-on-barcode-labels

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

## 1.0.59

## 1.0.58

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

- ff34d5d: Barcode Labels' row action and settings panel take their words from Adminium when it hands its translator over, so a word changed in Studio › Translations shows in them, and so do this add-on's words for a language the server added. Numbers are still written by the add-on, in the reader's numerals. The changed words and the added languages reach them from Adminium 0.3.99; an older Adminium shows the add-on's own words, as before, so it installs on the same versions it did.

## 1.0.43

### Patch Changes

- e4d3e8e: Barcode Labels carries its words in a `translations/` folder, where an Adminium that reads it lets the people who run it change them. It says the same words in the same eight languages as before, and its `src/i18n/strings.ts` is written from the folder.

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

- b4086be: DHL takes the online shop's next line too (`^0.1.0 || ^0.2.0`), so a shop with it attached can update; its notes say the shop's 0.2 desk books collections and its checkout prices delivery itself. Barcode labels attaches to the online shop from 0.2, printing each variant's SKU from a document profile on its variants.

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

## 1.0.17

## 1.0.16

### Patch Changes

- 67e1dc6: Attach to Maker Shop and Print Shop at `^0.1.0 || ^0.2.0`, so a shop with the add-on attached can update to the apps' 0.2 line.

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

## 1.0.5

## 1.0.4

### Patch Changes

- cf6e34d: Receipts drawn from an app's own rows print what the money was for. The receipt kind gains three optional slots — `serviceDate` (the day of a visit or a repair), `attendedBy` (who gave the service or served at the till) and `reference` (an insurer's claim number, an order number) — drawn beside the receipt number, on the page and in the PDF, only when the app maps them. A payment method is read in the spellings apps store (`transfer`, `bank_transfer`, `credit_card`, `check`, `gift_card`, `qr`, in any case) and anything else prints as the app wrote it. A receipt number that is only digits, as Adminium's register hands out, prints in the receipt series (`REC-2`, not `2`); a number with a prefix is left alone. A till's receipt that maps its lines keeps them when the amount charged is mapped too, and can map the ticket's stored subtotal, tax and total, with a reduction taken off the whole ticket printed as its own row.

  Barcode Labels explains its `count` slot in eight languages: left unmapped a sheet carries one label, or the number a request asks for, kept between one and 240.

## 1.0.3

### Patch Changes

- 775c6a7: Every add-on now needs Adminium 0.3.1 or later. That release checks the app versions an add-on attaches to, reads the invoice and quote shapes, and draws the letterhead's tax number, payment instructions and footer.
- 775c6a7: `addOn.attaches` now names the app versions that ship. Every range said `^1.0.0`, a major no app has reached: apps are 0.x and patch-only, so each range is now the minor line its app ships on — `^0.2.0` for Clinic Desk, `^0.1.0` for every other app.
- 775c6a7: Barcode Labels attaches to Point of Sale (`pos`, `^0.2.0`) for shelf labels: a label sheet can be drawn from a host's own barcode column mapped onto its `code` slot, with the symbology read from the number (thirteen digits are EAN-13, check digit still checked; anything else Code 128) and the entity word optional. Holiday Calendars attaches to the Client Portal (`clients`, `^0.2.0`), which reads the public `days` setting to take holidays out of a studio's working weeks; its README now maps a day onto Clinic Desk's closure row as `from_date`, `to_date`, `label`.

## 1.0.2

## 1.0.1

### Patch Changes

- Implements the `document-render` contract, so its label sheets render through Adminium's document pipeline. Needs Adminium 0.2.6 or later.
- `compatibility.minAdminiumVersion` now names the first Adminium release that can install this add-on. Every 1.0.0 file claimed 1.0.0, a version no Adminium release has reached.
