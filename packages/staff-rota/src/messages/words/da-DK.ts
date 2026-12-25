import type { Said } from './shape.ts';

const pages = { me: 'Mine vagter', requests: 'Anmodninger', clearUp: 'Skal afklares', payFile: 'Lønfil' };
export const said: Said = {
  pages,
  look: `Åbn Adminium, og vælg ”${pages.me}”.`,
  lookRequests: `Åbn Adminium, og vælg ”${pages.requests}”.`,
  lookClearUp: `Åbn Adminium, og vælg ”${pages.clearUp}”.`,
  lookPayFile: `Åbn Adminium, og vælg ”${pages.payFile}”.`,
  paper: 'Din leder har dine vagter til dig på papir.',
  askLead: 'Tal med din leder om det.',
  enough: `Kan du undvære den slags mails? Slå dem fra i Adminium under ”${pages.me}” på siden om dig.`,
  week: { subject: 'Din uge fra {{week.week_of.day_month}} er ude', heading: 'Ugen fra {{week.week_of.day_month}} i {{week.place.name}} er ude', text: 'Du har vagter i den.', open: 'Stadig ledig' },
  changed: { subject: 'Dine vagter er ændret', heading: 'Noget ved dine vagter er ændret', text: 'Se på din uge igen, før du går efter den gamle. Alt andet er, som det var.' },
  changedSoon: { subject: 'I dag eller i morgen: din vagt er ændret', heading: 'En af dine vagter i de næste timer er ændret', text: 'Se på den nu.' },
  open: { subject: 'En vagt er ledig i {{offer.place.name}}', heading: 'Der mangler stadig nogen i {{offer.place.name}}', text: 'Det er arbejde, du er oplært i. Hvis tiden passer dig, så sig, at du gerne vil have den. Din leder bestemmer, hvem der får den.' },
  swap: { subject: 'Nogen vil gerne bytte en vagt med dig', heading: 'Vil du bytte en vagt?', text: 'Intet ændres, før både du og din leder har sagt ja.' },
  decide: { subject: 'En anmodning om en vagt venter på dig', heading: 'En anmodning om vagten den {{shift.day.day_month}}', text: 'Nogen vil gerne tage, afgive eller bytte en vagt og venter på dit ja eller nej.' },
  yes: { subject: 'Din anmodning: ja', heading: 'Din leder har sagt ja', text: 'Det gælder en vagt, du ville tage, afgive eller bytte.' },
  no: { subject: 'Din anmodning: nej', heading: 'Det gik ikke denne gang', text: 'Dine vagter er, som de var.' },
  missing: { subject: 'Dine timer den {{stint.day.day_month}}: der mangler noget', heading: 'Hvornår kom og gik du den {{stint.day.day_month}}?', text: 'Der mangler et ind- eller udstempel. Indtil det er der, kan dagen ikke tælles med.' },
  hours: { subject: 'Dine timer er ændret', heading: 'Din leder har ændret noget i dine timer', text: 'Før, nu og hvorfor står der side om side. Passer det ikke? Så sig det.' },
  hoursNo: { subject: 'Din rettelse blev ikke taget med', heading: 'Dine timer er, som de var', text: 'Din leder tog ikke en rettelse med, som du bad om. Grunden står ved siden af.' },
  clearUp: { subject: 'Skal afklares i vagterne', heading: 'Dette venter på en, der leder', text: 'Det, der handler om dig selv, bestemmer en anden.', missing: 'Der mangler timer', corrections: 'En rettelse at se på', requests: 'En anmodning om en vagt', look: 'Timer at se på', unclocked: 'En vagt, ingen har stemplet', weeks: 'Timerne for en uge er ikke godkendt endnu' },
  payFile: { subject: 'En lønfil er klar', heading: 'En lønfil er klar', text: 'Den er ikke vedhæftet: den indeholder alles timer.', file: 'Fra {{row.from_day}} til {{row.to_day}}' },
};
