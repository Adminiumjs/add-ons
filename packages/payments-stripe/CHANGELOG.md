# @adminium/add-on-payments-stripe

## 1.0.71

### Patch Changes

- 01014d9: **A charge taken back from the card reader is looked up once more when Stripe doesn't answer in time.** If the cancel had worked, or the card was quicker, the till now says so at once. Before, it showed an error and had to ask again.

## 1.0.70

## 1.0.69

## 1.0.68

## 1.0.67

## 1.0.66

### Patch Changes

- 7f304c6: **A card reader that answers too late.** When Stripe says that a reader did not answer, the add-on takes the amount back. If that does not work either, it now looks at the payment again before it says anything: a card that was charged meanwhile counts as paid, and an amount that is still on the reader is followed, not forgotten.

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

### Patch Changes

- 3916480: A membership can start on a later day, with an Adminium that offers it: nothing is charged at the sign-up, the page says the day it starts and what is taken then, and the joining fee goes with the first payment. Cancelled before its first day, it is charged nothing. Members may pause by themselves where you allow it. An older Adminium works as before.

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

### Patch Changes

- ff90a3f: Card payments takes memberships: a member joins on the Stripe page and Stripe charges each period on their card. The same key and webhook serve both; the key needs six more permissions, marked "memberships only" in the guide. A pause keeps the days the member paid for, and nothing is credited or charged until it ends.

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

## 1.0.34

## 1.0.33

## 1.0.32

## 1.0.31

## 1.0.30

## 1.0.29

## 1.0.28

### Patch Changes

- 0ed268d: Card payments runs Stripe smart readers at the counter with the same key (`card-terminal@1`): a reader is paired with the code it shows, at one of the account's Terminal locations, the till's amount is sent to it as a card-present payment, a tip may be asked on the reader, and a cancel takes it off unless the card was tapped first. Test mode pairs a simulated reader (`simulated-wpe`). The key template and the README list three permissions for readers alone (Payment Intents: write, Terminal Readers: write, Terminal Locations: read). An Interac payment is refunded on the reader only. Needs Adminium 0.3.60.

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

## 1.0.15

## 1.0.14

### Patch Changes

- f6950c0: Card payments: the key check now sees a key that may not give refunds. It asked Stripe for an empty refund, which Stripe refuses for the missing payment before it checks the key's access, so a key without "Charges and Refunds: write" passed the check and its first refund failed. The check now asks on the charges endpoint, where Stripe checks the access first.

## 1.0.13

### Patch Changes

- 15437e9: Card payments is a new add-on that connects to Stripe. A shop's customers pay an invoice or a record on the Stripe page, by card and the other ways the shop's Stripe account offers, and Adminium records the payment. It takes a restricted key only, never sends a customer anywhere but the Stripe page, and holds payments in BHD, JOD, KWD, OMR, TND and UGX until it is checked how Stripe takes them. Needs Adminium 0.3.33. It ships the template of a private Stripe App, stamped per shop, that makes the restricted key with exactly the access it needs, and its README is the setup guide for both ways to make the key.
