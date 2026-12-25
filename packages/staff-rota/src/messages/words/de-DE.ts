import type { Said } from './shape.ts';

const pages = { me: 'Meine Schichten', requests: 'Anfragen', clearUp: 'Zu klären', payFile: 'Lohndatei' };
export const said: Said = {
  pages,
  look: `Öffnen Sie Adminium und wählen Sie „${pages.me}“.`,
  lookRequests: `Öffnen Sie Adminium und wählen Sie „${pages.requests}“.`,
  lookClearUp: `Öffnen Sie Adminium und wählen Sie „${pages.clearUp}“.`,
  lookPayFile: `Öffnen Sie Adminium und wählen Sie „${pages.payFile}“.`,
  paper: 'Ihre Schichten bekommen Sie bei Ihrer Leitung auf Papier.',
  askLead: 'Bitte sprechen Sie mit Ihrer Leitung darüber.',
  enough: `Sie brauchen solche E-Mails nicht? Schalten Sie sie in Adminium unter „${pages.me}“ auf der Seite über Sie ab.`,
  week: { subject: 'Ihre Woche ab {{week.week_of.day_month}} steht', heading: 'Die Woche ab {{week.week_of.day_month}} in {{week.place.name}} steht', text: 'Sie haben darin Schichten.', open: 'Noch offen' },
  changed: { subject: 'Ihre Schichten haben sich geändert', heading: 'An Ihren Schichten hat sich etwas geändert', text: 'Bitte sehen Sie sich Ihre Woche noch einmal an, bevor Sie sich nach der alten richten. Alles andere bleibt, wie es war.' },
  changedSoon: { subject: 'Heute oder morgen: Ihre Schicht hat sich geändert', heading: 'Eine Ihrer Schichten in den nächsten Stunden hat sich geändert', text: 'Bitte sehen Sie gleich nach.' },
  open: { subject: 'In {{offer.place.name}} ist eine Schicht offen', heading: 'In {{offer.place.name}} fehlt noch jemand', text: 'Es ist eine Arbeit, für die Sie eingearbeitet sind. Wenn Ihnen die Zeit passt, sagen Sie, dass Sie die Schicht möchten. Wer sie bekommt, entscheidet Ihre Leitung.' },
  swap: { subject: 'Jemand möchte eine Schicht mit Ihnen tauschen', heading: 'Möchten Sie eine Schicht tauschen?', text: 'Es ändert sich nichts, bevor Sie und Ihre Leitung ja gesagt haben.' },
  decide: { subject: 'Eine Anfrage zu einer Schicht wartet auf Sie', heading: 'Eine Anfrage zur Schicht am {{shift.day.day_month}}', text: 'Jemand möchte eine Schicht übernehmen, abgeben oder tauschen und wartet auf Ihr Ja oder Nein.' },
  yes: { subject: 'Ihre Anfrage: ja', heading: 'Ihre Leitung hat ja gesagt', text: 'Es geht um eine Schicht, die Sie übernehmen, abgeben oder tauschen wollten.' },
  no: { subject: 'Ihre Anfrage: nein', heading: 'Diesmal hat es nicht geklappt', text: 'Ihre Schichten bleiben, wie sie sind.' },
  missing: { subject: 'Ihre Zeiten vom {{stint.day.day_month}}: Es fehlt etwas', heading: 'Wann sind Sie am {{stint.day.day_month}} gekommen und gegangen?', text: 'Es fehlt ein Kommen oder ein Gehen. Bis es da ist, lässt sich dieser Tag nicht zählen.' },
  hours: { subject: 'Ihre Zeiten wurden geändert', heading: 'Ihre Leitung hat etwas an Ihren Zeiten geändert', text: 'Vorher, nachher und der Grund stehen dort nebeneinander. Stimmt etwas nicht? Dann sagen Sie es.' },
  hoursNo: { subject: 'Ihre Korrektur wurde nicht übernommen', heading: 'Ihre Zeiten bleiben, wie sie waren', text: 'Ihre Leitung hat eine Korrektur nicht übernommen, um die Sie gebeten haben. Der Grund steht dabei.' },
  clearUp: { subject: 'Zu klären bei den Schichten', heading: 'Das wartet auf jemanden, der leitet', text: 'Was Sie selbst betrifft, entscheidet jemand anderes.', missing: 'Zeiten fehlen', corrections: 'Eine Korrektur zum Ansehen', requests: 'Eine Anfrage zu einer Schicht', look: 'Zeiten zum Ansehen', unclocked: 'Eine Schicht ohne gestempelte Zeiten', weeks: 'Stunden einer Woche sind noch nicht freigegeben' },
  payFile: { subject: 'Eine Lohndatei ist fertig', heading: 'Eine Lohndatei ist fertig', text: 'Sie hängt nicht an: Darin stehen die Stunden von allen.', file: 'Von {{row.from_day}} bis {{row.to_day}}' },
};
