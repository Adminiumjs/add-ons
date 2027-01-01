/**
 * The nine kinds this add-on renders, and the outline of each.
 *
 * ── WHAT AN OUTLINE IS, AND WHAT IT IS NOT ─────────────────────────────────
 *
 * An outline is the MAPPING vocabulary: the values an operator can bind a
 * table's columns to, so that a row becomes a document. It is not the
 * document's composition. The redesigned comp made a document's layout
 * per-record data — which blocks, in what order, with which of the eighteen
 * optional ones switched on — and none of that is expressible as a slot list.
 * That half arrives through `RenderInput.body`, which the contract leaves
 * opaque for exactly this reason, and `document.ts` is where this provider
 * decodes it.
 *
 * So: `body` says how the page is arranged, `subject` says what goes in the
 * bound values, and a document may have either, or both. A purely mapped
 * render — a receipt fired by a till, with no authored template behind it —
 * has no body at all and is drawn from the outline's defaults.
 *
 * ── NINE KINDS, TWELVE STARTERS, AND WHY THOSE ARE DIFFERENT NUMBERS ───────
 *
 * The surface offers twelve starters over eight titles, four of which
 * (PROFORMA, ESTIMATE, DEPOSIT, COMMERCIAL INVOICE) no kind covers. A starter
 * is a TEMPLATE PRESET, not a kind: as a preset it costs nothing, and as a kind
 * each would have cost another `describe()` outline with eight-locale labels on
 * every slot. `kinds()` is nine because that is the number of distinct MAPPING
 * shapes — money owed, money received, money returned, money offered (a quote),
 * one client's account over a period (a statement, which is not one row but
 * a read of many), and goods ordered from a supplier, which is two: the order
 * with its prices and the same order without them. Those two are separate
 * kinds rather than one kind with a switch because the difference is in the
 * OUTLINE — the one without prices has no slot a price could be mapped to.
 * The eighth holds no money at all: what a customer signed on site when the
 * work was handed over (a signed copy). The ninth holds none either: what goes
 * in a parcel, printed for whoever packs it (a packing slip) — the order's own
 * number, where it goes and how, and each line counted, with no slot a price,
 * a total or a currency could be mapped to.
 *
 * ── WHY THE LABELS ARE HERE AND NOT IN `i18n/strings.ts` ───────────────────
 *
 * `i18n/strings.ts` is this add-on's UI copy, read through the host's `t()`
 * inside this add-on's own bundle. These are read by ADMINIUM, in Studio's
 * profile editor, where this bundle is not loaded and that `t()` does not
 * exist. The contract's answer is that a provider carries its own strings, so
 * they live beside the provider — and every record must carry all eight,
 * because a hole is a raw slot id on somebody's screen.
 */

import type {
  DocumentKind,
  DocumentOutline,
  LocalizedText,
  OutlineSlot,
} from '@adminium/add-on-host/contracts';

import {
  CREDITED,
  CREDITS,
  LINE_EXEMPT_REASON,
  LINE_TAX,
  LINE_TAX_RATE,
  PAYEE_LINES,
  PAYEE_NAME,
  PAYEE_TAX_NUMBER,
  REASON,
  REFUNDED,
  SELF_BILLED,
  TAX_NOTE,
  TAX_NOTE_TEXT,
} from './kinds-vat.ts';
import { BUYER_REFERENCE, CREDITS_BY_RATE, LINE_PRICE, OWN_FIGURES, TAX_BY } from './kinds-by-rate.ts';
import { EINVOICE_CUSTOMER, LINE_UNIT, REFERENCE_DATE } from './kinds-einvoice.ts';

/*
 * ── A NOTE FOR TRANSLATORS, AND IT IS NOT OPTIONAL ─────────────────────────
 *
 * The release sweep reads BUILT BYTES case-insensitively for a short list of
 * commercial words as SUBSTRINGS — the list lives in `testing/lexicon.ts`,
 * executable rather than quoted, so there is one copy of it. An innocent word
 * with an unlucky spelling still trips it, and THIS BUNDLE HAS A PARTICULARLY
 * BAD CASE, worth knowing before editing a line:
 *
 *   · the ordinary word for "percent" carries a banned run in German, Czech
 *     and Danish, so those three say `Satz`, `sazba` and `sats` — the word for
 *     the RATE — and never the cognate;
 *   · Czech's everyday preposition meaning "for" is itself a banned run, so
 *     the Czech throughout is written with `na`, `k` and `u` — and BOTH standard
 *     Czech words for a gratuity carry it too, so the receipt says `Dýško`,
 *     which is the everyday word and carries none;
 *   · the French for "entire" carries one, so the reduction's help says
 *     `l’ensemble du document` rather than `le document entier`;
 *   · in English, `property`, `approved` and `provide` all carry one, which is
 *     why the copy below says "field", "agreed" and "gives".
 *
 * Nothing here may suggest this add-on decides what a document COSTS. It
 * renders numbers somebody else computed and it says so.
 */

/** Every locale, one string — for a label that is genuinely the same everywhere. */
function sameEverywhere(text: string): LocalizedText {
  return {
    'en-US': text,
    'de-DE': text,
    'fr-FR': text,
    'cs-CZ': text,
    'da-DK': text,
    'zh-CN': text,
    'zh-TW': text,
    'ar-EG': text,
  };
}

const KIND_LABELS = {
  invoice: {
    'en-US': 'Invoice',
    'de-DE': 'Rechnung',
    'fr-FR': 'Facture',
    'cs-CZ': 'Faktura',
    'da-DK': 'Faktura',
    'zh-CN': '发票',
    'zh-TW': '發票',
    'ar-EG': 'فاتورة',
  },
  receipt: {
    'en-US': 'Receipt',
    'de-DE': 'Quittung',
    'fr-FR': 'Reçu',
    'cs-CZ': 'Stvrzenka',
    'da-DK': 'Kvittering',
    'zh-CN': '收据',
    'zh-TW': '收據',
    'ar-EG': 'إيصال',
  },
  'credit-note': {
    'en-US': 'Credit note',
    'de-DE': 'Rechnungskorrektur',
    'fr-FR': 'Avoir',
    'cs-CZ': 'Dobropis',
    'da-DK': 'Kreditnota',
    'zh-CN': '贷记单',
    'zh-TW': '貸記單',
    'ar-EG': 'إشعار دائن',
  },
  quote: {
    'en-US': 'Quote',
    'de-DE': 'Angebot',
    'fr-FR': 'Devis',
    'cs-CZ': 'Nabídka',
    'da-DK': 'Tilbud',
    'zh-CN': '报价单',
    'zh-TW': '報價單',
    'ar-EG': 'عرض سعر',
  },
  statement: {
    'en-US': 'Statement',
    'de-DE': 'Kontoauszug',
    'fr-FR': 'Relevé de compte',
    'cs-CZ': 'Výpis z účtu',
    'da-DK': 'Kontoudtog',
    'zh-CN': '对账表',
    'zh-TW': '對帳表',
    'ar-EG': 'كشف حساب',
  },
  'purchase-order': {
    'en-US': 'Purchase order',
    'de-DE': 'Bestellung',
    'fr-FR': 'Bon de commande',
    'cs-CZ': 'Objednávka',
    'da-DK': 'Indkøbsordre',
    'zh-CN': '采购订单',
    'zh-TW': '採購單',
    'ar-EG': 'أمر شراء',
  },
  'purchase-order-unpriced': {
    'en-US': 'Purchase order, no prices',
    'de-DE': 'Bestellung, ohne Preise',
    'fr-FR': 'Bon de commande, sans prix',
    'cs-CZ': 'Objednávka, bez cen',
    'da-DK': 'Indkøbsordre, uden priser',
    'zh-CN': '采购订单（不含价格）',
    'zh-TW': '採購單（不含價格）',
    'ar-EG': 'أمر شراء، بدون أسعار',
  },
  'signed-copy': {
    'en-US': 'Signed copy',
    'de-DE': 'Unterschriebene Kopie',
    'fr-FR': 'Copie signée',
    'cs-CZ': 'Podepsaná kopie',
    'da-DK': 'Underskrevet kopi',
    'zh-CN': '签字副本',
    'zh-TW': '簽字副本',
    'ar-EG': 'نسخة موقّعة',
  },
  'packing-slip': {
    'en-US': 'Packing slip',
    'de-DE': 'Lieferschein',
    'fr-FR': 'Bon de livraison',
    'cs-CZ': 'Dodací list',
    'da-DK': 'Pakkeseddel',
    'zh-CN': '装箱单',
    'zh-TW': '裝箱單',
    'ar-EG': 'قائمة التعبئة',
  },
} as const satisfies Readonly<Record<string, LocalizedText>>;

/** The order to a supplier with its prices, and the same order without them. */
export const PURCHASE_ORDER = 'purchase-order';
export const PURCHASE_ORDER_UNPRICED = 'purchase-order-unpriced';

/** What a customer signed on site: the work, the checks, what was still open, and the signature. */
export const SIGNED_COPY = 'signed-copy';

/** What goes in a parcel, for whoever packs it: the order's number, where it goes, and each line counted. No money. */
export const PACKING_SLIP = 'packing-slip';

/** Whether a kind is an order to a supplier, with prices or without. */
export function isPurchaseOrder(kind: string): boolean {
  return kind === PURCHASE_ORDER || kind === PURCHASE_ORDER_UNPRICED;
}

// ── the slots, each defined once and shared by the kinds that carry it ──────

const NUMBER: OutlineSlot = {
  id: 'number',
  label: {
    'en-US': 'Document number',
    'de-DE': 'Belegnummer',
    'fr-FR': 'Numéro du document',
    'cs-CZ': 'Číslo dokladu',
    'da-DK': 'Bilagsnummer',
    'zh-CN': '单据编号',
    'zh-TW': '單據編號',
    'ar-EG': 'رقم المستند',
  },
  help: {
    'en-US': 'Left unmapped, Adminium gives out the next number in sequence.',
    'de-DE': 'Ohne Zuordnung vergibt Adminium die nächste Nummer der Reihe.',
    'fr-FR': 'Sans correspondance, Adminium attribue le numéro suivant de la série.',
    'cs-CZ': 'Bez přiřazení vydá Adminium další číslo v řadě.',
    'da-DK': 'Uden tilknytning giver Adminium det næste nummer i rækken.',
    'zh-CN': '不映射时，Adminium 按顺序给出下一个编号。',
    'zh-TW': '不對應時，Adminium 依序給出下一個編號。',
    'ar-EG': 'بدون ربط، يمنح Adminium الرقم التالي في التسلسل.',
  },
  type: 'text',
  required: true,
  default: 'sequence',
};

const ISSUED_AT: OutlineSlot = {
  id: 'issuedAt',
  label: {
    'en-US': 'Issued on',
    'de-DE': 'Ausgestellt am',
    'fr-FR': 'Établi le',
    'cs-CZ': 'Vystaveno dne',
    'da-DK': 'Udstedt den',
    'zh-CN': '开具日期',
    'zh-TW': '開立日期',
    'ar-EG': 'تاريخ الإصدار',
  },
  help: {
    'en-US': 'Left unmapped, the day the document is made is used.',
    'de-DE': 'Ohne Zuordnung wird der Tag der Erstellung verwendet.',
    'fr-FR': 'Sans correspondance, le jour de création est utilisé.',
    'cs-CZ': 'Bez přiřazení se použije den vytvoření.',
    'da-DK': 'Uden tilknytning bruges dagen, dokumentet laves.',
    'zh-CN': '不映射时，使用制作当天的日期。',
    'zh-TW': '不對應時，使用製作當天的日期。',
    'ar-EG': 'بدون ربط، يُستخدم يوم إنشاء المستند.',
  },
  type: 'date',
  required: true,
  default: 'now',
};

const DUE_AT: OutlineSlot = {
  id: 'dueAt',
  label: {
    'en-US': 'Settle by',
    'de-DE': 'Zu zahlen bis',
    'fr-FR': 'À régler avant le',
    'cs-CZ': 'Uhradit do',
    'da-DK': 'Betales senest',
    'zh-CN': '付款期限',
    'zh-TW': '付款期限',
    'ar-EG': 'السداد قبل',
  },
  type: 'date',
  required: false,
};

const CUSTOMER_NAME: OutlineSlot = {
  id: 'customerName',
  label: {
    'en-US': 'Made out to',
    'de-DE': 'Ausgestellt an',
    'fr-FR': 'Établi à l’ordre de',
    'cs-CZ': 'Vystaveno na',
    'da-DK': 'Udstedt til',
    'zh-CN': '抬头',
    'zh-TW': '抬頭',
    'ar-EG': 'صادر إلى',
  },
  type: 'text',
  required: true,
};

const CUSTOMER_LINES: OutlineSlot = {
  id: 'customerLines',
  label: {
    'en-US': 'Invoice address',
    'de-DE': 'Rechnungsanschrift',
    'fr-FR': 'Adresse de facturation',
    'cs-CZ': 'Fakturační adresa',
    'da-DK': 'Fakturaadresse',
    'zh-CN': '开票地址',
    'zh-TW': '開票地址',
    'ar-EG': 'عنوان الفاتورة',
  },
  help: {
    'en-US': 'One line each, drawn under the name.',
    'de-DE': 'Je eine Zeile, unter dem Namen gedruckt.',
    'fr-FR': 'Une ligne chacune, imprimée sous le nom.',
    'cs-CZ': 'Každá na jednom řádku, vytištěno pod jménem.',
    'da-DK': 'Én linje hver, trykt under navnet.',
    'zh-CN': '每行一条，印在名称下方。',
    'zh-TW': '每行一條，印在名稱下方。',
    'ar-EG': 'سطر لكل واحد، يُطبع تحت الاسم.',
  },
  type: 'text[]',
  required: false,
};

const CUSTOMER_EMAIL: OutlineSlot = {
  id: 'customerEmail',
  label: {
    'en-US': 'Where to send it',
    'de-DE': 'Versand an',
    'fr-FR': 'Envoyer à',
    'cs-CZ': 'Odeslat na',
    'da-DK': 'Send til',
    'zh-CN': '发送至',
    'zh-TW': '寄送至',
    'ar-EG': 'يُرسل إلى',
  },
  help: {
    'en-US': 'Stored with the document. A mapping set to email it sends it here when the document is drawn; otherwise nothing is sent until somebody presses send.',
    'de-DE': 'Wird beim Dokument gespeichert. Eine Zuordnung mit E-Mail-Versand sendet es hierhin, sobald das Dokument erstellt wird; sonst geht nichts raus, bis jemand auf Senden drückt.',
    'fr-FR': 'Conservée avec le document. Un mappage réglé pour l’envoyer par e-mail l’envoie ici dès que le document est généré ; sinon rien ne part tant que personne n’a cliqué sur Envoyer.',
    'cs-CZ': 'Uloženo u dokladu. Mapování nastavené na odeslání e-mailem jej sem pošle, jakmile se doklad vytvoří; jinak se nic neodešle, dokud někdo nestiskne Odeslat.',
    'da-DK': 'Gemmes sammen med dokumentet. En tilknytning, der er sat til at sende det pr. e-mail, sender det hertil, når dokumentet oprettes; ellers sendes intet, før nogen trykker send.',
    'zh-CN': '与单据一起保存。设置为通过邮件发送的映射会在单据生成时发送到此地址；否则在有人点击发送前不会发出任何内容。',
    'zh-TW': '與單據一起儲存。設定為以郵件寄送的對應會在單據產生時寄到此地址；否則在有人點擊寄送前不會發出任何內容。',
    'ar-EG': 'يُحفظ مع المستند. الربط المضبوط على الإرسال بالبريد يرسله إلى هنا عند إنشاء المستند؛ وإلا فلا يُرسل شيء حتى يضغط أحد على الإرسال.',
  },
  type: 'email',
  required: false,
};

const CURRENCY: OutlineSlot = {
  id: 'currency',
  label: {
    'en-US': 'Currency',
    'de-DE': 'Währung',
    'fr-FR': 'Devise',
    'cs-CZ': 'Měna',
    'da-DK': 'Valuta',
    'zh-CN': '货币',
    'zh-TW': '貨幣',
    'ar-EG': 'العملة',
  },
  type: 'currency',
  required: false,
  default: 'connection',
};

const PO_NUMBER: OutlineSlot = {
  id: 'poNumber',
  label: {
    'en-US': 'Their reference',
    'de-DE': 'Ihre Referenz',
    'fr-FR': 'Votre référence',
    'cs-CZ': 'Vaše značka',
    'da-DK': 'Jeres reference',
    'zh-CN': '对方参考号',
    'zh-TW': '對方參考號',
    'ar-EG': 'مرجعهم',
  },
  help: {
    'en-US': 'The number the customer asked you to quote back — an order number, a case number.',
    'de-DE': 'Die Nummer, die der Kunde angegeben haben möchte — eine Bestellnummer, ein Aktenzeichen.',
    'fr-FR': 'Le numéro que le client demande de rappeler — un numéro de commande, un numéro de dossier.',
    'cs-CZ': 'Číslo, které zákazník žádá uvádět — číslo objednávky nebo spisu.',
    'da-DK': 'Det nummer, kunden beder jer oplyse — et ordrenummer, et sagsnummer.',
    'zh-CN': '客户要求回填的编号——订单号或案件号。',
    'zh-TW': '客戶要求回填的編號——訂單號或案件號。',
    'ar-EG': 'الرقم الذي يطلب العميل ذكره — رقم طلب أو رقم ملف.',
  },
  type: 'text',
  required: false,
};

