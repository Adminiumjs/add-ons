/**
 * The unit of an invoice line as the standard writes it: a code of UN/ECE
 * Recommendation 20 (with 21 for packaging, whose codes begin with X).
 *
 * An app stores a word: a code of its own list (`each`, `kg`), or what the
 * business typed (`Std.`, `m²`). The words known here are the ones Adminium's
 * own apps and add-ons write, and what the eight languages call the same
 * thing. A word that is not among them is NEVER taken for the nearest one, nor
 * for a piece: `unitCode` says `null`, and the invoice's check list names it.
 * A line without a unit is counted in "one", which is a code of its own.
 */

/** Each code, and the words it is written as. */
export const UNITS: Readonly<Record<string, readonly string[]>> = {
  // counted
  H87: ['each', 'ea', 'piece', 'pieces', 'pc', 'pcs', 'stück', 'stk', 'st', 'pièce', 'pièces', 'pce', 'kus', 'kusy', 'kusů', 'ks', 'styk', '个', '件', '個', 'قطعة'],
  PR: ['pair', 'pairs', 'paar', 'paire', 'paires', 'pár', 'páry', 'párů', 'par', '双', '雙', 'زوج'],
  SET: ['set', 'sets', 'jeu', 'jeux', 'sada', 'sady', 'sad', 'sæt', '套', '組', 'مجموعة'],
  XPK: ['pack', 'packs', 'package', 'packages', 'packung', 'packungen', 'paket', 'pakete', 'paquet', 'paquets', 'balení', 'pakke', 'pakker', '包', 'عبوة'],
  XBX: ['box', 'boxes', 'karton', 'kartons', 'boîte', 'boîtes', 'krabice', 'kasse', 'kasser', '箱', 'صندوق'],
  XRO: ['roll', 'rolls', 'rolle', 'rollen', 'rouleau', 'rouleaux', 'role', 'rulle', 'ruller', '卷', '捲', 'رول'],
  XST: ['sheet', 'sheets', 'blatt', 'feuille', 'feuilles', 'list', 'listy', 'listů', 'ark', '张', '張', 'ورقة'],
  LS: ['flat', 'flat rate', 'lump sum', 'pauschal', 'pauschale', 'psch', 'forfait', 'paušál', 'fast pris'],
  // time
  MIN: ['min', 'minute', 'minutes', 'minuten', 'minuta', 'minuty', 'minut', 'minutter', '分钟', '分鐘', 'دقيقة'],
  HUR: ['h', 'hr', 'hrs', 'hour', 'hours', 'std', 'stunde', 'stunden', 'heure', 'heures', 'hod', 'hodina', 'hodiny', 'hodin', 'timer', '小时', '小時', 'ساعة'],
  DAY: ['d', 'day', 'days', 'tag', 'tage', 'jour', 'jours', 'den', 'dny', 'dní', 'dag', 'dage', '天', 'يوم'],
  WEE: ['week', 'weeks', 'woche', 'wochen', 'semaine', 'semaines', 'týden', 'týdny', 'týdnů', 'uge', 'uger', '周', '週', 'أسبوع'],
  MON: ['month', 'months', 'monat', 'monate', 'mois', 'měsíc', 'měsíce', 'měsíců', 'måned', 'måneder', '月', '个月', '個月', 'شهر'],
  // weight
  GRM: ['g', 'gram', 'grams', 'gramm', 'gramme', 'grammes', 'gramy', 'gramů', '克', '公克', 'جرام'],
  KGM: ['kg', 'kilo', 'kilos', 'kilogram', 'kilograms', 'kilogramm', 'kilogramme', 'kilogrammes', 'kilogramy', 'kilogramů', '千克', '公斤', 'كيلوجرام'],
  TNE: ['t', 'tonne', 'tonnes', 'tonnen', 'tuna', 'tuny', 'tun', 'ton', '吨', '噸', 'طن'],
  // length, area, volume
  MMT: ['mm', 'millimetre', 'millimetres', 'millimeter', 'millimètre', 'millimètres', 'milimetr', '毫米', '公釐', 'مليمتر'],
  CMT: ['cm', 'centimetre', 'centimetres', 'centimeter', 'zentimeter', 'centimètre', 'centimètres', 'centimetr', '厘米', '公分', 'سنتيمتر'],
  MTR: ['m', 'metre', 'metres', 'meter', 'meters', 'mètre', 'mètres', 'metr', 'metry', 'metrů', 'lfm', '米', '公尺', 'متر'],
  KMT: ['km', 'kilometre', 'kilometres', 'kilometer', 'kilometers', 'kilomètre', 'kilomètres', 'kilometr', 'kilometry', 'kilometrů', '公里', 'كيلومتر'],
  MTK: ['m2', 'm^2', 'qm', 'sqm', 'square metre', 'square metres', 'square meter', 'square meters', 'quadratmeter', 'mètre carré', 'mètres carrés', 'metr čtvereční', 'kvadratmeter', '平方米', '平方公尺', 'متر مربع'],
  MTQ: ['m3', 'm^3', 'cbm', 'cubic metre', 'cubic metres', 'cubic meter', 'cubic meters', 'kubikmeter', 'mètre cube', 'mètres cubes', 'metr krychlový', '立方米', '立方公尺', 'متر مكعب'],
  MLT: ['ml', 'millilitre', 'millilitres', 'milliliter', 'milliliters', 'mililitr', 'mililitry', 'mililitrů', '毫升', 'مليلتر'],
  LTR: ['l', 'ltr', 'litre', 'litres', 'liter', 'liters', 'litr', 'litry', 'litrů', '升', '公升', 'لتر'],
};

const BY_WORD: ReadonlyMap<string, string> = new Map(Object.entries(UNITS).flatMap(([code, words]) => words.map((word): [string, string] => [word, code])));

/** What a line without a unit is counted in: "one". */
export const NO_UNIT = 'C62';

/** The code of a stored unit; `null` for a word nobody here knows. */
export function unitCode(unit: string): string | null {
  // `m²` reads as `m2`; `Std.` as `std`.
  const word = unit.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ').replace(/\.$/, '');
  return word === '' ? NO_UNIT : (BY_WORD.get(word) ?? null);
}
