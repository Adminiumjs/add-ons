/**
 * WHAT HAPPENS IN THE SAMPLE: an invented firm that brings vegetable boxes to
 * its customers with two vans. The towns are real, the streets in them, the
 * people and the firms are not. No mail address is one anybody has, and the
 * telephone numbers are of the range kept for films.
 */
export type Words = Record<string, string>;
const w = (en: string, de: string, fr: string, cs: string, da: string, cn: string, tw: string, ar: string): Words => ({ 'en-US': en, 'de-DE': de, 'fr-FR': fr, 'cs-CZ': cs, 'da-DK': da, 'zh-CN': cn, 'zh-TW': tw, 'ar-EG': ar });

export const SHOP = { name: 'Sollinger Kiste', phone: '030 23125 110', mail: 'hello@sollinger-kiste.example.com' };
export const OFFICE = 'Hanna Vogt';
/** Nobody can sign in as one of them: their accounts are as invented as they are. */
export const DRIVERS = {
  emre: { name: 'Emre Yilmaz', phone: '0171 39200 01' },
  ruth: { name: 'Ruth Adler', phone: '0171 39200 02' },
  piet: { name: 'Piet Maas', phone: '0171 39200 03' },
} as const;
export type Driver = keyof typeof DRIVERS;
export const accountOf = (who: Driver): string => `sample-${who}`;

export type Van = 'green' | 'white';
export const VANS: Record<Van, { name: Words; plate: string; heavy: boolean; most: number; inspection: number; service: number }> = {
  green: { name: w('Green van', 'Grüner Transporter', 'Camionnette verte', 'Zelená dodávka', 'Grøn varevogn', '绿色货车', '綠色貨車', 'الفان الأخضر'), plate: 'SAMPLE 101', heavy: true, most: 26, inspection: 9, service: 54 },
  white: { name: w('White van', 'Weißer Transporter', 'Camionnette blanche', 'Bílá dodávka', 'Hvid varevogn', '白色货车', '白色貨車', 'الفان الأبيض'), plate: 'SAMPLE 102', heavy: false, most: 24, inspection: 187, service: 96 },
};
export const FAULTS = {
  door: w('Sliding door sticks', 'Schiebetür klemmt', 'La porte coulissante coince', 'Posuvné dveře se zadrhávají', 'Skydedøren binder', '侧滑门卡住', '側滑門卡住', 'الباب المنزلق يعلق'),
  light: w('Left rear light is out', 'Rücklicht links ist aus', 'Le feu arrière gauche est éteint', 'Nesvítí levé zadní světlo', 'Venstre baglygte er gået ud', '左后灯不亮', '左後燈不亮', 'الضوء الخلفي الأيسر لا يعمل'),
  lightFixed: w('New bulb, done in the yard.', 'Neue Birne, auf dem Hof erledigt.', 'Ampoule neuve, posée dans la cour.', 'Nová žárovka, hotovo na dvoře.', 'Ny pære, ordnet i gården.', '已在院内更换新灯泡。', '已在院內更換新燈泡。', 'لمبة جديدة، تم التركيب في الساحة.'),
};

export const NAMES = {
  north: w('North', 'Nord', 'Nord', 'Sever', 'Nord', '北线', '北線', 'الشمال'),
  south: w('South', 'Süd', 'Sud', 'Jih', 'Syd', '南线', '南線', 'الجنوب'),
  extra: w('Extra round', 'Zusatztour', 'Tournée en plus', 'Jízda navíc', 'Ekstra tur', '加开路线', '加開路線', 'جولة إضافية'),
};

