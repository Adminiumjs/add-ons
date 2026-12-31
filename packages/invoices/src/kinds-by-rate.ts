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

const OWN_WORDS = {
  net: ['Net taken back', 'Netto der Korrektur', 'Net rendu', 'Vrácený základ', 'Netto givet tilbage', '退回的净额', '退回的淨額', 'الصافي المعاد'],
  tax: ['Tax taken back', 'Steuer der Korrektur', 'Taxe rendue', 'Vrácená daň', 'Afgift givet tilbage', '退回的税额', '退回的稅額', 'الضريبة المعادة'],
  taxRate: ['Tax rate taken back', 'Steuersatz der Korrektur', 'Taux de la taxe rendue', 'Sazba vrácené daně', 'Sats for afgiften', '退回税额的税率', '退回稅額的稅率', 'نسبة الضريبة المعادة'],
} as const;

const OWN_HELP = inEight([
  'For an app that works out itself what a credit note takes back: net, tax and rate of up to three parts. They are printed as they are and must come to the amount of the note. A net without a rate is without tax. All empty: divided as the invoice is.',
  'Für eine App, die selbst ausrechnet, was eine Korrektur zurücknimmt: Netto, Steuer und Satz von bis zu drei Teilen. Sie stehen so auf dem Beleg und müssen zusammen den Betrag der Korrektur ergeben. Ein Netto ohne Satz ist steuerfrei. Alles leer: aufgeteilt wie die Rechnung.',
  'Pour une app qui calcule elle-même ce qu’un avoir rend : net, taxe et taux de trois parts au plus. Elles sont imprimées telles quelles et doivent donner le montant de l’avoir. Un net sans taux est sans taxe. Tout vide : réparti comme la facture.',
  'Pro aplikaci, která sama počítá, co dobropis vrací: základ, daň a sazba až tří částí. Tisknou se tak, jak jsou, a musí dát částku dobropisu. Základ bez sazby je bez daně. Vše prázdné: rozděleno jako faktura.',
  'Til en app, der selv regner ud, hvad en kreditnota giver tilbage: netto, afgift og sats for op til tre dele. De trykkes, som de er, og skal give kreditnotaens beløb. Et netto uden sats er uden afgift. Alt tomt: fordelt som fakturaen.',
  '适用于自行计算贷记单退回金额的应用：最多三部分的净额、税额和税率。按原样打印，合计必须等于贷记单金额。没有税率的净额不计税。全部留空：按发票比例分配。',
  '適用於自行計算貸記單退回金額的應用程式：最多三部分的淨額、稅額和稅率。按原樣列印，合計必須等於貸記單金額。沒有稅率的淨額不計稅。全部留空：按發票比例分配。',
  'لتطبيق يحسب بنفسه ما يعيده الإشعار الدائن: الصافي والضريبة والنسبة لما يصل إلى ثلاثة أجزاء. تُطبع كما هي ويجب أن تساوي مبلغ الإشعار. الصافي بلا نسبة هو بلا ضريبة. الكل فارغ: يُقسَّم كما في الفاتورة.',
]);

/** How many rates a credit note may say its own figures for. */
export const OWN_PARTS = [1, 2, 3] as const;

/** What a credit note takes back at each rate, where the app has worked it out itself: printed as it is, never divided anew. */
export const OWN_FIGURES: readonly OutlineSlot[] = OWN_PARTS.flatMap((at) =>
  (['net', 'tax', 'taxRate'] as const).map(
    (of): OutlineSlot => ({
      id: `${of}${String(at)}`,
      label: inEight(OWN_WORDS[of].map((word) => `${String(at)}. ${word}`) as unknown as Parameters<typeof inEight>[0]),
      ...(at === 1 && of === 'net' ? { help: OWN_HELP } : {}),
      type: of === 'taxRate' ? 'percent' : 'money',
      required: false,
    }),
  ),
);