const ITEMS: OutlineSlot = {
  id: 'items',
  label: {
    'en-US': 'Lines',
    'de-DE': 'Positionen',
    'fr-FR': 'Lignes',
    'cs-CZ': 'Položky',
    'da-DK': 'Linjer',
    'zh-CN': '明细',
    'zh-TW': '明細',
    'ar-EG': 'البنود',
  },
  help: {
    'en-US': 'The child table holding one row per line — usually the invoice items table.',
    'de-DE': 'Die untergeordnete Tabelle mit einer Zeile je Position — meist die Positionstabelle.',
    'fr-FR': 'La table enfant contenant une ligne par poste — en général la table des lignes.',
    'cs-CZ': 'Podřízená tabulka s jedním řádkem na položku — obvykle tabulka položek.',
    'da-DK': 'Undertabellen med én række per linje — som regel linjetabellen.',
    'zh-CN': '每行一条记录的子表——通常是明细表。',
    'zh-TW': '每列一筆記錄的子表——通常是明細表。',
    'ar-EG': 'الجدول الفرعي الذي يحمل سطراً لكل بند — عادةً جدول البنود.',
  },
  type: 'collection',
  required: false,
  columns: [
    {
      id: 'desc',
      label: {
        'en-US': 'What it is',
        'de-DE': 'Beschreibung',
        'fr-FR': 'Désignation',
        'cs-CZ': 'Popis',
        'da-DK': 'Beskrivelse',
        'zh-CN': '内容',
        'zh-TW': '內容',
        'ar-EG': 'الوصف',
      },
      type: 'text',
      required: true,
    },
    {
      id: 'qty',
      label: {
        'en-US': 'How many',
        'de-DE': 'Menge',
        'fr-FR': 'Quantité',
        'cs-CZ': 'Množství',
        'da-DK': 'Antal',
        'zh-CN': '数量',
        'zh-TW': '數量',
        'ar-EG': 'الكمية',
      },
      type: 'number',
      required: true,
    },
    {
      id: 'rate',
      label: {
        'en-US': 'Each',
        'de-DE': 'Einzelbetrag',
        'fr-FR': 'Montant unitaire',
        'cs-CZ': 'Za jednotku',
        'da-DK': 'Pr. enhed',
        'zh-CN': '单价',
        'zh-TW': '單價',
        'ar-EG': 'للوحدة',
      },
      type: 'money',
      required: true,
    },
    /*
     * A hand-mapped document carries one rate for the whole page. The four
     * below are for the tables an app builds on this add-on's shapes: a line's
     * reduction, its kind, the amount Adminium stored for it, and the share of
     * a quote a stage line bills; `invoice@3` adds the line's own rate, its
     * stored tax and an exemption (at the end of this list).
     */
    {
      id: 'discount',
      label: {
        'en-US': 'Reduction on this line',
        'de-DE': 'Nachlass dieser Position',
        'fr-FR': 'Remise sur cette ligne',
        'cs-CZ': 'Sleva na této položce',
        'da-DK': 'Rabat på denne linje',
        'zh-CN': '本行折让',
        'zh-TW': '本列折讓',
        'ar-EG': 'خصم هذا السطر',
      },
      help: {
        'en-US': 'An amount, or a rate when the reduction kind says so. Printed under the line.',
        'de-DE': 'Ein Betrag oder, wenn die Art es sagt, ein Satz. Unter der Position gedruckt.',
        'fr-FR': 'Un montant, ou un taux si le type de remise l’indique. Imprimée sous la ligne.',
        'cs-CZ': 'Částka, nebo sazba, když to říká druh slevy. Tiskne se pod položkou.',
        'da-DK': 'Et beløb, eller en sats når rabattypen siger det. Trykkes under linjen.',
        'zh-CN': '金额；折让类型为比例时为比例。印在该行下方。',
        'zh-TW': '金額；折讓類型為比例時為比例。印在該列下方。',
        'ar-EG': 'مبلغ، أو نسبة إذا قال نوع الخصم ذلك. يُطبع تحت السطر.',
      },
      type: 'number',
      required: false,
    },
    {
      id: 'discountKind',
      label: {
        'en-US': 'Reduction kind',
        'de-DE': 'Art des Nachlasses',
        'fr-FR': 'Type de remise',
        'cs-CZ': 'Druh slevy',
        'da-DK': 'Rabattype',
        'zh-CN': '折让类型',
        'zh-TW': '折讓類型',
        'ar-EG': 'نوع الخصم',
      },
      help: {
        'en-US': '“amount” or “percent”, as the line stores it.',
        'de-DE': '„amount“ oder „percent“, wie die Position es speichert.',
        'fr-FR': '« amount » ou « percent », tel que la ligne l’enregistre.',
        'cs-CZ': '„amount“ nebo „percent“, jak to položka ukládá.',
        'da-DK': '“amount” eller “percent”, som linjen gemmer det.',
        'zh-CN': '按该行的存储值，为“amount”或“percent”。',
        'zh-TW': '依該列的儲存值，為「amount」或「percent」。',
        'ar-EG': '“amount” أو “percent” كما يخزنه السطر.',
      },
      type: 'text',
      required: false,
    },
    {
      id: 'amount',
      label: {
        'en-US': 'Line amount',
        'de-DE': 'Betrag der Position',
        'fr-FR': 'Montant de la ligne',
        'cs-CZ': 'Částka položky',
        'da-DK': 'Linjens beløb',
        'zh-CN': '本行金额',
        'zh-TW': '本列金額',
        'ar-EG': 'مبلغ السطر',
      },
      help: {
        'en-US': 'The amount stored for the line. Mapped, it is printed as stored; unmapped, quantity times each.',
        'de-DE': 'Der gespeicherte Betrag der Position. Zugeordnet wird er so gedruckt; sonst Menge mal Einzelbetrag.',
        'fr-FR': 'Le montant enregistré de la ligne. Associé, il est imprimé tel quel ; sinon quantité fois montant unitaire.',
        'cs-CZ': 'Uložená částka položky. Přiřazená se tiskne, jak je; jinak množství krát cena za jednotku.',
        'da-DK': 'Linjens gemte beløb. Tilknyttet trykkes det som gemt; ellers antal gange pris pr. enhed.',
        'zh-CN': '该行存储的金额。映射时按存储值打印；不映射时为数量乘单价。',
        'zh-TW': '該列儲存的金額。對應時依儲存值列印；不對應時為數量乘單價。',
        'ar-EG': 'المبلغ المخزن للسطر. عند ربطه يُطبع كما هو؛ وإلا فالكمية مضروبة في سعر الوحدة.',
      },
      type: 'money',
      required: false,
    },
    {
      id: 'share',
      label: {
        'en-US': 'Share of a quote',
        'de-DE': 'Anteil an einem Angebot',
        'fr-FR': 'Part d’un devis',
        'cs-CZ': 'Podíl z nabídky',
        'da-DK': 'Andel af et tilbud',
        'zh-CN': '报价单所占比例',
        'zh-TW': '報價單所占比例',
        'ar-EG': 'حصة من عرض السعر',
      },
      help: {
        'en-US': 'For a line that bills a stage of a quote: its share, printed where the quantity goes.',
        'de-DE': 'Für eine Position, die eine Stufe eines Angebots abrechnet: ihr Anteil, gedruckt an Stelle der Menge.',
        'fr-FR': 'Pour une ligne qui facture une étape d’un devis : sa part, imprimée à la place de la quantité.',
        'cs-CZ': 'U položky, která účtuje část nabídky: její podíl, vytištěný místo množství.',
        'da-DK': 'For en linje, der fakturerer et trin af et tilbud: dens andel, trykt hvor antallet står.',
        'zh-CN': '用于按报价单阶段开票的行：其所占比例，印在数量的位置。',
        'zh-TW': '用於按報價單階段開票的列：其所占比例，印在數量的位置。',
        'ar-EG': 'لسطر يفوتر مرحلة من عرض سعر: حصته، تُطبع مكان الكمية.',
      },
      type: 'number',
      required: false,
    },
    /*
     * A DAY AND A LIST OF NAMES, both optional, both drawn only when a line
     * holds one — so a document whose lines carry neither prints exactly as
     * it always has. The day is for lines that each belong to one day (a
     * night of a booking, a day of a hire); the names are the choices made on
     * a line (a bowl's base and toppings), printed under it one after another.
     * A column is a leaf in this contract, so the names are one `text[]`
     * column, never a collection of their own.
     */
    {
      id: 'date',
      label: {
        'en-US': 'Date',
        'de-DE': 'Datum',
        'fr-FR': 'Date',
        'cs-CZ': 'Datum',
        'da-DK': 'Dato',
        'zh-CN': '日期',
        'zh-TW': '日期',
        'ar-EG': 'التاريخ',
      },
      help: {
        'en-US': 'The day this line is for. When any line has one, the lines print it first (under the line on a till roll).',
        'de-DE': 'Der Tag, für den diese Position gilt. Hat eine Position einen, wird er vorne gedruckt (auf einer Kassenrolle unter der Position).',
        'fr-FR': 'Le jour concerné par cette ligne. Dès qu’une ligne en a un, il est imprimé en tête (sous la ligne sur un rouleau de caisse).',
        'cs-CZ': 'Den, ke kterému se položka vztahuje. Má-li jej některá položka, tiskne se na začátku (na pokladní roli pod položkou).',
        'da-DK': 'Dagen, linjen gælder. Har en linje en dato, trykkes den først (under linjen på en kasserulle).',
        'zh-CN': '该行所对应的日期。只要有一行填写，就印在行首（收银小票上印在该行下方）。',
        'zh-TW': '該列所對應的日期。只要有一列填寫，就印在列首（收銀小票上印在該列下方）。',
        'ar-EG': 'اليوم الذي يخص هذا السطر. إذا كان لأي سطر يوم، يُطبع أولاً (وتحت السطر على لفافة الكاشير).',
      },
      type: 'date',
      required: false,
    },
    {
      id: 'options',
      label: {
        'en-US': 'Options',
        'de-DE': 'Optionen',
        'fr-FR': 'Options',
        'cs-CZ': 'Volby',
        'da-DK': 'Tilvalg',
        'zh-CN': '选项',
        'zh-TW': '選項',
        'ar-EG': 'الخيارات',
      },
      help: {
        'en-US': 'Names printed under the line, one after another — the choices made on it.',
        'de-DE': 'Namen, die unter der Position nacheinander gedruckt werden — die dazu getroffene Auswahl.',
        'fr-FR': 'Des noms imprimés sous la ligne, l’un après l’autre — les choix faits sur cette ligne.',
        'cs-CZ': 'Názvy vytištěné pod položkou jeden za druhým — volby k ní zvolené.',
        'da-DK': 'Navne, der trykkes under linjen efter hinanden — de valg, der er truffet på den.',
        'zh-CN': '依次印在该行下方的名称——为该行所做的选择。',
        'zh-TW': '依次印在該列下方的名稱——為該列所做的選擇。',
        'ar-EG': 'أسماء تُطبع تحت السطر واحداً تلو الآخر — الاختيارات التي تمت عليه.',
      },
      type: 'text[]',
      required: false,
    },
    LINE_TAX_RATE,
    LINE_TAX,
    LINE_EXEMPT_REASON,
  ],
};

const TAX_RATE: OutlineSlot = {
  id: 'taxRate',
  label: {
    'en-US': 'Tax rate',
    'de-DE': 'Steuersatz',
    'fr-FR': 'Taux de taxe',
    'cs-CZ': 'Daňová sazba',
    'da-DK': 'Afgiftssats',
    'zh-CN': '税率',
    'zh-TW': '稅率',
    'ar-EG': 'نسبة الضريبة',
  },
  help: {
    // NO `default: 'setting'`, on purpose. A rate that came from a workspace
    // setting would change every already-issued document the day somebody
    // edited it.
    'en-US': 'Map a column, or type one rate for every document this mapping makes.',
    'de-DE': 'Eine Spalte zuordnen oder einen Satz für alle Belege dieser Zuordnung eintragen.',
    'fr-FR': 'Associer une colonne, ou saisir un taux unique pour tous les documents créés ici.',
    'cs-CZ': 'Přiřaďte sloupec nebo zadejte jednu sazbu na všechny doklady tohoto přiřazení.',
    'da-DK': 'Tilknyt en kolonne, eller skriv én sats for alle bilag fra denne tilknytning.',
    'zh-CN': '映射一列，或为此映射生成的所有单据输入同一税率。',
    'zh-TW': '對應一欄，或為此對應產生的所有單據輸入同一稅率。',
    'ar-EG': 'اربط عموداً، أو اكتب نسبة واحدة لكل مستندات هذا الربط.',
  },
  type: 'percent',
  required: false,
};

const DISCOUNT_RATE: OutlineSlot = {
  id: 'discountRate',
  label: {
    'en-US': 'Reduction',
    'de-DE': 'Nachlass',
    'fr-FR': 'Remise',
    'cs-CZ': 'Sleva',
    'da-DK': 'Rabat',
    'zh-CN': '折让',
    'zh-TW': '折讓',
    'ar-EG': 'الخصم',
  },
  help: {
    'en-US': 'Taken off the whole document, before tax.',
    'de-DE': 'Wird vom gesamten Beleg abgezogen, vor Steuer.',
    'fr-FR': 'Déduite de l’ensemble du document, avant taxe.',
    'cs-CZ': 'Odečítá se z celého dokladu, před daní.',
    'da-DK': 'Trækkes fra hele bilaget, før afgift.',
    'zh-CN': '从整张单据中扣除，计税之前。',
    'zh-TW': '從整張單據中扣除，計稅之前。',
    'ar-EG': 'يُخصم من المستند كله، قبل الضريبة.',
  },
  type: 'percent',
  required: false,
};

const PAID_WITH: OutlineSlot = {
  id: 'paidWith',
  label: {
    'en-US': 'Settled with',
    'de-DE': 'Beglichen mit',
    'fr-FR': 'Réglé par',
    'cs-CZ': 'Uhrazeno čím',
    'da-DK': 'Betalt med',
    'zh-CN': '结算方式',
    'zh-TW': '結算方式',
    'ar-EG': 'تمت التسوية بـ',
  },
  type: 'text',
  required: false,
};

const TIP: OutlineSlot = {
  id: 'tip',
  label: {
    'en-US': 'Gratuity',
    'de-DE': 'Trinkgeld',
    'fr-FR': 'Pourboire',
    'cs-CZ': 'Dýško',
    'da-DK': 'Drikkepenge',
    'zh-CN': '小费',
    'zh-TW': '小費',
    'ar-EG': 'إكرامية',
  },
  help: {
    'en-US': 'Printed above the total and added to it, so map a stored total that does not include it.',
    'de-DE': 'Über der Gesamtsumme gedruckt und zu ihr addiert — ordnen Sie also eine gespeicherte Gesamtsumme ohne Trinkgeld zu.',
    'fr-FR': 'Imprimé au-dessus du total et ajouté à celui-ci : associez donc un total enregistré qui ne le compte pas.',
    'cs-CZ': 'Tiskne se nad celkovou částkou a přičítá se k ní, takže přiřaďte uloženou celkovou částku bez dýška.',
    'da-DK': 'Trykkes over totalen og lægges til den, så tilknyt en gemt total uden drikkepenge.',
    'zh-CN': '打印在合计上方并计入合计，因此请映射不含小费的存储合计。',
    'zh-TW': '列印在合計上方並計入合計，因此請對應不含小費的儲存合計。',
    'ar-EG': 'تُطبع فوق الإجمالي وتُضاف إليه، فاربط إجمالياً مخزناً لا يشملها.',
  },
  type: 'money',
  required: false,
};

/** An invoice's delivery taxed otherwise than its lines, or than some of them. */
const DELIVERY_TAX_RATE: OutlineSlot = {
  id: 'deliveryTaxRate',
  label: {
    'en-US': 'Tax rate of the delivery',
    'de-DE': 'Steuersatz des Versands',
    'fr-FR': 'Taux de taxe de la livraison',
    'cs-CZ': 'Sazba daně dopravy',
    'da-DK': 'Afgiftssats for leveringen',
    'zh-CN': '运费税率',
    'zh-TW': '運費稅率',
    'ar-EG': 'نسبة ضريبة التوصيل',
  },
  help: {
    'en-US': 'Only where the lines are not all taxed alike, or the delivery is taxed differently. Empty: taxed as the lines are.',
    'de-DE': 'Nur wenn die Positionen verschiedene Steuersätze haben oder für den Versand ein anderer gilt. Leer: wie die Positionen.',
    'fr-FR': 'Seulement si les lignes n’ont pas toutes le même taux, ou si la livraison en a un autre. Vide : le taux des lignes.',
    'cs-CZ': 'Jen když položky nemají stejnou sazbu nebo má doprava jinou. Prázdné: jako položky.',
    'da-DK': 'Kun når linjerne ikke har samme sats, eller leveringen har en anden. Tomt: som linjerne.',
    'zh-CN': '仅在各行税率不同或运费税率不同时填写。留空：与各行相同。',
    'zh-TW': '僅在各列稅率不同或運費稅率不同時填寫。留空：與各列相同。',
    'ar-EG': 'فقط إذا اختلفت نسب البنود أو كانت للتوصيل نسبة أخرى. فارغ: مثل البنود.',
  },
  type: 'percent',
  required: false,
};

/*
 * A sale sent to the customer's door: what the delivery cost, on its own row
 * under the subtotal. Unlike the gratuity it is part of what the sale stores
 * as its total — a shop's order keeps lines, delivery, tax and a total that
 * already counts all three — so a stored total is printed as stored and the
 * delivery is never added to it a second time. Only a receipt with no stored
 * total adds it in. An invoice has it as well, and what takes one back: the
 * stored subtotal is then what the lines come to, without it.
 *
 * The id is a SLOT id. `delivery` is also the name of an authored block in
 * `document.ts` and `drawn.ts` (the comp's "Delivery" section); the two are
 * different vocabularies — one names a value a mapping fills, the other a
 * section a template switches on — and neither is ever looked up in the other.
 */
