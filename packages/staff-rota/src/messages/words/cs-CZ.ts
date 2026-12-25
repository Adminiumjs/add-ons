import type { Said } from './shape.ts';

const pages = { me: 'Moje směny', requests: 'Žádosti', clearUp: 'K vyřešení', payFile: 'Mzdový soubor' };
export const said: Said = {
  pages,
  look: `Otevřete Adminium a zvolte „${pages.me}“.`,
  lookRequests: `Otevřete Adminium a zvolte „${pages.requests}“.`,
  lookClearUp: `Otevřete Adminium a zvolte „${pages.clearUp}“.`,
  lookPayFile: `Otevřete Adminium a zvolte „${pages.payFile}“.`,
  paper: 'Své směny dostanete od vedoucí osoby na papíře.',
  askLead: 'Promluvte si o tom prosím se svou vedoucí osobou.',
  enough: `Obejdete se bez takových e-mailů? Vypněte je v Adminiu pod „${pages.me}“ na stránce o vás.`,
  week: { subject: 'Váš týden od {{week.week_of.day_month}} je zveřejněný', heading: '{{week.place.name}}: týden od {{week.week_of.day_month}} je zveřejněný', text: 'Máte v něm směny.', open: 'Ještě volná směna' },
  changed: { subject: 'Vaše směny se změnily', heading: 'Ve vašich směnách se něco změnilo', text: 'Podívejte se prosím znovu na svůj týden, než se budete řídit tím starým. Vše ostatní zůstává.' },
  changedSoon: { subject: 'Dnes nebo zítra: vaše směna se změnila', heading: 'Jedna z vašich směn v nejbližších hodinách se změnila', text: 'Podívejte se na ni prosím hned.' },
  open: { subject: '{{offer.place.name}}: je volná směna', heading: '{{offer.place.name}}: ještě někdo chybí', text: 'Je to práce, na kterou máte zaškolení. Pokud se vám čas hodí, dejte vědět, že směnu chcete. Kdo ji dostane, rozhodne vedoucí osoba.' },
  swap: { subject: 'Někdo by si s vámi rád vyměnil směnu', heading: 'Chcete si vyměnit směnu?', text: 'Nic se nezmění, dokud s tím nebudete souhlasit vy i vaše vedoucí osoba.' },
  decide: { subject: 'Čeká na vás žádost o směnu', heading: 'Žádost ke směně {{shift.day.day_month}}', text: 'Někdo by chtěl směnu převzít, předat nebo vyměnit a čeká na vaše ano, nebo ne.' },
  yes: { subject: 'Vaše žádost: ano', heading: 'Vedoucí osoba řekla ano', text: 'Jde o směnu, kterou jste chtěli převzít, předat nebo vyměnit.' },
  no: { subject: 'Vaše žádost: ne', heading: 'Tentokrát to nevyšlo', text: 'Vaše směny zůstávají, jak jsou.' },
  missing: { subject: 'Vaše hodiny z {{stint.day.day_month}}: něco chybí', heading: 'Kdy jste {{stint.day.day_month}} přišli a odešli?', text: 'Chybí příchod nebo odchod. Dokud tam nebude, nejde ten den započítat.' },
  hours: { subject: 'Vaše hodiny byly změněny', heading: 'Vedoucí osoba změnila něco ve vašich hodinách', text: 'Co bylo předtím, co je teď a proč, tam stojí vedle sebe. Nesouhlasí to? Řekněte to.' },
  hoursNo: { subject: 'Vaše oprava nebyla převzata', heading: 'Vaše hodiny zůstávají, jak byly', text: 'Vedoucí osoba nepřevzala opravu, o kterou jste žádali. Důvod je uvedený u ní.' },
  clearUp: { subject: 'K vyřešení u směn', heading: 'Tohle čeká na někoho, kdo vede', text: 'O tom, co se týká vás, rozhoduje někdo jiný.', missing: 'Chybí hodiny', corrections: 'Oprava k posouzení', requests: 'Žádost o směnu', look: 'Hodiny k posouzení', unclocked: 'Směna, kterou nikdo nenapíchal', weeks: 'Hodiny jednoho týdne ještě nejsou schválené' },
  payFile: { subject: 'Mzdový soubor je hotový', heading: 'Mzdový soubor je hotový', text: 'Není v příloze: jsou v něm hodiny všech.', file: '{{row.from_day}} – {{row.to_day}}' },
};
