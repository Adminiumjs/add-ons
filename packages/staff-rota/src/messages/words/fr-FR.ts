import type { Said } from './shape.ts';

const pages = { me: 'Mes créneaux', requests: 'Demandes', clearUp: 'À vérifier', payFile: 'Fichier de paie' };
export const said: Said = {
  pages,
  look: `Ouvrez Adminium et choisissez « ${pages.me} ».`,
  lookRequests: `Ouvrez Adminium et choisissez « ${pages.requests} ».`,
  lookClearUp: `Ouvrez Adminium et choisissez « ${pages.clearUp} ».`,
  lookPayFile: `Ouvrez Adminium et choisissez « ${pages.payFile} ».`,
  paper: 'Votre responsable a vos créneaux sur papier pour vous.',
  askLead: 'Parlez-en à votre responsable.',
  enough: `Vous vous passez de ce genre d’e-mails ? Désactivez-les dans Adminium, sous « ${pages.me} », sur la page qui vous concerne.`,
  week: { subject: 'Votre semaine à partir du {{week.week_of.day_month}} est publiée', heading: 'La semaine à partir du {{week.week_of.day_month}} à {{week.place.name}} est publiée', text: 'Vous y avez des créneaux.', open: 'Encore à pourvoir' },
  changed: { subject: 'Vos créneaux ont changé', heading: 'Quelque chose a changé dans vos créneaux', text: 'Regardez de nouveau votre semaine avant de suivre l’ancienne. Tout le reste est inchangé.' },
  changedSoon: { subject: 'Aujourd’hui ou demain : votre créneau a changé', heading: 'Un de vos créneaux des prochaines heures a changé', text: 'Regardez-le tout de suite.' },
  open: { subject: 'Un créneau est à pourvoir à {{offer.place.name}}', heading: 'Il manque encore quelqu’un à {{offer.place.name}}', text: 'C’est un travail pour lequel vous avez reçu une formation. Si l’horaire vous convient, dites que vous le voulez bien. Votre responsable décide qui l’obtient.' },
  swap: { subject: 'Quelqu’un voudrait échanger un créneau avec vous', heading: 'Voulez-vous échanger un créneau ?', text: 'Rien ne change tant que vous et votre responsable n’avez pas dit oui.' },
  decide: { subject: 'Une demande sur un créneau vous attend', heading: 'Une demande sur le créneau du {{shift.day.day_month}}', text: 'Quelqu’un voudrait prendre, céder ou échanger un créneau et attend votre oui ou votre non.' },
  yes: { subject: 'Votre demande : oui', heading: 'Votre responsable a dit oui', text: 'Il s’agit d’un créneau que vous vouliez prendre, céder ou échanger.' },
  no: { subject: 'Votre demande : non', heading: 'Cela n’a pas été possible cette fois', text: 'Vos créneaux restent comme ils sont.' },
  missing: { subject: 'Vos heures du {{stint.day.day_month}} : il manque quelque chose', heading: 'À quelle heure avez-vous commencé et fini le {{stint.day.day_month}} ?', text: 'Il manque un pointage d’arrivée ou de départ. Sans lui, cette journée ne peut pas être comptée.' },
  hours: { subject: 'Vos heures ont été modifiées', heading: 'Votre responsable a modifié vos heures', text: 'L’avant, l’après et la raison y sont côte à côte. Ce n’est pas juste ? Dites-le.' },
  hoursNo: { subject: 'Votre correction n’a pas été retenue', heading: 'Vos heures restent comme elles étaient', text: 'Votre responsable n’a pas retenu une correction que vous aviez demandée. La raison est indiquée à côté.' },
  clearUp: { subject: 'À vérifier dans les créneaux', heading: 'Ceci attend une personne responsable', text: 'Ce qui vous concerne est décidé par quelqu’un d’autre.', missing: 'Des heures manquent', corrections: 'Une correction à regarder', requests: 'Une demande sur un créneau', look: 'Des heures à regarder', unclocked: 'Un créneau que personne n’a pointé', weeks: 'Les heures d’une semaine ne sont pas encore validées' },
  payFile: { subject: 'Un fichier de paie est là', heading: 'Un fichier de paie est là', text: 'Il n’est pas joint : il contient les heures de tout le monde.', file: 'Du {{row.from_day}} au {{row.to_day}}' },
};
