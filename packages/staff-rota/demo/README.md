# The demo

The pages of this add-on over the bakery of the sample, in the visitor's own
browser. There is no server behind it: nothing is sent, and nothing is kept
once the tab is closed.

```sh
npm run demo         # to work on it
npm run demo:build   # a folder of files, demo/dist/, for any web server
```

A visitor looks as one of four people (whoever makes the rota, the lead of a
place, somebody at the counter, payroll) and finds five things to try: copy a
week, publish one, come back from a break, say when somebody left, make the pay
file. "Start over" puts everything back.

It opens on the Wednesday of the visitor's own week at twenty past ten, in
their own time zone, and its clock runs on from there. So the shop is open and
somebody is on a break, whatever day it is.

## How it is made

| | |
| --- | --- |
| `clock.ts` | the demo's clock, and a memory in place of what a browser would keep |
| `kernel.ts` | a small Adminium in memory: the tables, roles and rules of this add-on's own manifest, and its own ledger file |
| `stage.ts` | the sample put into it, the four people, and which of the five things are done |
| `door.ts` | the tablets and start codes a lead looks after |
| `host.tsx` | what a page finds in Adminium: buttons, dialogs, the router, lists and saves |
| `App.tsx`, `words.ts`, `demo.css` | what stands around the pages, in every language the pages have |

The pages are the shipped ones, unchanged. A page that begins to use another
part of Adminium fails in `demo.test.tsx` until `host.tsx` has that part.

The page "Tablets and start codes" has a tablet for each place (`door.ts`). What
stands on such a tablet is Adminium's own page and not part of the demo.
