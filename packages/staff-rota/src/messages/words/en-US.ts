import type { Said } from './shape.ts';

const pages = { me: 'My shifts', requests: 'Requests', clearUp: 'To clear up', payFile: 'Pay file' };
export const said: Said = {
  pages,
  look: `Open Adminium and choose “${pages.me}”.`,
  lookRequests: `Open Adminium and choose “${pages.requests}”.`,
  lookClearUp: `Open Adminium and choose “${pages.clearUp}”.`,
  lookPayFile: `Open Adminium and choose “${pages.payFile}”.`,
  paper: 'Your lead has your shifts on paper for you.',
  askLead: 'Please talk to your lead about it.',
  enough: `You can do without mails like this one? Switch them off in Adminium under “${pages.me}”, on the page about you.`,
  week: { subject: 'Your week from {{week.week_of.day_month}} is out', heading: 'The week from {{week.week_of.day_month}} at {{week.place.name}} is out', text: 'You have shifts in it.', open: 'Still open' },
  changed: { subject: 'Your shifts changed', heading: 'Something about your shifts changed', text: 'Please look at your week again before you go by the old one. What you were not told about stays as it was.' },
  changedSoon: { subject: 'Today or tomorrow: your shift changed', heading: 'A shift of yours in the next hours changed', text: 'Please look at it now.' },
  open: { subject: 'A shift is open at {{offer.place.name}}', heading: 'Somebody is still needed at {{offer.place.name}}', text: 'It is work you are trained for. If the time suits you, say that you would like it. Your lead decides who gets it.' },
  swap: { subject: 'Somebody would like to swap a shift with you', heading: 'Would you swap a shift?', text: 'Nothing changes until you say yes and your lead does too.' },
  decide: { subject: 'A request about a shift waits for you', heading: 'A request about the shift on {{shift.day.day_month}}', text: 'Somebody would like to take a shift, give one away or swap. It waits for your yes or no.' },
  yes: { subject: 'Your request: yes', heading: 'Your lead said yes', text: 'It is about a shift you asked for, gave away or swapped.' },
  no: { subject: 'Your request: no', heading: 'It did not work out this time', text: 'Your shifts stay as they are.' },
  missing: { subject: 'Your hours of {{stint.day.day_month}}: something is missing', heading: 'When did you come and go on {{stint.day.day_month}}?', text: 'A clock-in or a clock-out is missing. Until it is there, that day cannot be counted.' },
  hours: { subject: 'Your hours were changed', heading: 'Your lead changed something in your hours', text: 'What it was before, what it is now and why stand side by side there. Is it not right? Say so.' },
  hoursNo: { subject: 'Your correction was not taken over', heading: 'Your hours stay as they were', text: 'Your lead did not take over a correction you asked for. The reason stands beside it.' },
  clearUp: { subject: 'To clear up in the rota', heading: 'This waits for somebody who leads', text: 'What is about yourself is decided by somebody else.', missing: 'Hours are missing', corrections: 'A correction to look at', requests: 'A request about a shift', look: 'Hours to look at', unclocked: 'A shift nobody clocked', weeks: 'Hours of a week are not approved yet' },
  payFile: { subject: 'A pay file is ready', heading: 'A pay file is ready', text: 'It is not attached: it holds the hours of everybody.', file: 'From {{row.from_day}} to {{row.to_day}}' },
};
