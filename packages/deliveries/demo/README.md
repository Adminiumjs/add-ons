# The demo

The pages of this add-on over the greengrocer of the sample, in the visitor's
own browser. There is no server behind it: nothing is sent, and nothing is kept
once the tab is closed.

```sh
npm run demo         # to work on it
npm run demo:build   # a folder of files, demo/dist/, for any web server
```

A visitor looks as one of four people (the office, the driver, a customer,
somebody at the counter) and finds five things to try: put three stops on
tomorrow's round, take the suggested order, hand one over as the driver, hand
another over without a signal, and watch the customer's page change. "Start
again" puts everything back.

It opens on the Wednesday of the visitor's own week at twenty to two, in their
own time zone, and its clock runs on from there. So one van is home and one is
on the road, whatever day it is.

`…/#customer-<id of a stop>` opens on the page of that customer.

## How it is made

| | |
| --- | --- |
| `clock.ts` | the demo's clock, the phone's signal, and a memory in place of what a browser would keep |
| `kernel.ts` | a small Adminium in memory: the tables, roles and rules of this add-on's own manifest, and its own ledger file |
| `stage.ts` | the sample put into it, the four people, and which of the five things are done |
| `host.tsx` | what a page finds in Adminium: buttons, the router, lists and saves |
| `Customer.tsx` | the page behind a customer's link, which in Adminium is Adminium's own |
| `App.tsx`, `words.ts`, `demo.css` | what stands around the pages, in every language the pages have |

The pages are the shipped ones, unchanged. A page that begins to use another
part of Adminium fails in `demo.test.tsx` until `host.tsx` has that part.

Two things are left out, because both would ask somebody: the map behind the
driver's *Drive there*, and giving a driver an account.
