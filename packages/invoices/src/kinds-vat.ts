/**
 * The slots `invoice@3` added (CR-INV-1 and CR-INV-2): credit notes
 * beside a paid invoice, a tax rate and an exemption per line, a note that
 * takes a whole invoice out of tax, and a credit note issued by the customer
 * on the supplier's behalf (self-billed).
 *
 * All optional, so a profile mapped before they existed draws as it did. The
 * same translator's rules as `kinds.ts` hold: no word may carry a banned run
 * (`testing/lexicon.ts`), which is why the English says "self-billed" and
 * never the noun the directive uses (D-INV-3 in `workplan/92-t12b`).
 */
import type { LocalizedText, OutlineSlot } from '@adminium/add-on-host/contracts';

type Words = [en: string, de: string, fr: string, cs: string, da: string, zhCN: string, zhTW: string, ar: string];
const words = ([en, de, fr, cs, da, zhCN, zhTW, ar]: Words): LocalizedText => ({
  'en-US': en,
  'de-DE': de,
  'fr-FR': fr,
  'cs-CZ': cs,
  'da-DK': da,
  'zh-CN': zhCN,
  'zh-TW': zhTW,
  'ar-EG': ar,
});

// ── a line's tax ─────────────────────────────────────────────────────────────

export const LINE_TAX_RATE: NonNullable<OutlineSlot['columns']>[number] = {
  id: 'taxRate',
  label: words(['Tax rate of this line', 'Steuersatz dieser Position', 'Taux de taxe de cette ligne', 'Sazba daně této položky', 'Afgiftssats for linjen', '本行税率', '本列稅率', 'نسبة الضريبة لهذا البند']),
  type: 'percent',
  required: false,
};

export const LINE_TAX: NonNullable<OutlineSlot['columns']>[number] = {
  id: 'tax',
  label: words(['Tax on this line', 'Steuer dieser Position', 'Taxe de cette ligne', 'Daň této položky', 'Afgift på linjen', '本行税额', '本列稅額', 'ضريبة هذا البند']),
  type: 'money',
  required: false,
};

export const LINE_EXEMPT_REASON: NonNullable<OutlineSlot['columns']>[number] = {
  id: 'exemptReason',
  label: words(['Why this line carries no tax', 'Grund der Steuerbefreiung', 'Motif de l’exonération', 'Důvod osvobození', 'Hvorfor linjen er fritaget', '免税原因', '免稅原因', 'سبب الإعفاء']),
  type: 'text',
  required: false,
};

// ── the whole document's tax ─────────────────────────────────────────────────

export const TAX_NOTE: OutlineSlot = {
  id: 'taxNote',
  label: words(['Tax note', 'Steuerhinweis', 'Mention de taxe', 'Poznámka k dani', 'Afgiftsbemærkning', '税务说明', '稅務說明', 'ملاحظة ضريبية']),
  help: words([
    'reverse-charge, exempt or solar-zero-rate (Germany, § 12 (3) UStG). The document then charges no tax and prints the mention the law asks for.',
    'reverse-charge, exempt oder solar-zero-rate (Deutschland, § 12 Abs. 3 UStG). Der Beleg weist dann keine Steuer aus und druckt den gesetzlichen Hinweis.',
    'reverse-charge, exempt ou solar-zero-rate (Allemagne, § 12 (3) UStG). Le document ne facture alors aucune taxe et imprime la mention légale.',
    'reverse-charge, exempt nebo solar-zero-rate (Německo, § 12 odst. 3 UStG). Doklad pak daň neúčtuje a tiskne zákonnou poznámku.',
    'reverse-charge, exempt eller solar-zero-rate (Tyskland, § 12, stk. 3, UStG). Bilaget opkræver så ingen afgift og trykker den lovpligtige bemærkning.',
    'reverse-charge、exempt 或 solar-zero-rate（德国 § 12 Abs. 3 UStG）。单据不计税，并打印法定说明。',
    'reverse-charge、exempt 或 solar-zero-rate（德國 § 12 Abs. 3 UStG）。單據不計稅，並列印法定說明。',
    'reverse-charge أو exempt أو solar-zero-rate (ألمانيا، § 12 Abs. 3 UStG). لا يحتسب المستند ضريبة ويطبع العبارة التي يطلبها القانون.',
  ]),
  type: 'text',
  required: false,
};

