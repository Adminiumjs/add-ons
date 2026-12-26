# Deliveries

Rounds for a business that delivers with its own vans. The office puts stops
together into rounds, the driver works through them on a phone, and the
customer hears the day, the way and the handover.

- **Stops** are typed by hand or come from an app's order, in the same save
  that packs it. The order hears back what became of it.
- **A round** has a van, a driver and a time. A van and a driver are held once
  at a time.
- **The driver** sees their own round while it runs, and nothing afterwards.
- **What happened at the door** is a row that is only ever added: a correction
  names the row it corrects.
- **Deleted by age:** signatures, photos and messages after 90 days, stops and
  what was handed over after 400 days, a van's fault 400 days after it was fixed,
  an address after two years without a delivery.

It never asks a phone where it is.

**[How to use it](docs/README.md)**: what to agree with your drivers first, how to
set it up, how to put a day together, one page for drivers, and what customers see.
There is also [a sample](sample/README.md) to look around in, an invented firm with
two vans, and [a demo](demo/README.md) of the pages that runs in a browser alone.

## Not yet

- **Opening *My round* without a signal.** A page that is open works on without one.
- **Text messages.** Customers are told by mail.
- **Finding an address by itself.** Until somebody sets the pin, a stop stands in the
  middle of its town.
- **Money taken at the door** is shown to the driver and not recorded.

## No legal advice

What the pages and guides say about vans, phones and photos are reminders. They say
where to ask; they do not say what the law is.

## Building

`manifest.json` and the English words are written by scripts:
`node scripts/manifest.mjs`, `node scripts/page-strings.mjs`. The sample is written
by `npm run sample`, and `npm run demo` opens the demo.
