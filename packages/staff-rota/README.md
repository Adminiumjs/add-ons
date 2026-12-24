# Staff rota and time clock

Shifts for each week and each place, clocking in and out, and the hours that
come of it. A lead sets the week up and publishes it; people see their own
shifts on their phone and clock in there; the hours of a week are looked
through and approved before they go to payroll.

Nothing is fetched from anywhere and no account is needed.

## What it keeps

- **Places, jobs and shift templates.**
- **People and memberships**: a membership is one person at one place, and
  everything that is theirs hangs on it.
- **Weeks and shifts**, a draft until the week is published. What changes
  after that is changed shift by shift and marked.
- **Taps**: what was tapped, only ever added to.
- **Stays at work**, worked out from the taps in the same save, each with every
  version it ever had and the reason it was changed.
- **The hours of a week** for each person and place, cut at the end of a
  month, which a lead approves.
- **Away**: that somebody is not there, and when. Why is not kept, not asked
  for and not handed over by another app.

## Who sees what

- **A member of staff** reads their own hours, absences and corrections, and
  the published shifts of the places they work at. Of a colleague they see a
  short name and a shift.
- **A place lead** reads and approves for the places they lead, and nobody
  else's.
- **Whoever sets up the rota** reaches every place.
- **Payroll** reads what was approved.

Nobody approves their own hours and nobody applies their own correction,
whatever roles they hold: Adminium holds that on the column itself.

## How hours are worked out

On instants, never on the hands of a clock: the night the clocks change is as
long as it was. Nothing is rounded, and no break is taken off that nobody
took. A forgotten clock-out gets no made-up end; it is a question until
somebody answers it. Taps that come late are put where they belong. A
correction stands until a lead says otherwise.

The numbers for breaks, rest and long days are settings, shown and changeable.
They warn; they are no legal check.

## Building

`src/manifest/` is where `manifest.json` is written; `npm run build` writes
the JSON, the labels and `dist/`. `npm test` runs the suites, and
`ADMINIUM_REPO=<a built checkout> npm run contract` runs the add-on inside a
real Adminium on SQLite and, with `TEST_POSTGRES_URL` and `TEST_MYSQL_URL`,
on PostgreSQL and MySQL.
