/**
 * The slots an e-invoice needs beside what an invoice prints: the customer's
 * address in its parts, whether the customer is a private person, the VAT ID,
 * and — for the document that cancels an invoice — the day of the invoice it
 * cancels.
 *
 * All optional, so a profile mapped before they existed draws as it did. An
 * app says it is ready for e-invoices by mapping `customerCountry`: Adminium
 * leaves an unmapped slot out of the subject, and hands a mapped but empty one
 * over as empty, so the two are never mixed up.
 *
 * The translator's rules of `kinds.ts` hold here too.
 */
import type { LocalizedText, OutlineSlot } from '@adminium/add-on-host/contracts';

type Words = [en: string, de: string, fr: string, cs: string, da: string, zhCN: string, zhTW: string, ar: string];
export const inEight = ([en, de, fr, cs, da, zhCN, zhTW, ar]: Words): LocalizedText => ({
  'en-US': en,
  'de-DE': de,
  'fr-FR': fr,
  'cs-CZ': cs,
  'da-DK': da,
  'zh-CN': zhCN,
  'zh-TW': zhTW,
  'ar-EG': ar,
});

export const CUSTOMER_POSTCODE: OutlineSlot = {
  id: 'customerPostcode',
  label: inEight(['Customer’s postcode', 'Postleitzahl des Kunden', 'Code postal du client', 'PSČ zákazníka', 'Kundens postnummer', '客户邮编', '客戶郵遞區號', 'الرمز البريدي للعميل']),
  type: 'text',
  required: false,
};

export const CUSTOMER_CITY: OutlineSlot = {
  id: 'customerCity',
  label: inEight(['Customer’s town or city', 'Ort des Kunden', 'Ville du client', 'Město zákazníka', 'Kundens by', '客户所在城市', '客戶所在城市', 'مدينة العميل']),
  type: 'text',
  required: false,
};

export const CUSTOMER_COUNTRY: OutlineSlot = {
  id: 'customerCountry',
  label: inEight(['Customer’s country', 'Land des Kunden', 'Pays du client', 'Země zákazníka', 'Kundens land', '客户所在国家', '客戶所在國家', 'بلد العميل']),
  help: inEight([
    'Two letters, such as DE. Mapping it makes this document ready for e-invoices.',
    'Zwei Buchstaben, etwa DE. Mit dieser Zuordnung ist der Beleg bereit für E-Rechnungen.',
    'Deux lettres, comme DE. Une fois associé, ce document est prêt pour les factures électroniques.',
    'Dvě písmena, třeba DE. Přiřazením je doklad připraven na elektronické faktury.',
    'To bogstaver, f.eks. DE. Når feltet er tilknyttet, er bilaget klar til e-fakturaer.',
    '两个字母，例如 DE。映射后，此单据即可用于电子发票。',
    '兩個字母，例如 DE。對應後，此單據即可用於電子發票。',
    'حرفان، مثل DE. بربطه يصبح هذا المستند جاهزًا للفواتير الإلكترونية.',
  ]),
  type: 'text',
  required: false,
};

export const CUSTOMER_PRIVATE: OutlineSlot = {
  id: 'customerPrivate',
  label: inEight(['Private customer', 'Privatkunde', 'Client particulier', 'Soukromá osoba', 'Privatkunde', '个人客户', '個人客戶', 'عميل فرد']),
  help: inEight([
    'True for a private person. Empty or false means a business.',
    'Wahr bei einer Privatperson. Leer oder falsch heißt Unternehmen.',
    'Vrai pour un particulier. Vide ou faux signifie une entreprise.',
    'Pravda u soukromé osoby. Prázdné nebo nepravda znamená firmu.',
    'Sand for en privatperson. Tomt eller falsk betyder en virksomhed.',
    '个人客户为真；留空或为假表示企业。',
    '個人客戶為真；留空或為假表示企業。',
    'صحيح للأفراد. الفارغ أو الخطأ يعني شركة.',
  ]),
  type: 'text',
  required: false,
};

export const CUSTOMER_VAT_ID: OutlineSlot = {
  id: 'customerVatId',
  label: inEight(['Customer’s VAT ID', 'USt-IdNr. des Kunden', 'N° de TVA du client', 'DIČ zákazníka', 'Kundens momsnummer', '客户增值税号', '客戶增值稅號', 'رقم ضريبة القيمة المضافة للعميل']),
  help: inEight([
    'With the letters of its country, such as DE123456789.',
    'Mit den Buchstaben des Landes, etwa DE123456789.',
    'Avec les lettres du pays, comme DE123456789.',
    'S písmeny země, třeba DE123456789.',
    'Med landets bogstaver, f.eks. DE123456789.',
    '含国家字母，例如 DE123456789。',
    '含國家字母，例如 DE123456789。',
    'مع حرفي البلد، مثل DE123456789.',
  ]),
  type: 'text',
  required: false,
};

export const REFERENCE_DATE: OutlineSlot = {
  id: 'referenceDate',
  label: inEight(['Day of the corrected invoice', 'Datum der berichtigten Rechnung', 'Date de la facture corrigée', 'Datum opravované faktury', 'Dato for den rettede faktura', '被更正发票的日期', '被更正發票的日期', 'تاريخ الفاتورة المصححة']),
  type: 'date',
  required: false,
};

/** A line's unit: printed after its quantity, and a code of the standard's list in the data (`einvoice/units.ts`). */
export const LINE_UNIT: OutlineSlot = {
  id: 'unit',
  label: inEight(['Unit', 'Einheit', 'Unité', 'Jednotka', 'Enhed', '单位', '單位', 'الوحدة']),
  help: inEight([
    'What the quantity counts: hour, day, kg, litre, piece. Printed after the quantity.',
    'Was die Menge zählt: Stunde, Tag, kg, Liter, Stück. Steht hinter der Menge.',
    'Ce que compte la quantité : heure, jour, kg, litre, pièce. Imprimée après la quantité.',
    'Co množství počítá: hodina, den, kg, litr, kus. Tiskne se za množstvím.',
    'Hvad antallet tæller: timer, dage, kg, liter, styk. Trykkes efter antallet.',
    '数量的计量单位：小时、天、千克、升、件。印在数量之后。',
    '數量的計量單位：小時、天、公斤、公升、件。印在數量之後。',
    'ما تعدّه الكمية: ساعة، يوم، كيلوجرام، لتر، قطعة. تُطبع بعد الكمية.',
  ]),
  type: 'text',
  required: false,
};

/** What an e-invoice asks of the customer, on an invoice and on what corrects one. */
export const EINVOICE_CUSTOMER: readonly OutlineSlot[] = [CUSTOMER_POSTCODE, CUSTOMER_CITY, CUSTOMER_COUNTRY, CUSTOMER_PRIVATE, CUSTOMER_VAT_ID];