export const GOODS = {
  big: w('Large vegetable box', 'Große Gemüsekiste', 'Grand panier de légumes', 'Velká zeleninová bedýnka', 'Stor grøntsagskasse', '大份蔬菜箱', '大份蔬菜箱', 'صندوق خضار كبير'),
  small: w('Small vegetable box', 'Kleine Gemüsekiste', 'Petit panier de légumes', 'Malá zeleninová bedýnka', 'Lille grøntsagskasse', '小份蔬菜箱', '小份蔬菜箱', 'صندوق خضار صغير'),
  bread: w('Bread', 'Brot', 'Pain', 'Chléb', 'Brød', '面包', '麵包', 'خبز'),
  eggs: w('Eggs (10)', 'Eier (10)', 'Œufs (10)', 'Vejce (10)', 'Æg (10)', '鸡蛋（10 枚）', '雞蛋（10 顆）', 'بيض (10)'),
  juice: w('Apple juice, 1 l', 'Apfelsaft, 1 l', 'Jus de pomme, 1 l', 'Jablečný mošt, 1 l', 'Æblemost, 1 l', '苹果汁，1 升', '蘋果汁，1 公升', 'عصير تفاح، 1 لتر'),
  potatoes: w('Potatoes, 2 kg', 'Kartoffeln, 2 kg', 'Pommes de terre, 2 kg', 'Brambory, 2 kg', 'Kartofler, 2 kg', '土豆，2 公斤', '馬鈴薯，2 公斤', 'بطاطس، 2 كغ'),
  cheese: w('Goat’s cheese', 'Ziegenkäse', 'Fromage de chèvre', 'Kozí sýr', 'Gedeost', '山羊奶酪', '山羊乳酪', 'جبن ماعز'),
  honey: w('Honey', 'Honig', 'Miel', 'Med', 'Honning', '蜂蜜', '蜂蜜', 'عسل'),
  apples: w('Crate of apples', 'Kiste Äpfel', 'Cagette de pommes', 'Přepravka jablek', 'Kasse æbler', '苹果一箱', '蘋果一箱', 'صندوق تفاح'),
  leeks: w('Crate of leeks', 'Kiste Lauch', 'Cagette de poireaux', 'Přepravka pórku', 'Kasse porrer', '大葱一箱', '大蔥一箱', 'صندوق كراث'),
} as const;
export type Good = keyof typeof GOODS;

export const SAID = {
  bell: w('Ring twice, the bell is quiet', 'Zweimal klingeln, die Klingel ist leise', 'Sonner deux fois, la sonnette est faible', 'Zvoňte dvakrát, zvonek je tichý', 'Ring to gange, klokken er svag', '请按两次门铃，铃声较轻', '請按兩次門鈴，鈴聲較小', 'اضغط الجرس مرتين، فصوته ضعيف'),
  garage: w('You can leave it at the garage', 'Darf an der Garage stehen bleiben', 'Vous pouvez le laisser au garage', 'Můžete to nechat u garáže', 'Må gerne stilles ved garagen', '可以放在车库旁', '可以放在車庫旁', 'يمكن تركه عند المرآب'),
  common: w(
    'Please bring it to the common room on the second floor. Use the entrance in the yard beside the bicycle shed, because the front door is locked after four, and put the crates on the long table at the window.',
    'Bitte in den Gemeinschaftsraum im zweiten Stock bringen. Den Eingang im Hof neben dem Fahrradschuppen nehmen, denn die Haustür ist ab vier Uhr zu, und die Kisten auf den langen Tisch am Fenster stellen.',
    'Merci de monter le tout à la salle commune, au deuxième étage. Passez par la cour, à côté de l’abri à vélos, car la porte d’entrée est fermée après quatre heures, et posez les cagettes sur la grande table près de la fenêtre.',
    'Prosíme doneste do společenské místnosti ve druhém patře. Použijte vchod ze dvora vedle přístřešku na kola, protože hlavní dveře se po čtvrté zamykají, a přepravky položte na dlouhý stůl u okna.',
    'Bær det venligst op i fælleslokalet på anden sal. Brug indgangen i gården ved siden af cykelskuret, for hoveddøren er låst efter klokken fire, og stil kasserne på det lange bord ved vinduet.',
    '请送到三楼的公共活动室。请走院内自行车棚旁的入口，因为正门四点以后会上锁，并把箱子放在窗边的长桌上。',
    '請送到三樓的交誼廳。請走院內自行車棚旁的入口，因為正門四點以後會上鎖，並把箱子放在窗邊的長桌上。',
    'يرجى إيصالها إلى القاعة المشتركة في الطابق الثاني. استخدموا المدخل من الفناء بجانب مظلة الدراجات، لأن الباب الأمامي يُغلق بعد الرابعة، وضعوا الصناديق على الطاولة الطويلة عند النافذة.',
  ),
  bench: w('Under the bench beside the door', 'Unter der Bank neben der Tür', 'Sous le banc à côté de la porte', 'Pod lavičkou vedle dveří', 'Under bænken ved siden af døren', '门边的长凳下', '門邊的長凳下', 'تحت المقعد بجانب الباب'),
  moved: w('Another name is on the bell', 'Am Klingelschild steht ein anderer Name', 'Un autre nom figure sur la sonnette', 'Na zvonku je jiné jméno', 'Der står et andet navn på dørklokken', '门铃上是别人的名字', '門鈴上是別人的名字', 'الاسم على الجرس مختلف'),
  notOrdered: w('Says they cancelled it last week', 'Sagt, es sei vorige Woche abbestellt worden', 'Dit l’avoir annulé la semaine dernière', 'Říká, že to minulý týden zrušili', 'Siger, at det blev afbestilt i sidste uge', '说上周已经取消了', '說上週已經取消了', 'يقول إنه ألغى الطلب الأسبوع الماضي'),
  wrongDoor: w('That was the door beside it', 'Das war die Tür daneben', 'C’était la porte d’à côté', 'To byly vedlejší dveře', 'Det var døren ved siden af', '那是隔壁的门', '那是隔壁的門', 'كان ذلك الباب المجاور'),
  gate: w('The gate was locked', 'Das Tor war abgeschlossen', 'Le portail était fermé à clé', 'Brána byla zamčená', 'Porten var låst', '大门锁着', '大門鎖著', 'كانت البوابة مقفلة'),
  crushed: w('The box was crushed on the way', 'Die Kiste wurde unterwegs eingedrückt', 'La caisse a été écrasée en route', 'Bedýnka se cestou promáčkla', 'Kassen blev trykket på vejen', '箱子在途中被压坏', '箱子在途中被壓壞', 'انضغط الصندوق في الطريق'),
};

