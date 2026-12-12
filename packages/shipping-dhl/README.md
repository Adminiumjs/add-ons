# DHL Shipping — an Adminium add-on

One delivery company, implemented so that the second one is a copy.

**This is a demo carrier. It books no real parcel.** The works fills a parcel from the job, fetches
sample rates, practises a collection, and gets back a sample tracking reference and label. Real DHL
stays locked off until it has been proved against the DHL test environment with real keys.

**Scope boundary, and it is a hard line.** This books parcel collections with a carrier. It is
**not** job dispatch, **not** field-service routing and **not** driver management, and it gains none
of those screens even as an empty state.

DHL is a trademark of Deutsche Post AG, used nominatively to say which delivery company this add-on
connects to. Adminium is not affiliated with, endorsed by or in partnership with the company named
here. See [TRADEMARKS.md](TRADEMARKS.md).

## What it attaches to

An add-on never stands alone. This one attaches to **four** apps — `printing`, `maker`, `factory`
and `ecommerce-shop`, each at `^0.1.0` (`printing`, `maker` and `ecommerce-shop` at
`^0.1.0 || ^0.2.0`, so those shops can update to their next line with it attached) — and fills five
slots. Each app mounts the ones its surfaces have; a fill with no mount simply never renders there:

| Slot | Surface | What appears | Mounted by |
|---|---|---|---|
| `order.dispatch.actions` | staff | "Book a collection" and the whole dispatch flow behind it | printing, maker, factory, ecommerce-shop 0.2 |
| `checkout.delivery.methods` | customer | selectable rate rows with prices and delivery dates | printing, maker, ecommerce-shop 0.1 |
| `order.dispatch.panel` | customer | a read-only tracking view | printing, maker, ecommerce-shop 0.1 |
| `settings.add-on.panel` | admin | the demo switch, the collection cut-off, and the default parcel weights | all four |
| `record.actions` | both | a prepaid return label, only on a record the host says is a `return` | maker, factory |

**It no longer attaches to Support Desk (`helpdesk`).** Support Desk's 0.2.0 line has no returns, so
it has nothing for a carrier to do. If you attached this add-on to Support Desk 0.1, detach it there
before you update it: Adminium does not update an add-on that would leave an app it is attached to.

**The service the shopper chose comes back at dispatch.** A shop keeps the delivery choice a shopper
made at checkout on its order, in a column of its own, and passes it to `order.dispatch.actions` as
`chosen` (`{ addOn, code }`, or the whole choice). The dispatch flow then opens with that service
picked instead of the first rate. A code another add-on made, or one this add-on no longer quotes,
leaves the usual first pick. The API key and the account number are never in a form of the app: they
are `secret` settings, given once when the add-on is connected and kept encrypted by Adminium, and
only the server half reads them.

**The booking comes back to the host.** A host that passes `onBooked` on `order.dispatch.actions`
hears of each booking: when the collection is booked, and again when the panel opens on an order
whose booking the demo carrier still holds (it holds them for the life of the page, so a host never
relies on that second call). It is told the tracking number, the service, and `demo`: whether the demo carrier
made it. A demo number belongs to no parcel, so a host never stores it as the order's tracking or
mails it to a customer: it shows it, marked as the demo, and its staff type the real one. A host keeps
a real number with the order's shipped move, in one write; a booking with no move leaves the order
where it was. **This round the add-on is the demo carrier only**: nothing connects a DHL account yet,
so every booking says `demo`.

An address may carry a `region` (a state, a province): it is printed after the city on the label and
never checked.

**The online shop changes sides on its 0.2 line.** Its 0.1 storefront drew the checkout's rate rows
and the tracking panel. From 0.2 it prices delivery itself at checkout, from its own shipping prices,
and mounts neither of those: its staff desk mounts `order.dispatch.actions`, and the shopper's
"Track it" opens the carrier's own page. The range takes both lines, so a shop with this add-on
attached can update.

The **default parcel weights belong here**, and that is not a detail. The host
knows its own catalogue and passes one representative job per product family; it
does not know what any of them weighs, because weight is a property of the
carrier's own arithmetic. The host used to compute that table by importing
`parcel.ts` from this repo — a print shop that imported one delivery company's
weight engine into its own chrome, which is exactly what the app claims not to
do. The settings form and every sentence in it are rendered here too.

It provides `shipping-carrier@1`. The contract is not print-specific, and the second host is now
real: Birch Row, the maker studio, mounts all four of those slots and runs this add-on with nothing
in this package changed. `attaches` names each app rather than `"*"` because `"*"` claims every app
that will ever exist, and a claim is only worth making where somebody has checked it — every app
named here is checked, on every run that has it checked out, by
`packages/host/src/manifest-schema.test.ts`, which puts this manifest through the product's own
validator against each host's declared schema.

