# The sample: Sollinger Kiste

An invented firm that brings vegetable boxes to its customers, with two vans and
three drivers. You add it from the add-on's page in Adminium, and you remove it
there. All of it goes. What you did yourself in the meantime can stay.

The day is going on whenever you add it: one van is home, one is on the road,
and tomorrow's round waits to be put together. What is still to come has not happened
yet.

| Page | What waits for you |
|---|---|
| Day board | *South* is finished, *North* is out with half its stops done; tomorrow's *Extra round* has twelve stops in a poor order and no driver; eighteen more stops have no round |
| Extra round | press *Suggested order*: it brings every stop into its window |
| Not finished | a handover nobody is sure of, three that did not work out, one order that was called back |
| Vans | an inspection that is due soon, a van above 2.8 t, a sliding door that sticks |
| Where is it | ask for number 1042: it is on its way |
| My round | nothing, until you give yourself a round (below) |

**To be the driver**, say in the set-up under *Vans and drivers* that you drive
yourself. Then open *North* on the day board, choose yourself as its driver, and
look at *My round* on your phone. The three drivers of the sample have no account
and nobody can sign in as one of them.

It is one day. By the day after tomorrow its rounds are over and Adminium closes
them. For a fresh day, remove the sample and add it again.

Nobody in it is real, and neither are the streets. The addresses end in
`example.com`, where no mail arrives, and the telephone numbers are of the range
kept for films. A customer who should hear something is told nothing.

`facts.ts` says what happens and `bundle.ts` turns it into rows.
`node sample/write.mjs` writes `seeds/deliveries.sample.json`; a test fails when
the file is behind. The numbers are not typed in: the same presses are made
through the add-on's own rules, and a test compares the two around the year.