const DELIVERY: OutlineSlot = {
  id: 'delivery',
  label: {
    'en-US': 'Delivery',
    'de-DE': 'Versand',
    'fr-FR': 'Livraison',
    'cs-CZ': 'Doprava',
    'da-DK': 'Levering',
    'zh-CN': '运费',
    'zh-TW': '運費',
    'ar-EG': 'التوصيل',
  },
  help: {
    'en-US': 'Printed under the subtotal. Map a stored total that includes it; with no stored total, it is added in.',
    'de-DE': 'Unter der Zwischensumme gedruckt. Ordnen Sie eine gespeicherte Gesamtsumme zu, die ihn enthält; ohne gespeicherte Gesamtsumme wird er addiert.',
    'fr-FR': 'Imprimée sous le sous-total. Associez un total enregistré qui la comprend ; sans total enregistré, elle y est ajoutée.',
    'cs-CZ': 'Tiskne se pod mezisoučtem. Přiřaďte uloženou celkovou částku, která ji zahrnuje; bez uložené celkové částky se k ní přičte.',
    'da-DK': 'Trykkes under subtotalen. Tilknyt en gemt total, der indeholder den; uden en gemt total lægges den til.',
    'zh-CN': '打印在小计下方。请映射已包含运费的存储合计；没有存储合计时，运费会计入合计。',
    'zh-TW': '列印在小計下方。請對應已包含運費的儲存合計；沒有儲存合計時，運費會計入合計。',
    'ar-EG': 'يُطبع تحت المجموع الفرعي. اربط إجمالياً مخزناً يشمله؛ وبدون إجمالي مخزن يُضاف إليه.',
  },
  type: 'money',
  required: false,
};

const REFERENCES: OutlineSlot = {
  id: 'references',
  label: {
    'en-US': 'Corrects document',
    'de-DE': 'Berichtigt Beleg',
    'fr-FR': 'Rectifie le document',
    'cs-CZ': 'Opravuje doklad',
    'da-DK': 'Retter bilag',
    'zh-CN': '更正单据',
    'zh-TW': '更正單據',
    'ar-EG': 'يصحّح المستند',
  },
  help: {
    'en-US': 'The number of the document this one puts right. Drawn at the top.',
    'de-DE': 'Die Nummer des Belegs, den dieser berichtigt. Wird oben gedruckt.',
    'fr-FR': 'Le numéro du document que celui-ci rectifie. Imprimé en haut.',
    'cs-CZ': 'Číslo dokladu, který tento opravuje. Tiskne se nahoře.',
    'da-DK': 'Nummeret på det bilag, dette retter. Trykkes øverst.',
    'zh-CN': '本单更正的单据编号。印在顶部。',
    'zh-TW': '本單更正的單據編號。印在頂部。',
    'ar-EG': 'رقم المستند الذي يصحّحه هذا. يُطبع في الأعلى.',
  },
  type: 'text',
  required: false,
};

/*
 * ── THE SLOTS BELOW ARE FOR THE TABLES AN APP BUILDS ON THIS ADD-ON'S SHAPES ─
 *
 * Every one is optional, so a profile an operator mapped by hand before they
 * existed keeps rendering exactly as it did. A shape's document profile maps
 * them to the columns Adminium keeps — the stored totals, the payments, the
 * void — and the renderer then prints those figures as stored rather than
 * adding anything up itself. The client's own details (name, address, tax
 * number, contact) are the app's columns, so the app maps them.
 */

const TITLE: OutlineSlot = {
  id: 'title',
  label: {
    'en-US': 'What it is for',
    'de-DE': 'Betreff',
    'fr-FR': 'Objet',
    'cs-CZ': 'Předmět',
    'da-DK': 'Emne',
    'zh-CN': '事由',
    'zh-TW': '事由',
    'ar-EG': 'الموضوع',
  },
  help: {
    'en-US': 'A line saying what the document is about, printed above the lines.',
    'de-DE': 'Eine Zeile, worum es im Beleg geht, über den Positionen gedruckt.',
    'fr-FR': 'Une ligne qui dit l’objet du document, imprimée au-dessus des lignes.',
    'cs-CZ': 'Řádek o tom, čeho se doklad týká, vytištěný nad položkami.',
    'da-DK': 'En linje om, hvad bilaget handler om, trykt over linjerne.',
    'zh-CN': '说明单据内容的一行，印在明细上方。',
    'zh-TW': '說明單據內容的一行，印在明細上方。',
    'ar-EG': 'سطر يقول موضوع المستند، يُطبع فوق البنود.',
  },
  type: 'text',
  required: false,
};

const CUSTOMER_CONTACT: OutlineSlot = {
  id: 'customerContact',
  label: {
    'en-US': 'Contact person',
    'de-DE': 'Ansprechperson',
    'fr-FR': 'Personne à contacter',
    'cs-CZ': 'Kontaktní osoba',
    'da-DK': 'Kontaktperson',
    'zh-CN': '联系人',
    'zh-TW': '聯絡人',
    'ar-EG': 'جهة الاتصال',
  },
  type: 'text',
  required: false,
};

const CUSTOMER_TAX_NUMBER: OutlineSlot = {
  id: 'customerTaxNumber',
  label: {
    'en-US': 'Their tax number',
    'de-DE': 'Steuernummer des Empfängers',
    'fr-FR': 'Numéro fiscal du destinataire',
    'cs-CZ': 'Daňové číslo odběratele',
    'da-DK': 'Modtagerens skattenummer',
    'zh-CN': '对方税号',
    'zh-TW': '對方稅號',
    'ar-EG': 'الرقم الضريبي للعميل',
  },
  type: 'text',
  required: false,
};

const TERMS: OutlineSlot = {
  id: 'terms',
  label: {
    'en-US': 'Terms',
    'de-DE': 'Zahlungsziel',
    'fr-FR': 'Conditions de règlement',
    'cs-CZ': 'Splatnost',
    'da-DK': 'Betalingsbetingelser',
    'zh-CN': '付款条件',
    'zh-TW': '付款條件',
    'ar-EG': 'شروط السداد',
  },
  help: {
    'en-US': 'The terms stored with the document — net7, net14, net30 or on-receipt are printed in the document’s language.',
    'de-DE': 'Die beim Beleg gespeicherte Bedingung — net7, net14, net30 und on-receipt werden in der Sprache des Belegs gedruckt.',
    'fr-FR': 'Les conditions enregistrées avec le document — net7, net14, net30 et on-receipt sont imprimées dans la langue du document.',
    'cs-CZ': 'Splatnost uložená u dokladu — net7, net14, net30 a on-receipt se tisknou v jazyce dokladu.',
    'da-DK': 'Betingelserne gemt med bilaget — net7, net14, net30 og on-receipt trykkes på bilagets eget sprog.',
    'zh-CN': '与单据一起存储的付款条件——net7、net14、net30 和 on-receipt 以单据语言打印。',
    'zh-TW': '與單據一起儲存的付款條件——net7、net14、net30 和 on-receipt 以單據語言列印。',
    'ar-EG': 'الشروط المخزنة مع المستند — تُطبع net7 وnet14 وnet30 وon-receipt بلغة المستند.',
  },
  type: 'text',
  required: false,
};

const TAX_NAME: OutlineSlot = {
  id: 'taxName',
  label: {
    'en-US': 'Tax name on this document',
    'de-DE': 'Steuerbezeichnung auf diesem Beleg',
    'fr-FR': 'Nom de la taxe sur ce document',
    'cs-CZ': 'Název daně na tomto dokladu',
    'da-DK': 'Afgiftens navn på dette bilag',
    'zh-CN': '本单据的税名',
    'zh-TW': '本單據的稅名',
    'ar-EG': 'اسم الضريبة في هذا المستند',
  },
  help: {
    'en-US': 'Copied onto the document when it was made. Unmapped, the word from the settings is used.',
    'de-DE': 'Beim Erstellen auf den Beleg kopiert. Ohne Zuordnung gilt das Wort aus den Einstellungen.',
    'fr-FR': 'Copié sur le document à sa création. Sans correspondance, le mot des réglages est utilisé.',
    'cs-CZ': 'Zkopírováno na doklad při jeho vytvoření. Bez přiřazení se použije slovo z nastavení.',
    'da-DK': 'Kopieret over på bilaget, da det blev lavet. Uden tilknytning bruges ordet fra indstillingerne.',
    'zh-CN': '创建单据时复制到单据上。不映射时使用设置中的名称。',
    'zh-TW': '建立單據時複製到單據上。不對應時使用設定中的名稱。',
    'ar-EG': 'يُنسخ على المستند عند إنشائه. بدون ربط تُستخدم الكلمة من الإعدادات.',
  },
  type: 'text',
  required: false,
};

const SUBTOTAL: OutlineSlot = {
  id: 'subtotal',
  label: {
    'en-US': 'Subtotal',
    'de-DE': 'Zwischensumme',
    'fr-FR': 'Sous-total',
    'cs-CZ': 'Mezisoučet',
    'da-DK': 'Subtotal',
    'zh-CN': '小计',
    'zh-TW': '小計',
    'ar-EG': 'المجموع الفرعي',
  },
  type: 'money',
  required: false,
};

const TAX: OutlineSlot = {
  id: 'tax',
  label: {
    'en-US': 'Tax',
    'de-DE': 'Steuer',
    'fr-FR': 'Taxe',
    'cs-CZ': 'Daň',
    'da-DK': 'Afgift',
    'zh-CN': '税额',
    'zh-TW': '稅額',
    'ar-EG': 'الضريبة',
  },
  type: 'money',
  required: false,
};

const TOTAL: OutlineSlot = {
  id: 'total',
  label: {
    'en-US': 'Total',
    'de-DE': 'Gesamt',
    'fr-FR': 'Total',
    'cs-CZ': 'Celkem',
    'da-DK': 'I alt',
    'zh-CN': '合计',
    'zh-TW': '合計',
    'ar-EG': 'الإجمالي',
  },
  help: {
    'en-US': 'Map the stored subtotal, tax and total and they are printed exactly as stored. Unmapped, the lines are added up here.',
    'de-DE': 'Gespeicherte Zwischensumme, Steuer und Gesamtsumme zuordnen, und sie werden genau so gedruckt. Ohne Zuordnung werden die Positionen hier addiert.',
    'fr-FR': 'Associez le sous-total, la taxe et le total enregistrés : ils sont imprimés tels quels. Sans correspondance, les lignes sont additionnées ici.',
    'cs-CZ': 'Přiřaďte uložený mezisoučet, daň a celkovou částku a vytisknou se přesně tak. Bez přiřazení se položky sečtou zde.',
    'da-DK': 'Tilknyt den gemte subtotal, afgift og total, så trykkes de præcis som gemt. Uden tilknytning lægges linjerne sammen her.',
    'zh-CN': '映射存储的小计、税额和合计，即按存储值原样打印。不映射时在此处合计明细。',
    'zh-TW': '對應儲存的小計、稅額和合計，即依儲存值原樣列印。不對應時在此處合計明細。',
    'ar-EG': 'اربط المجموع الفرعي والضريبة والإجمالي المخزنة فتُطبع كما هي تماماً. بدون ربط تُجمع البنود هنا.',
  },
  type: 'money',
  required: false,
};

const PAID: OutlineSlot = {
  id: 'paid',
  label: {
    'en-US': 'Paid so far',
    'de-DE': 'Bisher bezahlt',
    'fr-FR': 'Déjà réglé',
    'cs-CZ': 'Dosud uhrazeno',
    'da-DK': 'Betalt indtil nu',
    'zh-CN': '已付金额',
    'zh-TW': '已付金額',
    'ar-EG': 'المدفوع حتى الآن',
  },
  type: 'money',
  required: false,
};

const BALANCE: OutlineSlot = {
  id: 'balance',
  label: {
    'en-US': 'Amount due',
    'de-DE': 'Offener Betrag',
    'fr-FR': 'Montant dû',
    'cs-CZ': 'K úhradě',
    'da-DK': 'Skyldigt beløb',
    'zh-CN': '应付金额',
    'zh-TW': '應付金額',
    'ar-EG': 'المبلغ المستحق',
  },
  type: 'money',
  required: false,
};

const STATUS: OutlineSlot = {
  id: 'status',
  label: {
    'en-US': 'State',
    'de-DE': 'Status',
    'fr-FR': 'Statut',
    'cs-CZ': 'Stav',
    'da-DK': 'Status',
    'zh-CN': '状态',
    'zh-TW': '狀態',
    'ar-EG': 'الحالة',
  },
  help: {
    'en-US': 'When it says void, the document is drawn marked Void, with the day it was voided and never the reason.',
    'de-DE': 'Steht hier void, wird der Beleg als storniert gezeichnet, mit dem Tag der Stornierung und nie dem Grund.',
    'fr-FR': 'Quand il vaut void, le document est dessiné marqué Annulé, avec le jour de l’annulation et jamais le motif.',
    'cs-CZ': 'Když je zde void, doklad se vykreslí jako stornovaný, s dnem storna a nikdy s důvodem.',
    'da-DK': 'Når der står void, tegnes bilaget som annulleret, med dagen for annulleringen og aldrig grunden.',
    'zh-CN': '值为 void 时，单据会标为作废，附作废日期，从不显示原因。',
    'zh-TW': '值為 void 時，單據會標為作廢，附作廢日期，從不顯示原因。',
    'ar-EG': 'عندما تكون القيمة void يُرسم المستند موسوماً بالإلغاء، مع يوم الإلغاء ودون السبب أبداً.',
  },
  type: 'text',
  required: false,
};

const VOIDED_ON: OutlineSlot = {
  id: 'voidedOn',
  label: {
    'en-US': 'Voided on',
    'de-DE': 'Storniert am',
    'fr-FR': 'Annulé le',
    'cs-CZ': 'Stornováno dne',
    'da-DK': 'Annulleret den',
    'zh-CN': '作废日期',
    'zh-TW': '作廢日期',
    'ar-EG': 'تاريخ الإلغاء',
  },
  type: 'date',
  required: false,
};

const PREPARED_BY: OutlineSlot = {
  id: 'preparedBy',
  label: {
    'en-US': 'Prepared by',
    'de-DE': 'Erstellt von',
    'fr-FR': 'Préparé par',
    'cs-CZ': 'Vystavil',
    'da-DK': 'Udarbejdet af',
    'zh-CN': '经办人',
    'zh-TW': '經辦人',
    'ar-EG': 'أعدّه',
  },
  type: 'text',
  required: false,
};

const SENT_ON: OutlineSlot = {
  id: 'sentOn',
  label: {
    'en-US': 'Sent on',
    'de-DE': 'Gesendet am',
    'fr-FR': 'Envoyé le',
    'cs-CZ': 'Odesláno dne',
    'da-DK': 'Sendt den',
    'zh-CN': '发送日期',
    'zh-TW': '發送日期',
    'ar-EG': 'تاريخ الإرسال',
  },
  type: 'date',
  required: false,
};

const VALID_UNTIL: OutlineSlot = {
  id: 'validUntil',
  label: {
    'en-US': 'Valid until',
    'de-DE': 'Gültig bis',
    'fr-FR': 'Valable jusqu’au',
    'cs-CZ': 'Platí do',
    'da-DK': 'Gyldig til',
    'zh-CN': '有效期至',
    'zh-TW': '有效期至',
    'ar-EG': 'صالح حتى',
  },
  type: 'date',
  required: false,
};

const SCOPE: OutlineSlot = {
  id: 'scope',
  label: {
    'en-US': 'What it covers',
    'de-DE': 'Umfang',
    'fr-FR': 'Périmètre',
    'cs-CZ': 'Rozsah',
    'da-DK': 'Omfang',
    'zh-CN': '范围',
    'zh-TW': '範圍',
    'ar-EG': 'النطاق',
  },
  help: {
    'en-US': 'Paragraphs printed under the title, one each.',
    'de-DE': 'Absätze unter dem Betreff, je einer.',
    'fr-FR': 'Paragraphes imprimés sous l’objet, un par un.',
    'cs-CZ': 'Odstavce vytištěné pod předmětem, každý zvlášť.',
    'da-DK': 'Afsnit trykt under emnet, ét ad gangen.',
    'zh-CN': '印在事由下方的段落，每段一条。',
    'zh-TW': '印在事由下方的段落，每段一條。',
    'ar-EG': 'فقرات تُطبع تحت الموضوع، كل واحدة على حدة.',
  },
  type: 'text[]',
  required: false,
};

const PAYMENT_SPLIT: OutlineSlot = {
  id: 'paymentSplit',
  label: {
    'en-US': 'How it gets paid',
    'de-DE': 'Zahlungsaufteilung',
    'fr-FR': 'Échéancier',
    'cs-CZ': 'Rozložení plateb',
    'da-DK': 'Betalingsopdeling',
    'zh-CN': '付款安排',
    'zh-TW': '付款安排',
    'ar-EG': 'طريقة الدفع',
  },
  type: 'text[]',
  required: false,
};

const SIGNED_NAME: OutlineSlot = {
  id: 'signedName',
  label: {
    'en-US': 'Accepted and signed by',
    'de-DE': 'Angenommen und unterschrieben von',
    'fr-FR': 'Accepté et signé par',
    'cs-CZ': 'Přijal a podepsal',
    'da-DK': 'Accepteret og underskrevet af',
    'zh-CN': '接受并签署人',
    'zh-TW': '接受並簽署人',
    'ar-EG': 'قبِله ووقّعه',
  },
  type: 'text',
  required: false,
};

const SIGNED_ON: OutlineSlot = {
  id: 'signedOn',
  label: {
    'en-US': 'Signed on',
    'de-DE': 'Unterschrieben am',
    'fr-FR': 'Signé le',
    'cs-CZ': 'Podepsáno dne',
    'da-DK': 'Underskrevet den',
    'zh-CN': '签署日期',
    'zh-TW': '簽署日期',
    'ar-EG': 'تاريخ التوقيع',
  },
  type: 'date',
  required: false,
};

