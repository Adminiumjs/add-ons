/**
 * THE BAKERY OF THE SAMPLE: "Bäckerei Ostwind", two shops, fourteen people.
 * Everything here is invented. The days are said as "that weekday, so many
 * weeks from the one it is added in", so the sample reads the same on any day
 * of the year.
 */
type Told = Readonly<Record<string, string>>;
/** A thing said in every language: English, German, French, Czech, Danish, Arabic, and Chinese in both spellings. */
const told = (en: string, de: string, fr: string, cs: string, da: string, ar: string, cn: string, tw: string): Told => ({ 'en-US': en, 'de-DE': de, 'fr-FR': fr, 'cs-CZ': cs, 'da-DK': da, 'ar-EG': ar, 'zh-CN': cn, 'zh-TW': tw });

export const FIRM = 'Bäckerei Ostwind';
export type Place = 'markt' | 'west';
export type Job = 'counter' | 'bake' | 'cafe';
export const PLACES: Readonly<Record<Place, { name: string; asks: string }>> = { markt: { name: 'Markt', asks: 'lena' }, west: { name: 'Weststadt', asks: 'kai' } };
export const JOBS: Readonly<Record<Job, Told>> = {
  counter: told('Counter', 'Theke', 'Comptoir', 'Prodejna', 'Butik', 'المنضدة', '柜台', '櫃檯'),
  bake: told('Bakehouse', 'Backstube', 'Fournil', 'Pekárna', 'Bageri', 'المخبز', '烘焙间', '烘焙間'),
  cafe: told('Café', 'Café', 'Café', 'Kavárna', 'Café', 'المقهى', '咖啡区', '咖啡區'),
};
export const TEMPLATES: readonly { name: Told; job: Job; from: string; to: string; pause: number }[] = [
  { name: told('Early counter', 'Theke früh', 'Comptoir du matin', 'Prodejna ráno', 'Butik, morgen', 'المنضدة صباحًا', '柜台早班', '櫃檯早班'), job: 'counter', from: '06:00', to: '12:00', pause: 0 },
  { name: told('Late counter', 'Theke spät', 'Comptoir du soir', 'Prodejna odpoledne', 'Butik, aften', 'المنضدة مساءً', '柜台晚班', '櫃檯晚班'), job: 'counter', from: '14:00', to: '20:00', pause: 0 },
  { name: told('Café', 'Café', 'Café', 'Kavárna', 'Café', 'المقهى', '咖啡区', '咖啡區'), job: 'cafe', from: '10:00', to: '16:00', pause: 0 },
  { name: told('Bakehouse', 'Backstube', 'Fournil', 'Pekárna', 'Bageri', 'المخبز', '烘焙间', '烘焙間'), job: 'bake', from: '02:00', to: '10:00', pause: 30 },
];

