# Trademarks

This repository holds every Adminium add-on. Some of them connect to a
third-party service and have to name it; some connect to nothing at all. This
file is the whole list, in one place, so that a reader does not have to open
every package to find out which marks are involved.

Each add-on's own section below carries its detail. Nothing has been dropped in
the move from separate repositories to one: what used to be a `TRADEMARKS.md`
per add-on is now a section of this one, and each package keeps a short pointer
back here.

**Every add-on in this repository has a section here, including the ones that
name no company.** An add-on that references no mark says so in as many words
rather than being absent from the list: an absent line is indistinguishable from
a forgotten one, and so is an absent section. If you add a package, add its row
to the table and its section below in the same commit.

---

## The affiliation disclaimer, once, for everything in this repository

**Adminium is an independent project. It is not affiliated with, sponsored by,
endorsed by, certified by, or in any partnership with any company named in this
repository.** No approval of any kind has been sought or given by any of them.
Nothing in this repository, in any add-on's user interface, in any manifest, in
any README or on the Adminium website states or implies otherwise, and no
wording that could be read as implying it may be added.

Where a company **is** named, it is named **nominatively only** — solely to say
which service is being connected to, which is the one thing that cannot be said
without naming it. That, and the disclaimer above, is what makes the naming
permissible at all.

## No logo, no brand colour, anywhere

**No real company logo is drawn, redrawn, traced, approximated or embedded**
anywhere in this repository — not in code, not in a stylesheet, not in a
generated document, not in a screenshot, not in a README, not in a design comp,
and not in this file. Neither is any brand colour, typeface, icon or other
creative asset belonging to a company named here.

Every add-on is represented by a **monogram tile**: a `--surface-3` rounded
square with a 1px border and two or three letters in `--fg-muted`, drawn from
the host application's own design tokens and from nothing else.

That is a deliberate design constraint rather than a shortcut. A shelf of twenty
add-ons has to read as one system rather than as twenty logos — and beyond
taste, reproducing someone else's mark would be a legal problem rather than an
aesthetic one. The rule (as amended 2026-08-09) binds every add-on in here,
including the ones that name no company.

## Every mark any package in this repository references

| Add-on | Package | Monogram | Mark referenced | Owner |
|---|---|---|---|---|
| Design Studio | `packages/design-studio` | `DS` | *(none)* | — |
| DHL Shipping | `packages/shipping-dhl` | `DHL` | **DHL** | Deutsche Post AG |
| Shipping labels | `packages/shipping-shippo` | `SL` | **Shippo**; carriers it names as Shippo reports them | Popout, Inc. (d/b/a Shippo) |
| Google reviews | `packages/google-reviews` | `GR` | **Google**, **Google Maps** | Google LLC |
| Google Calendar | `packages/calendar-google` | `GC` | **Google**, **Google Calendar**, **Google Workspace**, **Gmail**, **Google Cloud** | Google LLC |
| Outlook Calendar | `packages/calendar-microsoft` | `OC` | **Microsoft**, **Outlook**, **Outlook.com**, **Hotmail**, **Microsoft 365**, **Microsoft Entra**, **Microsoft Graph** | Microsoft Corporation |
| Canva Import | `packages/import-canva` | `CNV` | **Canva** | its owner |
| Live Personalizer | `packages/personalizer` | `LP` | *(none)* | — |
| Holiday Calendars | `packages/holiday-calendars` | `CAL` | *(none)* | — |
| Barcode Labels | `packages/barcode-labels` | `LBL` | *(none)* | — |
| Invoices & Receipts | `packages/invoices` | `INV` | *(none)* | — |
| Inventory | `packages/inventory` | `STK` | *(none)* | — |
| Offers & gift cards | `packages/offers` | `OFF` | *(none)* | — |
| Forms & surveys | `packages/forms` | `FRM` | *(none)* | — |
| Live chat | `packages/live-chat` | `LC` | *(none)* | — |
| Landing pages | `packages/pages` | `LPG` | *(none)* | — |
| Customiser | `packages/customiser` | `CZ` | *(none)* | — |
| Earnings | `packages/earnings` | `ERN` | *(none)* | — |
| Media | `packages/media` | `MED` | *(none)* | — |
| Deliveries | `packages/deliveries` | `DLV` | *(none)* | — |
| Staff rota and time clock | `packages/staff-rota` | `ROT` | *(none)* | — |
| Card payments | `packages/payments-stripe` | `CP` | **Stripe**, **Link**; ways to pay it names: **PayPal**, **Apple Pay**, **Google Pay**, **Klarna**; card schemes: **Visa**, **Mastercard**, **American Express**, **Interac** | Stripe, Inc.; PayPal, Inc.; Apple Inc.; Google LLC; Klarna Bank AB; Visa Inc.; Mastercard International Incorporated; American Express Company; Interac Corp. |
| Wallet payments | `packages/payments-paypal` | `WP` | **PayPal** | PayPal, Inc. |
| Bank debit payments | `packages/payments-gocardless` | `BD` | **GoCardless** | GoCardless Ltd |
| Card readers | `packages/payments-square` | `CR` | **Square**, **Square Terminal**; a card scheme it names: **Interac** | Block, Inc.; Interac Corp. |
| Files for DATEV | `packages/accounting-datev` | `DTV` | **DATEV** | DATEV eG |
| QuickBooks Online | `packages/accounting-quickbooks` | `QBO` | **QuickBooks**, **Intuit** | Intuit Inc. |
| Xero | `packages/accounting-xero` | `XRO` | **Xero** | Xero Limited |
| Lead finder | `packages/lead-finder` | `LF` | **Hunter**, **OpenCorporates**; public registers it names: Companies House, the Register of France (Recherche d’entreprises), the Register of Norway (Brønnøysundregistrene) | Hunter Web Services, Inc.; OpenCorporates Ltd |

Adminium and the Adminium name are marks of the Adminium project. Every add-on
here is published by the project itself (`publisher.id: adminium`), which in v1
is the only publisher an add-on may have.

---

# Design Studio — references no third-party trademarks

**This add-on connects to no outside company.** It calls no third-party API,
requires no account, and declares no network egress. There is therefore no
company to name, and none is named — in the code, in the interface, in the
manifest or on the website.

## Why it still has a section here

The brand rule above is binding on every add-on, not only on the ones that name
a company. Design Studio's monogram is `DS` — `Monogram.tsx`, under
`packages/design-studio/src/ui` — with no brand colours and no brand tints, for
exactly the same reason the other two have theirs.

(The path is written that way round on purpose. The release sweep bans one
two-letter run preceded by a slash, because that is what a subscription URL
looks like, and a directory separator immediately before a capitalised
component name produces the same three characters. It is the one trap in this
repo's prose that no amount of careful wording avoids by accident — see
`packages/host/src/docs-lexicon.test.ts`, which is what found it.)

## The affiliation line, and what stands in its place

The two add-ons that name a company (DHL Shipping and Canva Import, below) carry
the line *"Adminium is not affiliated with this company"* on their detail
surfaces. Design Studio reports
`namesCompany: false` from `register()`, so the host does not render it here:
there is no company to disclaim a relationship with, and a disclaimer about a
company that does not exist is noise rather than care.

**An absent line is indistinguishable from a forgotten one**, so this add-on
states the positive fact in its own words, in all eight locales: *"Design Studio
connects to no outside company. It needs no outside account at all."*