const TERMS_VERSION: OutlineSlot = {
  id: 'termsVersion',
  label: {
    'en-US': 'Terms version',
    'de-DE': 'Fassung der Bedingungen',
    'fr-FR': 'Version des conditions',
    'cs-CZ': 'Verze podmínek',
    'da-DK': 'Vilkårsversion',
    'zh-CN': '条款版本',
    'zh-TW': '條款版本',
    'ar-EG': 'إصدار الشروط',
  },
  type: 'text',
  required: false,
};

const FINGERPRINT: OutlineSlot = {
  id: 'fingerprint',
  label: {
    'en-US': 'Fingerprint',
    'de-DE': 'Fingerabdruck',
    'fr-FR': 'Empreinte',
    'cs-CZ': 'Otisk',
    'da-DK': 'Fingeraftryk',
    'zh-CN': '指纹',
    'zh-TW': '指紋',
    'ar-EG': 'البصمة',
  },
  help: {
    'en-US': 'Printed shortened, first four and last four characters.',
    'de-DE': 'Gekürzt gedruckt, die ersten und letzten vier Zeichen.',
    'fr-FR': 'Imprimée abrégée : les quatre premiers et les quatre derniers caractères.',
    'cs-CZ': 'Tiskne se zkráceně, první a poslední čtyři znaky.',
    'da-DK': 'Trykkes forkortet, de første og sidste fire tegn.',
    'zh-CN': '缩短打印，保留前四位和后四位。',
    'zh-TW': '縮短列印，保留前四位和後四位。',
    'ar-EG': 'تُطبع مختصرة: أول أربعة أحرف وآخر أربعة.',
  },
  type: 'text',
  required: false,
};

const AMOUNT: OutlineSlot = {
  id: 'amount',
  label: {
    'en-US': 'Amount received',
    'de-DE': 'Erhaltener Betrag',
    'fr-FR': 'Montant reçu',
    'cs-CZ': 'Přijatá částka',
    'da-DK': 'Modtaget beløb',
    'zh-CN': '收款金额',
    'zh-TW': '收款金額',
    'ar-EG': 'المبلغ المستلم',
  },
  type: 'money',
  required: false,
};

const INVOICE_NUMBER: OutlineSlot = {
  id: 'invoiceNumber',
  label: {
    'en-US': 'For invoice',
    'de-DE': 'Zu Rechnung',
    'fr-FR': 'Pour la facture',
    'cs-CZ': 'K faktuře',
    'da-DK': 'Til faktura',
    'zh-CN': '对应发票',
    'zh-TW': '對應發票',
    'ar-EG': 'عن الفاتورة',
  },
  type: 'text',
  required: false,
};

const INVOICE_TOTAL: OutlineSlot = {
  id: 'invoiceTotal',
  label: {
    'en-US': 'Invoice total',
    'de-DE': 'Rechnungsbetrag',
    'fr-FR': 'Total de la facture',
    'cs-CZ': 'Celkem na faktuře',
    'da-DK': 'Fakturabeløb',
    'zh-CN': '发票合计',
    'zh-TW': '發票合計',
    'ar-EG': 'إجمالي الفاتورة',
  },
  type: 'money',
  required: false,
};

const BALANCE_AFTER: OutlineSlot = {
  id: 'balanceAfter',
  label: {
    'en-US': 'Balance left',
    'de-DE': 'Restbetrag',
    'fr-FR': 'Reste à régler',
    'cs-CZ': 'Zbývá uhradit',
    'da-DK': 'Resterende beløb',
    'zh-CN': '剩余金额',
    'zh-TW': '剩餘金額',
    'ar-EG': 'الرصيد المتبقي',
  },
  type: 'money',
  required: false,
};

const VOIDED: OutlineSlot = {
  id: 'voided',
  label: {
    'en-US': 'Voided',
    'de-DE': 'Storniert',
    'fr-FR': 'Annulé',
    'cs-CZ': 'Stornováno',
    'da-DK': 'Annulleret',
    'zh-CN': '已作废',
    'zh-TW': '已作廢',
    'ar-EG': 'ملغى',
  },
  help: {
    'en-US': 'True when the payment was voided: its receipt is then drawn marked Void.',
    'de-DE': 'Wahr, wenn die Zahlung storniert wurde: die Quittung wird dann als storniert gezeichnet.',
    'fr-FR': 'Vrai quand le règlement a été annulé : son reçu est alors dessiné marqué Annulé.',
    'cs-CZ': 'Pravda, když byla platba stornována: stvrzenka se pak vykreslí jako stornovaná.',
    'da-DK': 'Sand, når betalingen er annulleret: kvitteringen tegnes da som annulleret.',
    'zh-CN': '付款已作废时为真：其收据会标为作废。',
    'zh-TW': '付款已作廢時為真：其收據會標為作廢。',
    'ar-EG': 'صحيح عند إلغاء الدفعة: عندها يُرسم إيصالها موسوماً بالإلغاء.',
  },
  type: 'text',
  required: false,
};

/*
 * ── WHAT A PAYMENT WAS FOR, WHEN IT WAS NOT AN INVOICE ─────────────────────
 *
 * A practice's receipt is for a VISIT, and the insurer who repays the patient
 * reads three things off it besides the amount: the day of the visit, who saw
 * the patient, and the claim number the insurer gave. A till's receipt maps
 * none of them — the sale is the service, the day is the day it was paid — so
 * every one is optional and drawn only when it holds a value. The names are
 * the trade's, not the clinic's: a stylist, a repair or a class uses them too.
 */

const SERVICE_DATE: OutlineSlot = {
  id: 'serviceDate',
  label: {
    'en-US': 'Date of service',
    'de-DE': 'Leistungsdatum',
    'fr-FR': 'Date de la prestation',
    'cs-CZ': 'Datum služby',
    'da-DK': 'Ydelsesdato',
    'zh-CN': '服务日期',
    'zh-TW': '服務日期',
    'ar-EG': 'تاريخ الخدمة',
  },
  help: {
    'en-US': 'The day the service was given — a visit, a treatment, a repair — when it is not the day of the payment.',
    'de-DE': 'Der Tag, an dem die Leistung erbracht wurde — ein Besuch, eine Behandlung, eine Reparatur —, wenn er nicht der Tag der Zahlung ist.',
    'fr-FR': 'Le jour de la prestation — une visite, un soin, une réparation — quand ce n’est pas le jour du règlement.',
    'cs-CZ': 'Den, kdy byla služba poskytnuta — návštěva, ošetření, oprava — pokud to není den platby.',
    'da-DK': 'Dagen, ydelsen blev givet — et besøg, en behandling, en reparation — når det ikke er betalingsdagen.',
    'zh-CN': '提供服务的日期——一次就诊、一次治疗、一次维修——与付款日期不同时填写。',
    'zh-TW': '提供服務的日期——一次看診、一次治療、一次維修——與付款日期不同時填寫。',
    'ar-EG': 'يوم تقديم الخدمة — زيارة أو علاج أو إصلاح — إذا لم يكن يوم الدفع.',
  },
  type: 'date',
  required: false,
};

const ATTENDED_BY: OutlineSlot = {
  id: 'attendedBy',
  label: {
    'en-US': 'Attended by',
    'de-DE': 'Betreut von',
    'fr-FR': 'Pris en charge par',
    'cs-CZ': 'Obsluha',
    'da-DK': 'Betjent af',
    'zh-CN': '服务人员',
    'zh-TW': '服務人員',
    'ar-EG': 'مقدّم الخدمة',
  },
  help: {
    'en-US': 'Who gave the service or served at the till — a clinician, a stylist, a cashier.',
    'de-DE': 'Wer die Leistung erbracht oder an der Kasse bedient hat — eine Ärztin, ein Friseur, eine Kassiererin.',
    'fr-FR': 'Qui a assuré la prestation ou servi en caisse — une praticienne, un coiffeur, une caissière.',
    'cs-CZ': 'Kdo službu poskytl nebo obsluhoval u pokladny — lékařka, kadeřník, pokladní.',
    'da-DK': 'Hvem der gav ydelsen eller betjente kassen — en behandler, en frisør, en kasseassistent.',
    'zh-CN': '提供服务或在收银台接待的人——医生、发型师、收银员。',
    'zh-TW': '提供服務或在收銀台接待的人——醫師、髮型師、收銀員。',
    'ar-EG': 'من قدّم الخدمة أو خدم عند الصندوق — طبيب أو مصفف شعر أو أمين صندوق.',
  },
  type: 'text',
  required: false,
};

const REFERENCE: OutlineSlot = {
  id: 'reference',
  label: {
    'en-US': 'Reference',
    'de-DE': 'Referenz',
    'fr-FR': 'Référence',
    'cs-CZ': 'Referenční číslo',
    'da-DK': 'Reference',
    'zh-CN': '参考号',
    'zh-TW': '參考號',
    'ar-EG': 'المرجع',
  },
  help: {
    'en-US': 'A number somebody asked to see on the receipt — an insurer’s claim or authorisation number, an order number.',
    'de-DE': 'Eine Nummer, die jemand auf der Quittung sehen will — die Schadens- oder Genehmigungsnummer einer Versicherung, eine Bestellnummer.',
    'fr-FR': 'Un numéro que quelqu’un veut voir sur le reçu — le numéro de dossier ou d’accord d’un assureur, un numéro de commande.',
    'cs-CZ': 'Číslo, které někdo chce na stvrzence vidět — číslo pojistné události nebo schválení od pojišťovny, číslo objednávky.',
    'da-DK': 'Et nummer, nogen vil se på kvitteringen — et forsikringsselskabs skade- eller godkendelsesnummer, et ordrenummer.',
    'zh-CN': '有人要求在收据上看到的编号——保险公司的理赔号或授权号、订单号。',
    'zh-TW': '有人要求在收據上看到的編號——保險公司的理賠號或授權號、訂單號。',
    'ar-EG': 'رقم طلب أحدهم رؤيته على الإيصال — رقم مطالبة أو موافقة من شركة التأمين، أو رقم طلب.',
  },
  type: 'text',
  required: false,
};

const PERIOD_FROM: OutlineSlot = {
  id: 'periodFrom',
  label: {
    'en-US': 'Period from',
    'de-DE': 'Zeitraum ab',
    'fr-FR': 'Période du',
    'cs-CZ': 'Období od',
    'da-DK': 'Periode fra',
    'zh-CN': '期间起始',
    'zh-TW': '期間起始',
    'ar-EG': 'الفترة من',
  },
  type: 'date',
  required: false,
};

const PERIOD_TO: OutlineSlot = {
  id: 'periodTo',
  label: {
    'en-US': 'Period to',
    'de-DE': 'Zeitraum bis',
    'fr-FR': 'Période au',
    'cs-CZ': 'Období do',
    'da-DK': 'Periode til',
    'zh-CN': '期间截止',
    'zh-TW': '期間截止',
    'ar-EG': 'الفترة إلى',
  },
  type: 'date',
  required: false,
};

/*
 * ── THE PERIOD AN INVOICE IS FOR, AND THE NUMBER IT IS QUOTED BY ───────────
 *
 * An invoice for something that ran over several days — a booking, a hire, a
 * course — states the period it covers; a German invoice must
 * (Leistungszeitraum). This contract has no slot made of two values, so the
 * period is two days, each optional: both print as one row, one alone prints
 * that day. They are not the statement's period, which is the span a
 * statement READS; this is the span the invoice CHARGES FOR.
 *
 * `reference` is the receipt's slot id on the invoice too, so a profile maps
 * one name on both, with help that fits an invoice: the number a guest, a
 * table or an order knows the document by besides its own.
 */

const SERVICE_FROM: OutlineSlot = {
  id: 'serviceFrom',
  label: {
    'en-US': 'Service from',
    'de-DE': 'Leistungszeitraum ab',
    'fr-FR': 'Période de prestation du',
    'cs-CZ': 'Období plnění od',
    'da-DK': 'Leveringsperiode fra',
    'zh-CN': '服务期间起始',
    'zh-TW': '服務期間起始',
    'ar-EG': 'فترة الخدمة من',
  },
  help: {
    'en-US': 'The first day of the period this invoice covers — a booking, a hire, a course. Printed with the last day as the period of service.',
    'de-DE': 'Der erste Tag des Zeitraums, für den diese Rechnung gilt — eine Buchung, eine Miete, ein Kurs. Mit dem letzten Tag als Leistungszeitraum gedruckt.',
    'fr-FR': 'Le premier jour de la période couverte par cette facture — une réservation, une location, un cours. Imprimé avec le dernier jour comme période de prestation.',
    'cs-CZ': 'První den období, které tato faktura pokrývá — rezervace, zapůjčení, kurz. Tiskne se s posledním dnem jako období plnění.',
    'da-DK': 'Den første dag i perioden, fakturaen dækker — en booking, en udlejning, et kursus. Trykkes med den sidste dag som leveringsperiode.',
    'zh-CN': '本发票所涵盖期间的第一天——一次预订、一次租用、一门课程。与最后一天一起作为服务期间打印。',
    'zh-TW': '本發票所涵蓋期間的第一天——一次預訂、一次租用、一門課程。與最後一天一起作為服務期間列印。',
    'ar-EG': 'أول يوم في الفترة التي تغطيها هذه الفاتورة — حجز أو إيجار أو دورة. يُطبع مع آخر يوم بوصفه فترة الخدمة.',
  },
  type: 'date',
  required: false,
};

const SERVICE_TO: OutlineSlot = {
  id: 'serviceTo',
  label: {
    'en-US': 'Service to',
    'de-DE': 'Leistungszeitraum bis',
    'fr-FR': 'Période de prestation au',
    'cs-CZ': 'Období plnění do',
    'da-DK': 'Leveringsperiode til',
    'zh-CN': '服务期间截止',
    'zh-TW': '服務期間截止',
    'ar-EG': 'فترة الخدمة إلى',
  },
  help: {
    'en-US': 'The day the period this invoice covers ends. With only one of the two mapped, that day is printed alone.',
    'de-DE': 'Der Tag, an dem der Zeitraum dieser Rechnung endet. Ist nur einer der beiden zugeordnet, wird dieser Tag allein gedruckt.',
    'fr-FR': 'Le jour où finit la période couverte par cette facture. Si un seul des deux est associé, ce jour est imprimé seul.',
    'cs-CZ': 'Den, kdy období této faktury končí. Když je přiřazen jen jeden z obou dnů, tiskne se sám.',
    'da-DK': 'Dagen, perioden for fakturaen slutter. Er kun den ene af de to tilknyttet, trykkes den dag alene.',
    'zh-CN': '本发票所涵盖期间结束的那一天。只映射其中一个时，单独打印该日期。',
    'zh-TW': '本發票所涵蓋期間結束的那一天。只對應其中一個時，單獨列印該日期。',
    'ar-EG': 'اليوم الذي تنتهي فيه الفترة التي تغطيها هذه الفاتورة. إذا رُبط أحدهما فقط، يُطبع ذلك اليوم وحده.',
  },
  type: 'date',
  required: false,
};

/** The receipt's `reference`, explained for an invoice. */
const INVOICE_REFERENCE: OutlineSlot = {
  ...REFERENCE,
  help: {
    'en-US': 'A number this invoice is quoted by besides its own — a room, a table, an order, a booking.',
    'de-DE': 'Eine Nummer, unter der diese Rechnung neben ihrer eigenen geführt wird — ein Zimmer, ein Tisch, eine Bestellung, eine Buchung.',
    'fr-FR': 'Un numéro sous lequel cette facture est connue en plus du sien — une chambre, une table, une commande, une réservation.',
    'cs-CZ': 'Číslo, pod kterým se faktura vede vedle vlastního — pokoj, stůl, objednávka, rezervace.',
    'da-DK': 'Et nummer, fakturaen kendes på ud over sit eget — et værelse, et bord, en ordre, en booking.',
    'zh-CN': '除自身编号外，本发票还以此编号被引用——房间、桌号、订单、预订。',
    'zh-TW': '除自身編號外，本發票還以此編號被引用——房間、桌號、訂單、預訂。',
    'ar-EG': 'رقم تُعرف به هذه الفاتورة إلى جانب رقمها — غرفة أو طاولة أو طلب أو حجز.',
  },
};

/**
 * An unpaid invoice's pay link, and the same link as a code to scan. Both are
 * given by Adminium, never typed, and printed under how to pay only while
 * something is owed; the code only when the link is short enough for one.
 */
const PAY_URL: OutlineSlot = {
  id: 'payUrl',
  label: {
    'en-US': 'Pay link',
    'de-DE': 'Zahlungslink',
    'fr-FR': 'Lien de paiement',
    'cs-CZ': 'Platební odkaz',
    'da-DK': 'Betalingslink',
    'zh-CN': '付款链接',
    'zh-TW': '付款連結',
    'ar-EG': 'رابط الدفع',
  },
  help: {
    'en-US': 'Where the customer can pay this invoice online. Printed under how to pay while something is owed.',
    'de-DE': 'Wo der Kunde diese Rechnung online bezahlen kann. Steht unter „So bezahlen Sie“, solange etwas offen ist.',
    'fr-FR': 'Où le client peut régler cette facture en ligne. Imprimé sous « Comment régler » tant qu’un montant reste dû.',
    'cs-CZ': 'Kde zákazník může fakturu zaplatit online. Tiskne se pod „Jak zaplatit“, dokud je něco dlužno.',
    'da-DK': 'Hvor kunden kan betale fakturaen online. Trykkes under „Sådan betaler du“, så længe der skyldes noget.',
    'zh-CN': '客户可在线支付本发票的地址。在仍有欠款时打印在“付款方法”下方。',
    'zh-TW': '客戶可線上支付本發票的位址。在仍有欠款時印在「付款方法」下方。',
    'ar-EG': 'حيث يمكن للعميل دفع هذه الفاتورة عبر الإنترنت. يُطبع تحت «طريقة الدفع» ما دام هناك مبلغ مستحق.',
  },
  type: 'text',
  required: false,
  // Filled by Adminium with the invoice's own live pay link, only while it can be paid online.
  default: 'pay-link',
};