/* ── where ───────────────────────────────────────────────────────────── */

/** The middle of each town as Adminium's own list of places has it, by its number there, and every address stands within a kilometre or so of it. */
export const TOWNS: Record<string, { town: string; id: number; lat: number; lng: number }> = {
  '37170': { town: 'Uslar', id: 2818094, lat: 51.6569, lng: 9.63501 },
  '37194': { town: 'Bodenfelde', id: 2947139, lat: 51.64044, lng: 9.55569 },
  '37181': { town: 'Hardegsen', id: 2910663, lat: 51.65227, lng: 9.8305 },
  '37186': { town: 'Moringen', id: 2869257, lat: 51.69915, lng: 9.87107 },
  '37139': { town: 'Adelebsen', id: 2959548, lat: 51.58272, lng: 9.75461 },
  '37586': { town: 'Dassel', id: 2938813, lat: 51.80179, lng: 9.68904 },
  '37176': { town: 'Nörten-Hardenberg', id: 2861817, lat: 51.62878, lng: 9.93593 },
};
export const DEPOT = { name: 'Uslar', line1: 'Alte Kelterei 1', postcode: '37170', town: 'Uslar', country: 'DE', lat: 51.6641, lng: 9.6282 };
/** A made-up address has a made-up place: the same for one street in one town, a few steps on for each number. */
export function pinOf(line1: string, postcode: string): { lat: number; lng: number } {
  const middle = TOWNS[postcode]!;
  const [, street = line1, number = '1'] = /^(.*?) (\d+)$/.exec(line1) ?? [];
  const hash = [...`${postcode}${street}`].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 100_003, 7);
  const [turn, far] = [(hash % 360) * (Math.PI / 180), 0.0025 + (hash % 89) / 12_000];
  const on = Number(number) / 9000;
  const six = (value: number): number => Math.round(value * 1e6) / 1e6;
  return { lat: six(middle.lat + Math.sin(turn) * far + on * 0.6), lng: six(middle.lng + Math.cos(turn) * far * 1.6 + on) };
}

/* ── the stops ───────────────────────────────────────────────────────── */