**The scope list shrank when the second host arrived, and that is the interesting part.** It used to
open with `records:jobs:read` — a table only the print works has. The add-on never read it: a host
hands the parcel, both addresses and an `OrderRef` (the host's own reference string) across the
slot payload, and `shipping-carrier@1` has no operation that takes a record id at all. So the scope
was asking for a table this add-on cannot name in one of its two hosts and does not use in either,
and the installer refused the maker studio with `SCOPE_OUT_OF_RANGE` for a permission nothing wanted.
It asks for `records:shipments:write` and `files:write` now, and both are its own.

Switch the add-on off and every surface it fills disappears, leaving the app's own words behind —
"no delivery companies are connected" at checkout, "collection from the works" on the customer's
order.
The shipment history stays: disconnecting removes surfaces and credentials, never data.

## The two transports

Both satisfy the same contract, and both run the same conformance suite. That is the entire basis
for the claim at the top of this file.

### `src/demo-carrier.ts` — the default

Deterministic, seeded from a pinned clock of **Wednesday 5 August 2026, 10:20**. No network, no
`Date.now()`, no `Math.random()`. It prices three services from the parcel's chargeable weight and
the route's zone, delivers on the next and second working day, mints tracking references from a
seeded counter starting at `00 3400 1234 5678 9012`, generates a real one-page PDF label, and
returns three tracking events.

Wherever a real shipment would have been created the UI says one was not: *"Demo carrier — no real
shipment was booked."*

**One seeded destination is refused**, so the failure path is demonstrable rather than theoretical.
It is refused by a rule, not by a flag — the carrier checks a postcode against its destination
country, and one seeded address is an Irish address carrying a British postcode. It surfaces as a
typed `CarrierError` carrying the carrier's own words verbatim, *"Postcode not recognised for the
destination country"*, and fixing the postcode in the dispatch screen makes the retry genuinely
succeed.

A live demo that posted to a real carrier on every visitor click would be a defect, not a feature.

**It prices in the shop's currency.** The demo carrier quotes in the currency the host names: the
order's `value.currency` at dispatch, the basket's `total.currency` at checkout. A shop selling in
pounds is quoted in pounds; only a host that names no currency sees the sample's US dollars.

**With the demo switched off and no account connected, nothing answers, and the screens say so.**
The dispatch flow and the return label show "Your DHL account is not connected" in place of "Get
rates", and the checkout draws no rates at all, so the shop's own delivery stays. The demo carrier
is never used behind a switch that says it is off. While the demo is on, the dispatch flow says
before quoting that nothing reaches DHL until the account is connected.

**The parcel's weight is the shop's, where the shop keeps one.** A host that weighs its parcels
passes `OutboundOrder.parcelWeightGrams` (goods and packing); the flow starts from it as it is and
says it is the order's own weight, so the figure beside the order and the figure sent to the carrier
are one number. Without it the flow works the weight out from the lines as before. The contents line
names each line by its own quantity ("2 × Stoneware mug, 1 × Engraved walnut coasters"); past three
lines, the third says how many more follow.

### `src/carrier.ts` — the real one, for self-hosting

Targets DHL's published Express API through an HTTP client the host injects and binds to the single
hostname in the manifest's `addOn.network.allow`. Add-on code never receives raw `fetch`.

**This repo pins no live call, and the endpoint paths, authentication header and field names in it
are NOT verified.** They are gathered in one `WIRE` constant in `src/carrier.ts`, every one of them
marked `TODO(vendor-docs)`, and they must be read from the vendor's current documentation at
implementation time.

| | |
|---|---|
| Vendor API documentation | <https://developer.dhl.com/api-catalog> |
| API terms | <https://developer.dhl.com/terms-conditions> |
| Endpoints read on | **NOT YET READ — fill in this date in the same commit that pins `WIRE`** |

When you pin them: replace the placeholders in `WIRE`, put the date above, and flip the
`wireIsPinned()` assertion in `src/carrier.test.ts` from `false` to `true`. All three belong in one
commit, because a pinned endpoint with no recorded date is a guess with a timestamp missing.

What *is* finished in that module, and is tested: request construction, the auth header's shape,
response mapping into the contract's types, error mapping into `CarrierError` with the carrier's own
message verbatim and a retryability derived from the status, `book` idempotency, and `track`'s
"unknown reference is an empty list" rule. No wire object escapes the module.

Real credentials are a self-host path and are off by default. `api_key` and `account_number` are
manifest settings marked `secret: true`: encrypted at rest, redacted in every response, injected
only into the server context. Nothing under `src/ui/` may read them, and a test greps for it.

## Conformance

```
npm install
npx tsc -b
npx vitest run
```

`describeShippingCarrier` — copied verbatim from `@adminium/add-on-contracts/testing` — runs against
**both** transports. The real one is driven through an injected HTTP fake, offline, and the fake
builds its responses from the same `WIRE` constant the module reads them with, so the test cannot
drift from the module by keeping its own copy of a field name.

A `shipping-ups` or `shipping-royal-mail` repo is this repo with `carrier.ts` replaced and nothing
in `printing` touched. The suite passing on both transports is what makes that sentence true rather
than hopeful.

## What it brings

Two tables, kept when the add-on is disconnected:

- `shipments` — id, the host's own order reference, carrier, service, tracking, label file, amount,
  currency, collection window, status, created at. The order reference is TEXT and not a foreign
  key: the print works calls that record a `job` and the maker studio calls it an `order`, and a
  column declaring `references: "jobs"` is a column that cannot be installed in half the apps this
  add-on attaches to. What crosses the seam is the reference string, so that is what is kept.
- `shipment_events` — id, shipment, at, place, status, description

## Package notes

The contract types and the host's `AddOn` interface are **imported** from
`@adminium/add-on-host` — `packages/host`, one directory over. That package is
itself a *mirror* of `@adminium/add-on-contracts` and of the print shop's own
`src/add-ons/`, copied rather than imported for the same reason `tokens.css` and
`locales.ts` are copied in the example apps: this repo is published standalone to
the Adminiumjs org and the package is not yet on npm. When it is published,
delete the mirror and import the types. Do not change a shape in it to make
local code compile.

This add-on used to carry its own copy of both files, and so did the other two.
`packages/host/src/host-mirror.test.ts` now reads the print shop's own source and
fails when the one remaining mirror falls behind it.

What stays here rather than in the shared package: `src/host-payloads.ts` — the
job and basket records the host hands this add-on's fills, narrowed to the fields
it reads — and `src/label-store.ts`, which the contract deliberately does not
carry. A type this add-on constructs and hands back to the host is shared; a type
it only reads is its own.

`src/i18n/strings.ts` carries every user-visible string in all eight locales — en-US, de-DE, fr-FR,
cs-CZ, da-DK, zh-CN, zh-TW, ar-EG — with parity enforced at compile time. Arabic renders
right-to-left with no RTL stylesheet, so every style in this repo uses CSS logical properties; a
physical `left` is a bug, and a test greps for that too.

## Build output

`npm run build` writes exactly two files, and they are the two `manifest.json` names:

- `dist/client.js` — the client half, built from `src/index.ts`: the four slot fills, the strings,
  the settings seam and the demo transport. A single self-contained ESM bundle, with React and
  `lucide-react` external because the host already has them — an add-on ships no runtime
  dependency its host lacks.
- `dist/server.js` — the server half, built from `src/server.ts`: the real transport, the HTTP
  client seam and the credential types. It never reaches a browser, because secrets never do.

Both paths in `manifest.json` are **relative to this repository's root** — the directory a host
clones and the directory `manifest.json` itself sits in — so `dist/client.js` resolves with no
context about what the build's output directory happens to be called. `manifest.test.ts` asserts
every declared entry point resolves that way onto a file that exists.

**No sourcemaps.** `dist/` is the published artefact, not a debugging session: a `.map` carries a
verbatim copy of every source file, comments included, which triples the artefact and puts the
repo's own prose into the bytes the release sweep reads. The sources are public under AGPL-3.0
anyway. `dist.test.ts` greps every file in `dist/` with no extension filter, and fails if a `.map`
appears at all.

Two Vite runs rather than one build with two entries, because two entries in one run share their
common modules through a generated chunk — and a client bundle that imports a sibling file the
manifest does not name is a client bundle the host cannot load. `manifest.test.ts` asserts the
manifest names these two paths and nothing else; `dist.test.ts` builds the repo and asserts the
files exist, that the client half has no relative imports left in it, that no secret setting key or
carrier hostname appears in it, and that the built bytes are clean of the release sweep's word list.

## License

AGPL-3.0-only. The full text is in [`LICENSE`](LICENSE), and `package.json` and `manifest.json`
both declare it. See [`TRADEMARKS.md`](TRADEMARKS.md) for the marks this add-on references and the affiliation it
disclaims.