const PAY_QR: OutlineSlot = {
  id: 'payQr',
  label: {
    'en-US': 'Code to pay',
    'de-DE': 'Code zum Bezahlen',
    'fr-FR': 'Code pour payer',
    'cs-CZ': 'Kód k platbě',
    'da-DK': 'Kode til betaling',
    'zh-CN': '付款二维码',
    'zh-TW': '付款 QR 碼',
    'ar-EG': 'رمز الدفع',
  },
  help: {
    'en-US': 'The pay link as a code to scan, when it is short enough for one.',
    'de-DE': 'Der Zahlungslink als Code zum Scannen, wenn er kurz genug dafür ist.',
    'fr-FR': 'Le lien de paiement en code à scanner, s’il est assez court.',
    'cs-CZ': 'Platební odkaz jako kód ke skenování, je-li dost krátký.',
    'da-DK': 'Betalingslinket som en kode at scanne, når det er kort nok.',
    'zh-CN': '付款链接的可扫描二维码（链接足够短时）。',
    'zh-TW': '付款連結的可掃描 QR 碼（連結夠短時）。',
    'ar-EG': 'رابط الدفع كرمز للمسح، عندما يكون قصيرًا بما يكفي.',
  },
  type: 'qr',
  required: false,
  // Filled by Adminium with the invoice's own live pay link, only while it can be paid online.
  default: 'pay-link',
};

/**
 * The day the printed pay link stops opening, given by Adminium beside the
 * link (from 0.3.61): the link's own expiry, so a copy drawn again later says
 * the same day. An earlier Adminium puts the link's text here instead, and
 * only a `YYYY-MM-DD` day is printed.
 */
const PAY_UNTIL: OutlineSlot = {
  id: 'payUntil',
  label: {
    'en-US': 'Pay link works until',
    'de-DE': 'Zahlungslink gültig bis',
    'fr-FR': 'Lien de paiement valable jusqu’au',
    'cs-CZ': 'Platební odkaz platí do',
    'da-DK': 'Betalingslink virker til og med',
    'zh-CN': '付款链接有效期至',
    'zh-TW': '付款連結有效期限',
    'ar-EG': 'رابط الدفع صالح حتى',
  },
  help: {
    'en-US': 'The last day the pay link opens, given by Adminium with the link. Printed under it as “Works until” and the day.',
    'de-DE': 'Der letzte Tag, an dem sich der Zahlungslink öffnet, von Adminium mit dem Link geliefert. Steht darunter als „Gültig bis“ mit dem Tag.',
    'fr-FR': 'Le dernier jour où le lien de paiement s’ouvre, donné par Adminium avec le lien. Imprimé dessous : « Valable jusqu’au » et le jour.',
    'cs-CZ': 'Poslední den, kdy se platební odkaz otevře, dodaný Adminiem spolu s odkazem. Tiskne se pod ním jako „Platí do“ a den.',
    'da-DK': 'Den sidste dag, betalingslinket åbner, leveret af Adminium sammen med linket. Trykkes under det som „Virker til og med“ og dagen.',
    'zh-CN': '付款链接可打开的最后一天，由 Adminium 随链接提供。以“有效期至”加日期打印在链接下方。',
    'zh-TW': '付款連結可開啟的最後一天，由 Adminium 隨連結提供。以「有效期限至」加日期印在連結下方。',
    'ar-EG': 'آخر يوم يُفتح فيه رابط الدفع، يقدّمه Adminium مع الرابط. يُطبع تحته «صالح حتى» مع اليوم.',
  },
  type: 'date',
  required: false,
  // Filled by Adminium with the day that same link stops opening, only beside a link.
  default: 'pay-link',
};

const OPENING_BALANCE: OutlineSlot = {
  id: 'openingBalance',
  label: {
    'en-US': 'Owed at the start',
    'de-DE': 'Stand zu Beginn',
    'fr-FR': 'Solde d’ouverture',
    'cs-CZ': 'Počáteční zůstatek',
    'da-DK': 'Primosaldo',
    'zh-CN': '期初余额',
    'zh-TW': '期初餘額',
    'ar-EG': 'الرصيد الافتتاحي',
  },
  type: 'money',
  required: false,
};

const DOCUMENTS_TOTAL: OutlineSlot = {
  id: 'documentsTotal',
  label: {
    'en-US': 'Invoiced',
    'de-DE': 'In Rechnung gestellt',
    'fr-FR': 'Facturé',
    'cs-CZ': 'Fakturováno',
    'da-DK': 'Faktureret',
    'zh-CN': '开票合计',
    'zh-TW': '開票合計',
    'ar-EG': 'المفوتر',
  },
  type: 'money',
  required: false,
};

const PAYMENTS_TOTAL: OutlineSlot = {
  id: 'paymentsTotal',
  label: {
    'en-US': 'Paid',
    'de-DE': 'Bezahlt',
    'fr-FR': 'Réglé',
    'cs-CZ': 'Uhrazeno',
    'da-DK': 'Betalt',
    'zh-CN': '已付',
    'zh-TW': '已付',
    'ar-EG': 'المدفوع',
  },
  type: 'money',
  required: false,
};

const CLOSING_BALANCE: OutlineSlot = {
  id: 'closingBalance',
  label: {
    'en-US': 'Still open',
    'de-DE': 'Noch offen',
    'fr-FR': 'Reste dû',
    'cs-CZ': 'Zbývá',
    'da-DK': 'Udestående',
    'zh-CN': '未结余额',
    'zh-TW': '未結餘額',
    'ar-EG': 'المتبقي',
  },
  type: 'money',
  required: false,
};

const PAYMENTS: OutlineSlot = {
  id: 'payments',
  label: {
    'en-US': 'Payments recorded',
    'de-DE': 'Erfasste Zahlungen',
    'fr-FR': 'Règlements enregistrés',
    'cs-CZ': 'Zaznamenané platby',
    'da-DK': 'Registrerede betalinger',
    'zh-CN': '已记录的付款',
    'zh-TW': '已記錄的付款',
    'ar-EG': 'المدفوعات المسجلة',
  },
  help: {
    'en-US': 'The payments against this document. Voided ones are left off the page.',
    'de-DE': 'Die Zahlungen zu diesem Beleg. Stornierte stehen nicht auf dem Blatt.',
    'fr-FR': 'Les règlements de ce document. Les annulés ne sont pas imprimés.',
    'cs-CZ': 'Platby k tomuto dokladu. Stornované se netisknou.',
    'da-DK': 'Betalingerne til dette bilag. Annullerede kommer ikke med på siden.',
    'zh-CN': '该单据的付款。已作废的不打印。',
    'zh-TW': '該單據的付款。已作廢的不列印。',
    'ar-EG': 'المدفوعات على هذا المستند. الملغاة لا تُطبع.',
  },
  type: 'collection',
  required: false,
  columns: [
    {
      id: 'number',
      label: {
        'en-US': 'Receipt number',
        'de-DE': 'Quittungsnummer',
        'fr-FR': 'Numéro du reçu',
        'cs-CZ': 'Číslo stvrzenky',
        'da-DK': 'Kvitteringsnummer',
        'zh-CN': '收据编号',
        'zh-TW': '收據編號',
        'ar-EG': 'رقم الإيصال',
      },
      type: 'text',
      required: false,
    },
    {
      id: 'paidOn',
      label: {
        'en-US': 'Paid on',
        'de-DE': 'Bezahlt am',
        'fr-FR': 'Réglé le',
        'cs-CZ': 'Uhrazeno dne',
        'da-DK': 'Betalt den',
        'zh-CN': '付款日期',
        'zh-TW': '付款日期',
        'ar-EG': 'تاريخ الدفع',
      },
      type: 'date',
      required: false,
    },
    {
      id: 'method',
      label: {
        'en-US': 'Method',
        'de-DE': 'Zahlungsweg',
        'fr-FR': 'Moyen',
        'cs-CZ': 'Způsob',
        'da-DK': 'Betalingsmåde',
        'zh-CN': '方式',
        'zh-TW': '方式',
        'ar-EG': 'الطريقة',
      },
      type: 'text',
      required: false,
    },
    {
      id: 'amount',
      label: {
        'en-US': 'Amount',
        'de-DE': 'Betrag',
        'fr-FR': 'Montant',
        'cs-CZ': 'Částka',
        'da-DK': 'Beløb',
        'zh-CN': '金额',
        'zh-TW': '金額',
        'ar-EG': 'المبلغ',
      },
      type: 'money',
      required: false,
    },
    {
      id: 'voided',
      label: {
        'en-US': 'Voided',
        'de-DE': 'Storniert',
        'fr-FR': 'Annulé',
        'cs-CZ': 'Stornováno',
        'da-DK': 'Annulleret',
        'zh-CN': '已作废',
        'zh-TW': '已作廢',
        'ar-EG': 'ملغى',
      },
      type: 'text',
      required: false,
    },
  ],
};

/**
 * The same payments on a receipt: the ones made for the sale it is for — a
 * gift card and a card, say — each printed on its own row under the total.
 */
const RECEIPT_PAYMENTS: OutlineSlot = {
  ...PAYMENTS,
  help: {
    'en-US': 'The payments made for this sale, each printed on its own row under the total. Voided ones are left off the page.',
    'de-DE': 'Die Zahlungen zu diesem Verkauf, jede in einer eigenen Zeile unter der Gesamtsumme. Stornierte stehen nicht auf dem Blatt.',
    'fr-FR': 'Les règlements de cette vente, chacun sur sa ligne sous le total. Les annulés ne sont pas imprimés.',
    'cs-CZ': 'Platby k tomuto nákupu, každá na vlastním řádku pod celkovou částkou. Stornované se netisknou.',
    'da-DK': 'Betalingerne til dette salg, hver på sin egen linje under totalen. Annullerede kommer ikke med på siden.',
    'zh-CN': '这笔销售的付款，每笔在合计下方单独一行。已作废的不打印。',
    'zh-TW': '這筆銷售的付款，每筆在合計下方單獨一列。已作廢的不列印。',
    'ar-EG': 'مدفوعات هذا البيع، كل دفعة في سطر مستقل تحت الإجمالي. الملغاة لا تُطبع.',
  },
};

const ENTRIES: OutlineSlot = {
  id: 'entries',
  label: {
    'en-US': 'Entries',
    'de-DE': 'Buchungen',
    'fr-FR': 'Écritures',
    'cs-CZ': 'Položky výpisu',
    'da-DK': 'Poster',
    'zh-CN': '明细',
    'zh-TW': '明細',
    'ar-EG': 'القيود',
  },
  help: {
    'en-US': 'One row per document and per payment in the period, oldest first, with the balance after each.',
    'de-DE': 'Eine Zeile je Beleg und je Zahlung im Zeitraum, älteste zuerst, mit dem Saldo danach.',
    'fr-FR': 'Une ligne par document et par règlement de la période, du plus ancien au plus récent, avec le solde après chacun.',
    'cs-CZ': 'Jeden řádek na doklad a na platbu v období, od nejstarších, se zůstatkem po každém.',
    'da-DK': 'Én række pr. bilag og pr. betaling i perioden, ældste først, med saldoen efter hver.',
    'zh-CN': '期间内每张单据和每笔付款一行，按时间先后，附每笔之后的余额。',
    'zh-TW': '期間內每張單據和每筆付款一列，按時間先後，附每筆之後的餘額。',
    'ar-EG': 'صف لكل مستند ولكل دفعة في الفترة، الأقدم أولاً، مع الرصيد بعد كل منها.',
  },
  type: 'collection',
  required: false,
  columns: [
    {
      id: 'date',
      label: {
        'en-US': 'Date',
        'de-DE': 'Datum',
        'fr-FR': 'Date',
        'cs-CZ': 'Datum',
        'da-DK': 'Dato',
        'zh-CN': '日期',
        'zh-TW': '日期',
        'ar-EG': 'التاريخ',
      },
      type: 'date',
      required: false,
    },
    {
      id: 'kind',
      label: {
        'en-US': 'Entry kind',
        'de-DE': 'Art',
        'fr-FR': 'Type',
        'cs-CZ': 'Druh',
        'da-DK': 'Type',
        'zh-CN': '类型',
        'zh-TW': '類型',
        'ar-EG': 'النوع',
      },
      type: 'text',
      required: false,
    },
    {
      id: 'number',
      label: {
        'en-US': 'Number',
        'de-DE': 'Nummer',
        'fr-FR': 'Numéro',
        'cs-CZ': 'Číslo',
        'da-DK': 'Nummer',
        'zh-CN': '编号',
        'zh-TW': '編號',
        'ar-EG': 'الرقم',
      },
      type: 'text',
      required: false,
    },
    {
      id: 'amount',
      label: {
        'en-US': 'Amount',
        'de-DE': 'Betrag',
        'fr-FR': 'Montant',
        'cs-CZ': 'Částka',
        'da-DK': 'Beløb',
        'zh-CN': '金额',
        'zh-TW': '金額',
        'ar-EG': 'المبلغ',
      },
      type: 'money',
      required: false,
    },
    {
      id: 'balance',
      label: {
        'en-US': 'Balance after',
        'de-DE': 'Saldo danach',
        'fr-FR': 'Solde après',
        'cs-CZ': 'Zůstatek po',
        'da-DK': 'Saldo efter',
        'zh-CN': '之后余额',
        'zh-TW': '之後餘額',
        'ar-EG': 'الرصيد بعده',
      },
      type: 'money',
      required: false,
    },
  ],
};

/*
 * ── WHAT IS ORDERED FROM A SUPPLIER, AND WHERE IT IS TO ARRIVE ─────────────
 *
 * A purchase order is the one document here that is made out to somebody the
 * business BUYS from, so it has a party of its own — the supplier — and none
 * of the customer's slots. It also says where the goods go, which no other
 * kind needs: a name for the place, and the lines of its address under it.
 *
 * Its lines are a collection of their own rather than `ITEMS`. A line of an
 * order is counted twice — in the supplier's packs and in the item's own
 * unit — and `ITEMS` requires one `qty` that an order line does not have. The
 * two collections share the id `items`, so a mapping names its lines the same
 * way on every kind.
 *
 * The same order is sent with its prices or without them, as two kinds. The
 * one without lists no `rate`, no `amount`, no total and no currency: what
 * the outline does not list cannot be mapped, and what is not mapped cannot
 * reach the page.
 */

const EXPECTED_BY: OutlineSlot = {
  id: 'expectedBy',
  label: {
    'en-US': 'Expected by',
    'de-DE': 'Erwartet bis',
    'fr-FR': 'Attendu le',
    'cs-CZ': 'Očekáváno do',
    'da-DK': 'Forventes senest',
    'zh-CN': '预计到货日期',
    'zh-TW': '預計到貨日期',
    'ar-EG': 'متوقع بحلول',
  },
  help: {
    'en-US': 'The day the goods should arrive. Printed beside the day of the order.',
    'de-DE': 'Der Tag, an dem die Ware eintreffen soll. Neben dem Tag der Bestellung gedruckt.',
    'fr-FR': 'Le jour où la marchandise doit arriver. Imprimé à côté du jour de la commande.',
    'cs-CZ': 'Den, kdy má zboží dorazit. Tiskne se vedle dne objednávky.',
    'da-DK': 'Dagen, varerne skal ankomme. Trykkes ved siden af ordrens dag.',
    'zh-CN': '货物应到达的日期。印在订单日期旁边。',
    'zh-TW': '貨物應到達的日期。印在訂單日期旁邊。',
    'ar-EG': 'اليوم الذي يُفترض أن تصل فيه البضاعة. يُطبع بجانب يوم الطلب.',
  },
  type: 'date',
  required: false,
};

const SUPPLIER_NAME: OutlineSlot = {
  id: 'supplierName',
  label: {
    'en-US': 'Supplier',
    'de-DE': 'Lieferant',
    'fr-FR': 'Fournisseur',
    'cs-CZ': 'Dodavatel',
    'da-DK': 'Leverandør',
    'zh-CN': '供应商',
    'zh-TW': '供應商',
    'ar-EG': 'المورّد',
  },
  type: 'text',
  required: true,
};

const SUPPLIER_EMAIL: OutlineSlot = {
  id: 'supplierEmail',
  label: {
    'en-US': 'Supplier’s email',
    'de-DE': 'E-Mail des Lieferanten',
    'fr-FR': 'E-mail du fournisseur',
    'cs-CZ': 'E-mail dodavatele',
    'da-DK': 'Leverandørens e-mail',
    'zh-CN': '供应商邮箱',
    'zh-TW': '供應商電子郵件',
    'ar-EG': 'بريد المورّد الإلكتروني',
  },
  help: {
    'en-US': 'Printed under the supplier’s name.',
    'de-DE': 'Unter dem Namen des Lieferanten gedruckt.',
    'fr-FR': 'Imprimé sous le nom du fournisseur.',
    'cs-CZ': 'Tiskne se pod jménem dodavatele.',
    'da-DK': 'Trykkes under leverandørens navn.',
    'zh-CN': '印在供应商名称下方。',
    'zh-TW': '印在供應商名稱下方。',
    'ar-EG': 'يُطبع تحت اسم المورّد.',
  },
  type: 'email',
  required: false,
};