/** How a stop ended, or that it has not. `ago`: minutes before the sample is added; on a day long past, minutes after the van left. */
export type End =
  | { how: 'door' | 'neighbour' | 'counter'; at: number; to?: string; heard?: number; lacks?: { good: Good; amount: number } }
  | { how: 'left'; at: number; place?: 'garage' | 'terrace' | 'shed'; where?: Words }
  | { how: 'failed'; at: number; reason: string; note?: Words; then?: { how: 'door' | 'counter'; at: number } | 'cancelled' }
  /** Handed over, and taken back by its driver a few minutes later. */
  | { how: 'doubt'; at: number; back: number; words: Words };
export interface Stop {
  name: string;
  line1: string;
  postcode: string;
  /** The number of the order. */
  ref: string;
  things: readonly (readonly [number, Good])[];
  /** Hours of the day, where a time was agreed; for the round on the road, hours from now. */
  window?: readonly [number, number];
  note?: Words;
  open?: string;
  mail?: false;
  phone?: false;
  end?: End;
  called?: true;
  onWay?: true;
  pin?: 'town' | 'none';
  /** For a stop that waits: the days until the day it is wished for. */
  day?: 'next' | 'later';
}
const things = (said: string): Stop['things'] => said.split(' ').map((one) => one.split('*') as [string, Good]).map(([count, good]) => [Number(count), good] as const);
const stop = (name: string, line1: string, postcode: string, ref: number | string, said: string, more: Partial<Stop> = {}): Stop => ({ name, line1, postcode, ref: String(ref), things: things(said), ...more });
const door = (at: number, to?: string): Pick<Stop, 'end'> => ({ end: { how: 'door', at, ...(to === undefined ? {} : { to }) } });

/** On the road: eleven answered for, one the driver is on the way to, twelve still to come. */
export const NORTH_LEFT = 330;
export const NORTH: readonly Stop[] = [
  stop('Greta Feldhus', 'Salbeiweg 3', '37170', 1021, '1*small 1*bread', door(312)),
  stop('Familie Osterkamp', 'Salbeiweg 18', '37170', 1022, '1*big 1*eggs', door(289)),
  stop('Nils Brackmann', 'Minzweg 5', '37194', 1024, '1*small', { end: { how: 'left', at: 261, place: 'garage' } }),
  stop('Hofladen Kettler', 'Am Kressebach 1', '37194', 1025, '4*apples', { mail: false, open: '46.00', ...door(224, 'Herr Tiede') }),
  stop('Sofie Lindhorst', 'Kornradenweg 9', '37194', 1026, '1*small 1*cheese', door(190)),
  stop('Familie Özkan', 'Thymianweg 12', '37170', 1028, '1*big 6*juice', door(158)),
  stop('Tom Reinders', 'Thymianweg 31', '37170', 1029, '1*small 1*honey', { end: { how: 'left', at: 120, where: SAID.bench } }),
  stop('Jana Pohl', 'Erbsenpfad 4', '37170', 1031, '1*small 1*bread', { end: { how: 'failed', at: 91, reason: 'nobody_there' } }),
  stop('Familie Reuter', 'Erbsenpfad 22', '37170', 1033, '1*big 1*potatoes', { end: { how: 'neighbour', at: 75, to: 'Herr Kolbe', heard: 48 } }),
  stop('Karin Stolte', 'Bohnenstieg 6', '37170', 1035, '1*small 1*eggs', door(38)),
  stop('Kita Regenbogen', 'Lerchenbogen 2', '37170', 1036, '3*apples 2*potatoes', { mail: false, ...door(9, 'Frau Senger') }),
  stop('Anna Berger', 'Ahornbogen 7', '37170', 1042, '1*big 1*eggs 6*juice', { note: SAID.bell, onWay: true }),
  stop('Oliver Brandt', 'Dinkelbogen 15', '37170', 1047, '1*small 1*bread', { note: SAID.garage }),
  stop('Café Morgenrot', 'Alte Kelterei 3', '37170', 1048, '3*apples 1*leeks', { mail: false, open: '38.40' }),
  stop('Mira Novak', 'Am Bienenstand 11', '37170', 1051, '1*small 1*bread', { window: [0, 2] }),
  stop('Yusuf Demir', 'Möhrenkamp 8', '37170', 1053, '1*big', { phone: false }),
  stop('Peter Lang', 'Möhrenkamp 27', '37170', 1039, '1*big 1*honey', { called: true }),
  stop('Familie Sander', 'Am Schlehenhang 5', '37181', 1055, '1*big 1*eggs 1*bread', { window: [1, 3] }),
  stop('Ida Wessel', 'Zum Apfelgarten 14', '37181', 1056, '1*small'),
  stop('Teestube Sandkorn', 'Mühlgrabenstieg 1', '37181', 1057, '1*apples 6*juice', { mail: false }),
  stop('Bruno Falk', 'Mühlgrabenstieg 19', '37181', 1058, '1*small 1*cheese', { window: [1, 3] }),
  stop('Hanne Dierks', 'Rhabarberweg 3', '37181', 1059, '1*small 1*bread'),
  stop('Familie Kowalski', 'Selleriestieg 10', '37170', 1061, '1*big 1*eggs', { window: [2, 4] }),
  stop('Genossenschaft für gemeinsames Wohnen am Sollingrand Uslar eG', 'Bürgermeister-Quittenbaum-Chaussee 118', '37170', 1060, '2*big 12*juice 5*potatoes', { mail: false, note: SAID.common }),
];