export interface Person {
  id: string;
  full: string;
  short: string;
  /** Signs in and gets mails. The others have a printed week and the tablet. */
  mail: boolean;
  /** Agreed hours a week, by place. */
  at: Partial<Record<Place, number>>;
  jobs: readonly Job[];
  lead?: Place;
  /** Turns eighteen in so many days. */
  eighteenIn?: number;
  /** At work on every working day, always at these times: what the clock says of them is right on any day. */
  daily?: { from: string; to: string };
}
const person = (id: string, full: string, mail: boolean, at: Person['at'], jobs: readonly Job[], more: Partial<Person> = {}): Person => {
  const [first = '', last = ''] = full.split(' ');
  return { id, full, short: `${first} ${last[0] ?? ''}.`, mail, at, jobs, ...more };
};
export const PEOPLE: readonly Person[] = [
  person('lena', 'Lena Hartmann', true, { markt: 40 }, ['counter', 'cafe'], { lead: 'markt', daily: { from: '06:00', to: '14:30' } }),
  person('mia', 'Mia Keller', true, { markt: 14, west: 6 }, ['cafe', 'counter']),
  person('jon', 'Jon Petersen', true, { markt: 38 }, ['counter', 'bake']),
  person('ali', 'Ali Demir', true, { markt: 30 }, ['counter']),
  person('nora', 'Nora Lind', true, { markt: 25 }, ['cafe', 'counter']),
  person('tom', 'Tom Richter', true, { markt: 20 }, ['cafe', 'counter']),
  person('sara', 'Sara Conti', true, { markt: 30 }, ['counter', 'cafe']),
  person('olga', 'Olga Petrova', false, { markt: 30 }, ['counter'], { daily: { from: '09:30', to: '15:30' } }),
  person('viktor', 'Viktor Maier', false, { markt: 40 }, ['bake'], { daily: { from: '02:00', to: '10:00' } }),
  person('kai', 'Kai Brandt', true, { west: 40 }, ['counter'], { lead: 'west', daily: { from: '06:00', to: '14:30' } }),
  person('ben', 'Ben Wolff', true, { west: 12 }, ['counter'], { eighteenIn: 250 }),
  person('hasan', 'Hasan Yildiz', false, { west: 38 }, ['bake']),
  person('rita', 'Rita Blum', false, { west: 25 }, ['counter']),
  person('emmy', 'Emmy Jansen', false, { west: 12 }, ['counter'], { eighteenIn: 164 }),
];
/** Left two years ago; their hours are the oldest that are kept. */
export const LEFT = { id: 'frieda', full: 'Frieda Lang', short: 'Frieda L.' } as const;

export interface Shift {
  key: string;
  week: number;
  /** 0 is the Monday. */
  dow: number;
  place: Place;
  who: string | null;
  job: Job;
  from: string;
  to: string;
  pause: number;
}
/** The weeks that are there: two that are over, the one it is added in, and the next. */
export const WEEKS = [-2, -1, 0, 1] as const;
const DAYS = 'mtwhfsu';
type Line = readonly [who: string | null, place: Place, days: string, job: Job, from: string, to: string, pause?: number];

