# The sample: Bäckerei Ostwind

An invented bakery with two shops, Markt and Weststadt, and fourteen people.
You add it from the add-on's page in Adminium, and you remove it there. All of
it goes. What you did yourself in the meantime can stay.

It is always this week, whichever day you add it. What is still to come today
has not happened yet.

| Page | What waits for you |
|---|---|
| Week | next week at Markt is a draft with two gaps and a few marks; at Weststadt it is out |
| Requests | two people want the same open shift, and a swap waits for a yes |
| To clear up | two missing clock-outs, two corrections to answer, a stay without a break, too little rest, a shift nobody clocked, and two days that a phone without a signal sent late |
| Hours | the week before last is approved, last week in part |
| Pay file | approved hours, and no file yet: make the first one |
| Old hours | somebody who left two years ago |
| My shifts | choose your own account at one of the people under *People*, and look at it on your phone |

Nobody in it is real. The addresses end in `example.com`, where no mail arrives.

`facts.ts` says what happens in the bakery and `bundle.ts` turns it into rows.
`node sample/write.mjs` writes `seeds/staff-rota.sample.json`; a test fails when
the file is behind. The hours are not typed in: the code that works them out for
real taps works them out here, and a test compares the two around the year.
