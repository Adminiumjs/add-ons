/**
 * The slots `invoice@4` added: what an e-invoice asks for beside the
 * customer's address, a price finer than the currency's own coins, a tax
 * worked out once for each rate, and a credit note that takes back a part of
 * an invoice at the rates it was charged at.
 *
 * All optional, so a profile mapped before they existed draws as it did.
 */
import type { LocalizedText, OutlineSlot } from '@adminium/add-on-host/contracts';

import { CREDITS } from './kinds-vat.ts';

const inEight = ([en, de, fr, cs, da, zhCN, zhTW, ar]: readonly [string, string, string, string, string, string, string, string]): LocalizedText => ({
  'en-US': en,
  'de-DE': de,
  'fr-FR': fr,
  'cs-CZ': cs,
  'da-DK': da,
  'zh-CN': zhCN,
  'zh-TW': zhTW,
  'ar-EG': ar,
});

/** A line's price with more places than the currency has: diesel at 1.5290 a litre. */
export const LINE_PRICE: NonNullable<OutlineSlot['columns']>[number] = {
  id: 'price',
  label: inEight(['Exact price', 'Genauer Preis', 'Prix exact', 'Přesná cena', 'Nøjagtig pris', '精确单价', '精確單價', 'السعر الدقيق']),
  type: 'text',
  required: false,
};

export const TAX_BY: OutlineSlot = {
  id: 'taxBy',
  label: inEight(['How the tax is worked out', 'So wird die Steuer berechnet', 'Mode de calcul de la taxe', 'Způsob výpočtu daně', 'Sådan beregnes afgiften', '税额计算方式', '稅額計算方式', 'طريقة حساب الضريبة']),
  help: inEight([
    'rate: once for each tax rate, from all its lines together. Empty: line by line, and the lines added up.',
    'rate: einmal je Steuersatz, aus allen seinen Positionen zusammen. Leer: je Position, und dann zusammengezählt.',
    'rate : une fois par taux, sur l’ensemble de ses lignes. Vide : ligne par ligne, puis additionné.',
    'rate: jednou za každou sazbu, ze všech jejích položek dohromady. Prázdné: po položkách a pak sečteno.',
    'rate: én gang for hver sats, af alle dens linjer tilsammen. Tomt: linje for linje og så lagt sammen.',
    'rate：按每个税率对其所有行合计计算一次。留空：逐行计算后相加。',
    'rate：按每個稅率對其所有列合計計算一次。留空：逐列計算後相加。',
    'rate: مرة واحدة لكل نسبة، من جميع بنودها معًا. فارغ: بندًا بندًا ثم تُجمع.',
  ]),
  type: 'text',
  required: false,
};

export const BUYER_REFERENCE: OutlineSlot = {
  id: 'buyerReference',
  label: inEight(['Buyer reference', 'Leitweg-ID oder Käuferreferenz', 'Référence de l’acheteur', 'Reference kupujícího', 'Køberreference', '买方参考', '買方參考', 'مرجع المشتري']),
  help: inEight([
    'What the customer uses to route the invoice inside their house. For an authority in Germany, the Leitweg-ID.',
    'Womit der Kunde die Rechnung im eigenen Haus zuordnet. Bei einer Behörde die Leitweg-ID.',
    'Ce que le client utilise pour acheminer la facture en interne. Pour une administration allemande, la Leitweg-ID.',
    'Podle čeho zákazník fakturu u sebe přiřadí. U německého úřadu Leitweg-ID.',
    'Det, kunden bruger til at sende fakturaen videre internt. For en tysk myndighed er det Leitweg-ID.',
    '客户在内部分派发票所用的编号。德国政府机构为 Leitweg-ID。',
    '客戶在內部分派發票所用的編號。德國政府機構為 Leitweg-ID。',
    'ما يستخدمه العميل لتوجيه الفاتورة داخليًا. لجهة حكومية ألمانية هو Leitweg-ID.',
  ]),
  type: 'text',
  required: false,
};

const RATE_TAKEN_BACK = inEight(['Tax rate taken back', 'Steuersatz der Korrektur', 'Taux de taxe corrigé', 'Opravovaná sazba daně', 'Afgiftssats, der rettes', '更正的税率', '更正的稅率', 'نسبة الضريبة المصحَّحة']);

/** The credit notes on an invoice as one of them reads them, each with the rate it takes back. */
export const CREDITS_BY_RATE: OutlineSlot = {
  ...CREDITS,
  help: inEight([
    'Every credit note on the same invoice, this one too. With them and the invoice’s lines the note says which tax it takes back.',
    'Alle Korrekturen zu derselben Rechnung, auch diese. Damit und mit den Positionen der Rechnung steht auf dem Beleg, welche Steuer zurückgeht.',
    'Tous les avoirs sur la même facture, celui-ci compris. Avec eux et les lignes de la facture, l’avoir indique la taxe rendue.',
    'Všechny dobropisy k téže faktuře, i tento. S nimi a s položkami faktury doklad uvádí, jaká daň se vrací.',
    'Alle kreditnotaer til samme faktura, også denne. Med dem og fakturaens linjer siger notaen, hvilken afgift der gives tilbage.',
    '同一发票的所有贷记单，包括本单。据此和发票各行，写明退回的税额。',
    '同一發票的所有貸記單，包括本單。據此和發票各列，寫明退回的稅額。',
    'كل الإشعارات الدائنة على الفاتورة نفسها، ومنها هذا. بها وببنود الفاتورة يذكر الإشعار الضريبة المعادة.',
  ]),
  columns: [...CREDITS.columns!, { id: 'taxRate', label: RATE_TAKEN_BACK, type: 'percent', required: false }],
};
