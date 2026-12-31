# Files for DATEV

Writes what belongs in your books into files for a tax adviser's DATEV, once a month: daily
takings, invoices and payments, each in a file of its own. You download them and pass them on. Nothing leaves your server by itself.

> **What can go depends on the app.** Point of Sale (0.3.12 or newer) and Online Ordering
> (0.3.15 or newer) give their daily takings; the other apps follow with their updates.
> Invoices come from an app that keeps them with the add-on Invoices & Receipts. Not every
> app that uses this add-on does so yet.

> **Not yet read in by a tax adviser.** The files follow the format DATEV
> publishes, and DATEV's own checking program found nothing wrong with them. No
> tax adviser has read one into their own DATEV yet. Give yours
> **one month first**, and ask them to look at it before you go on.

The guide: [English](docs/README.md) · [Deutsch](docs/de-DE/README.md) · [Français](docs/fr-FR/README.md) · [Čeština](docs/cs-CZ/README.md) · [Dansk](docs/da-DK/README.md) · [العربية](docs/ar-EG/README.md) · [简体中文](docs/zh-CN/README.md) · [繁體中文](docs/zh-TW/README.md)

## What it needs

- What your tax adviser tells you: their adviser number and your client number,
  the digits of an account, the chart of accounts (SKR03 or SKR04) and the month
  your business year begins. The page has the questions ready to copy, in German.
- Their yes to the accounts. DATEV cannot show its list of accounts to anybody
  else, so a wrong one would not be noticed here. No file is made before it.

No sign-in, no key and no address on the internet.

## What is in a file

- A name that begins with `EXTF_`, two head lines, then one line for each
  booking. Windows characters (code page 1252), semicolons, decimal commas.
- One month a file, one kind a file. Never across a business year.
- **Takings**: for each day, what was sold by tax rate and how it was paid, over
  one account that is empty again after the day.
- **Invoices** and credit notes, one line for each tax rate, with the number.
- **Payments** and refunds of those invoices.
- **No customer.** All invoices go over one shared account. No name, address, mail
  or tax number is written.
- Everything somebody typed is reduced to letters, digits and a few signs before
  it is written, so no formula and no line break gets in.
- The batch is never locked. Your adviser decides that.

## What it leaves to you

- The **daily takings of an app that keeps one tax sum for each order**, if you sell at
  more than one tax rate: nobody could tell the rates apart. The page asks first, and with
  several rates these days are not written. Point of Sale (0.3.12 or newer) gives each rate
  on its own, so its days are written. So are invoices: each of their lines has its rate.
- An invoice where the **customer pays the tax** (reverse charge). DATEV needs the
  customer's tax number for it, and this file carries none.
- Sales in **another currency** than the euro.
- An amount whose tax does not fit its account.

Each one is named on the page, with its number, so you can enter it by hand.

## The cents

Your apps add up the tax order by order. DATEV takes it out of the sum of each
day. That can differ by a few cents. What was paid is the same in both.

## For developers

The writer is a pure function behind `accounting-file@1`: it reads no clock, no
network and no file. `npm test` compares it with files written by hand from the
published format. `npm run contract` runs a month of two apps against a built
Adminium (`ADMINIUM_REPO`), on every database named in `CONTRACT_ENGINES`.

DATEV is a trademark of DATEV eG. Adminium is not affiliated with it. See
[TRADEMARKS.md](TRADEMARKS.md).