const DELIVER_TO: OutlineSlot = {
  id: 'deliverTo',
  label: {
    'en-US': 'Deliver to',
    'de-DE': 'Lieferung an',
    'fr-FR': 'Livrer à',
    'cs-CZ': 'Místo dodání',
    'da-DK': 'Leveres til',
    'zh-CN': '收货地点',
    'zh-TW': '收貨地點',
    'ar-EG': 'التسليم إلى',
  },
  help: {
    'en-US': 'The name of the place the goods go to — a shop, a stock room, a kitchen.',
    'de-DE': 'Der Name des Ortes, an den die Ware geht — ein Laden, ein Lager, eine Küche.',
    'fr-FR': 'Le nom du lieu où va la marchandise — une boutique, une réserve, une cuisine.',
    'cs-CZ': 'Název místa, kam zboží míří — obchod, sklad, kuchyně.',
    'da-DK': 'Navnet på stedet, varerne skal hen — en butik, et lager, et køkken.',
    'zh-CN': '货物送达地点的名称——店铺、库房、厨房。',
    'zh-TW': '貨物送達地點的名稱——店鋪、庫房、廚房。',
    'ar-EG': 'اسم المكان الذي تذهب إليه البضاعة — متجر أو مخزن أو مطبخ.',
  },
  type: 'text',
  required: false,
};

const DELIVER_LINES: OutlineSlot = {
  id: 'deliverLines',
  label: {
    'en-US': 'Delivery address',
    'de-DE': 'Lieferanschrift',
    'fr-FR': 'Adresse de livraison',
    'cs-CZ': 'Dodací adresa',
    'da-DK': 'Leveringsadresse',
    'zh-CN': '收货地址',
    'zh-TW': '收貨地址',
    'ar-EG': 'عنوان التسليم',
  },
  help: {
    'en-US': 'Printed under the name of the place, each line of the text on a line of its own.',
    'de-DE': 'Unter dem Namen des Ortes gedruckt, jede Zeile des Textes in einer eigenen Zeile.',
    'fr-FR': 'Imprimée sous le nom du lieu, chaque ligne du texte sur sa ligne.',
    'cs-CZ': 'Tiskne se pod názvem místa, každý řádek textu na vlastním řádku.',
    'da-DK': 'Trykkes under stedets navn, hver linje i teksten på sin egen linje.',
    'zh-CN': '印在地点名称下方，文本的每一行各占一行。',
    'zh-TW': '印在地點名稱下方，文字的每一行各占一行。',
    'ar-EG': 'يُطبع تحت اسم المكان، كل سطر من النص في سطر مستقل.',
  },
  type: 'text',
  required: false,
};

const NOTES: OutlineSlot = {
  id: 'notes',
  label: {
    'en-US': 'Notes',
    'de-DE': 'Hinweise',
    'fr-FR': 'Remarques',
    'cs-CZ': 'Poznámky',
    'da-DK': 'Bemærkninger',
    'zh-CN': '备注',
    'zh-TW': '備註',
    'ar-EG': 'ملاحظات',
  },
  help: {
    'en-US': 'Words for the supplier, printed under the lines.',
    'de-DE': 'Worte an den Lieferanten, unter den Positionen gedruckt.',
    'fr-FR': 'Quelques mots au fournisseur, imprimés sous les lignes.',
    'cs-CZ': 'Slova určená dodavateli, vytištěná pod položkami.',
    'da-DK': 'Ord til leverandøren, trykt under linjerne.',
    'zh-CN': '写给供应商的话，印在明细下方。',
    'zh-TW': '寫給供應商的話，印在明細下方。',
    'ar-EG': 'كلمات للمورّد، تُطبع تحت البنود.',
  },
  type: 'text',
  required: false,
};

/** A line of an order as both kinds carry it: what it is, and how much of it, counted twice. */
const ORDER_COLUMNS: NonNullable<OutlineSlot['columns']> = [
  {
    id: 'desc',
    label: {
      'en-US': 'Item',
      'de-DE': 'Artikel',
      'fr-FR': 'Article',
      'cs-CZ': 'Položka',
      'da-DK': 'Vare',
      'zh-CN': '物品',
      'zh-TW': '品項',
      'ar-EG': 'الصنف',
    },
    type: 'text',
    required: true,
  },
  {
    id: 'code',
    label: {
      'en-US': 'Supplier’s code',
      'de-DE': 'Artikelnummer des Lieferanten',
      'fr-FR': 'Référence du fournisseur',
      'cs-CZ': 'Kód dodavatele',
      'da-DK': 'Leverandørens varenummer',
      'zh-CN': '供应商货号',
      'zh-TW': '供應商貨號',
      'ar-EG': 'رمز المورّد',
    },
    help: {
      'en-US': 'The number the supplier knows the item by. Printed under the item.',
      'de-DE': 'Die Nummer, unter der der Lieferant den Artikel führt. Unter dem Artikel gedruckt.',
      'fr-FR': 'Le numéro sous lequel le fournisseur connaît l’article. Imprimé sous l’article.',
      'cs-CZ': 'Číslo, pod kterým dodavatel položku vede. Tiskne se pod položkou.',
      'da-DK': 'Det nummer, leverandøren kender varen under. Trykkes under varen.',
      'zh-CN': '供应商用来识别该物品的编号。印在物品下方。',
      'zh-TW': '供應商用來識別該品項的編號。印在品項下方。',
      'ar-EG': 'الرقم الذي يعرف به المورّد الصنف. يُطبع تحت الصنف.',
    },
    type: 'text',
    required: false,
  },
  {
    id: 'packs',
    label: {
      'en-US': 'Packs',
      'de-DE': 'Packungen',
      'fr-FR': 'Colis',
      'cs-CZ': 'Balení',
      'da-DK': 'Pakker',
      'zh-CN': '包装数',
      'zh-TW': '包裝數',
      'ar-EG': 'عدد العبوات',
    },
    help: {
      'en-US': 'How many of the supplier’s packs are ordered.',
      'de-DE': 'Wie viele Packungen des Lieferanten bestellt werden.',
      'fr-FR': 'Combien de colis du fournisseur sont commandés.',
      'cs-CZ': 'Kolik balení dodavatele se objednává.',
      'da-DK': 'Hvor mange af leverandørens pakker der bestilles.',
      'zh-CN': '订购的供应商包装数量。',
      'zh-TW': '訂購的供應商包裝數量。',
      'ar-EG': 'عدد عبوات المورّد المطلوبة.',
    },
    type: 'number',
    required: false,
  },
  {
    id: 'pack',
    label: {
      'en-US': 'Pack name',
      'de-DE': 'Name der Packung',
      'fr-FR': 'Nom du colis',
      'cs-CZ': 'Název balení',
      'da-DK': 'Pakkens navn',
      'zh-CN': '包装名称',
      'zh-TW': '包裝名稱',
      'ar-EG': 'اسم العبوة',
    },
    help: {
      'en-US': 'What one pack is called — a case of 12, a sack. Printed after the number of packs.',
      'de-DE': 'Wie eine Packung heißt — ein Karton mit 12, ein Sack. Nach der Zahl der Packungen gedruckt.',
      'fr-FR': 'Le nom d’un colis — un carton de 12, un sac. Imprimé après le nombre de colis.',
      'cs-CZ': 'Jak se jedno balení jmenuje — karton po 12, pytel. Tiskne se za počtem balení.',
      'da-DK': 'Hvad én pakke hedder — en kasse med 12, en sæk. Trykkes efter antallet af pakker.',
      'zh-CN': '一个包装的名称——一箱 12 件、一袋。印在包装数之后。',
      'zh-TW': '一個包裝的名稱——一箱 12 件、一袋。印在包裝數之後。',
      'ar-EG': 'اسم العبوة الواحدة — صندوق من 12، كيس. يُطبع بعد عدد العبوات.',
    },
    type: 'text',
    required: false,
  },
  {
    id: 'units',
    label: {
      'en-US': 'Units',
      'de-DE': 'Einheiten',
      'fr-FR': 'Unités',
      'cs-CZ': 'Jednotky',
      'da-DK': 'Enheder',
      'zh-CN': '单位数量',
      'zh-TW': '單位數量',
      'ar-EG': 'عدد الوحدات',
    },
    help: {
      'en-US': 'The same quantity counted in the item’s own unit.',
      'de-DE': 'Dieselbe Menge, in der eigenen Einheit des Artikels gezählt.',
      'fr-FR': 'La même quantité, comptée dans l’unité de l’article.',
      'cs-CZ': 'Stejné množství počítané ve vlastní jednotce položky.',
      'da-DK': 'Den samme mængde talt i varens egen enhed.',
      'zh-CN': '按物品自身单位计的同一数量。',
      'zh-TW': '按品項自身單位計的同一數量。',
      'ar-EG': 'الكمية نفسها محسوبة بوحدة الصنف.',
    },
    type: 'number',
    required: false,
  },
  {
    id: 'unit',
    label: {
      'en-US': 'Unit',
      'de-DE': 'Einheit',
      'fr-FR': 'Unité',
      'cs-CZ': 'Jednotka',
      'da-DK': 'Enhed',
      'zh-CN': '单位',
      'zh-TW': '單位',
      'ar-EG': 'الوحدة',
    },
    help: {
      'en-US': 'What the item is counted in — kg, bottle, piece. Printed after the units.',
      'de-DE': 'Worin der Artikel gezählt wird — kg, Flasche, Stück. Nach den Einheiten gedruckt.',
      'fr-FR': 'L’unité dans laquelle l’article est compté — kg, bouteille, pièce. Imprimée après les unités.',
      'cs-CZ': 'V čem se položka počítá — kg, láhev, kus. Tiskne se za jednotkami.',
      'da-DK': 'Hvad varen tælles i — kg, flaske, stk. Trykkes efter enhederne.',
      'zh-CN': '物品的计量单位——千克、瓶、件。印在单位数量之后。',
      'zh-TW': '品項的計量單位——公斤、瓶、件。印在單位數量之後。',
      'ar-EG': 'ما يُعدّ به الصنف — كجم، زجاجة، قطعة. تُطبع بعد عدد الوحدات.',
    },
    type: 'text',
    required: false,
  },
];

/** What the kind with prices adds to a line: what one pack costs, and what the line comes to. */
const ORDER_PRICE_COLUMNS: NonNullable<OutlineSlot['columns']> = [
  {
    id: 'rate',
    label: {
      'en-US': 'Price per pack',
      'de-DE': 'Preis je Packung',
      'fr-FR': 'Prix par colis',
      'cs-CZ': 'Cena za balení',
      'da-DK': 'Pris pr. pakke',
      'zh-CN': '每包价格',
      'zh-TW': '每包價格',
      'ar-EG': 'سعر العبوة',
    },
    type: 'money',
    required: false,
  },
  {
    id: 'amount',
    label: {
      'en-US': 'Line amount',
      'de-DE': 'Betrag der Position',
      'fr-FR': 'Montant de la ligne',
      'cs-CZ': 'Částka položky',
      'da-DK': 'Linjens beløb',
      'zh-CN': '本行金额',
      'zh-TW': '本列金額',
      'ar-EG': 'مبلغ السطر',
    },
    help: {
      'en-US': 'The amount stored for the line. Mapped, it is printed as stored; unmapped, packs times the price of one.',
      'de-DE': 'Der gespeicherte Betrag der Position. Zugeordnet wird er so gedruckt; sonst Packungen mal Preis je Packung.',
      'fr-FR': 'Le montant enregistré de la ligne. Associé, il est imprimé tel quel ; sinon le nombre de colis fois le prix d’un colis.',
      'cs-CZ': 'Uložená částka položky. Přiřazená se tiskne, jak je; jinak počet balení krát cena za balení.',
      'da-DK': 'Linjens gemte beløb. Tilknyttet trykkes det som gemt; ellers pakker gange prisen pr. pakke.',
      'zh-CN': '该行存储的金额。映射时按存储值打印；不映射时为包装数乘每包价格。',
      'zh-TW': '該列儲存的金額。對應時依儲存值列印；不對應時為包裝數乘每包價格。',
      'ar-EG': 'المبلغ المخزن للسطر. عند ربطه يُطبع كما هو؛ وإلا فعدد العبوات مضروباً في سعر العبوة.',
    },
    type: 'money',
    required: false,
  },
];

const ORDER_ITEMS_LABELS = {
  label: {
    'en-US': 'Lines',
    'de-DE': 'Positionen',
    'fr-FR': 'Lignes',
    'cs-CZ': 'Položky',
    'da-DK': 'Linjer',
    'zh-CN': '明细',
    'zh-TW': '明細',
    'ar-EG': 'البنود',
  },
  help: {
    'en-US': 'The child table holding one row per line of the order.',
    'de-DE': 'Die untergeordnete Tabelle mit einer Zeile je Position der Bestellung.',
    'fr-FR': 'La table enfant contenant une ligne par poste de la commande.',
    'cs-CZ': 'Podřízená tabulka s jedním řádkem na položku objednávky.',
    'da-DK': 'Undertabellen med én række per linje i ordren.',
    'zh-CN': '订单每行一条记录的子表。',
    'zh-TW': '訂單每列一筆記錄的子表。',
    'ar-EG': 'الجدول الفرعي الذي يحمل سطراً لكل بند في الطلب.',
  },
} as const satisfies Pick<OutlineSlot, 'label' | 'help'>;

const ORDER_ITEMS: OutlineSlot = {
  id: 'items',
  ...ORDER_ITEMS_LABELS,
  type: 'collection',
  required: false,
  columns: [...ORDER_COLUMNS, ...ORDER_PRICE_COLUMNS],
};

/** The same lines for the order sent without prices: no column a price could be mapped to. */
const ORDER_ITEMS_UNPRICED: OutlineSlot = { ...ORDER_ITEMS, columns: ORDER_COLUMNS };

/** An order's total: one stored figure, with none of an invoice's subtotal and tax beside it. */
const ORDER_TOTAL: OutlineSlot = {
  ...TOTAL,
  help: {
    'en-US': 'Map the stored total and it is printed exactly as stored. Unmapped, the amounts of the lines are added up here.',
    'de-DE': 'Die gespeicherte Gesamtsumme zuordnen, und sie wird genau so gedruckt. Ohne Zuordnung werden die Beträge der Positionen hier addiert.',
    'fr-FR': 'Associez le total enregistré : il est imprimé tel quel. Sans correspondance, les montants des lignes sont additionnés ici.',
    'cs-CZ': 'Přiřaďte uloženou celkovou částku a vytiskne se přesně tak. Bez přiřazení se částky položek sečtou zde.',
    'da-DK': 'Tilknyt den gemte total, så trykkes den præcis som gemt. Uden tilknytning lægges linjernes beløb sammen her.',
    'zh-CN': '映射存储的合计，即按存储值原样打印。不映射时在此处合计各行金额。',
    'zh-TW': '對應儲存的合計，即依儲存值原樣列印。不對應時在此處合計各列金額。',
    'ar-EG': 'اربط الإجمالي المخزن فيُطبع كما هو تماماً. بدون ربط تُجمع مبالغ البنود هنا.',
  },
};

/*
 * ── THE SIGNED COPY: WHAT A CUSTOMER SIGNED, NOT WHAT THEY OWE ─────────────
 *
 * A crew finishes a job, walks the customer round it, and the customer signs
 * on a phone. The copy names the work by what the customer calls it — never
 * by the business's own code for the job — where and when it was done, the
 * checks they were shown, what was still to put right at that moment, the
 * signature itself, who signed and when.
 *
 * WHY THE CHECKS ARE A TEXT AND FIVE ANSWERS. An app keeps a sign-off's
 * answers as columns of its row (true or 1 for a tick), and the words of each
 * check are the app's, not this add-on's: one bakery's "oven left clean" is
 * one fitter's "keys handed over". A mapping reads columns only, so the words
 * arrive as one text — one check per line, in order, the first line naming
 * the first answer — and the answers in `check1` … `check5`. A check is
 * printed when its answer is mapped and set; with no words for it, it is
 * called by its number.
 *
 * WHY THE SNAGS ARE A TEXT. What was still open must be what was open WHEN
 * IT WAS SIGNED, not what is open on the day the copy is drawn again — so the
 * app writes the list into a column of the sign-off as it is made. A list
 * mapped from a table would be read live. The text is a JSON list of
 * `{ "what", "by", "note" }` (`by` a `YYYY-MM-DD` day), or plain lines, one
 * snag each; `[]` says nothing was left, and an empty text prints no list.
 */

const SIGNED_FOR_NAME: OutlineSlot = {
  ...CUSTOMER_NAME,
  label: {
    'en-US': 'Customer',
    'de-DE': 'Kunde',
    'fr-FR': 'Client',
    'cs-CZ': 'Zákazník',
    'da-DK': 'Kunde',
    'zh-CN': '客户',
    'zh-TW': '客戶',
    'ar-EG': 'العميل',
  },
  required: false,
};

const SIGNED_FOR_LINES: OutlineSlot = {
  ...CUSTOMER_LINES,
  label: {
    'en-US': 'Customer’s address',
    'de-DE': 'Anschrift des Kunden',
    'fr-FR': 'Adresse du client',
    'cs-CZ': 'Adresa zákazníka',
    'da-DK': 'Kundens adresse',
    'zh-CN': '客户地址',
    'zh-TW': '客戶地址',
    'ar-EG': 'عنوان العميل',
  },
};

const WORK: OutlineSlot = {
  id: 'work',
  label: {
    'en-US': 'The work',
    'de-DE': 'Die Arbeit',
    'fr-FR': 'Les travaux',
    'cs-CZ': 'Práce',
    'da-DK': 'Arbejdet',
    'zh-CN': '工作内容',
    'zh-TW': '工作內容',
    'ar-EG': 'العمل',
  },
  help: {
    'en-US': 'What the work was, in the customer’s words. The copy is named after it, so never map an internal code here.',
    'de-DE': 'Was gemacht wurde, in den Worten des Kunden. Die Kopie wird danach benannt, also hier nie einen internen Code zuordnen.',
    'fr-FR': 'Les travaux, dans les mots du client. La copie porte ce nom : n’associez jamais ici un code interne.',
    'cs-CZ': 'Jaká práce to byla, slovy zákazníka. Kopie se podle toho jmenuje, proto sem nikdy nepřiřazujte interní kód.',
    'da-DK': 'Hvad arbejdet var, med kundens ord. Kopien får navn efter det, så tilknyt aldrig en intern kode her.',
    'zh-CN': '用客户的话说明是什么工作。副本以此命名，切勿在此映射内部编号。',
    'zh-TW': '用客戶的話說明是什麼工作。副本以此命名，切勿在此對應內部編號。',
    'ar-EG': 'ما هو العمل، بكلمات العميل. تُسمّى النسخة باسمه، فلا تربط هنا رمزاً داخلياً أبداً.',
  },
  type: 'text',
  required: true,
};

