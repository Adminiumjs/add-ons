# Your sales in Xero

> **Not released yet.** This guide is written ahead: you cannot install the add-on yet.

You keep your books in Xero. This sends what your apps sold there, by itself, each
document once. You find it in the menu under **Accounting**. This guide is also
there [in German](de-DE/README.md).

Your books stay yours: it only adds. It never changes, voids or deletes anything
in Xero.

## Connect

Only the owner of the organisation in Xero can do this.

1. Open **Accounting**, choose Xero, and follow the steps there. You make an app of
   your own at Xero and copy two addresses into it.
   - *Who will use the app?* **Just my organisation.** It costs nothing, and it
     stays tied to that one organisation.
   - *What are you building?* **Web apps, portals or online dashboards.**
2. Paste the app's **client ID** and **secret** here. Xero shows the secret once.
3. Press **Sign in to Xero**, choose your organisation there and allow access.
4. Back here, type the organisation's name and choose the day to begin with.
   Nothing before that day is ever sent.

Your address must begin with `https`.

## The accounts

Make one account in Xero for each place money lies in between: *Cash in the till*,
*Cards on their way*, and the like.

1. In Xero, under the chart of accounts, add an account of the type **Current
   Asset**.
2. Tick **Enable payments to this account**.
3. Here, under **Matching**, choose it for that way of paying.

A bank account is not in the list. Xero does not let a day's takings name one. When
the money reaches your bank, enter that line in Xero as a transfer from the account
in between. What is left on that account is what is still on its way.

Each kind of sale also gets its tax rate from your list in Xero. Ask your accountant
to look at the matching once.

## What you see in Xero

- **A day's takings** are one sales invoice to the customer *Daily sales*. It comes
  to **zero** and is marked as paid: what you sold stands on top, and below it, with
  a minus, where the money went.
- **Invoices, payments and credit notes** have the numbers from your app. A customer
  who is there under the same name is used as they are.
- **Money given back** is paid out of the credit note if there is one. Without a
  credit note, the customer owes that money again, and an invoice *Money back* says so.
- The field **Reference** holds a word of ours. Please leave it: we find each
  document again by it.

## Good to know

- **How many invoices you may approve.** The smallest subscription of Xero approves
  only **20 invoices a month**. Each day of an app counts as one, and so does an invoice
  *Money back*. Look at yours before you turn a switch on. What Xero does not take waits
  here for you.
- **Gift cards sold on the page of Offers itself** have a switch of their own. It needs
  Adminium 0.4.23 and a version of Offers that knows it. If you don't see the switch,
  enter them by hand. Cards sold in an app go with that app.
- **Customers.** One who is in Xero under the same name is used, unless another e-mail
  address stands there. So a customer whose address changes becomes a second contact with
  the new address behind the name. In Xero you can merge the two; new invoices then go to
  the one you kept.
- **If you remove a customer in Adminium**, their name, e-mail and address stay in Xero.
  Remove them there yourself, as far as the law lets you.
- **A credit note Xero does not want set against its invoice** stands there as the
  customer's credit. You can set it against the invoice yourself.
- **A closed month** stays closed. What belongs in one waits here and asks you which
  day it should have.
- **A day once sent** is never changed from here. If a sale of that day changes, the
  difference goes as a second entry. Please don't void a day in Xero: its number stays
  used there, so the day cannot be sent a second time.
- **Reminders.** If Xero reminds your customers by itself, it does so for invoices
  sent from here too. Look at *Invoice reminders* there.
- **Numbers.** Xero takes only plain letters, digits and signs. An invoice whose
  number holds an `Ä` or a quote mark stays here and says so.
- **Text that looks like computer code**, such as a customer called `<script>`, is stopped
  before it reaches Xero. That invoice stays here too.
- **Every 60 days at least** it has to talk to Xero, or you sign in again. With the
  switches on it does so by itself.
- **To end it**, disconnect it here. That ends the access at Xero too. If Xero does not
  confirm it, you get a notice: in Xero open *Settings*, *Connected apps*, and choose
  *Disconnect* beside the app.

## If something goes wrong

- *Xero does not know this pair*: copy the client ID and the secret once more. A new
  secret makes the old one useless.
- *Invalid redirect_uri* at Xero: the second address there is not letter by letter
  the one shown here.
- *Your organisation is not in the list*: your user there needs the role Standard,
  Adviser or Administrator, and the right to connect apps.
- *You chose the wrong one*: sign in again and choose the right one. Nothing is sent
  before you confirm the name here.