It says it **in the disclaimer's own place**, not merely somewhere nearby. The
two keys travel on the registration object as `noCompanyKeys`
(`packages/design-studio/src/index.ts`), and the host's `Affiliation` component
renders the not-affiliated line for an add-on that names a company and this
sentence for one that does not — so all three detail surfaces end on a statement
about who else is involved: the connect dialog, the consent panel and the manage
drawer. The settings panel repeats it at the foot of its own form
(`packages/design-studio/src/ui/SettingsPanel.tsx`), where a shop owner changing
a setting is looking.

The sentence lives in the add-on rather than in the host because the host names
no add-on and holds no add-on's copy — a host-side version of it would be the
host asserting a fact about an add-on it is not supposed to know.

The not-affiliated rule was first worded as though every add-on carries the
line; taken literally that asks this add-on to disclaim a relationship it could
not have. The criterion should read *"every add-on that names a company"*, with
the rule above covering the ones that name none. **That amendment has been
accepted**, and the `namesCompany: false` flag stays as it is; what changed is
that the surface now says something true where it used to say nothing.

If a future version ever names a company — an image library, a font foundry, a
stock provider — that flag flips to `true`, the table above gains the mark and
the vendor's terms link, and the line appears with it.

## Fonts and icons in its interface

The font list the editor offers is `Manrope`, `JetBrains Mono`, `Georgia` and
`Helvetica`. The first two are open-licensed faces the host app already loads
(Manrope: SIL Open Font Licence 1.1; JetBrains Mono: SIL Open Font Licence 1.1).
The last two are named as generic system families and are not bundled,
redistributed or embedded by this repository. Custom font upload is out of scope
by design (cut from Design Studio's first release, along with every other
feature that would turn a small editor into a design suite), which also keeps
this list closed.