export const TAX_NOTE_TEXT: OutlineSlot = {
  id: 'taxNoteText',
  label: words(['Legal basis', 'Rechtsgrundlage', 'Base légale', 'Právní základ', 'Hjemmel', '法律依据', '法律依據', 'الأساس القانوني']),
  help: words([
    'The article the note rests on, printed under it.',
    'Die Vorschrift, auf der der Hinweis beruht; darunter gedruckt.',
    'L’article sur lequel repose la mention, imprimé dessous.',
    'Ustanovení, o které se poznámka opírá; tiskne se pod ní.',
    'Bestemmelsen bemærkningen hviler på, trykt under den.',
    '说明所依据的条款，印在其下方。',
    '說明所依據的條款，印在其下方。',
    'المادة التي تستند إليها الملاحظة، تُطبع تحتها.',
  ]),
  type: 'text',
  required: false,
};

// ── refunds and credit notes on an invoice ───────────────────────────────────

export const REFUNDED: OutlineSlot = {
  id: 'refunded',
  label: words(['Refunded', 'Erstattet', 'Remboursé', 'Vráceno', 'Refunderet', '已退款', '已退款', 'المبلغ المسترد']),
  type: 'money',
  required: false,
};

export const CREDITED: OutlineSlot = {
  id: 'credited',
  label: words(['Credited', 'Gutgeschrieben', 'Crédité', 'Dobropisováno', 'Krediteret', '已贷记', '已貸記', 'المبلغ المقيد دائنًا']),
  type: 'money',
  required: false,
};

export const CREDITS: OutlineSlot = {
  id: 'credits',
  label: words(['Credit notes issued', 'Ausgestellte Korrekturen', 'Avoirs émis', 'Vystavené dobropisy', 'Udstedte kreditnotaer', '已开贷记单', '已開貸記單', 'الإشعارات الدائنة الصادرة']),
  help: words([
    'One row per credit note against this invoice. The invoice stays paid; each note says what went back.',
    'Eine Zeile je Korrektur zu dieser Rechnung. Die Rechnung bleibt bezahlt; jede Korrektur sagt, was zurückging.',
    'Une ligne par avoir sur cette facture. La facture reste payée ; chaque avoir dit ce qui a été rendu.',
    'Jeden řádek na dobropis k této faktuře. Faktura zůstává zaplacená; každý dobropis říká, co se vrátilo.',
    'Én række per kreditnota til fakturaen. Fakturaen forbliver betalt; hver nota siger, hvad der gik tilbage.',
    '本发票的每张贷记单一行。发票仍为已付；每张贷记单写明退回的金额。',
    '本發票的每張貸記單一列。發票仍為已付；每張貸記單寫明退回的金額。',
    'سطر لكل إشعار دائن على هذه الفاتورة. تبقى الفاتورة مدفوعة، ويذكر كل إشعار ما أُعيد.',
  ]),
  type: 'collection',
  required: false,
  columns: [
    { id: 'number', label: words(['Number', 'Nummer', 'Numéro', 'Číslo', 'Nummer', '编号', '編號', 'الرقم']), type: 'text', required: false },
    { id: 'issuedOn', label: words(['Issued on', 'Ausgestellt am', 'Émis le', 'Vystaveno', 'Udstedt', '开具日期', '開立日期', 'تاريخ الإصدار']), type: 'date', required: false },
    { id: 'amount', label: words(['Amount', 'Betrag', 'Montant', 'Částka', 'Beløb', '金额', '金額', 'المبلغ']), type: 'money', required: true },
    { id: 'reason', label: words(['Why', 'Grund', 'Motif', 'Důvod', 'Årsag', '原因', '原因', 'السبب']), type: 'text', required: false },
  ],
};

