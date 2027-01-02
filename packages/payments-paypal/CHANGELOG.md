# @adminium/add-on-payments-paypal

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

### Patch Changes

- 6db2033: The check for missed PayPal events no longer reads an event twice when many arrive in the same second.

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

### Patch Changes

- 3f8d0c9: Wallet payments says that PayPal changes what a member pays from the next period only, so Adminium 0.4.0-rc.14 never charges its members a new price before their next period.

## 1.0.46

### Patch Changes

- a1725d0: Wallet payments takes memberships: a member joins on the PayPal page and PayPal charges each period from their PayPal account. The same app, credentials and webhook serve both; the webhook needs the Subscriptions events and five sale events, listed in the guide. A member ends a membership at once, a pause can be taken back while the paid days last, and a change of what they pay waits for their approval on PayPal.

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

## 1.0.13

### Patch Changes

- 6435e26: Wallet payments is a new add-on that connects to PayPal. A shop's customers pay an invoice or a record with their PayPal account on the PayPal page, and Adminium takes the money once they approve it and records the payment. It checks every PayPal webhook's signature on the shop's own server, never takes money for a checkout it has ended or one more than six hours old, and takes the 24 currencies PayPal takes (HUF, JPY and TWD in whole units). Needs Adminium 0.3.33. Its README is the setup guide: the REST app, the webhook and its ID, a sandbox test payment and going live.