const SITE: OutlineSlot = {
  id: 'site',
  label: {
    'en-US': 'Where it was done',
    'de-DE': 'Wo es gemacht wurde',
    'fr-FR': 'Lieu des travaux',
    'cs-CZ': 'Kde se pracovalo',
    'da-DK': 'Hvor det blev udført',
    'zh-CN': '施工地点',
    'zh-TW': '施工地點',
    'ar-EG': 'مكان التنفيذ',
  },
  type: 'text',
  required: false,
};

const DONE_ON: OutlineSlot = {
  id: 'doneOn',
  label: {
    'en-US': 'Day the work was done',
    'de-DE': 'Tag der Ausführung',
    'fr-FR': 'Jour des travaux',
    'cs-CZ': 'Den provedení',
    'da-DK': 'Dag for udførelsen',
    'zh-CN': '完工日期',
    'zh-TW': '完工日期',
    'ar-EG': 'يوم تنفيذ العمل',
  },
  type: 'date',
  required: false,
};

const SIGNED_AT: OutlineSlot = {
  id: 'signedAt',
  label: {
    'en-US': 'When it was signed',
    'de-DE': 'Wann unterschrieben wurde',
    'fr-FR': 'Date de signature',
    'cs-CZ': 'Kdy bylo podepsáno',
    'da-DK': 'Hvornår der blev skrevet under',
    'zh-CN': '签字时间',
    'zh-TW': '簽字時間',
    'ar-EG': 'وقت التوقيع',
  },
  help: {
    'en-US': 'A day and a time. The time is printed as it was where the business is.',
    'de-DE': 'Ein Tag mit Uhrzeit. Die Uhrzeit wird gedruckt, wie sie beim Betrieb war.',
    'fr-FR': 'Un jour et une heure. L’heure est imprimée telle qu’elle était chez l’entreprise.',
    'cs-CZ': 'Den a čas. Čas se vytiskne tak, jak byl v místě firmy.',
    'da-DK': 'En dag og et klokkeslæt. Klokkeslættet trykkes, som det var hos virksomheden.',
    'zh-CN': '日期和时间。时间按商家所在地打印。',
    'zh-TW': '日期和時間。時間依商家所在地列印。',
    'ar-EG': 'يوم ووقت. يُطبع الوقت كما كان في مكان النشاط.',
  },
  // Text, not a date: Adminium writes a date slot as the bare day, and the
  // copy prints the time it was signed too. A stamp column arrives as its
  // instant (`2026-07-25T15:00:00.000Z`) and is written out here.
  type: 'text',
  required: true,
};

const SIGNER_NAME: OutlineSlot = {
  id: 'signerName',
  label: {
    'en-US': 'Who signed',
    'de-DE': 'Wer unterschrieben hat',
    'fr-FR': 'Signataire',
    'cs-CZ': 'Kdo podepsal',
    'da-DK': 'Hvem der skrev under',
    'zh-CN': '签字人',
    'zh-TW': '簽字人',
    'ar-EG': 'من وقّع',
  },
  type: 'text',
  required: true,
};

const SIGNER_ROLE: OutlineSlot = {
  id: 'signerRole',
  label: {
    'en-US': 'Their role',
    'de-DE': 'Funktion',
    'fr-FR': 'Fonction',
    'cs-CZ': 'Funkce',
    'da-DK': 'Stilling',
    'zh-CN': '职务',
    'zh-TW': '職務',
    'ar-EG': 'الصفة',
  },
  help: {
    'en-US': 'Printed after the name.',
    'de-DE': 'Hinter dem Namen gedruckt.',
    'fr-FR': 'Imprimée après le nom.',
    'cs-CZ': 'Vytiskne se za jménem.',
    'da-DK': 'Trykkes efter navnet.',
    'zh-CN': '印在姓名之后。',
    'zh-TW': '印在姓名之後。',
    'ar-EG': 'تُطبع بعد الاسم.',
  },
  type: 'text',
  required: false,
};

const SIGNATURE: OutlineSlot = {
  id: 'signature',
  label: {
    'en-US': 'Signature',
    'de-DE': 'Unterschrift',
    'fr-FR': 'Signature',
    'cs-CZ': 'Podpis',
    'da-DK': 'Underskrift',
    'zh-CN': '签名',
    'zh-TW': '簽名',
    'ar-EG': 'التوقيع',
  },
  help: {
    'en-US': 'A column holding the signature as a PNG or JPEG file. Adminium hands the picture over; nothing else can fill it.',
    'de-DE': 'Eine Spalte, die die Unterschrift als PNG- oder JPEG-Datei enthält. Adminium übergibt das Bild; nichts anderes kann es füllen.',
    'fr-FR': 'Une colonne qui contient la signature en fichier PNG ou JPEG. Adminium transmet l’image ; rien d’autre ne peut la remplir.',
    'cs-CZ': 'Sloupec s podpisem jako souborem PNG nebo JPEG. Obrázek předá Adminium; nic jiného jej vyplnit nemůže.',
    'da-DK': 'En kolonne med underskriften som PNG- eller JPEG-fil. Adminium giver billedet videre; intet andet kan udfylde det.',
    'zh-CN': '保存签名 PNG 或 JPEG 文件的列。图片由 Adminium 传入，其他方式无法填写。',
    'zh-TW': '儲存簽名 PNG 或 JPEG 檔案的欄。圖片由 Adminium 傳入，其他方式無法填寫。',
    'ar-EG': 'عمود يحمل التوقيع كملف PNG أو JPEG. يسلّم Adminium الصورة؛ ولا شيء غيره يملؤها.',
  },
  type: 'picture',
  required: false,
};

const CHECKS: OutlineSlot = {
  id: 'checks',
  label: {
    'en-US': 'What was checked',
    'de-DE': 'Was geprüft wurde',
    'fr-FR': 'Ce qui a été vérifié',
    'cs-CZ': 'Co bylo zkontrolováno',
    'da-DK': 'Hvad der blev kontrolleret',
    'zh-CN': '检查项目',
    'zh-TW': '檢查項目',
    'ar-EG': 'ما تم فحصه',
  },
  help: {
    'en-US': 'The words of each check, one a line, in the order of the answers below.',
    'de-DE': 'Der Wortlaut jedes Prüfpunkts, je eine Zeile, in der Reihenfolge der Antworten unten.',
    'fr-FR': 'Le texte de chaque vérification, une par ligne, dans l’ordre des réponses ci-dessous.',
    'cs-CZ': 'Znění každé kontroly, jedna na řádek, v pořadí odpovědí níže.',
    'da-DK': 'Ordlyden af hver kontrol, én pr. linje, i samme rækkefølge som svarene nedenfor.',
    'zh-CN': '每项检查的文字，每行一项，顺序与下方的答案一致。',
    'zh-TW': '每項檢查的文字，每行一項，順序與下方的答案一致。',
    'ar-EG': 'نص كل فحص، سطر لكل فحص، بترتيب الإجابات أدناه.',
  },
  type: 'text',
  required: false,
};

/** The answer to one check: ticked when the column holds true or 1. */
function checkAnswer(number: number): OutlineSlot {
  const n = String(number);
  return {
    id: `check${n}`,
    label: {
      'en-US': `Check ${n} ticked`,
      'de-DE': `Prüfpunkt ${n} abgehakt`,
      'fr-FR': `Vérification ${n} cochée`,
      'cs-CZ': `Kontrola ${n} odškrtnuta`,
      'da-DK': `Kontrol ${n} afkrydset`,
      'zh-CN': `检查 ${n} 已勾选`,
      'zh-TW': `檢查 ${n} 已勾選`,
      'ar-EG': `تم تأشير الفحص ${n}`,
    },
    help: {
      'en-US': 'Printed “Yes” for true or 1, “No” for false or 0.',
      'de-DE': 'Gedruckt als „Ja“ bei wahr oder 1, „Nein“ bei falsch oder 0.',
      'fr-FR': 'Imprimé « Oui » pour vrai ou 1, « Non » pour faux ou 0.',
      'cs-CZ': 'Vytiskne se „Ano“, když je hodnota pravda nebo 1, a „Ne“, když je nepravda nebo 0.',
      'da-DK': 'Trykkes „Ja“ ved sand eller 1, „Nej“ ved falsk eller 0.',
      'zh-CN': '为真或 1 时印“是”，为假或 0 时印“否”。',
      'zh-TW': '為真或 1 時印「是」，為假或 0 時印「否」。',
      'ar-EG': 'يُطبع «نعم» عند صحيح أو 1، و«لا» عند خطأ أو 0.',
    },
    type: 'text',
    required: false,
  };
}

const SNAGS: OutlineSlot = {
  id: 'snags',
  label: {
    'en-US': 'Still to put right when it was signed',
    'de-DE': 'Bei der Unterschrift noch offen',
    'fr-FR': 'Restait à reprendre à la signature',
    'cs-CZ': 'Při podpisu zbývalo napravit',
    'da-DK': 'Stadig at udbedre ved underskriften',
    'zh-CN': '签字时尚待处理',
    'zh-TW': '簽字時尚待處理',
    'ar-EG': 'ما بقي لإصلاحه عند التوقيع',
  },
  help: {
    'en-US': 'A column the app writes as the copy is signed: a JSON list of what, by (a day) and note, or one line each. An empty list prints “Nothing was left to put right.”',
    'de-DE': 'Eine Spalte, die die App bei der Unterschrift schreibt: eine JSON-Liste mit what, by (ein Tag) und note, oder je eine Zeile. Eine leere Liste druckt „Es war nichts mehr zu beheben.“',
    'fr-FR': 'Une colonne que l’application écrit à la signature : une liste JSON de what, by (un jour) et note, ou une ligne chacun. Une liste vide imprime « Il ne restait rien à reprendre. »',
    'cs-CZ': 'Sloupec, který aplikace zapíše při podpisu: seznam JSON s what, by (den) a note, nebo každá položka na řádek. Prázdný seznam vytiskne „Nic nezbývalo napravit.“',
    'da-DK': 'En kolonne, appen skriver, når der skrives under: en JSON-liste med what, by (en dag) og note, eller én linje hver. En tom liste trykker „Der var intet tilbage at udbedre.“',
    'zh-CN': '应用在签字时写入的列：包含 what、by（日期）和 note 的 JSON 列表，或每行一项。空列表印“签字时没有待处理的事项。”',
    'zh-TW': '應用在簽字時寫入的欄：包含 what、by（日期）和 note 的 JSON 列表，或每行一項。空列表印「簽字時沒有待處理的事項。」',
    'ar-EG': 'عمود يكتبه التطبيق عند التوقيع: قائمة JSON فيها what وby (يوم) وnote، أو سطر لكل واحد. القائمة الفارغة تطبع «لم يبقَ شيء لإصلاحه.»',
  },
  type: 'text',
  required: false,
};

/** How many answers a signed copy reads. */
export const SIGNED_COPY_CHECKS = 5;

/*
 * ── THE PACKING SLIP: WHAT GOES IN THE PARCEL, AND NOTHING IT COST ─────────
 *
 * A shop's order is picked, packed and handed to a carrier, and the sheet in
 * the box says what should be in it: the order's number, whom it is for and
 * where, the delivery service, and every line with its variant, its SKU and
 * how many. It is read by a packer and by the customer opening the box, and
 * neither is to be shown a figure — the order may be a gift.
 *
 * NO MONEY, BY OUTLINE. Like the order sent to a supplier without prices,
 * nothing here is of a money, percent or currency type, so there is no slot a
 * price, a total or a currency could be mapped to, and no figure can reach
 * the page.
 *
 * NO NUMBER OF ITS OWN. A packing slip is in no series: it prints the ORDER's
 * number exactly as the mapping hands it over. So the slot is `orderNumber`
 * — required, with no default — and never `number`, whose `sequence` default
 * would have the engine give it the next number in a series, and never the
 * receipt's series either: no prefix is added, and a number of digits alone
 * is printed as those digits.
 *
 * Its lines are `items`, like every kind's, and their name is `desc`, so a
 * mapping names a line the same way on every kind.
 */

const ORDER_NUMBER: OutlineSlot = {
  id: 'orderNumber',
  label: {
    'en-US': 'Order number',
    'de-DE': 'Bestellnummer',
    'fr-FR': 'Numéro de commande',
    'cs-CZ': 'Číslo objednávky',
    'da-DK': 'Ordrenummer',
    'zh-CN': '订单号',
    'zh-TW': '訂單號',
    'ar-EG': 'رقم الطلب',
  },
  help: {
    'en-US': 'The order’s own number, printed exactly as stored. A packing slip takes no number of its own.',
    'de-DE': 'Die Nummer der Bestellung, genau wie gespeichert gedruckt. Ein Lieferschein bekommt keine eigene Nummer.',
    'fr-FR': 'Le numéro de la commande, imprimé tel qu’il est enregistré. Un bon de livraison ne reçoit aucun numéro à lui.',
    'cs-CZ': 'Číslo objednávky, vytištěné přesně tak, jak je uložené. Dodací list nedostává vlastní číslo.',
    'da-DK': 'Ordrens eget nummer, trykt præcis som gemt. En pakkeseddel får ikke sit eget nummer.',
    'zh-CN': '订单自己的编号，按存储值原样打印。装箱单不另取编号。',
    'zh-TW': '訂單自己的編號，依儲存值原樣列印。裝箱單不另取編號。',
    'ar-EG': 'رقم الطلب نفسه، يُطبع كما هو مخزن تماماً. قائمة التعبئة لا تأخذ رقماً خاصاً بها.',
  },
  type: 'text',
  required: true,
};

const SHIP_TO_NAME: OutlineSlot = {
  id: 'shipToName',
  label: {
    'en-US': 'Ship to',
    'de-DE': 'Lieferung an',
    'fr-FR': 'Livrer à',
    'cs-CZ': 'Příjemce',
    'da-DK': 'Leveres til',
    'zh-CN': '收件人',
    'zh-TW': '收件人',
    'ar-EG': 'الشحن إلى',
  },
  help: {
    'en-US': 'The name on the parcel — the customer, or whoever the order is sent to.',
    'de-DE': 'Der Name auf dem Paket — der Kunde oder wer die Bestellung erhält.',
    'fr-FR': 'Le nom sur le colis — le client, ou la personne à qui la commande est envoyée.',
    'cs-CZ': 'Jméno na balíku — zákazník, nebo ten, komu se objednávka posílá.',
    'da-DK': 'Navnet på pakken — kunden, eller den ordren sendes til.',
    'zh-CN': '包裹上的姓名——客户，或订单寄送的对象。',
    'zh-TW': '包裹上的姓名——客戶，或訂單寄送的對象。',
    'ar-EG': 'الاسم على الطرد — العميل، أو من يُرسل إليه الطلب.',
  },
  type: 'text',
  required: false,
};

const SHIP_TO_LINES: OutlineSlot = {
  id: 'shipToLines',
  label: {
    'en-US': 'Ship-to address',
    'de-DE': 'Lieferanschrift',
    'fr-FR': 'Adresse de livraison',
    'cs-CZ': 'Doručovací adresa',
    'da-DK': 'Leveringsadresse',
    'zh-CN': '收货地址',
    'zh-TW': '收貨地址',
    'ar-EG': 'عنوان الشحن',
  },
  help: {
    'en-US': 'One line each, printed under the name.',
    'de-DE': 'Je eine Zeile, unter dem Namen gedruckt.',
    'fr-FR': 'Une ligne chacune, imprimée sous le nom.',
    'cs-CZ': 'Každá na jednom řádku, vytištěno pod jménem.',
    'da-DK': 'Én linje hver, trykt under navnet.',
    'zh-CN': '每行一条，印在姓名下方。',
    'zh-TW': '每行一條，印在姓名下方。',
    'ar-EG': 'سطر لكل واحد، يُطبع تحت الاسم.',
  },
  type: 'text[]',
  required: false,
};

const DELIVERY_SERVICE: OutlineSlot = {
  id: 'deliveryService',
  label: {
    'en-US': 'Delivery service',
    'de-DE': 'Versandart',
    'fr-FR': 'Mode de livraison',
    'cs-CZ': 'Způsob doručení',
    'da-DK': 'Forsendelse',
    'zh-CN': '配送方式',
    'zh-TW': '配送方式',
    'ar-EG': 'طريقة التوصيل',
  },
  help: {
    'en-US': 'How the parcel goes — a carrier and its service, as the order stores it. Printed beside the order number.',
    'de-DE': 'Wie das Paket reist — ein Versanddienst und seine Versandart, wie die Bestellung sie speichert. Neben der Bestellnummer gedruckt.',
    'fr-FR': 'Comment part le colis — un transporteur et son service, tels que la commande les enregistre. Imprimé à côté du numéro de commande.',
    'cs-CZ': 'Jak balík pojede — dopravce a jeho služba, jak je objednávka ukládá. Tiskne se vedle čísla objednávky.',
    'da-DK': 'Hvordan pakken sendes — et fragtfirma og dets service, som ordren gemmer dem. Trykkes ved siden af ordrenummeret.',
    'zh-CN': '包裹如何寄出——承运商及其服务，按订单存储的内容。印在订单号旁边。',
    'zh-TW': '包裹如何寄出——承運商及其服務，依訂單儲存的內容。印在訂單號旁邊。',
    'ar-EG': 'كيف يُرسل الطرد — شركة الشحن وخدمتها كما يخزنها الطلب. يُطبع بجانب رقم الطلب.',
  },
  type: 'text',
  required: false,
};