/** Back in the yard: two not delivered, one that lacked two bottles, one its driver took back, one the office had called back. */
export const SOUTH_LEFT = 352;
export const SOUTH_BACK = 52;
export const SOUTH: readonly Stop[] = [
  stop('Paula Ahlborn', 'Selleriestieg 7', '37139', 1062, '1*small', door(331)),
  stop('Henrik Nolte', 'Pastinakenweg 12', '37139', 1063, '1*big 1*eggs', door(316)),
  stop('Svea Fricke', 'Salbeiweg 22', '37139', 1064, '1*small 1*bread', door(301)),
  stop('Lukas Wedekind', 'Lerchenbogen 27', '37139', 1065, '1*big', door(284)),
  stop('Marta Kahle', 'Am Rübenacker 32', '37139', 1066, '1*small 1*cheese', { end: { how: 'left', at: 268, place: 'terrace' } }),
  stop('Jonte Bode', 'Minzweg 30', '37176', 1067, '1*big 6*juice', { end: { how: 'failed', at: 247, reason: 'refused', note: SAID.notOrdered } }),
  stop('Elif Carstens', 'Kornradenweg 4', '37176', 1068, '1*small 1*potatoes', door(231)),
  stop('Karl Ebeling', 'Bohnenstieg 9', '37176', 1069, '1*small', door(214)),
  stop('Rieke Probst', 'Möhrenkamp 14', '37176', 1070, '1*big 1*eggs', { end: { how: 'doubt', at: 199, back: 192, words: SAID.wrongDoor } }),
  stop('Anton Uhde', 'Thymianweg 25', '37176', 1071, '1*small 1*bread', { end: { how: 'neighbour', at: 183, to: 'Frau Gerke' } }),
  stop('Selma Quast', 'Dinkelbogen 29', '37186', 1072, '1*big 6*juice', { end: { how: 'door', at: 162, lacks: { good: 'juice', amount: 2 } } }),
  stop('Gero Lohse', 'Erbsenpfad 34', '37186', 1073, '1*small 1*honey', { end: { how: 'failed', at: 146, reason: 'wrong_address', note: SAID.moved } }),
  stop('Tilda Hillebrecht', 'Am Bienenstand 6', '37186', 1074, '1*big 1*potatoes', { end: { how: 'left', at: 129, place: 'shed' } }),
  stop('Malik Jordan', 'Ahornbogen 19', '37186', 1075, '1*small 1*eggs', { called: true }),
  stop('Wiebke Rust', 'Rhabarberweg 28', '37186', 1076, '1*small', door(101)),
  stop('Ole Schaper', 'Zum Apfelgarten 21', '37186', 1077, '1*big 1*bread', door(84)),
];

