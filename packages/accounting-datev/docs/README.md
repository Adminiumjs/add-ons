# Files for your adviser's DATEV

Your tax adviser keeps your books in DATEV. This writes what your apps sold into
files DATEV can read, once a month. You download them and pass them on.

**DATEV's own checking program found nothing wrong; no tax adviser has read one
in yet.** That program looks at the form of a file, not at whether your accounts
and tax are right. Give yours one month first, and ask them to look at
it before you go on.

**What can go depends on the app.** Point of Sale (0.3.12 or newer) and Online Ordering
(0.3.15 or newer) give their daily takings. The other apps follow with their updates; until
then, pass on their takings as you do now. The files also hold the invoices of an app that
keeps them with the add-on Invoices & Receipts, with their credit notes and payments. Not
every app that uses this add-on does so yet.

You find it in the menu under **DATEV**. This guide is also there
in [Deutsch](de-DE/README.md) · [Français](fr-FR/README.md) · [Čeština](cs-CZ/README.md) ·
[Dansk](da-DK/README.md) · [العربية](ar-EG/README.md) · [简体中文](zh-CN/README.md) ·
[繁體中文](zh-TW/README.md).

## Ask your adviser first

Press **Copy the questions**. They are one short mail, in German. You ask for:

- **Adviser number** and **Client number**.
- **Digits of an account**, mostly 4.
- The chart of accounts, SKR03 or SKR04.
- The month in which your business year begins.
- Whether the two accounts that everything goes over suit them. One is for the
  takings of a day, one for all customers together.

Type the answers in and press **Save**. Then type the two numbers once more, to
say these are the right books, and choose the start day.

## The accounts

Under **Matching** there is one line for each kind of sale, tax rate and way of
paying.

1. Press **Fill in the usual accounts**. That is only a start, taken from the
   chart you chose. Some lines have no usual account and stay open.
2. Copy the list there and send it to your adviser. Change what they tell you.
3. Tick **My adviser has looked at these accounts**. No file is made before that.
   If an account changes later, it has to be ticked again.

Many accounts work out the tax by themselves. Others need a tax key. The page says
which it is, and refuses an account that does not fit the line.

## One tax rate for everything

Some apps keep one tax sum for a whole order. Before the daily takings of such an app can
go, the page **Switches** asks: does everything you sell there have the same tax rate?
**If you sell at two rates, answer no.** Its days cannot go into the files then, because
the tax would be wrong and nobody would see it. Give your adviser the takings the way you
do now. Your invoices can still go: they know the rate of every line.

Point of Sale (0.3.12 or newer) and Online Ordering (0.3.15 or newer) are not asked.
Point of Sale gives each rate on its own: a café with 7% on food and 19% on drinks can
send its days. Online Ordering has one rate for a whole order and gives it along.

These files do not turn a till into a certified one. **Point of Sale has no technical
security device (TSE)**, which German law asks of electronic tills. Talk to your adviser
about it before you use it as your till in Germany.

## Each month

1. Under **Files**, open the month and press *Make the files*. There are up to
   three: takings, invoices, payments.
2. Download them and pass them on. Your adviser reads them in as a batch.
3. Once they have them, press *My adviser has them*. From then on the files stay
   as they are. What changes later goes into a new file.

**What is not in the files** is listed below them, with its number and the reason.
Enter it by hand or give it to your adviser:

- invoices where the customer pays the tax,
- anything that is not in euros,
- an amount whose tax does not fit its account.

## Deposits, gift cards, tips and refunds

- **Paid ahead**: goes to an account for deposits, and leaves it on the day of the
  sale. Under *Switches* you say whether the tax counts when the money arrives.
- **Gift cards**: a sold one is money you owe. It becomes a sale when it is used.
  Cards sold, topped up, corrected or ended on the page of Offers itself have a switch of
  their own. It needs Adminium 0.4.23 and a version of Offers that knows it. If you don't
  see the switch, they are **not in the files**: give them to your adviser by hand. Cards
  sold in an app come with the takings of that app.
- **Payments nobody entered**: some apps ask whether you enter every payment. If you say
  no, a sale is in the files only as far as its payments are. *Compare* lists the rest.
- **Tips**: have an account of their own, without tax. Ask which one: it depends on
  whether they are for you or for your staff.
- **Money given back**: goes the other way, on the day it was given back.
- **A sale taken back** after its day was sent: goes as a difference, on the day it
  is seen.

## A few cents of difference

**DATEV works out the tax again**, from the sum of each day. Your apps add it up
order by order. That can differ by a few cents, and it is rounding. What was paid
is the same in both.

## What the files say of your customers

Nothing. No name, address, mail or tax number is written. An invoice is there with
its number, its day, the day it is due and its amounts.

**The number goes in as it is.** If your invoice numbers hold a customer's name, such
as `RE-Miller-12`, that name is in the file too.

## Things to settle with your adviser

- May the takings come as one sum a day, and all invoices over one account?
- Which accounts for deposits, gift cards and tips? And for a gift card that ends or is
  corrected?
- These files are never locked. Your adviser does that after reading them in.
- How long to keep the files, and what else to keep beside them.