const WEST: readonly Line[] = [
  ['kai', 'west', 'mtwhf', 'counter', '06:00', '14:30', 30],
  ['hasan', 'west', 'mtwhu', 'bake', '22:00', '06:00', 30],
  ['rita', 'west', 'mtwh', 'counter', '14:00', '20:00'],
  ['mia', 'west', 'f', 'counter', '08:00', '14:00'],
  ['ben', 'west', 'th', 'counter', '16:00', '20:00'],
  ['ben', 'west', 's', 'counter', '08:00', '12:00'],
  ['emmy', 'west', 'wf', 'counter', '15:00', '19:00'],
  ['emmy', 'west', 's', 'counter', '12:00', '16:00'],
];
const MARKT: readonly Line[] = [
  ['lena', 'markt', 'mtwhf', 'counter', '06:00', '14:30', 30],
  ['viktor', 'markt', 'mtwhf', 'bake', '02:00', '10:00', 30],
  ['olga', 'markt', 'mtwhf', 'counter', '09:30', '15:30'],
  ['mia', 'markt', 'th', 'cafe', '10:00', '16:00'],
  ['jon', 'markt', 'mtw', 'counter', '06:00', '14:00', 30],
  ['jon', 'markt', 'f', 'counter', '06:00', '12:00'],
  ['jon', 'markt', 'u', 'counter', '13:00', '19:00'],
  ['ali', 'markt', 'twhfs', 'counter', '14:00', '20:00'],
  ['tom', 'markt', 'mwf', 'cafe', '10:00', '16:00'],
  ['sara', 'markt', 'm', 'cafe', '08:00', '14:00'],
  ['sara', 'markt', 't', 'counter', '06:30', '12:30'],
  ['sara', 'markt', 'h', 'cafe', '08:00', '14:00'],
  ['sara', 'markt', 's', 'counter', '07:00', '13:00'],
  ['sara', 'markt', 'u', 'cafe', '08:00', '14:00'],
];
const NORA: Line = ['nora', 'markt', 'whfs', 'cafe', '10:00', '16:00'];
/** Next week at the market is still being made: somebody is away, somebody has too little rest, one works seven days, and two shifts are nobody's. */
const DRAFT: readonly Line[] = [
  ['lena', 'markt', 'mtwhf', 'counter', '06:00', '14:30', 30],
  ['viktor', 'markt', 'mtwhf', 'bake', '02:00', '10:00', 30],
  ['olga', 'markt', 'mtwhf', 'counter', '09:30', '15:30'],
  ['mia', 'markt', 'th', 'cafe', '10:00', '16:00'],
  ['ali', 'markt', 'mtwfs', 'counter', '14:00', '20:00'],
  ['nora', 'markt', 'wfs', 'cafe', '10:00', '16:00'],
  ['tom', 'markt', 'mh', 'cafe', '10:00', '16:00'],
  ['tom', 'markt', 'u', 'counter', '10:00', '16:00'],
  ['sara', 'markt', 'twh', 'counter', '06:00', '12:00'],
  ['sara', 'markt', 's', 'counter', '07:00', '13:00'],
  ['sara', 'markt', 'u', 'counter', '08:00', '14:00'],
  ['jon', 'markt', 'mt', 'counter', '06:00', '14:00', 30],
  ['jon', 'markt', 'h', 'counter', '14:00', '20:00'],
  ['jon', 'markt', 'f', 'bake', '04:00', '10:00'],
  ['jon', 'markt', 'u', 'counter', '13:00', '19:00'],
  [null, 'markt', 's', 'counter', '12:00', '18:00'],
  [null, 'markt', 'u', 'cafe', '10:00', '16:00'],
];
const LINES: Readonly<Record<number, readonly Line[]>> = {
  [-2]: [...MARKT, ...WEST, NORA],
  [-1]: [...MARKT, ...WEST, NORA],
  0: [...MARKT, ...WEST, [null, 'markt', 's', 'counter', '12:00', '18:00']],
  // At the second shop next week is out already, with one shift to give away.
  1: [...DRAFT, ...WEST, [null, 'west', 's', 'counter', '16:00', '20:00']],
};
export const SHIFTS: readonly Shift[] = WEEKS.flatMap((week) =>
  LINES[week]!.flatMap(([who, place, days, job, from, to, pause = 0]) => [...days].map((day): Shift => ({ key: `${who ?? `gap-${place}`}${String(week)}${day}`, week, dow: DAYS.indexOf(day), place, who, job, from, to, pause }))),
);
export const isOut = (shift: Pick<Shift, 'week' | 'place'>): boolean => shift.week < 1 || shift.place === 'west';

/** Minutes since midnight of the shift's day; past midnight goes on counting. */
export const minutesOf = (clock: string): number => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
export interface Worked {
  in: number;
  out: number | null;
  pause: readonly [number, number] | null;
  /** Sent when the phone was heard again, so many minutes later. */
  late?: number;
  /** The whole shift was sent only then: minutes since midnight of its day. */
  sent?: number;
}
/** Shifts of last week that nobody clocked. */
export const UNCLOCKED: readonly string[] = ['tom-1f'];
/** What was not as the shift said, last week. */
const OTHER: Readonly<Record<string, Partial<Worked>>> = {
  'viktor-1m': { pause: null },
  // Until twenty past eight on Sunday, and back at six on Monday.
  'jon-2u': { in: minutesOf('13:00'), out: minutesOf('20:20'), pause: [minutesOf('16:00'), minutesOf('16:30')] },
  'jon-1m': { in: minutesOf('06:00'), out: minutesOf('14:00'), pause: [minutesOf('10:00'), minutesOf('10:33')] },
  'lena-1m': { in: minutesOf('06:20'), out: minutesOf('14:27'), pause: [minutesOf('11:00'), minutesOf('11:30')] },
  'olga-1m': { in: minutesOf('09:30'), out: minutesOf('15:10') },
  'tom-1m': { in: minutesOf('10:04'), out: minutesOf('16:04'), late: 66 },
  // Her phone found a signal again on the Saturday.
  'nora-1h': { sent: 2 * 1440 + minutesOf('09:41') },
  'nora-1f': { sent: 1440 + minutesOf('09:42') },
  'sara-1t': { in: minutesOf('06:31'), out: null },
  'ali-1s': { in: minutesOf('13:58'), out: null },
};
/** When somebody came and went: a few minutes around the shift, never the same few, and the same ones every time. */
export function workedOf(shift: Shift): Worked {
  const early = (shift.who!.length * 7 + shift.dow * 3) % 4;
  const from = minutesOf(shift.from);
  const to = minutesOf(shift.to) + (shift.to <= shift.from ? 1440 : 0);
  const half = from + Math.round((to - from) / 2 / 5) * 5;
  return { in: from - early, out: to - ((early + shift.dow) % 4), pause: shift.pause === 0 ? null : [half, half + shift.pause], ...(OTHER[shift.key] ?? {}) };
}