/** The next day the vans go out: put together so far, with nobody to drive it and in the order the orders came. */
export const NEXT: readonly Stop[] = [
  stop('Britta Holst', 'Pastinakenweg 6', '37170', 1084, '1*small', { window: [8, 10] }),
  stop('Familie Winkler', 'Minzweg 17', '37194', 1088, '1*small 1*cheese'),
  stop('Lotte Specht', 'Bohnenstieg 25', '37139', 1091, '1*big', { window: [10, 12] }),
  stop('Familie Ehlers', 'Pastinakenweg 21', '37170', 1085, '1*big'),
  stop('Jan Mertens', 'Am Kressebach 12', '37194', 1089, '1*big 6*juice'),
  stop('Ralf Kessler', 'Selleriestieg 4', '37139', 1092, '1*small 1*bread'),
  stop('Cem Aksoy', 'Rhabarberweg 14', '37170', 1086, '1*small 1*bread', { window: [8, 10] }),
  stop('Hofcafé Drei Birnen', 'Kornradenweg 2', '37194', 1090, '1*small 1*potatoes', { mail: false, open: '27.60' }),
  stop('Familie Nguyen', 'Thymianweg 8', '37139', 1093, '1*big 1*eggs'),
  stop('Swantje Rabe', 'Am Schlehenhang 16', '37181', 1094, '1*small 1*cheese', { window: [9, 11] }),
  stop('Doris Pape', 'Lerchenbogen 9', '37170', 1087, '1*big 1*eggs'),
  stop('Uwe Tiedemann', 'Zum Apfelgarten 3', '37181', 1095, '1*big 6*juice', { window: [11, 13] }),
];

export const WAITING: readonly Stop[] = [
  stop('Friedel Ahrens', 'Salbeiweg 27', '37139', 1096, '1*small', { day: 'next' }),
  stop('Merle Bischoff', 'Ahornbogen 30', '37139', 1097, '1*big 1*eggs', { day: 'next' }),
  stop('Familie Çelik', 'Minzweg 41', '37170', 1098, '1*small 1*bread', { day: 'next' }),
  stop('Hartmut Dreyer', 'Erbsenpfad 13', '37170', 1099, '1*big', { day: 'next', pin: 'town' }),
  stop('Ina Eggers', 'Am Rübenacker 5', '37170', 1100, '1*small 1*cheese', { day: 'next' }),
  stop('Weinstube Rebgarten', 'Alte Kelterei 12', '37176', 1101, '2*apples 1*leeks', { day: 'next', mail: false }),
  stop('Joost Fehling', 'Dinkelbogen 2', '37176', 1102, '1*small', { day: 'next' }),
  stop('Mona Grewe', 'Lerchenbogen 33', '37181', 1103, '1*small 1*potatoes', { day: 'next', pin: 'none' }),
  stop('Familie Hoang', 'Möhrenkamp 16', '37181', 1104, '1*big 6*juice', { day: 'next' }),
  stop('Sigrid Janssen', 'Thymianweg 40', '37194', 1105, '1*small', { day: 'next', window: [9, 12] }),
  stop('Pavel Kučera', 'Bohnenstieg 11', '37194', 1106, '1*big', { day: 'next' }),
  stop('Anke Lüders', 'Am Bienenstand 20', '37170', 1107, '1*small 1*bread', { day: 'later' }),
  stop('Familie Mönch', 'Pastinakenweg 35', '37170', 1108, '1*big 1*eggs', { day: 'later', pin: 'town' }),
  stop('Rosa Nehring', 'Selleriestieg 28', '37176', 1109, '1*small', { day: 'later' }),
  stop('Kita Kleine Füchse', 'Kornradenweg 24', '37181', 1110, '4*apples 1*potatoes', { day: 'later', mail: false }),
  stop('Detlef Orth', 'Rhabarberweg 19', '37186', 1111, '1*small', { day: 'later', pin: 'none' }),
  stop('Samira Haddad', 'Am Schlehenhang 7', '37186', 1112, '1*big', { day: 'later', window: [14, 17] }),
  stop('Familie Petzold', 'Mühlgrabenstieg 22', '37586', 1113, '1*big 1*honey', { day: 'later', pin: 'town' }),
];

/* ── the rounds of the last two weeks ────────────────────────────────── */