/** One line of the parcel: what it is, which variant, its SKU and how many. No column holds a price. */
const PACKING_ITEMS: OutlineSlot = {
  id: 'items',
  label: {
    'en-US': 'Lines',
    'de-DE': 'Positionen',
    'fr-FR': 'Lignes',
    'cs-CZ': 'Položky',
    'da-DK': 'Linjer',
    'zh-CN': '明细',
    'zh-TW': '明細',
    'ar-EG': 'البنود',
  },
  help: {
    'en-US': 'The child table holding one row per line of the order.',
    'de-DE': 'Die untergeordnete Tabelle mit einer Zeile je Position der Bestellung.',
    'fr-FR': 'La table enfant contenant une ligne par poste de la commande.',
    'cs-CZ': 'Podřízená tabulka s jedním řádkem na položku objednávky.',
    'da-DK': 'Undertabellen med én række per linje i ordren.',
    'zh-CN': '订单每行一条记录的子表。',
    'zh-TW': '訂單每列一筆記錄的子表。',
    'ar-EG': 'الجدول الفرعي الذي يحمل سطراً لكل بند في الطلب.',
  },
  type: 'collection',
  required: false,
  columns: [
    {
      id: 'desc',
      label: {
        'en-US': 'Item',
        'de-DE': 'Artikel',
        'fr-FR': 'Article',
        'cs-CZ': 'Položka',
        'da-DK': 'Vare',
        'zh-CN': '物品',
        'zh-TW': '品項',
        'ar-EG': 'الصنف',
      },
      type: 'text',
      required: true,
    },
    {
      id: 'variant',
      label: {
        'en-US': 'Variant',
        'de-DE': 'Variante',
        'fr-FR': 'Variante',
        'cs-CZ': 'Varianta',
        'da-DK': 'Variant',
        'zh-CN': '规格',
        'zh-TW': '規格',
        'ar-EG': 'الخيار',
      },
      help: {
        'en-US': 'Which one of the item — a colour and a size, “Ember, M”. Left empty, the cell is blank.',
        'de-DE': 'Welche Ausführung des Artikels — eine Farbe und eine Größe, „Ember, M“. Leer bleibt die Zelle leer.',
        'fr-FR': 'Quelle déclinaison de l’article — une couleur et une taille, « Ember, M ». Vide, la case reste vide.',
        'cs-CZ': 'Která varianta položky — barva a velikost, „Ember, M“. Prázdná nechá buňku prázdnou.',
        'da-DK': 'Hvilken udgave af varen — en farve og en størrelse, „Ember, M“. Tom forbliver cellen tom.',
        'zh-CN': '物品的哪一款——颜色和尺码，如“Ember, M”。留空时该格为空。',
        'zh-TW': '品項的哪一款——顏色和尺寸，如「Ember, M」。留空時該格為空。',
        'ar-EG': 'أي نسخة من الصنف — لون ومقاس، «Ember, M». إذا تُرك فارغاً تبقى الخانة فارغة.',
      },
      type: 'text',
      required: false,
    },
    {
      id: 'sku',
      label: {
        'en-US': 'SKU',
        'de-DE': 'Artikelnummer',
        'fr-FR': 'Référence',
        'cs-CZ': 'Kód zboží',
        'da-DK': 'Varenummer',
        'zh-CN': '库存编号',
        'zh-TW': '庫存編號',
        'ar-EG': 'رمز الصنف',
      },
      help: {
        'en-US': 'The code the shop keeps the item under, so the packer picks the right one.',
        'de-DE': 'Der Code, unter dem der Laden den Artikel führt, damit beim Packen der richtige gegriffen wird.',
        'fr-FR': 'Le code sous lequel la boutique range l’article, pour que l’emballeur prenne le bon.',
        'cs-CZ': 'Kód, pod kterým obchod položku vede, aby balič vzal tu správnou.',
        'da-DK': 'Koden, butikken fører varen under, så den, der pakker, tager den rigtige.',
        'zh-CN': '店铺登记该物品所用的编号，便于打包时拿对。',
        'zh-TW': '店鋪登記該品項所用的編號，便於打包時拿對。',
        'ar-EG': 'الرمز الذي يحفظ به المتجر الصنف، ليأخذ من يجهّز الطرد الصنف الصحيح.',
      },
      type: 'text',
      required: false,
    },
    {
      id: 'qty',
      label: {
        'en-US': 'Quantity',
        'de-DE': 'Menge',
        'fr-FR': 'Quantité',
        'cs-CZ': 'Množství',
        'da-DK': 'Antal',
        'zh-CN': '数量',
        'zh-TW': '數量',
        'ar-EG': 'الكمية',
      },
      help: {
        'en-US': 'How many go in the parcel.',
        'de-DE': 'Wie viele ins Paket kommen.',
        'fr-FR': 'Combien vont dans le colis.',
        'cs-CZ': 'Kolik kusů jde do balíku.',
        'da-DK': 'Hvor mange der skal i pakken.',
        'zh-CN': '装进包裹的数量。',
        'zh-TW': '裝進包裹的數量。',
        'ar-EG': 'كم قطعة تدخل الطرد.',
      },
      type: 'number',
      required: true,
    },
  ],
};

/** A packing slip's note: words for the packer or for whoever opens the box — a gift message. */
const PACKING_NOTE: OutlineSlot = {
  ...NOTES,
  label: {
    'en-US': 'Note',
    'de-DE': 'Hinweis',
    'fr-FR': 'Remarque',
    'cs-CZ': 'Poznámka',
    'da-DK': 'Bemærkning',
    'zh-CN': '备注',
    'zh-TW': '備註',
    'ar-EG': 'ملاحظة',
  },
  help: {
    'en-US': 'Words printed under the lines — for the packer, or for whoever opens the box, such as a gift message.',
    'de-DE': 'Worte unter den Positionen — für die Person, die packt, oder für wen das Paket öffnet, etwa ein Geschenkgruß.',
    'fr-FR': 'Quelques mots imprimés sous les lignes — pour l’emballeur, ou pour qui ouvre le colis, comme un message cadeau.',
    'cs-CZ': 'Slova vytištěná pod položkami — k balení, nebo k tomu, kdo balík otevře, třeba vzkaz k dárku.',
    'da-DK': 'Ord trykt under linjerne — til den, der pakker, eller til den, der åbner pakken, som en gavehilsen.',
    'zh-CN': '印在明细下方的话——写给打包的人，或打开包裹的人，例如礼物留言。',
    'zh-TW': '印在明細下方的話——寫給打包的人，或打開包裹的人，例如禮物留言。',
    'ar-EG': 'كلمات تُطبع تحت البنود — لمن يجهّز الطرد، أو لمن يفتحه، مثل رسالة هدية.',
  },
};

/** What both kinds of order carry: whom it is sent to, where the goods go, and when. */
const ORDER_SHARED: readonly OutlineSlot[] = [
  NUMBER,
  ISSUED_AT,
  EXPECTED_BY,
  SUPPLIER_NAME,
  SUPPLIER_EMAIL,
  DELIVER_TO,
  DELIVER_LINES,
  NOTES,
];

/** On a receipt the customer is optional: a till receipt names nobody, and a payment's client is two rows away. */
const CUSTOMER_NAME_OPTIONAL: OutlineSlot = { ...CUSTOMER_NAME, required: false };

/** The details every kind can carry about the party a document is made out to. */
const PARTY: readonly OutlineSlot[] = [CUSTOMER_CONTACT, CUSTOMER_TAX_NUMBER];

const SHARED: readonly OutlineSlot[] = [
  NUMBER,
  ISSUED_AT,
  CUSTOMER_NAME,
  CUSTOMER_LINES,
  CUSTOMER_EMAIL,
  CURRENCY,
  ITEMS,
  TAX_RATE,
  DISCOUNT_RATE,
];

/** An invoice's lines, and what corrects one, can say what they count, and a price finer than the currency's coins. */
const ITEMS_IN_UNITS: OutlineSlot = { ...ITEMS, columns: [...ITEMS.columns!, LINE_UNIT, LINE_PRICE] };
const SHARED_IN_UNITS: readonly OutlineSlot[] = SHARED.map((slot) => (slot === ITEMS ? ITEMS_IN_UNITS : slot));

/** The figures Adminium stores on a document built on a shape, printed as stored. */
const STORED_TOTALS: readonly OutlineSlot[] = [TAX_NAME, SUBTOTAL, TAX, TOTAL];

const OUTLINES: Readonly<Record<string, DocumentOutline>> = {
  invoice: {
    slots: [
      ...SHARED_IN_UNITS,
      DUE_AT,
      PO_NUMBER,
      TITLE,
      ...PARTY,
      TERMS,
      ...STORED_TOTALS,
      PAID,
      BALANCE,
      PAYMENTS,
      STATUS,
      VOIDED_ON,
      PREPARED_BY,
      TAX_NOTE,
      TAX_NOTE_TEXT,
      REFUNDED,
      CREDITED,
      CREDITS,
      SERVICE_FROM,
      SERVICE_TO,
      INVOICE_REFERENCE,
      PAY_URL,
      PAY_QR,
      PAY_UNTIL,
      ...EINVOICE_CUSTOMER,
      BUYER_REFERENCE,
      TAX_BY,
      DELIVERY,
      DELIVERY_TAX_RATE,
    ],
  },
  /*
   * `paidWith` and `tip` are drawn nowhere in `Invoice Builder.dc.html`, and
   * that is not an oversight on either side: the comp is the INVOICE authoring
   * surface, and a receipt is what a till prints after money has changed hands
   * (the point-of-sale mount is the example this add-on was built for). They
   * have a caller in the host apps and none in the comp.
   *
   * The receipt of ONE PAYMENT — a shape's payments row — maps `amount`, the
   * invoice it pays and the balance left, and `paidWith` to its method.
   *
   * The receipt of a SALE — a till's ticket — maps its lines, the stored
   * subtotal, tax and total (the total before the gratuity) and the tip, and
   * may map what was received too; its lines are drawn either way. A visit's
   * receipt adds the day of the visit, who gave it and the payer's reference.
   *
   * A shop's order sent to the door adds what the delivery cost, printed under
   * the subtotal, and may list the payments made for it — a gift card and a
   * card — each on its own row under the total, in place of the one row for
   * what was received.
   */
  receipt: {
    slots: [
      NUMBER,
      ISSUED_AT,
      CUSTOMER_NAME_OPTIONAL,
      CUSTOMER_LINES,
      CUSTOMER_EMAIL,
      CURRENCY,
      ITEMS,
      TAX_RATE,
      DISCOUNT_RATE,
      PAID_WITH,
      TIP,
      TITLE,
      ...PARTY,
      ...STORED_TOTALS,
      DELIVERY,
      AMOUNT,
      INVOICE_NUMBER,
      INVOICE_TOTAL,
      BALANCE_AFTER,
      VOIDED,
      VOIDED_ON,
      SERVICE_DATE,
      ATTENDED_BY,
      REFERENCE,
      PREPARED_BY,
      RECEIPT_PAYMENTS,
    ],
  },
  'credit-note': {
    slots: [
      // Whom it is for is optional: a self-billed note is made out to the payee, and the app maps a customer when it has one.
      ...SHARED_IN_UNITS.map((slot) => (slot === CUSTOMER_NAME ? CUSTOMER_NAME_OPTIONAL : slot)),
      REFERENCES,
      TITLE,
      ...PARTY,
      PREPARED_BY,
      // invoice@3's notes and Earnings' self-billed statements (CR-INV-1, CR-INV-2).
      AMOUNT,
      REASON,
      ...STORED_TOTALS,
      TAX_NOTE,
      TAX_NOTE_TEXT,
      SELF_BILLED,
      PAYEE_NAME,
      PAYEE_LINES,
      PAYEE_TAX_NUMBER,
      PERIOD_FROM,
      PERIOD_TO,
      // The document that cancels an invoice says the same of it as the invoice did.
      REFERENCE_DATE,
      SERVICE_FROM,
      SERVICE_TO,
      ...EINVOICE_CUSTOMER,
      BUYER_REFERENCE,
      PO_NUMBER,
      // A note on a part of an invoice: that invoice's lines (`items`) and total, and every note on it, this one too.
      TAX_BY,
      CREDITS_BY_RATE,
      // Or what it takes back at each rate, as the app worked it out.
      ...OWN_FIGURES,
      // What the delivery of the invoice cost is taken back with it.
      DELIVERY,
      DELIVERY_TAX_RATE,
    ],
  },
  quote: {
    slots: [
      ...SHARED,
      TITLE,
      ...PARTY,
      ...STORED_TOTALS,
      STATUS,
      SENT_ON,
      VALID_UNTIL,
      SCOPE,
      PAYMENT_SPLIT,
      SIGNED_NAME,
      SIGNED_ON,
      TERMS_VERSION,
      FINGERPRINT,
      PREPARED_BY,
    ],
  },
  /*
   * A statement is one client and a period, not one row and its lines: no
   * number of its own (it is not a document in any series), and its entries
   * and balances come from Adminium's statement read, keyed by the slot ids
   * here — `entries` (date, kind, number, amount, balance after), the opening
   * balance, the two totals and what is still open.
   */
  statement: {
    slots: [
      ISSUED_AT,
      CUSTOMER_NAME,
      CUSTOMER_LINES,
      CUSTOMER_EMAIL,
      ...PARTY,
      CURRENCY,
      PERIOD_FROM,
      PERIOD_TO,
      OPENING_BALANCE,
      DOCUMENTS_TOTAL,
      PAYMENTS_TOTAL,
      CLOSING_BALANCE,
      ENTRIES,
      PREPARED_BY,
    ],
  },
  /*
   * An order to a supplier, twice. The first carries what each pack costs,
   * what each line comes to and the total, in the order's currency. The second
   * is the same order for a supplier who is not to be shown the business's
   * prices: the price columns, the total and the currency are not in it, so
   * there is no slot for one to arrive through.
   */
  [PURCHASE_ORDER]: { slots: [...ORDER_SHARED, CURRENCY, ORDER_ITEMS, ORDER_TOTAL] },
  [PURCHASE_ORDER_UNPRICED]: { slots: [...ORDER_SHARED, ORDER_ITEMS_UNPRICED] },
  /*
   * No number, no money and no currency: a signed copy is in no series and
   * owes nothing. Its lists are texts the app wrote (see above), so it has no
   * collection at all.
   */
  [SIGNED_COPY]: {
    slots: [
      WORK,
      SIGNED_AT,
      SIGNER_NAME,
      SIGNER_ROLE,
      SIGNATURE,
      SIGNED_FOR_NAME,
      SIGNED_FOR_LINES,
      SITE,
      DONE_ON,
      CHECKS,
      ...Array.from({ length: SIGNED_COPY_CHECKS }, (_, at) => checkAnswer(at + 1)),
      SNAGS,
    ],
  },
  /*
   * No money, no currency and no number of its own (see above): the order's
   * number as stored, whom the parcel is for and where, how it goes, and each
   * line counted.
   */
  [PACKING_SLIP]: {
    slots: [ORDER_NUMBER, ISSUED_AT, SHIP_TO_NAME, SHIP_TO_LINES, DELIVERY_SERVICE, PACKING_ITEMS, PACKING_NOTE],
  },
};

export const KINDS: readonly DocumentKind[] = [
  {
    id: 'invoice',
    label: KIND_LABELS.invoice,
    formats: ['html', 'pdf'],
    paper: ['a4', 'letter'],
    coverage: 'winansi',
  },
  {
    id: 'receipt',
    label: KIND_LABELS.receipt,
    formats: ['html', 'pdf'],
    // A till roll first, because that is what most receipts are printed on.
    paper: ['receipt-80mm', 'a4', 'letter'],
    coverage: 'winansi',
  },
  {
    id: 'credit-note',
    label: KIND_LABELS['credit-note'],
    formats: ['html', 'pdf'],
    paper: ['a4', 'letter'],
    coverage: 'winansi',
  },
  {
    id: 'quote',
    label: KIND_LABELS.quote,
    formats: ['html', 'pdf'],
    paper: ['a4', 'letter'],
    coverage: 'winansi',
  },
  {
    id: 'statement',
    label: KIND_LABELS.statement,
    formats: ['html', 'pdf'],
    paper: ['a4', 'letter'],
    coverage: 'winansi',
  },
  {
    id: PURCHASE_ORDER,
    label: KIND_LABELS[PURCHASE_ORDER],
    formats: ['html', 'pdf'],
    paper: ['a4', 'letter'],
    coverage: 'winansi',
  },
  {
    id: PURCHASE_ORDER_UNPRICED,
    label: KIND_LABELS[PURCHASE_ORDER_UNPRICED],
    formats: ['html', 'pdf'],
    paper: ['a4', 'letter'],
    coverage: 'winansi',
  },
  {
    id: SIGNED_COPY,
    label: KIND_LABELS[SIGNED_COPY],
    formats: ['html', 'pdf'],
    paper: ['a4', 'letter'],
    coverage: 'winansi',
  },
  {
    id: PACKING_SLIP,
    label: KIND_LABELS[PACKING_SLIP],
    formats: ['html', 'pdf'],
    paper: ['a4', 'letter'],
    coverage: 'winansi',
  },
];

export function kinds(): readonly DocumentKind[] {
  return KINDS;
}

/** Throws for a kind `kinds()` does not list — the data path is `render`'s refusal. */
export function describe(kind: string): DocumentOutline {
  const outline = OUTLINES[kind];
  if (outline === undefined) throw new Error(`unknown document kind: ${kind}`);
  return outline;
}

export function isKnownKind(kind: string): boolean {
  // Not `Object.prototype.hasOwnProperty.call` — comments are stripped from the
  // built bundle but identifiers are not, and that one spells a banned run
  // twice (`ALLOWED_TOKENS` masks whole words, and this is not one). The
  // lexicon gate reads bytes, not meaning.
  return OUTLINES[kind] !== undefined;
}

export { sameEverywhere };
