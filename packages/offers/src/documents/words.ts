/** Every word a printed card or voucher carries, and every name a slot is shown under, in the eight languages. */
import type { LocalizedText } from '@adminium/add-on-contracts';

const L = ['en-US', 'de-DE', 'fr-FR', 'da-DK', 'cs-CZ', 'ar-EG', 'zh-CN', 'zh-TW'] as const;
const tr = (...words: string[]): LocalizedText => Object.fromEntries(L.map((tag, at) => [tag, words[at] as string])) as LocalizedText;

export const WORDS = {
  giftCard: tr('Gift card', 'Geschenkkarte', 'Carte cadeau', 'Gavekort', 'Dárková karta', 'بطاقة هدية', '礼品卡', '禮品卡'),
  giftCardStrip: tr('Gift card, receipt strip', 'Geschenkkarte, Bonstreifen', 'Carte cadeau, ticket', 'Gavekort, bonstrimmel', 'Dárková karta, účtenka', 'بطاقة هدية، شريط إيصال', '礼品卡（小票）', '禮品卡（收據）'),
  voucher: tr('Voucher', 'Gutschein', 'Bon', 'Voucher', 'Poukaz', 'قسيمة', '代金券', '兌換券'),
  voucherStrip: tr('Voucher, receipt strip', 'Gutschein, Bonstreifen', 'Bon, ticket', 'Voucher, bonstrimmel', 'Poukaz, účtenka', 'قسيمة، شريط إيصال', '代金券（小票）', '兌換券（收據）'),
  giftCardSheet: tr('Gift cards, sheet of 10', 'Geschenkkarten, Bogen mit 10', 'Cartes cadeaux, planche de 10', 'Gavekort, ark med 10', 'Dárkové karty, arch po 10', 'بطاقات هدايا، ورقة من 10', '礼品卡（每页 10 张）', '禮品卡（每頁 10 張）'),
  giftCardSheetOne: tr('Gift card, one on a sheet', 'Geschenkkarte, einzeln auf dem Bogen', 'Carte cadeau, une sur la planche', 'Gavekort, ét på arket', 'Dárková karta, jedna na archu', 'بطاقة هدية، واحدة على الورقة', '礼品卡（单张，整页排版）', '禮品卡（單張，整頁排版）'),
  pack: tr('Pack', 'Paket', 'Forfait', 'Klippekort', 'Balíček', 'باقة', '次卡', '次卡'),
  balanceOn: tr('Balance {amount} on {date}', 'Guthaben {amount} am {date}', 'Solde de {amount} au {date}', 'Saldo {amount} pr. {date}', 'Zůstatek {amount} ke dni {date}', 'الرصيد {amount} في {date}', '{date} 余额 {amount}', '{date} 餘額 {amount}'),
  useBy: tr('Use it by {date}', 'Einlösbar bis {date}', 'À utiliser avant le {date}', 'Bruges senest {date}', 'Využijte do {date}', 'تُستخدم قبل {date}', '请在 {date} 前使用', '請於 {date} 前使用'),
  usesLeft: tr('{left} of {total} uses left', 'Noch {left} von {total} Einlösungen', '{left} utilisations restantes sur {total}', '{left} af {total} klip tilbage', 'Zbývá {left} z {total} použití', 'متبقٍ {left} من {total} مرات استخدام', '剩余 {left} 次，共 {total} 次', '剩餘 {left} 次，共 {total} 次'),
  percentOff: tr('{n}% off', '{n} % Rabatt', '{n} % de remise', '{n} % rabat', 'Sleva {n} %', 'خصم {n}%', '{n}% 折扣', '{n}% 折扣'),
  validOnceActive: tr('Valid once activated at the counter', 'Gültig ab Aktivierung an der Kasse', 'Valable une fois activée en caisse', 'Gyldigt, når det er aktiveret ved kassen', 'Platí po aktivaci u pokladny', 'صالحة بعد تفعيلها عند الكاشير', '在收银台激活后有效', '於櫃檯啟用後有效'),
  show: tr('Show this code or its QR code at the counter.', 'Zeigen Sie diesen Code oder den QR-Code an der Kasse vor.', 'Présentez ce code ou son QR code en caisse.', 'Vis denne kode eller QR-koden ved kassen.', 'Tento kód nebo jeho QR kód ukažte u pokladny.', 'اعرض هذا الرمز أو رمز QR عند الكاشير.', '请在收银台出示此码或二维码。', '請在櫃檯出示此碼或 QR 碼。'),
  // Slots
  cards: tr('Cards', 'Karten', 'Cartes', 'Kort', 'Karty', 'البطاقات', '卡片', '卡片'),
  status: tr('Status', 'Status', 'Statut', 'Status', 'Stav', 'الحالة', '状态', '狀態'),
  balance: tr('Balance', 'Guthaben', 'Solde', 'Saldo', 'Zůstatek', 'الرصيد', '余额', '餘額'),
  faceHelp: tr('The value the card carries once it is sold: what is printed on it.', 'Der Wert, den die Karte nach dem Verkauf trägt: Er wird auf sie gedruckt.', 'La valeur que porte la carte une fois vendue : c’est ce qui y est imprimé.', 'Den værdi, kortet har, når det er solgt: det, der trykkes på det.', 'Hodnota, kterou karta ponese po prodeji: ta je na ní vytištěna.', 'القيمة التي تحملها البطاقة بعد بيعها: وهي ما يُطبع عليها.', '卡片售出后所含的金额，即印在卡上的金额。', '卡片售出後所含的金額，即印在卡上的金額。'),
  position: tr('Place on the sheet', 'Platz auf dem Bogen', 'Emplacement sur la planche', 'Plads på arket', 'Místo na archu', 'الموضع على الورقة', '在页面上的位置', '在頁面上的位置'),
  positionHelp: tr('Which of the ten places, 1 to 10, counted along each row from the top left.', 'Welcher der zehn Plätze, 1 bis 10, zeilenweise von oben links gezählt.', 'Lequel des dix emplacements, de 1 à 10, compté ligne par ligne depuis le coin supérieur gauche.', 'Hvilken af de ti pladser, 1 til 10, talt række for række fra øverste venstre hjørne.', 'Které z deseti míst, 1 až 10, počítáno po řádcích od levého horního rohu.', 'أيّ المواضع العشرة، من 1 إلى 10، تُعدّ صفًا صفًا بدءًا من أعلى اليسار.', '十个位置中的哪一个（1 到 10，从左上角起逐行计数）。', '十個位置中的哪一個（1 到 10，從左上角起逐列計數）。'),
  code: tr('Code', 'Code', 'Code', 'Kode', 'Kód', 'الرمز', '卡号', '卡號'),
  qr: tr('QR code', 'QR-Code', 'QR code', 'QR-kode', 'QR kód', 'رمز QR', '二维码', 'QR 碼'),
  amount: tr('Amount', 'Betrag', 'Montant', 'Beløb', 'Částka', 'المبلغ', '金额', '金額'),
  useBySlot: tr('Use it by', 'Einlösbar bis', 'À utiliser avant le', 'Bruges senest', 'Využijte do', 'تُستخدم قبل', '有效期至', '有效期限'),
  first: tr('First print', 'Erstdruck', 'Première impression', 'Første udskrift', 'První tisk', 'الطباعة الأولى', '首次打印', '首次列印'),
  firstHelp: tr('Set for the print made when the card is issued: it shows the amount, not a balance on a day.', 'Für den Druck bei der Ausstellung der Karte: zeigt den Betrag, nicht ein Guthaben an einem Tag.', 'Pour l’impression faite à l’émission de la carte : affiche le montant, et non un solde à une date.', 'Angives ved udskriften, når kortet udstedes: viser beløbet, ikke en saldo på en dag.', 'Nastaveno při tisku při vystavení karty: zobrazí částku, nikoli zůstatek k určitému dni.', 'تُضبط للطباعة عند إصدار البطاقة: تعرض المبلغ لا الرصيد في يوم معيّن.', '发卡时打印使用：显示金额，而非某日余额。', '發卡時列印使用：顯示金額，而非某日餘額。'),
  printedAt: tr('Printed on', 'Gedruckt am', 'Imprimé le', 'Udskrevet den', 'Vytištěno dne', 'تاريخ الطباعة', '打印日期', '列印日期'),
  name: tr('What it is called', 'Bezeichnung', 'Intitulé', 'Betegnelse', 'Název', 'الاسم', '名称', '名稱'),
  worth: tr('Worth', 'Wert', 'Valeur', 'Værdi', 'Hodnota', 'القيمة', '面值类型', '面值類型'),
  value: tr('Value', 'Wert', 'Valeur', 'Værdi', 'Hodnota', 'القيمة', '面值', '面值'),
  usesLeftSlot: tr('Uses left', 'Verbleibende Einlösungen', 'Utilisations restantes', 'Klip tilbage', 'Zbývající použití', 'مرات الاستخدام المتبقية', '剩余次数', '剩餘次數'),
  usesTotal: tr('Uses in all', 'Einlösungen insgesamt', 'Utilisations au total', 'Klip i alt', 'Použití celkem', 'إجمالي مرات الاستخدام', '总次数', '總次數'),
} as const;

export type Word = keyof typeof WORDS;
export const RTL = new Set(['ar-EG']);
/** The language a document is drawn in: the subject's own, when it is one of the eight. */
export const localeOf = (asked: string): (typeof L)[number] => L.find((tag) => tag === asked) ?? L.find((tag) => tag.slice(0, 2) === asked.slice(0, 2)) ?? 'en-US';
export const say = (word: Word, locale: string, places: Readonly<Record<string, string>> = {}): string => WORDS[word][localeOf(locale)].replace(/\{(\w+)\}/g, (_all, name: string) => places[name] ?? '');
