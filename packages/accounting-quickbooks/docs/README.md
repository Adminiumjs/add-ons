# Your sales in QuickBooks Online

You keep your books in QuickBooks Online. This sends what your apps sold there, by
itself, each document once. You find it in the menu under
**QuickBooks Online**.

Your books stay yours: it only adds. It never changes, voids or deletes anything in
QuickBooks.

## Two settings first

In QuickBooks, open **Account and settings**:

- **Sales**, *Custom transaction numbers*: on. Your documents keep the numbers from
  your apps. Without it nothing can be sent.
- **Advanced**, *Other preferences*: the warning when a number is used twice, on. It
  keeps a number you type by hand from being used again.

## Connect

Take about an hour. Intuit looks at your answers before you get the real keys, so you
may finish on another day.

1. Open **Accounting**, choose QuickBooks Online, and open Intuit's pages for
   developers from there. Under **App dashboard** make an app of your own. Paste the
   name shown here. It may do accounting and nothing else.
2. Under **Keys and credentials**, **Production**, fill in the **App details**. Intuit
   wants two pages of your own website: your terms and your privacy notice. Then answer
   the questions under **Compliance**, as they are true for you. The app is private,
   only for your own company, and writes your sales into QuickBooks.
3. Under **Settings**, **Redirect URIs**, **Production**, add the address shown here,
   letter by letter.
4. When Intuit has agreed, **Show credentials** appears under **Production**. Paste the
   **Client ID** and the **Client secret** here. The ones under **Development** open only
   Intuit's practice companies.
5. Press **Sign in to QuickBooks Online**, choose your company there and agree. You must
   be an administrator of that company.
6. Back here, type the company's name and choose the day to begin with. Nothing before
   that day is ever sent.

Your address must begin with `https` and have a name. Intuit takes no address made of
numbers.

## The accounts

Make one account in QuickBooks for each place money lies in between: *Cash in the
till*, *Cards on their way*, and the like.

1. In QuickBooks, open the chart of accounts and add an account of the type **Other
   current assets**.
2. Here, under **Matching**, choose it for that way of paying.

Your bank account is not in the list. When the money reaches your bank, book that line
in QuickBooks as a transfer from the account in between. What is left on that account is
what is still on its way.

Each kind of sale also gets its tax code from your list in QuickBooks. For what you sell
without tax, choose:

- **No sales tax**, in the United States. Sales with and without tax may stand in one
  document: each line says which it is.
- **No tax**, for a company without tax in QuickBooks, such as a business in the United
  Kingdom that is not registered for VAT. If you switch tax on there later, choose again
  here: until then the documents wait.
- In any other company, the code from your own list that fits: zero-rated and exempt are not
  the same for a tax return.

A tax with a rate finer than a hundredth of a percent, such as New York City's 8.875 %, is
in the list without a check of its rate. Look twice that it is the right one.

Ask your accountant to look at the matching once.

## What you see in QuickBooks

- **A day's takings** are one sales receipt to the customer *Daily sales*. It comes to
  **zero**: what you sold stands on top, and below it, with a minus, where the money
  went.
- **Invoices, payments and credit memos** have the numbers from your app. A customer who
  is there under the same name is used as they are, unless another e-mail address stands
  beside them: then a second one is made, with the address behind the name. The same
  happens when a customer's e-mail address changes. You can merge the two in QuickBooks.
- **If you make a customer inactive or merge them there**, the next invoice still goes: a
  new customer is made, if need be with a word behind the name. A credit memo or a payment
  for an old invoice needs the customer of that invoice. If they are inactive, it waits
  here until you make them active again.
- **Money given back** is an invoice *Money back*: the customer owes that money again. A
  credit memo for the same invoice settles it. As an invoice it also counts towards a limit
  of your subscription.
- **A credit memo** is set against its invoice as far as that is unpaid. If QuickBooks does
  not take that, the credit memo is there and the entry here says that nobody knows yet. Set
  the two off in QuickBooks yourself (*Receive payment*): the entry then goes on by itself.
- **Products and services** get one entry for each account you matched, such as *Sales
  (Adminium 79)*. QuickBooks wants one on each line. You may rename it. Please don't give
  it another account or make it inactive.
- The **memo** of each document is a word of ours. Please don't change it or add to it: we
  find each document again by it. Customers don't see it.

## Good to know

- **Gift cards sold on the page of Offers itself** have a switch of their own. It needs
  Adminium 0.4.23 and a version of Offers that knows it. If you don't see the switch,
  enter them by hand. Cards sold in an app go with that app.
- **A closed month** stays closed. With a closing date set in QuickBooks, what belongs
  before it waits here and asks you which day it should have.
- **If you remove a customer in Adminium**, their name, e-mail address, address and tax
  number stay in QuickBooks. There you can open the customer, take out what you need not
  keep, and make them inactive. QuickBooks does not delete a customer. If you change the
  name there, their invoices show the new one, but keep the address they were made with.
  The law may want you to keep invoices as they were: ask before you change a name.
- **Sales tax that QuickBooks works out by itself**, in the United States, was not tried with
  this yet. Companies made there after November 2017 have it. If QuickBooks comes to another
  tax than the one on your document, sending stops after that document and you are told.
- **In the United States** one document can have one sales tax only; lines without tax may
  stand beside it. An invoice with two different ones stays here and says so.
- **Tax on gift cards when they are sold** needs a rate in whole hundredths of a percent. With
  one like 8.875 % the tax cannot be taken out of the price here.
- **Your subscription can have limits.** The one that costs nothing takes
  two invoices a month unless you use Intuit's own payments. What is over a limit stays
  here and says so. Take a larger subscription, or wait for the next month, and send it
  again.
- **Another currency** needs *Multicurrency* in QuickBooks. The document keeps its
  currency and goes with the rate QuickBooks has for its day; your totals there are in
  your own currency. A customer who is there with another currency gets a second entry,
  with the currency behind the name: QuickBooks allows one for each. Without a rate the document
  waits here: we don't guess one.
- **Numbers** may have 21 characters: plain letters, digits and signs. An invoice whose
  number is longer or holds an `Ä` stays here and says so.
- **To end it**, disconnect it here. That ends the access at Intuit too. If Intuit does not
  confirm it, you get a notice: in QuickBooks open *Integrations*, *Manage integrations*,
  and choose *Disconnect* beside the app.
- **Every 100 days at least** it has to talk to QuickBooks, or you sign in again. With the
  switches on it does so by itself. After five years Intuit asks for a new sign-in in any
  case.

## If something goes wrong

- *QuickBooks Online does not know this pair*: copy the client ID and the secret once
  more, from **Production**.
- *Intuit says the redirect_uri is not valid*: the address there is not letter by letter
  the one shown here, or it stands under **Development**.
- *Your company is not in the list*: sign in there as an administrator of that company.
- *You chose the wrong one*: sign in again and choose the right one. Nothing is sent
  before you confirm the name here.
- *Nothing goes and a setting is named*: look whether *Custom transaction numbers* is still
  on.
- *A document has sales without tax, and they were given a tax*: under **Matching**, choose
  another tax code for them. Then it goes.