// ── a credit note ────────────────────────────────────────────────────────────

export const REASON: OutlineSlot = {
  id: 'reason',
  label: words(['Why', 'Grund', 'Motif', 'Důvod', 'Årsag', '原因', '原因', 'السبب']),
  type: 'text',
  required: false,
};

/** Read as yes/no (`true`, `1`, `yes`). */
export const SELF_BILLED: OutlineSlot = {
  id: 'selfBilled',
  label: words(['Self-billed', 'Gutschrift im Gutschriftsverfahren', 'Autofacturation', 'Vystaveno zákazníkem', 'Selvfakturering', '自开票', '自開票', 'فاتورة ذاتية']),
  help: words([
    'Yes when you issue this note for money you owe someone (an instructor, an affiliate), with their agreement. It is titled and marked as the law asks.',
    'Ja, wenn Sie den Beleg für Geld ausstellen, das Sie jemandem schulden (Dozent, Partner), mit dessen Zustimmung. Er wird gesetzlich betitelt und gekennzeichnet.',
    'Oui quand vous émettez ce document pour une somme due à quelqu’un (un formateur, un affilié), avec son accord. Il est intitulé et signalé comme la loi le demande.',
    'Ano, když tento doklad vystavujete za peníze, které někomu dlužíte (lektorovi, partnerovi), s jeho souhlasem. Nese název a označení podle zákona.',
    'Ja, når du udsteder bilaget for penge, du skylder nogen (en underviser, en partner), med deres accept. Det får titel og mærkning efter loven.',
    '当您经对方同意，为欠对方（讲师、推广者）的款项开具此单时选“是”。按法律要求标题和标注。',
    '當您經對方同意，為欠對方（講師、推廣者）的款項開立此單時選「是」。依法律要求標題和標註。',
    'نعم عندما تصدر هذا المستند بمبلغ تدين به لشخص (مدرب، شريك) بموافقته. يُعنون ويُوسم كما يطلب القانون.',
  ]),
  type: 'text',
  required: false,
};

export const PAYEE_NAME: OutlineSlot = {
  id: 'payeeName',
  label: words(['Issued for', 'Ausgestellt für', 'Émis pour', 'Vystaveno komu', 'Udstedt til', '开具对象', '開立對象', 'صادر لصالح']),
  help: words([
    'Whom the money is owed to: on a self-billed note, the supplier.',
    'Wem das Geld zusteht: bei einer Gutschrift der Leistende.',
    'À qui la somme est due : sur une autofacture, le fournisseur.',
    'Komu peníze náleží: u dokladu vystaveného zákazníkem dodavatel.',
    'Hvem pengene tilkommer: på en selvfaktura leverandøren.',
    '款项归属人：自开票时即供应方。',
    '款項歸屬人：自開票時即供應方。',
    'لمن يُستحق المبلغ: في الفاتورة الذاتية هو المورّد.',
  ]),
  type: 'text',
  required: false,
};

export const PAYEE_LINES: OutlineSlot = {
  id: 'payeeLines',
  label: words(['Their address', 'Anschrift', 'Adresse', 'Adresa', 'Adresse', '地址', '地址', 'العنوان']),
  type: 'text[]',
  required: false,
};

export const PAYEE_TAX_NUMBER: OutlineSlot = {
  id: 'payeeTaxNumber',
  label: words(['Their tax number', 'Steuernummer des Leistenden', 'Numéro fiscal du fournisseur', 'Daňové číslo dodavatele', 'Leverandørens skattenummer', '供应方税号', '供應方稅號', 'الرقم الضريبي للمورّد']),
  type: 'text',
  required: false,
};
