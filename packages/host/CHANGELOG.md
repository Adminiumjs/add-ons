# @adminium/add-on-host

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

## 1.0.43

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
- 01c5096: Add Shipping labels, which connects to Shippo: rates, one purchase per parcel, label files, tracking and refund requests on the shop's own account. The carrier contract gains `rateRefs` on a look-up and `duplicates` on its answer.

## 1.0.34

## 1.0.33

### Patch Changes

- 3083d12: The dispatch flow hands a booking back to its host: `onBooked` on `order.dispatch.actions` is told the tracking number, the service and whether the demo carrier made it, when a collection is booked and again when the panel opens on an order already booked. A host keeps a real number with the order's shipped move and never stores or mails a demo one. An address may carry a `region`, printed after the city on the label.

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

### Patch Changes

- de98c9a: Stripe Payments and PayPal Payments are installed once for the whole server (`addOn.scope: "server"`): every database on it takes payments into the same provider account. Invoices & Receipts says where each template and invoice is listed ("Shown in"): chips on each card and row, a Workspace filter in All in one menu, the list cut to the tab's workspace in One at a time, the New modal offering only the templates listed there, a control in the editor that saves each change at once, and a note when the open document is not listed here. The payment providers need Adminium 0.3.49 or newer; Invoices draws "Shown in" on 0.3.49 and newer and installs on every release it did before.

## 1.0.19

### Patch Changes

- 7179ee8: DHL Shipping on a real shop: the demo carrier quotes in the shop's own currency (the order's value at dispatch, the basket's total at checkout) instead of US dollars. With the demo carrier switched off and no DHL account connected, the dispatch flow and the return label say "Your DHL account is not connected" and quote nothing, and the checkout draws no rates; before, the demo carrier answered anyway. While the demo is on, the dispatch flow says before quoting that nothing reaches DHL. A host that keeps its own packed weight passes it as `parcelWeightGrams` and the flow uses it as it is, so the two weights agree. The contents line names each line by its own quantity ("2 × Stoneware mug, 1 × Engraved walnut coasters") instead of "3 × Stoneware mug and 1 more".

## 1.0.18

## 1.0.17

## 1.0.16

### Patch Changes

- 67e1dc6: `DispatchPayload` gains an optional `chosen` (`{ addOn, code }`, or a whole delivery choice): the service the order stores, which a delivery add-on preselects at dispatch.

## 1.0.15

## 1.0.14

## 1.0.13

### Patch Changes

- 22b3e47: Invoices & Receipts adds the shape `invoices/invoice@2` beside `@1`, for invoices paid online: its payments carry a unique payment reference, the service the payment came through, what was refunded of it (paid counts each payment less its refunds, so a refund reopens the balance), and a card's approval code and last four digits; `online` is a way to pay. The invoice email and its reminders carry a pay button, and a printed invoice its pay link and a code to scan while something is owed. `@1` is unchanged, so no app moves until its own update. The host's document contract learns the `qr` slot type Adminium already sends.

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

## 1.0.2

## 1.0.1
