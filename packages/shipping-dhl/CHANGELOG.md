# @adminium/add-on-shipping-dhl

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

### Patch Changes

- ea6b0d0: Holiday Calendars installs on Support Desk 0.2.0, whose closed days link to its holiday rows so the reply-time clock skips them. DHL no longer attaches to Support Desk, whose 0.2.0 line has no returns; detach it from Support Desk 0.1 before you update it.

## 1.0.44

### Patch Changes

- fc302b5: DHL Shipping's panels, drawn by the shared shipping kit, ask Adminium for their words when it hands its translator over, under the kit's own key, and fill in the numbers and the carrier's name themselves, numbers in the reader's numerals. Where Adminium has no word for a key, or on an Adminium before 0.3.99, they say the add-on's own words, as before. The kit's words are not yet in this add-on's `translations/` folder, so they cannot be changed in Studio › Translations yet.

## 1.0.43

### Patch Changes

- 1e01b63: DHL Shipping carries its words in a `translations/` folder, where an Adminium that reads it lets the people who run it change them. It says the same words in the same eight languages as before, and its `src/i18n/strings.ts` is written from the folder.

## 1.0.42

## 1.0.41

## 1.0.40

## 1.0.39

## 1.0.38

## 1.0.37

## 1.0.36

## 1.0.35

### Patch Changes

- e863cf5: The host's copy of `shipping-carrier@1` matches the engine's again, and can describe a real carrier with optional contact details, customs, documents, handover, test bookings, refund states, a credential check and a look-up after an unanswered purchase. DHL's dispatch and tracking screens leave out a collection window or delivery date the carrier did not give. The add-on is still the demo carrier.

## 1.0.34

## 1.0.33

### Patch Changes

- 3083d12: The dispatch flow hands a booking back to its host: `onBooked` on `order.dispatch.actions` is told the tracking number, the service and whether the demo carrier made it, when a collection is booked and again when the panel opens on an order already booked. A host keeps a real number with the order's shipped move and never stores or mails a demo one. An address may carry a `region`, printed after the city on the label.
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

### Patch Changes

- 7179ee8: DHL Shipping on a real shop: the demo carrier quotes in the shop's own currency (the order's value at dispatch, the basket's total at checkout) instead of US dollars. With the demo carrier switched off and no DHL account connected, the dispatch flow and the return label say "Your DHL account is not connected" and quote nothing, and the checkout draws no rates; before, the demo carrier answered anyway. While the demo is on, the dispatch flow says before quoting that nothing reaches DHL. A host that keeps its own packed weight passes it as `parcelWeightGrams` and the flow uses it as it is, so the two weights agree. The contents line names each line by its own quantity ("2 × Stoneware mug, 1 × Engraved walnut coasters") instead of "3 × Stoneware mug and 1 more".

## 1.0.18

## 1.0.17

## 1.0.16

### Patch Changes

- 67e1dc6: Dispatch opens with the delivery service the order stores: a host passes the shopper's checkout choice as `chosen` on `order.dispatch.actions`, and the booking flow picks that service instead of the first rate. A code another add-on made, or one no longer quoted, keeps the first rate.
- 67e1dc6: Attach to Maker Shop and Print Shop at `^0.1.0 || ^0.2.0`, so a shop with the add-on attached can update to the apps' 0.2 line.

## 1.0.15

## 1.0.14

## 1.0.13

## 1.0.12

## 1.0.11

## 1.0.10

## 1.0.9

## 1.0.8

## 1.0.7

## 1.0.6

## 1.0.5

## 1.0.4

## 1.0.3

### Patch Changes

- 775c6a7: Every add-on now needs Adminium 0.3.1 or later. That release checks the app versions an add-on attaches to, reads the invoice and quote shapes, and draws the letterhead's tax number, payment instructions and footer.
- 775c6a7: `addOn.attaches` now names the app versions that ship. Every range said `^1.0.0`, a major no app has reached: apps are 0.x and patch-only, so each range is now the minor line its app ships on — `^0.2.0` for Clinic Desk, `^0.1.0` for every other app.

## 1.0.2

## 1.0.1

### Patch Changes

- `compatibility.minAdminiumVersion` now names the first Adminium release that can install this add-on. Every 1.0.0 file claimed 1.0.0, a version no Adminium release has reached.
- A prepaid return label from a record's actions, with the returns address kept in the add-on's settings, and Support Desk as a host app. Needs Adminium 0.2.6 or later, where those settings can be entered.
