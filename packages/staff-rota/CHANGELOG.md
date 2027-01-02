# @adminium/add-on-staff-rota

## 1.0.71

## 1.0.70

## 1.0.69

### Patch Changes

- 89fa744: **Staff rota works with People and Point of Sale.** People can tell it that somebody is away, and when, but never why; Point of Sale can use its clock instead of its own and shows who is in and since when. Who makes the rota or leads a place no longer reads when an absence was written or which ones were taken back: written again and again, they said more than the days. While it is switched off or cannot answer, leave and sick reports are saved all the same, and the days arrive later; only days it already has can't be changed until then. Whoever makes the rota can take days out of it that another app wrote, on the person's page. Update it before People. Somebody who works at two places and was linked afterwards is no longer shown as away at the second place once their leave is taken back.

## 1.0.68

## 1.0.67

## 1.0.66

## 1.0.65

## 1.0.64

## 1.0.63

## 1.0.62

## 1.0.61

## 1.0.60

## 1.0.59

## 1.0.58

### Patch Changes

- 6a09424: **A new add-on, Staff rota and time clock.** Set up a week from the one before, see at once who is away, who has too little rest and what is still open, and publish it: everybody gets one mail with their shifts. People see their shifts on their phone, clock in and out there, swap with each other, ask for open shifts and say when they can't work. A lead answers what is missing and approves the hours of the week, and the payroll office gets a file. Everybody reads their own hours and every change to them, with who made it and why. Why somebody is away is never asked.

  People without an account clock in on a shared tablet at the door, with a PIN they chose. Taps made without a signal are kept and sent later, with the right time, and _My shifts_ opens without a signal too. Only the four roles that come with it read hours, absences and phone numbers: no other role does, not even one that may use every table, except a Super Admin.

  Good to know:

  - **Set your server's clock to UTC** if Adminium runs on SQLite or MySQL. Otherwise a stay in the night the clocks go back in autumn can come out an hour short. The rota's settings tell you if this is so for you.
  - **When you switch the add-on off for the dashboard**, the tablet takes no taps. A tap on a phone still gets its hours.
  - **Old hours are not removed yet.** They all stay, and the page _Old hours_ says which would be old enough.

  The numbers for breaks, rest and long days are suggestions you can change. They warn and are no legal advice. In eight languages, with a guide for everybody who works there in each. It needs Adminium 0.4.17 or later.