/** Last week, waiting for whoever leads there. */
export const CORRECTIONS = [
  { key: 'olga', shift: 'olga-1m', in: null, out: '15:30', pause: 0, state: 'applied', reason: told('Olga closed the counter', 'Olga hat die Theke zugemacht', 'Olga a fermé le comptoir', 'Olga zavírala prodejnu', 'Olga lukkede butikken', 'أغلقت أولغا المنضدة', '奥尔加负责关柜台', '奧爾加負責關櫃檯') },
  { key: 'jon', shift: 'jon-1m', in: null, out: '14:25', pause: 33, state: 'asked', reason: told('Waited for the late delivery', 'Auf die späte Lieferung gewartet', 'Attendu la livraison en retard', 'Čekání na opožděnou dodávku', 'Ventede på den sene levering', 'انتظرت التوصيلة المتأخرة', '等迟到的送货', '等遲到的送貨') },
  // The lead's own: somebody else decides it.
  { key: 'lena', shift: 'lena-1m', in: '05:55', out: null, pause: 30, state: 'asked', reason: told('My phone was empty', 'Mein Handy war leer', 'Mon téléphone était déchargé', 'Měla jsem vybitý telefon', 'Min telefon var løbet tør', 'كان هاتفي فارغ الشحن', '我的手机没电了', '我的手機沒電了') },
] as const;

/** Who would like what: always about shifts that are still to come. */
export const REQUESTS = [
  { kind: 'take', from: 'mia', at: 'west', shift: 'gap-west1s', other: null, state: 'asked' },
  { kind: 'take', from: 'rita', at: 'west', shift: 'gap-west1s', other: null, state: 'asked' },
  { kind: 'swap', from: 'ben', at: 'west', shift: 'ben1t', other: 'emmy1w', state: 'agreed' },
  // In the week it is added in, as long as the shift has not begun.
  { kind: 'swap', from: 'jon', at: 'markt', shift: 'jon0f', other: 'sara0s', state: 'agreed' },
] as const;

/** Away from this Monday to Wednesday of next week. Why is not said. */
export const AWAY = { who: 'nora', from: [0, 0], to: [1, 2] } as const;
export const CANNOT = [
  { who: 'tom', weekday: 'tue', from: null, to: null },
  { who: 'mia', weekday: 'mon', from: null, to: null },
  { who: 'sara', weekday: 'fri', from: '12:00', to: '20:00' },
] as const;
/** Changed after the week went out: what it was before, and a word from the lead. */
export const CHANGED = { shift: 'tom0f', was: ['11:00', '16:00'], note: told('The new coffee machine is here. I will show you at ten.', 'Die neue Kaffeemaschine ist da. Ich zeige sie Ihnen um zehn.', 'La nouvelle machine à café est là. Je vous la montre à dix heures.', 'Nový kávovar je tady. V deset vám ho ukážu.', 'Den nye kaffemaskine er her. Jeg viser dig den klokken ti.', 'وصلت آلة القهوة الجديدة. سأشرحها لك في العاشرة.', '新咖啡机到了。十点我教您用。', '新咖啡機到了。十點我教您用。') } as const;
