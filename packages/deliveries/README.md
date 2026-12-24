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
  what was handed over after 400 days, an address after two years without a
  delivery.

It never asks a phone where it is.

`manifest.json` and the English words are written by scripts:
`node scripts/manifest.mjs`, `node scripts/page-strings.mjs`.