Icons throughout this repository are [Lucide](https://lucide.dev) (ISC Licence),
used unmodified.

---

# DHL Shipping — DHL

**DHL** is a trademark of Deutsche Post AG. It is referenced **nominatively
only** — to say which delivery company this add-on connects to. That is the
whole of the use.

## Not affiliated

Adminium is not affiliated with, endorsed by, sponsored by, certified by or in
partnership with Deutsche Post AG or any DHL entity. Nothing in this repository,
in the add-on's screens, or in the marketplace listing states or implies
otherwise, and no wording that could be read as implying it may be added.

That line — *"Adminium is not affiliated with this company."* — appears on every
one of the add-on's surfaces that names the company, in all eight locales, and
it is not decoration: it is the reason the naming is permissible at all.

## No logo, and a label that cannot be mistaken for one

The add-on is represented by the monogram tile `DHL`, in `--fg-muted` on
`--surface-3`, using no brand colour of any kind.

The generated demo label carries the line *"DEMO LABEL - NOT VALID FOR
CARRIAGE"* as its first row of text, has no barcode, and states that the carrier
is simulated. It cannot be mistaken for a real shipping document, which is the
other half of the same rule.

## The vendor's own terms

Anyone connecting a real account is bound by the vendor's API terms, not by
Adminium's:

- API catalogue — <https://developer.dhl.com/api-catalog>
- API terms and conditions — <https://developer.dhl.com/terms-conditions>

This repository ships no credentials, makes no call to any third-party service
in its demo, and does not grant anyone the right to use the mark above.

## If you are writing the next carrier add-on

Copy this section, change the mark and the links, and keep every other line. The
rule is the same for every carrier: name the company only to say what is being
connected to, never draw the mark, always carry the disclaimer, and link the
vendor's own terms.

---

# Shipping labels — Shippo

**Shippo** is a trademark of Popout, Inc. (d/b/a Shippo). It is referenced
**nominatively only**: to say which shipping service this add-on connects to.
That is the whole of the use. The add-on is named for what it does, "Shipping
labels", and says "Connects to Shippo" in plain text.

## Not affiliated

Adminium is not affiliated with, endorsed by, sponsored by, certified by or in
partnership with Popout, Inc. or Shippo. Nothing in this repository, in the
add-on's screens, or in the marketplace listing states or implies otherwise, and
no wording that could be read as implying it may be added.

That line, *"Adminium is not affiliated with this company."*, is carried in all
eight locales for every surface of the add-on that names the company.

Adminium takes no part in a purchase. Each shop connects its own Shippo account
with its own key and pays Shippo itself. This repository holds no account, no
key and no money of anyone's.

## No logo

The add-on is represented by the monogram tile `SL`, the first letters of its
own name, in `--fg-muted` on `--surface-3`, using no brand colour of any kind.

## The carriers it names

A rate names the company that moves the parcel, as Shippo reports it, in plain
text with no logo. Those names are the marks of their owners, and none of them
has a relationship with Adminium. Shippo reports Evri under its former name
"Hermes UK", and the add-on shows "Evri", the name the company trades under.

## The vendor's own terms

Anyone connecting an account is bound by the vendor's terms, not by Adminium's:

- Terms of use: <https://goshippo.com/terms>

This repository ships no credentials and does not grant anyone the right to use
the mark above.

---

# Google reviews — Google, Google Maps

**Google** and **Google Maps** are trademarks of Google LLC. They are referenced
**nominatively only**: to say whose reviews the box shows, and to give the credit
Google requires beside them. That is the whole of the use.

## Not affiliated

Adminium is not affiliated with, endorsed by, sponsored by, certified by or in
partnership with Google LLC. The add-on's settings screen says so in all eight
locales. The box a visitor sees carries Google's own credit, "Google Maps", which
is never translated.

## No logo, no brand colour

The add-on ships no Google logo and draws in no Google colour. The credit is
plain text. The business brings its own key, under Google's own terms.

# Google Calendar — Google, Google Calendar, Google Workspace, Gmail, Google Cloud

**Google**, **Google Calendar**, **Google Workspace**, **Gmail** and **Google
Cloud** are trademarks of Google LLC. They are referenced **nominatively only**:
to say which calendar service the add-on connects to, which kind of account a
team uses, and where in Google's own console a setting is found. That is the
whole of the use.

## Not affiliated

Adminium is not affiliated with, endorsed by, sponsored by, certified by or in
partnership with Google LLC. The add-on's page says so in all eight locales. Each
business registers its own app with Google, in its own account, and connects to
Google under Google's own terms.

## No logo, no brand colour

The add-on ships no Google logo and draws in no Google colour. Its icon is a
plain calendar glyph, and the labels of Google's console are quoted as plain text
so a person can find them.

# Outlook Calendar — Microsoft, Outlook, Outlook.com, Hotmail, Microsoft 365, Microsoft Entra, Microsoft Graph

**Microsoft**, **Outlook**, **Outlook.com**, **Hotmail**, **Microsoft 365**,
**Microsoft Entra** and **Microsoft Graph** are trademarks of Microsoft
Corporation. They are referenced **nominatively only**: to say which calendar
service the add-on connects to, which kind of account a team uses, and where in
Microsoft's own admin center a setting is found. That is the whole of the use.

## Not affiliated

Adminium is not affiliated with, endorsed by, sponsored by, certified by or in
partnership with Microsoft Corporation. The add-on's page says so in all eight
locales. Each business registers its own app in Microsoft Entra, in its own
directory, and connects to Microsoft under Microsoft's own terms.

## No logo, no brand colour

The add-on ships no Microsoft logo and draws in no Microsoft colour. Its icon is
a plain calendar glyph, and the labels of Microsoft's admin center are quoted as
plain text so a person can find them.

# Canva Import — Canva

**Canva** is a trademark of its owner. It is used **nominatively only** — that
is, solely to identify the third-party service this add-on connects to, which is
the one thing that cannot be said without naming it.

## Not affiliated

Adminium, the Adminium marketplace, this add-on and the Print Shop example app
are **not affiliated with, sponsored by, endorsed by, or in any partnership
with** the owner of the mark above, and nothing in this repository, its user
interface or its documentation may be written so as to state or imply otherwise.
No approval of any kind has been sought or given. The line *"Adminium is not
affiliated with this company."* appears on this add-on's own surfaces — the
consent panel, the connect step and the import step — in all eight locales, not
only in this file.

## No logo, no brand colour

This add-on is represented by the monogram tile `CNV`: those three letters in a
neutral `--surface-3` tile with a 1px border, in `--fg-muted`.

That is not a stand-in for artwork that could not be obtained. There is no
vendor imagery in the bundle, in the stylesheet, in the README or in the design
comp this add-on was built from. Every colour it renders comes from the host
application's own design tokens.

## The vendor's own terms

Anyone who enables a real connection — rather than the demo transport this
repository ships with — is responsible for reading and accepting the vendor's
own developer and API terms, published at <https://www.canva.com/policies/>.
Nothing here grants any right in the vendor's API, brand, content or services,
and nothing here is a substitute for their terms.

Note that this repository as published **makes no call to that API at all**: it
answers from fixed demo data, and the endpoints named in
`packages/import-canva/src/oauth.ts` are marked unverified and are never
requested. See that package's README.

---

# Live Personalizer — references no third-party trademarks

**This add-on connects to no outside company.** It calls no third-party API,
requires no account anywhere, declares `connect: { kind: "none" }` in its
manifest and no network egress at all. There is therefore no company to name,
and none is named — in the code, in the interface, in the manifest, in the
production file it writes or on the website.

## Why it still has a section here

Because the listing rule (as amended 2026-08-09) is unconditional: every add-on
in this repository is listed, and one that references no mark says so rather
than being missing. This section was missing for the whole of wave 4b, which is
exactly the failure the amendment is worded to prevent — a reader cannot tell an
add-on that names nothing from an add-on nobody checked.

The no-logo rule binds it like every other: the Live Personalizer is represented
by the monogram tile `LP` (`packages/personalizer/src/index.ts`) — two letters in
`--fg-muted` on `--surface-3`, no brand colour, no brand tint, no vendor
imagery anywhere in the bundle, the stylesheet, the README or the design comp it
was built from.

## The affiliation line, and what stands in its place

The add-on reports `namesCompany: false` from `register()`, so the host does not
render the not-affiliated line for it — a disclaimer about a company that does
not exist is noise rather than care. **An absent line is indistinguishable from a
forgotten one**, so it states the positive fact in its own words, in all eight
locales, in the disclaimer's own place: *"The Live Personalizer connects to no
outside company. It needs no account anywhere, and it calls nothing."*

Those two keys travel on the registration object as `noCompanyKeys`
(`packages/personalizer/src/index.ts`), which is how the host's `Affiliation`
component knows to render them where the not-affiliated line would otherwise go —
so the shelf card, the manage drawer and every surface the add-on fills end on a
statement about who else is involved. The settings panel repeats it at the foot
of its own form (`packages/personalizer/src/ui/fills.tsx`), where a shop owner
changing a setting is looking.

If a future version ever names a company — a font foundry, a stock library, a
laser bureau — that flag flips to `true`, the table above gains the mark and the
vendor's terms link, and the line appears with it.

## The five alphabets are this repository's own

Fenwick, Bramley, Row, Alder and Quarry are **names given here to five cutting
styles**, not the names of anybody's typeface, and no font file is bundled,
redistributed, embedded or downloaded. Each one renders through a CSS stack of
families a browser already has, ending in a generic (`Georgia`, `"Times New
Roman"`, `serif`, and so on) — named as generic system families, exactly as
Design Studio's font list is, and for the same two reasons: nothing is
redistributed, and a demo that fetched a font file would be a real third-party
call in an add-on whose whole claim is that it calls nothing.

The letter outlines the production file carries are **drawn in this repository**
(`packages/personalizer/src/glyphs.ts`) — a hand-built cut alphabet, not an
extraction, a trace or a conversion of anybody's font. The width table beside it
(`faces.ts`) is a set of measurements taken once from a browser's own text
metrics; measurements of what a machine draws are facts, and the tool that took
them ships alongside so the numbers can be reproduced.

Icons here, as everywhere in this repository, are
[Lucide](https://lucide.dev) (ISC Licence), used unmodified.

---

# Holiday Calendars — references no third-party trademarks

**This add-on connects to no outside company.** It calls no third-party API,
requires no account anywhere, declares `connect: { kind: "none" }` in its
manifest, asks for no capability at all and has no `network` block for an
egress allow-list to go in. There is therefore no company to name, and none is
named — in the code, in the interface, in the manifest, in the data it carries
or on the website.

## Why it still has a section here

Because the listing rule (as amended 2026-08-09) is unconditional: every add-on
in this repository is listed, and one that references no mark says so rather
than being missing. A reader cannot tell an add-on that names nothing from an
add-on nobody checked.

There is a sharper version of that argument in this add-on's own code, and it
is worth repeating here because it is the reason its checks are shaped the way
they are. `COMPANY_MARKS` in `packages/holiday-calendars/src/add-on-facts.ts` is
the list a HOST greps its own screens against, and this add-on's is empty — but
**an empty list is exactly the shape a broken one takes.** A glob that stopped
matching, a file nobody filled in, and a correct declaration all export `[]`.
So the emptiness is not asserted on its own: `sources.test.ts` there sweeps
every shipped source and all eight locale bundles for the marks the *sibling*
add-ons declare, which is a real needle list rather than an empty one, and
proves the sweep is not vacuous by running the same predicate over text that
does name a company. The row above and that export are held together by
`packages/host/src/trademarks.test.ts`, which requires a package declaring no
mark to say `*(none)*` in the table.

The no-logo rule binds it like every other: Holiday Calendars is represented by
the monogram tile `CAL` (`packages/holiday-calendars/src/index.ts`) — three
letters in `--fg-muted` on `--surface-3`, no brand colour, no brand tint, no
vendor imagery anywhere in the bundle or the README.

## The affiliation line, and what stands in its place

The add-on reports `namesCompany: false` from `register()`, so the host does not
render the not-affiliated line for it — a disclaimer about a company that does
not exist is noise rather than care. **An absent line is indistinguishable from a
forgotten one**, so it states the positive fact in its own words, in all eight
locales, in the disclaimer's own place: *"Holiday Calendars connects to no
outside company. It needs no account anywhere, it calls nothing, and every day
it knows about is already in the add-on."*

That key travels on the registration object as `noCompanyKeys`, which is how the
host's affiliation component knows to render it where the not-affiliated line
would otherwise go, and the settings panel repeats it at the foot of its own
form, where an operator changing a setting is looking.

## The day-set data names states, not companies

The sixty-odd holiday names this add-on carries — `Thanksgiving Day`, `Tag der
Deutschen Einheit`, `Velký pátek`, `Nytårsdag` — are the names of **public
holidays**, in the language of the country whose holidays they are. A public
holiday is a fact about a statute; none of these is anybody's trademark, none is
a brand, and none is used to suggest a relationship with anybody.

The same is true of the three countries the picker names as having **no** set
here: China, Taiwan and Egypt are named because their public-holiday calendars
are announced annually by their governments and cannot be computed in advance,
which is a statement about a legislative practice and about the limits of this
data pack.

If a future version ever names a company — a calendar service, a payroll
provider — that flag flips to `true`, the table above gains the mark and the
vendor's terms link, and the affiliation line appears with it.


---

# Barcode Labels — references no third-party trademarks

**This add-on connects to no outside company.** It calls no third-party API,
requires no account anywhere, declares `connect: { kind: "none" }` in its
manifest, asks for no capability at all and has no `network` block for an egress
allow-list to go in. There is therefore no company to name, and none is named —
in the code, in the interface, in the manifest, in the symbol tables it carries
or on the website.

## Why this one has three ways to get it wrong, not one

Every other section here answers a single question: does this add-on name the
company it talks to. A barcode add-on has **three** separate directions a
supplier could arrive from, and a reader auditing this file should want each of
them answered rather than a single "no".

**The symbologies are published standards.** `EAN-13` and `Code 128` are the
designations of symbologies, in the same way `PDF` and `ISO 3166` are the
designations of published things. They belong to standards bodies rather than to
a vendor, and this add-on uses them for exactly what they are: the name of the
kind of bars it is drawing. They are also the only two strings in the message
bundle that are identical in all eight languages, which
`packages/barcode-labels/src/i18n/strings.test.ts` records as a deliberate
exemption with the reason attached.

**The numbers are the shop's.** Nothing here allocates a number, registers one,
or looks one up anywhere. The shop types a number it already owns and the only
opinion this package has about it is arithmetic — a check digit worked out from
the twelve digits before it. A number that has to be unique beyond one shop is
issued by a **numbering authority** the shop deals with directly, and the copy
says so in every language rather than implying otherwise.
`sources.test.ts` greps every shipped source and all eight bundles for the names
of such bodies and finds none, which is the check that keeps a future "look my
number up" feature from arriving quietly.

**The label sheet is described, not named.** There is a very common stationery
sheet with the measurements in `packages/barcode-labels/src/geometry.ts` — A4,
twenty-four labels, 63.5 mm by 33.9 mm — and that file gives the measurements
instead of the catalogue number, for exactly this reason. A stationery reference
is a company's product code. The measurements are also more use to a shop: a
name only helps somebody who buys that name. There is a case in
`sources.test.ts` for that too, and another for scanner, till and printer makes,
because "works with X" is both a mark and a claim about equipment no add-on can
know a shop owns.

## The empty declaration, and why it is a claim rather than a default

`COMPANY_MARKS` in `packages/barcode-labels/src/add-on-facts.ts` is the list a
HOST greps its own screens against, and this add-on's is empty — but **an empty
list is exactly the shape a broken one takes.** A glob that stopped matching, a
file nobody filled in, and a correct declaration all export `[]`.

So the emptiness is not asserted on its own. `sources.test.ts` sweeps every
shipped source and all eight locale bundles for the marks the *sibling* add-ons
declare, which is a real needle list rather than an empty one, and shows the
sweep is not vacuous by running the same predicate over text that does name a
company. The row above and that export are held together by
`packages/host/src/trademarks.test.ts`, which requires a package declaring no
mark to say `*(none)*` in the table.

The no-logo rule binds it like every other: Barcode Labels is represented by the
monogram tile `LBL` (`packages/barcode-labels/src/index.ts`) — three letters in
`--fg-muted` on `--surface-3`, no brand colour, no brand tint, no vendor imagery
anywhere in the bundle or the README.

## The affiliation line, and what stands in its place

The add-on reports `namesCompany: false` from `register()`, so the host does not
render the not-affiliated line for it — a disclaimer about a company that does
not exist is noise rather than care. **An absent line is indistinguishable from a
forgotten one**, so it states the positive fact in its own words, in all eight
locales, in the disclaimer's own place: *"Barcode Labels connects to no outside
company. It needs no account anywhere, it calls nothing, and every symbol it
draws comes from a published standard rather than from a supplier."*

That key travels on the registration object as `noCompanyKeys`, which is how the
host's affiliation component knows to render it where the not-affiliated line
would otherwise go, and the settings panel repeats it at the foot of its own
form, where an operator changing a setting is looking.

If a future version ever names a company — a numbering service, a label
supplier, a printer make — that flag flips to `true`, the table above gains the
mark and the vendor's terms link, and the affiliation line appears with it.


---

## Corrections

If you own a mark referenced here and believe any use is incorrect or
overstepping, open an issue on this repository and it will be corrected.

---

# Invoices & Receipts — references no third-party trademarks

## Why an add-on that prints company names references no mark

This is the package where the distinction matters most, so it is worth drawing
carefully. An invoice exists to name a company: the seller at the top, the
customer below it, and often a payment service at the foot. **Every one of those
names belongs to the operator and arrives at render time**, in the subject the
engine hands over. None of them is in this repository, none is compiled into the
bundle, and none can be — the renderer has no network and no store, so a name it
was not given is a name it cannot print.

What this section is about is the marks the PACKAGE ITSELF could have named, in
its own code and its own eight locale bundles, and did not.

## Three places a supplier could have got in

**The paper sizes are standards.** `A4` is ISO 216 and `Letter` is ANSI. The
80 mm receipt roll is given as a MEASUREMENT, in millimetres, in the renderer's
own paper table — not by any stationery manufacturer's catalogue number. That is
the same choice `Barcode Labels` makes about its label sheet, for the same
reason, and it is checked the same way.

**The font is a standard too, and is the one place a supplier could have
appeared.** `Helvetica` is one of the fourteen base fonts named in the PDF
specification itself — which is precisely why an ordinary PDF needs no font file and why
the metrics table can be a table of numbers rather than a licence. The name is
used to say which metrics those numbers are, in the way one names a standard.

**No payment service is named.** The redesigned invoice comp has a QR slot; it
holds an image the operator supplies, and nothing in this package knows or asks
what is in it. No processor, no card scheme and no bank appears in any of the
eight locale bundles, in the outline labels Studio renders, or in the document
chrome that is printed on the page.

**An e-invoice names two formats and no maker.** `ZUGFeRD` and `Factur-X` are
the names of one published way to put an invoice's data inside its PDF, written
here for exactly that: which format the file follows. The add-on claims no
certificate and no endorsement by the bodies that publish it. The letters in
such a file are a cut version of a font under the SIL Open Font License, renamed
as that licence asks; its text travels with the package
(`packages/invoices/LICENSE-FONTS.txt`).

## Not affiliated, and there is nobody to be unaffiliated with

The repository-wide disclaimer at the top of this file applies here as it does
everywhere else. This add-on is unusual in that it has no counterparty at all:
it connects to nothing, holds no credential, names no service, and reaches no
address. The affiliation line therefore has nothing to attach itself to, which
is exactly why the fact is stated here rather than left as an absence.

## How the claim is kept true

`COMPANY_MARKS` in `packages/invoices/src/add-on-facts.ts` is the executable
half of this section, and it is empty. An empty list is the same shape a BROKEN
one takes, so the emptiness is not asserted on its own: the package's
`sources.test.ts` also checks that `register()` reports `namesCompany: false`
and supplies the positive statement a host renders in place of a disclaimer,
and that none of the marks any SIBLING add-on in this repository declares
appears anywhere in its sources or its locale bundles — a real needle list
rather than an empty one.

The day any of the three paragraphs above stops being true, that suite turns red
and this section has to grow an entry.

---

# Inventory — references no third-party trademarks

## Why an add-on full of suppliers and products references no mark

A stock list is made of other people's names: the supplier a crate came from,
the brand on a bottle, the carrier that brought it. **Every one of those names
belongs to the operator and is typed by them**, into rows of their own database.
None of them is in this repository and none is compiled into the package. The
sample rows the add-on ships are invented for it: a shop, a clinic and a linen
room that belong to nobody, with suppliers at reserved example addresses.

What this section is about is the marks the PACKAGE ITSELF could have named, in
its own code, its manifest and its eight locale bundles, and did not:

- **No scanner, label or barcode scheme by name.** A code is typed or scanned as
  text; which device read it, and under whose numbering scheme it was issued, is
  not something the add-on knows or says.
- **No carrier and no marketplace.** A receipt records what arrived, not who
  drove it. Nothing is ordered through, or synchronised with, anybody's service.
- **No accounting or point-of-sale product.** The rows of an operator's own
  tables post into the stock ledger through Adminium; no other product is named
  as a source or a destination.

## Affiliation

The add-on is not affiliated with, endorsed by or sponsored by any company,
because it deals with none: it connects to nothing, holds no credential, names
no service and reaches no address. The affiliation line therefore has nothing
to attach itself to, which is exactly why the fact is stated here rather than
left as an absence.

## How the claim is kept true

`COMPANY_MARKS` in `packages/inventory/src/add-on-facts.ts` is the executable
half of this section, and it is empty. The package's `sources.test.ts` checks
that list, that the manifest declares no connection, and that no source file
names an address; the release sweep reads every built byte for the words that
may not ship. The day a paragraph above stops being true, one of those turns
red.

---

# Offers & gift cards — references no third-party trademarks

## Why an add-on about cards and codes references no mark

"Gift card" and "voucher" are ordinary words for a thing a shop issues itself.
**Every card, voucher, code and offer here is the operator's own row**, issued
by them, named by them and kept in their own database. Nothing is issued
through, or redeemed with, anybody's card scheme, and no code is checked
against anybody's service.

What this section is about is the marks the PACKAGE ITSELF could have named, in
its code and its manifest, and did not:

- **No card scheme and no payment service.** A gift card is a balance in the
  operator's database; paying with one moves no money anywhere. How a card was
  paid for is recorded as cash, card or other, in those words.
- **No voucher or loyalty network.** A code is made by Adminium or typed by the
  operator; none is bought from, listed on or settled with a third party.
- **No point-of-sale or shop product.** The rows of an operator's own tables —
  an order, a payment, a sale line — post into the add-on's ledger through
  Adminium; no other product is named as a source or a destination.

## Affiliation

The add-on is not affiliated with, endorsed by or sponsored by any company,
because it deals with none: it connects to nothing, holds no credential, names
no service and reaches no address. The affiliation line therefore has nothing
to attach itself to, which is exactly why the fact is stated here rather than
left as an absence.

## How the claim is kept true

`COMPANY_MARKS` in `packages/offers/src/add-on-facts.ts` is the executable half
of this section, and it is empty. The package's `sources.test.ts` checks that
list, that the manifest declares no connection, and that no source file names
an address; the release sweep reads every built byte for the words that may
not ship. The day a paragraph above stops being true, one of those turns red.

---

# Forms & surveys — references no third-party trademarks

## Why an add-on of web forms and mailed surveys references no mark

"Form", "survey" and "recommend score" are ordinary words for things a business
asks its own visitors and customers. **Every form, survey, answer and
invitation here is the operator's own row**, written by them or by Adminium for
them and kept in their own database. Nothing is collected through, hosted on or
sent with anybody's form service, survey service or mail service.

What this section is about is the marks the PACKAGE ITSELF could have named, in
its code, its manifest, its template and its sample, and did not:

- **No form or survey service.** A form is drawn and checked by the operator's
  own Adminium; its link is the operator's own server's address. No answer is
  copied to, or read from, a third party.
- **No mail service.** An invitation is mailed by the operator's Adminium,
  through whatever mail the operator set up there; the add-on names none.
- **No website builder or app.** A form sits on the operator's website through
  two lines Adminium gives them; no product is named as the place it goes.

## Affiliation

The add-on is not affiliated with, endorsed by or sponsored by any company,
because it deals with none: it connects to nothing, holds no credential, names
no service and reaches no address. The affiliation line therefore has nothing
to attach itself to, which is exactly why the fact is stated here rather than
left as an absence.

## How the claim is kept true

`COMPANY_MARKS` in `packages/forms/src/add-on-facts.ts` is the executable half
of this section, and it is empty. The package's `sources.test.ts` checks that
list, that the manifest declares no connection, and that no source file names
an address; `dist.test.ts` reads every built byte for the words that may not
ship. The day a paragraph above stops being true, one of those turns red.

---

# Live chat — references no third-party trademarks

## Why an add-on of website chats references no mark

"Chat", "automatic answer" and "enquiry" are ordinary words for a business
talking with the visitors of its own website. **Every conversation, message,
answer and choice here is the operator's own row**, kept in their own
database and written by their own Adminium. Nothing is sent through, hosted on
or stored with anybody's chat service.

What this section is about is the marks the PACKAGE ITSELF could have named, in
its code, its manifest and its sample, and did not:

- **No chat service.** The visitor's window is drawn by the operator's own
  Adminium on the operator's own address; the add-on names no chat product.
- **No AI service.** Automatic answers and Milo's drafts use whatever AI
  service the operator set up in their own Adminium. A page shows that
  service's name as Adminium gives it; the package never writes one.
- **No mail service.** A reply mailed to a visitor who left goes through the
  operator's own mail setup; the add-on names none.

## Affiliation

The add-on is not affiliated with, endorsed by or sponsored by any company,
because it deals with none: it connects to nothing, holds no credential, names
no service and reaches no address.

## How the claim is kept true

`COMPANY_MARKS` in `packages/live-chat/src/add-on-facts.ts` is the executable
half of this section, and it is empty. The package's `sources.test.ts` checks
that list, that the manifest declares no connection, and that no source file
names an address; `dist.test.ts` reads every built byte for the words that may
not ship.

---

# Landing pages — references no third-party trademarks

## Why an add-on of landing pages references no mark

"Landing page", "funnel" and "view" are ordinary words for a business putting
an offer or an event on a page of its own and seeing how many people looked at
it. **Every page, funnel and count here is the operator's own**, kept in their
own database and drawn for visitors by their own Adminium. Nothing is hosted
on, sent through or measured by anybody's page or analytics service.

What this section is about is the marks the PACKAGE ITSELF could have named, in
its code, its manifest and its sample, and did not:

- **No page or site builder.** A page is drawn by the operator's own Adminium
  on the operator's own address or a host they map to it; the add-on names no
  builder product and imports no one's page.
- **No analytics service.** Views are counted by Adminium itself, as numbers of
  views, never people; the add-on names no analytics product and loads no
  tracking code.
- **No AI service.** Milo's drafts use whatever AI service the operator set up
  in their own Adminium. A screen shows that service's name as Adminium gives
  it; the package never writes one.
- **No company in the sample.** The sample pages describe a showroom open day
  and a spring offer of a business that is not named.

## Affiliation

The add-on is not affiliated with, endorsed by or sponsored by any company,
because it deals with none: it connects to nothing, holds no credential, names
no service and reaches no address.

## How the claim is kept true

`COMPANY_MARKS` in `packages/pages/src/add-on-facts.ts` is the executable half
of this section, and it is empty. The package's `sources.test.ts` checks that
list, that the manifest declares no connection, and that no source file names
an address; `dist.test.ts` reads every built byte for the words that may not
ship.

---

# Customiser — references no third-party trademarks

## Why an add-on of designs, fonts and logos references no mark

"Base", "ready-made design", "proof" and "palette" are ordinary words for what
a shop sets up and a customer makes. **Every base, design, palette, feature
and customer's design here is the shop's own row**, kept in the shop's own
database. Nothing is designed in, stored with or sent to anybody's design
service, and the add-on connects to nothing.

What this section is about is the marks the PACKAGE ITSELF could have named,
in its code, its manifest and its samples, and did not:

- **No design tool or design service.** A customer's design is made in the
  shop app's own pages and kept as data in the shop's Adminium. A customer
  who made their artwork elsewhere sends it as a file; the add-on names no
  tool it came from.
- **No print or machine maker.** A base says what it is (a flat page, a flat
  piece, a kit, a 3D-printed item) and its sizes and material, never whose
  machine cuts or prints it.
- **No customer's logo.** The samples hold no real company's logo: the files a
  customer sends are their own, and the samples carry none.

## Fonts, by their family names

The starter fonts are named by their family names, as typefaces: Cormorant
Garamond, Manrope, Caveat, Zilla Slab, Oswald, Archivo, Libre Baskerville,
DM Serif Display and JetBrains Mono. Each is published under the SIL Open Font
License 1.1, which lets a shop use it on what it makes and sells; their files
and licence texts ship with them, unmodified. A family name is used here only
to say which typeface a design offers. Where a family's name contains the
name of the people who made it, it is that typeface's own name, not a claim
about them, and no mark, logo or colour of theirs is drawn. A shop may upload
its own fonts; the screens say it must hold a licence that lets it use them
on products it sells.

## Affiliation

The add-on is not affiliated with, endorsed by or sponsored by any company,
foundry or font's authors: it connects to nothing, holds no credential, names
no service and reaches no address. The affiliation line therefore has nothing
to attach itself to, which is exactly why the fact is stated here rather than
left as an absence.

## How the claim is kept true

`COMPANY_MARKS` in `packages/customiser/src/add-on-facts.ts` is the executable
half of this section, and it is empty. The package's `sources.test.ts` checks
that list, that the manifest declares no connection, and that no source file
names an address; `dist.test.ts` reads every built byte for the words that may
not ship. The day a paragraph above stops being true, one of those turns red.

---

# Card payments — Stripe, Link, and the ways to pay Stripe offers

**Stripe** and **Link** are trademarks of Stripe, Inc. They are referenced
**nominatively only**: to say which payment service this add-on connects to, and
to name the Stripe wallet a shop may have switched on. Link is always written
"Link (Stripe)" where staff see it, so that it is never read as the pay link
Adminium makes, and it is not named on the pay page at all.

## Not affiliated

Adminium, this add-on and every app that uses it are not affiliated with,
sponsored by, endorsed by, certified by or in partnership with Stripe, Inc. No
approval of any kind has been sought or given. The line *"Adminium is not
affiliated with this company."* appears on every one of the add-on's own
surfaces that names the company, in all eight locales.

Adminium takes no part in a payment. Each shop connects its own Stripe account
with its own key; the money goes from the customer to that account, and this
repository holds no account, no key and no money of anyone's.

## How the name is written

The Stripe marks usage terms ask that the word mark be used unaltered: never
abbreviated, never in the plural or the possessive, never translated, never
inside another name, and never more prominent than the name of the thing it is
used with. The add-on is therefore named for what it does, "Card payments",
and its card and listing say "Connects to Stripe" in plain text, never larger
than the name. Its screens say "the Stripe page" and "the Stripe dashboard",
never a possessive, and no locale bundle inflects or translates the word.

## The ways to pay it names, and whose they are

The shop chooses its ways to pay in the Stripe dashboard. The add-on reads that
choice back and shows each way by name, so a shop can see what its customers
will be offered:

- **Apple Pay** is a trademark of Apple Inc.
- **Google Pay** is a trademark of Google LLC.
- **Klarna** is a trademark of Klarna Bank AB.
- **SEPA Direct Debit** is named after the Single Euro Payments Area scheme,
  which the European Payments Council manages; the name is used as the name of
  the scheme.
- Local ways to pay (for example iDEAL, Bancontact and Multibanco), other
  wallets (for example Amazon Pay, Cash App Pay, Revolut Pay, Alipay and WeChat
  Pay) and pay-later services (for example Affirm and Afterpay / Clearpay) are
  the marks of their owners and are named the way Stripe reports them, as a
  plain word on a list of what the shop has switched on.
- A card is described by its scheme as Stripe reports it on the charge (for
  example "Visa ••4242"), so staff can tell which card paid. Visa is a
  trademark of Visa Inc., Mastercard of Mastercard International Incorporated,
  and American Express of American Express Company. Other schemes Stripe
  reports (Discover, Diners Club, JCB, UnionPay, Cartes Bancaires, eftpos and
  Interac) are the marks of their owners and are named the same way.
- **PayPal** (a trademark of PayPal, Inc.) is named as one of the ways Stripe
  offers, where the shop has switched it on, and is left off the Stripe page
  while the Wallet payments add-on is connected, so a customer sees one PayPal
  button, not two.

Each of these is a word on a plain button with a generic icon. None is
endorsed, and none of their owners has a relationship with Adminium.

## No logo, no brand colour

The add-on is represented by a monogram tile in `--fg-muted` on `--surface-3`.
No Stripe logo, no wallet or card logo, no brand colour and no brand typeface
appears in its code, its stylesheet, its README, its documentation or the design
comps it was built from. The Stripe page the customer is sent to carries the
branding the shop set in its own Stripe dashboard; this add-on draws none of it.

The app template the shop uploads to its own Stripe account is named after the
shop ("Payments for" and the shop's name). Stripe refuses app names that use its
own marks, and the template keeps to that.

## The vendor's own terms

A shop that connects a real account is bound by the Stripe terms, not by
Adminium's:

- Stripe legal hub and services agreement: <https://stripe.com/legal>
- Marks usage terms: <https://stripe.com/legal/marks>
- API reference: <https://docs.stripe.com/api>

This repository ships no credentials, and its tests run against the official
Stripe mock server, never against a live account.

---

# Bank debit payments — GoCardless

**GoCardless** is a trademark of GoCardless Ltd. It is referenced **nominatively
only**: to say which payment service this add-on connects to.

## Not affiliated

Adminium, this add-on and every app that uses it are not affiliated with,
sponsored by, endorsed by, certified by or in partnership with GoCardless Ltd.
No approval of any kind has been sought or given.

Adminium takes no part in a payment. Each business connects its own GoCardless
account with its own access token; the money goes from the payer to that
account, no fee is added to a payment, and this repository holds no account, no
token and no money of anyone's.

## How the name is written

The add-on is named for what it does, "Bank debit payments", and its card and
listing say "Connects to GoCardless". It says "the GoCardless page" and never a
possessive form, the same rule as the Card payments add-on. SEPA Direct Debit
and Bacs Direct Debit are named as the schemes a debit is taken under, in plain
text.

## No logo, no brand colour

The add-on is represented by a monogram tile in `--fg-muted` on `--surface-3`.
No GoCardless logo, no scheme logo, no brand colour and no brand typeface
appears in its code, its README or its documentation.

## The vendor's own terms

A business that connects a real account is bound by the GoCardless terms, not by
Adminium's:

- GoCardless legal terms: <https://gocardless.com/legal/>
- API reference: <https://docs.gocardless.com/docs/api-reference/>

---

# Wallet payments — PayPal and Venmo

**PayPal** is a trademark of PayPal, Inc. It is referenced **nominatively
only**: to say which payment service this add-on connects to.

**Venmo**, also a mark of PayPal, Inc., is named here only to say that this
add-on does **not** offer it. Venmo works only inside the PayPal script on a
merchant's page and has no return address, so it cannot appear on the redirect
page this add-on uses. It is not named in the add-on's screens, its listing or
its locale bundles. If a later version offers it, it joins the table above with
its own line. PayPal Pay Later is treated the same way: it is not named until it
is checked to appear on the redirect page.

## Not affiliated

Adminium, this add-on and every app that uses it are not affiliated with,
sponsored by, endorsed by, certified by or in partnership with PayPal, Inc. No
approval of any kind has been sought or given. The line *"Adminium is not
affiliated with this company."* appears on every one of the add-on's own
surfaces that names the company, in all eight locales.

Adminium takes no part in a payment. Each shop connects its own PayPal Business
account with its own credentials; the money goes from the customer to that
account, and this repository holds no account, no credential and no money of
anyone's.

## How the name is written

The PayPal user agreement reserves the PayPal marks and their logos. The
add-on therefore uses the word only to name the service, unaltered and in
text. The add-on is named for what it does, "Wallet payments", and its card and
listing say "Connects to PayPal". It says "the PayPal page" and "the PayPal
dashboard" rather than a possessive form, the same rule as the Card payments
add-on.

The add-on names no card scheme and no other way to pay. However the customer
funds the payment on the PayPal page, staff see it as "PayPal". A held or
declined payment is explained in Adminium's own sentence, chosen from the
reason code PayPal sends, so no other company's name reaches a screen.

## No logo, no brand colour

The add-on is represented by a monogram tile in `--fg-muted` on `--surface-3`.
The pay page shows a plain button with a generic wallet icon and the words "Pay
with PayPal". No PayPal logo, no PayPal button artwork, no brand colour and no
brand typeface appears in its code, its stylesheet, its README, its
documentation or the design comps it was built from.

## The vendor's own terms

A shop that connects a real account is bound by the PayPal terms, not by
Adminium's:

- PayPal legal agreements: <https://www.paypal.com/us/legalhub/home>
- PayPal user agreement: <https://www.paypal.com/us/legalhub/paypal/useragreement-full>
- REST API reference: <https://developer.paypal.com/api/rest/>

This repository ships no credentials, and no test calls a live PayPal account.

---

# Card readers — Square, Square Terminal and Interac

**Square** and **Square Terminal** are trademarks of Block, Inc. They are
referenced **nominatively only**: to say which service this add-on connects to
and which reader it puts the amount on.

**Interac** is a trademark of Interac Corp. It is named only to say that an
Interac payment (Canada) is refunded on the Terminal with the card and cannot
be refunded online, which a member of staff needs to know before promising a
refund.

## Not affiliated

Adminium, this add-on and every app that uses it are not affiliated with,
sponsored by, endorsed by, certified by or in partnership with Block, Inc. or
Interac Corp. No approval of any kind has been sought or given. The add-on has
no screens of its own: it is set up on Adminium's Studio → Payments screens,
which name the company only to say what the add-on connects to.

Adminium takes no part in a payment. Each shop connects its own Square account
with its own access token; the card is read by the shop's own Square Terminal
and the money goes from the customer to that account, under the Square terms.

## How the words are used

The add-on is named for what it does, "Card readers", and its card and listing
say "Connects to Square". It says "the Square Terminal" and "the Square
Dashboard" rather than a possessive form, the same rule as the Card payments
add-on. A card's brand is shown as Square reports it, in plain text, so a
member of staff can match a receipt.

## No logo, no brand colour

The add-on is represented by a monogram tile in `--fg-muted` on `--surface-3`.
No Square logo, no Square Terminal artwork, no brand colour and no brand
typeface appears in its code, its README, its documentation or its listing.

## The vendor's own terms

A shop that connects a real account is bound by the Square terms, not by
Adminium's:

- Square legal: <https://squareup.com/legal>
- Terminal API reference: <https://developer.squareup.com/reference/square/terminal-api>

This repository ships no credentials. The add-on's sandbox tests run against
Square's sandbox and its documented test devices, never against a live account.

---

# Lead finder — Hunter and OpenCorporates, and three public registers

## What it names, and why

Lead finder finds companies and the people who work at them through sources
the owner chooses. It has to say which source a key, a look-up or a found
detail belongs to, and that cannot be said without the source's name:

- **Hunter** (hunter.io), a service of Hunter Web Services, Inc.: the owner's
  own Hunter key finds the people at a company's domain. The add-on says
  "Hunter" and "your Hunter account", never a possessive form.
- **OpenCorporates**, of OpenCorporates Ltd: the owner's own paid key fills in a
  company's registered details. Its card shows "Powered by OpenCorporates", as
  OpenCorporates asks of those who show its data.
- **Companies House**, the UK's register of companies, the French state's open
  company search (Recherche d’entreprises, with its town service), and
  Brønnøysundregistrene, Norway's register. These are public bodies named as the
  places the details came from; each source card carries the licence its data
  is published under (Open Government Licence, Licence Ouverte (Etalab), NLOD).

Nothing is sent through, hosted on or stored with any of them on Adminium's
behalf: each call is made by the owner's own Adminium, with the owner's own key
where one is needed, and what it finds is kept in the owner's own database.

## Affiliation

Lead finder is not affiliated with, sponsored by or endorsed by Hunter Web
Services, Inc., OpenCorporates Ltd, Companies House, the French state's
services or Brønnøysundregistrene. They are named nominatively only, to say
which source the owner connected.

## No logo, no brand colour

The add-on is represented by a monogram tile, `LF`, in `--fg-muted` on
`--surface-3`. No Hunter or OpenCorporates logo, no register's crest, no brand
colour and no brand typeface appears in its code, its README, its manifest or
its listing.

## The sources' own terms

An owner who saves a key is bound by that service's terms, not by Adminium's:

- Hunter terms of service: <https://hunter.io/terms-of-service>
- OpenCorporates API terms: <https://opencorporates.com/legal-information/self-service-api-terms-of-service/>
- Companies House API: <https://developer-specs.company-information.service.gov.uk/>
- Recherche d’entreprises: <https://recherche-entreprises.api.gouv.fr/docs/>
- Enhetsregisteret: <https://data.brreg.no/enhetsregisteret/api/dokumentasjon/no/index.html>

This repository ships no keys. The add-on's tests answer from handwritten
replies about made-up companies; none calls a real service.

---

# Files for DATEV — DATEV

**DATEV** is a trademark of DATEV eG. It is referenced **nominatively only**: to
say which program these files are for, and which numbers a tax adviser reads out
of it.

## Not affiliated

Adminium and this add-on are not affiliated with, sponsored by, endorsed by,
certified by or in partnership with DATEV eG. The files are written from the
format DATEV publishes for everybody, and were put through the checking program
DATEV gives out. DATEV itself has not tested or approved them, and the add-on's
guide says that no tax adviser has read one in yet.

## How the name is written

The add-on is "Files for DATEV", never "DATEV" alone and never a possessive form
of the mark. "DATEV-Format" and the names of its columns are quoted as that
format's own words.

## No logo, no brand colour

The add-on is represented by a monogram tile in `--fg-muted` on `--surface-3`. No
DATEV logo, colour or typeface appears in its code, its README or its guide.

## Charts of accounts

SKR03 and SKR04 are charts of accounts DATEV publishes. The add-on holds the
numbers of the accounts it offers or refuses, and words of its own for them. It
does not carry a copy of a chart.

---

# QuickBooks Online — QuickBooks, Intuit

**QuickBooks** and **Intuit** are trademarks of Intuit Inc. They are referenced
**nominatively only**: to say which service this add-on sends to, and which words a
person finds on that service's own pages.

## Not affiliated
This is an independent add-on. It is not made by, endorsed by, sponsored by,
certified by or in partnership with Intuit Inc., and it is not listed in the
QuickBooks App Store. Each business signs in with an app it makes at Intuit itself.

## How the names are written
"QuickBooks Online" is used to name the service, never as part of a name of ours
beyond the add-on's own title in the list, and never in a possessive form of the mark
as a title. The words of its forms ("Keys and credentials", "Custom transaction
numbers") are quoted so that a person finds them there.

## No logo, no brand colour
No QuickBooks or Intuit logo, colour or typeface appears in its code, its README or
its guide.

## Their interface
Written from the pages Intuit publishes for developers:
<https://developer.intuit.com/app/developer/qbo/docs/get-started>. The stand-in the
tests use is our own, about made-up companies; it calls no real service and holds no
key.

---

# Xero — Xero

**Xero** is a trademark of Xero Limited. It is referenced **nominatively only**: to
say which service this add-on sends to, and which words a person finds on that
service's own pages.

## Not affiliated
This is an independent add-on. It is not made by, endorsed by, sponsored by,
certified by or in partnership with Xero Limited, and it is not listed in Xero's own
App Store. Each business signs in with an app it makes at Xero itself.

## How the name is written
"Xero" is used to name the service, never as part of a name of ours beyond the
add-on's own title in the list, and never in a possessive form of the mark as a
title. The words of its forms ("Just my organisation", "Enable payments to this
account") are quoted so that a person finds them there.

## No logo, no brand colour
No Xero logo, colour or typeface appears in its code, its README or its guide.

## Their interface
Written from the pages Xero publishes for developers:
<https://developer.xero.com/documentation/api/accounting/overview>. The stand-in the
tests use is our own, about made-up companies; it calls no real service and holds no
key.

---

# Earnings — references no third-party trademarks

## Why an add-on of payees, lines and payouts references no mark

"Payee", "share", "statement" and "payout" are ordinary words for money a
business owes people who are not the business. **Every line here is written by
Adminium from the operator's own payments**, kept in their own database, and a
payout is only a record of money the operator sent another way. The package
names no payment service, no bank and no tax authority, and calls none.

A statement is printed by the Invoices add-on as a self-billed credit note,
whose words are that add-on's own. The tax details a payee gives (a country, a
tax number, an account number) are their own data, kept in the operator's
database and shown only to the roles the operator gives them.

It claims no affiliation with, and no endorsement by, any company, and none is
implied by the words a payee or an operator types into it.

---

# Media — references no third-party trademarks

## Why an add-on of pictures, videos and PDFs references no mark

"Picture", "video", "caption" and "tag" are ordinary words for the files a
business keeps for its posts, banners and brochures. **Every item here is the
operator's own row, and every file the operator's own upload**, kept in their
own database and their own file storage by their own Adminium. Nothing is
uploaded to, hosted on or fetched from anybody's media or image service.

What this section is about is the marks the PACKAGE ITSELF could have named, in
its code, its manifest and its words, and did not:

- **No image, video or storage service.** A file goes through the dashboard's
  own files route into whatever storage the operator set up in Adminium; the
  add-on names none and reaches no address.
- **No social network.** A caption is "a post's text"; the add-on names no
  network it could be posted to, and posts nothing.
- **No AI service.** "Made with AI" is a mark on a row, set by whatever made
  the file; the add-on names no AI product and calls none.
- **File formats by their short names only.** PNG, JPEG, WebP, GIF, MP4, WebM
  and PDF are named to say which files the column takes, as the engine's own
  file rule names them, and for nothing else.

## Affiliation

The add-on is not affiliated with, endorsed by or sponsored by any company,
because it deals with none: it connects to nothing, holds no credential, names
no service and reaches no address.

## How the claim is kept true

`COMPANY_MARKS` in `packages/media/src/add-on-facts.ts` is the executable half
of this section, and it is empty. The package's `sources.test.ts` checks that
list, that the manifest declares no connection, and that no source file names
an address; `dist.test.ts` reads every built byte for the words that may not
ship.

---

# Deliveries — references no third-party trademarks

## Why an add-on of vans and rounds references no mark

"Round", "stop", "van" and "depot" are ordinary words for bringing something to
a door. **Every stop, round and handover here is the operator's own row**,
written by them, by their drivers or by Adminium for them, and kept in their
own database.

- **No carrier.** The vans are the operator's own. A parcel handed to another
  company belongs to the carrier add-ons, which name theirs.
- **No map company.** *Drive there* opens whatever map app the phone uses; the
  page asks no map service and names none. Map pictures, where the owner of an
  Adminium switched them on, are Adminium's own feature with its own notice.
- **No maker of vans or phones.** A van has the name its owner gives it.

## Affiliation

The add-on is not affiliated with, endorsed by or sponsored by any company,
because it deals with none: it connects to nothing, holds no credential, names
no service and reaches no address.

## How the claim is kept true

`COMPANY_MARKS` in `packages/deliveries/src/add-on-facts.ts` is empty, and the
package's `sources.test.ts` holds its files to that. Naming a map service on a
button, or a carrier in a list, is a reason to come back to this section first.

---

# Staff rota and time clock — references no third-party trademarks

## Why an add-on of shifts and hours references no mark

"Rota", "shift" and "time clock" are ordinary words for when people work.
**Every shift, tap and hour here is the operator's own row**, written by them,
by their staff or by Adminium for them, and kept in their own database.

- **No payroll product.** The file for payroll is a file of rows the operator
  downloads; it is sent to nobody.
- **No clock maker.** The shared tablet is a page of Adminium on any tablet.

## Affiliation

The add-on is not affiliated with, endorsed by or sponsored by any company,
because it deals with none: it connects to nothing, holds no credential, names
no service and reaches no address.

## How the claim is kept true

`COMPANY_MARKS` in `packages/staff-rota/src/add-on-facts.ts` is empty, and the
package's `sources.test.ts` holds its files to that. A file format that carries
a company's name is a reason to come back to this section first.