const FIRST = ['Jasper', 'Leyla', 'Theo', 'Imke', 'Nora', 'Emil', 'Frida', 'Arne', 'Hilde', 'Bela', 'Carla', 'Dario', 'Edda', 'Falko', 'Gesa', 'Hauke', 'Ilka', 'Jule', 'Knut', 'Lene', 'Milan', 'Neele', 'Onno'];
const LAST = ['Ahlborn', 'Bruns', 'Drewes', 'Gerke', 'Ilse', 'Meinecke', 'Oppermann', 'Thies', 'Voges', 'Zapf', 'Yildiz', 'Klages', 'Helms', 'Warnecke', 'Sievers', 'Timm', 'Lüdecke', 'Harms', 'Pagel'];
const STREETS = ['Ahornbogen', 'Dinkelbogen', 'Am Bienenstand', 'Mühlgrabenstieg', 'Zum Apfelgarten', 'Lerchenbogen', 'Am Schlehenhang', 'Kornradenweg', 'Minzweg', 'Am Kressebach', 'Salbeiweg', 'Möhrenkamp', 'Erbsenpfad', 'Am Rübenacker', 'Bohnenstieg', 'Thymianweg', 'Pastinakenweg', 'Rhabarberweg', 'Selleriestieg'];
const SETS = ['1*small', '1*big', '1*small 1*bread', '1*big 1*eggs', '1*small 1*cheese', '1*big 6*juice'];
const CODES = Object.keys(TOWNS);

/** Which day a round of the past was on: so many days before, or a weekday of the last week or the one before (0 is Monday). */
export type Past = { before: 'yesterday' | 'weekBeforeNext' | 'weekBefore' } | { week: -1 | -2; weekday: number };
export interface OldRound {
  key: string;
  name: keyof typeof NAMES;
  when: Past;
  driver: Driver;
  van: Van;
  stops: readonly Stop[];
}
let [made, order] = [0, 900];
/** A round of so many stops, all handed over but those that say something else; the numbers count from one. */
function past(key: string, name: keyof typeof NAMES, when: Past, driver: Driver, van: Van, count: number, ends: Record<number, Partial<Stop>> = {}): OldRound {
  const stops = Array.from({ length: count }, (_, at) => {
    made += 1;
    order += 1;
    const street = STREETS[(made * 5) % STREETS.length]!;
    return stop(`${FIRST[made % FIRST.length]!} ${LAST[(made * 4 + Math.floor(made / 23)) % LAST.length]!}`, `${street} ${String(1 + ((made * 7) % 39))}`, CODES[(Math.floor(at / 4) + made) % CODES.length === 5 ? 0 : (Math.floor(at / 4) + key.length) % 5]!, order, SETS[made % SETS.length]!, { ...door(18 + at * 21), ...(at % 3 === 1 ? { window: [8 + Math.floor((at * 21) / 60), 10 + Math.floor((at * 21) / 60)] as const } : {}), ...ends[at + 1] });
  });
  return { key, name, when, driver, van, stops };
}
/** Every reason a van comes back with something, and what became of it: nothing of it waits for anybody. */
export const PAST: readonly OldRound[] = [
  past('older', 'south', { week: -2, weekday: 3 }, 'piet', 'white', 12, { 4: { end: { how: 'failed', at: 92, reason: 'damaged', note: SAID.crushed, then: 'cancelled' } } }),
  past('old', 'north', { week: -2, weekday: 5 }, 'emre', 'green', 12, { 7: { end: { how: 'failed', at: 150, reason: 'no_access', note: SAID.gate, then: { how: 'door', at: 262 } } } }),
  past('last', 'south', { week: -1, weekday: 1 }, 'ruth', 'white', 12, { 11: { end: { how: 'failed', at: 244, reason: 'out_of_time', then: { how: 'counter', at: 1530 } } }, 5: { end: undefined, called: true } }),
  past('weekBefore', 'north', { before: 'weekBefore' }, 'emre', 'green', 13, { 3: { end: { how: 'left', at: 66, place: 'garage' } } }),
  past('weekBeforeNext', 'south', { before: 'weekBeforeNext' }, 'ruth', 'white', 14, { 6: { end: { how: 'neighbour', at: 124, to: 'Frau Timm' } } }),
  past('yesterday', 'north', { before: 'yesterday' }, 'emre', 'green', 14, { 9: { end: { how: 'left', at: 188, place: 'terrace' } } }),
];
