/**
 * Why an e-invoice cannot be made yet, in words for whoever can put it right.
 *
 * Read by ADMINIUM — beside a failed mail, in a notice to the owner, on the
 * screen that asks before an invoice is issued — where this add-on's own
 * bundle is not loaded, so each text is carried here in all eight languages.
 * One whole sentence each: they are printed one after another. The
 * translator's rules of `kinds.ts` hold here too.
 */
import type { DocumentError, DocumentReason, LocalizedText } from '@adminium/add-on-host/contracts';

import { inEight } from '../kinds-einvoice.ts';

type About = DocumentReason['about'];
const reason = (about: About, ...text: Parameters<typeof inEight>[0]): { about: About; text: LocalizedText } => ({ about, text: inEight(text) });

const REASONS = {
  // ── the business ───────────────────────────────────────────────────────────
  'seller-name': reason('settings', 'Your business name is missing.', 'Der Name Ihres Unternehmens fehlt.', 'Le nom de votre entreprise manque.', 'Chybí název vaší firmy.', 'Navnet på din virksomhed mangler.', '缺少您的企业名称。', '缺少您的企業名稱。', 'اسم نشاطك التجاري ناقص.'),
  'seller-street': reason('settings', 'The street of your business is missing.', 'Die Straße Ihres Unternehmens fehlt.', 'La rue de votre entreprise manque.', 'Chybí ulice vaší firmy.', 'Din virksomheds gade mangler.', '缺少您企业的街道地址。', '缺少您企業的街道地址。', 'شارع نشاطك التجاري ناقص.'),
  'seller-postcode': reason('settings', 'The postcode of your business is missing.', 'Die Postleitzahl Ihres Unternehmens fehlt.', 'Le code postal de votre entreprise manque.', 'Chybí PSČ vaší firmy.', 'Din virksomheds postnummer mangler.', '缺少您企业的邮编。', '缺少您企業的郵遞區號。', 'الرمز البريدي لنشاطك التجاري ناقص.'),
  'seller-city': reason('settings', 'The town of your business is missing.', 'Der Ort Ihres Unternehmens fehlt.', 'La ville de votre entreprise manque.', 'Chybí město vaší firmy.', 'Din virksomheds by mangler.', '缺少您企业所在城市。', '缺少您企業所在城市。', 'مدينة نشاطك التجاري ناقصة.'),
  'seller-address': reason('settings', 'The address on your letterhead is not the one in the e-invoice settings.', 'Die Anschrift im Briefkopf ist nicht die aus den Einstellungen für E-Rechnungen.', 'L’adresse de l’en-tête n’est pas celle des réglages de facture électronique.', 'Adresa v hlavičce není stejná jako v nastavení elektronických faktur.', 'Adressen i brevhovedet er ikke den samme som i indstillingerne for e-fakturaer.', '信头上的地址与电子发票设置中的地址不一致。', '信頭上的地址與電子發票設定中的地址不一致。', 'العنوان في الترويسة ليس العنوان في إعدادات الفاتورة الإلكترونية.'),
  'seller-tax': reason('settings', 'Your VAT ID or tax number is missing.', 'Ihre USt-IdNr. oder Steuernummer fehlt.', 'Votre n° de TVA ou numéro fiscal manque.', 'Chybí vaše DIČ nebo daňové číslo.', 'Dit momsnummer eller skattenummer mangler.', '缺少您的增值税号或税号。', '缺少您的增值稅號或稅號。', 'رقم ضريبة القيمة المضافة أو رقمك الضريبي ناقص.'),
  'seller-vat-form': reason('settings', 'Your VAT ID does not read as one: DE and nine digits.', 'Ihre USt-IdNr. ist keine: DE und neun Ziffern.', 'Votre n° de TVA n’en est pas un : DE et neuf chiffres.', 'Vaše DIČ nemá správný tvar: DE a devět číslic.', 'Dit momsnummer har ikke den rette form: DE og ni cifre.', '您的增值税号格式不正确：应为 DE 加九位数字。', '您的增值稅號格式不正確：應為 DE 加九位數字。', 'رقم ضريبة القيمة المضافة ليس بالشكل الصحيح: DE وتسعة أرقام.'),
  'seller-vat-needed': reason('settings', 'The customer owes the VAT here, so your VAT ID has to be on the invoice.', 'Hier schuldet der Kunde die Umsatzsteuer, deshalb muss Ihre USt-IdNr. auf die Rechnung.', 'Ici le client doit la TVA : votre n° de TVA doit figurer sur la facture.', 'DPH zde odvádí zákazník, na faktuře proto musí být vaše DIČ.', 'Her skylder kunden momsen, så dit momsnummer skal stå på fakturaen.', '此处由客户缴纳增值税，因此发票上必须有您的增值税号。', '此處由客戶繳納增值稅，因此發票上必須有您的增值稅號。', 'العميل هو من يدفع الضريبة هنا، لذا يجب أن يظهر رقمك الضريبي للقيمة المضافة في الفاتورة.'),
  iban: reason('settings', 'Your IBAN has a typing mistake.', 'Ihre IBAN enthält einen Tippfehler.', 'Votre IBAN contient une faute de frappe.', 'Ve vašem IBAN je překlep.', 'Der er en tastefejl i dit IBAN.', '您的 IBAN 有输入错误。', '您的 IBAN 有輸入錯誤。', 'في رقم IBAN الخاص بك خطأ كتابي.'),
  'iban-differs': reason('settings', 'The IBAN under “How to pay” is not the one in the e-invoice settings.', 'Die IBAN unter „So bezahlen Sie“ ist nicht die aus den Einstellungen für E-Rechnungen.', 'L’IBAN sous « Comment régler » n’est pas celui des réglages de facture électronique.', 'IBAN pod „Jak zaplatit“ není stejný jako v nastavení elektronických faktur.', 'IBAN under “Sådan betaler du” er ikke det samme som i indstillingerne for e-fakturaer.', '“付款方法”中的 IBAN 与电子发票设置中的不一致。', '「付款方法」中的 IBAN 與電子發票設定中的不一致。', 'رقم IBAN في «طريقة الدفع» ليس الرقم في إعدادات الفاتورة الإلكترونية.'),
  // ── the customer ───────────────────────────────────────────────────────────
  'customer-name': reason('customer', 'The customer’s name is missing.', 'Der Name des Kunden fehlt.', 'Le nom du client manque.', 'Chybí jméno zákazníka.', 'Kundens navn mangler.', '缺少客户名称。', '缺少客戶名稱。', 'اسم العميل ناقص.'),
  'customer-street': reason('customer', 'The customer’s street is missing.', 'Die Straße des Kunden fehlt.', 'La rue du client manque.', 'Chybí ulice zákazníka.', 'Kundens gade mangler.', '缺少客户的街道地址。', '缺少客戶的街道地址。', 'شارع العميل ناقص.'),
  'customer-postcode': reason('customer', 'The customer’s postcode is missing.', 'Die Postleitzahl des Kunden fehlt.', 'Le code postal du client manque.', 'Chybí PSČ zákazníka.', 'Kundens postnummer mangler.', '缺少客户邮编。', '缺少客戶郵遞區號。', 'الرمز البريدي للعميل ناقص.'),
  'customer-city': reason('customer', 'The customer’s town is missing.', 'Der Ort des Kunden fehlt.', 'La ville du client manque.', 'Chybí město zákazníka.', 'Kundens by mangler.', '缺少客户所在城市。', '缺少客戶所在城市。', 'مدينة العميل ناقصة.'),
  'customer-country': reason('customer', 'The customer’s country is missing.', 'Das Land des Kunden fehlt.', 'Le pays du client manque.', 'Chybí země zákazníka.', 'Kundens land mangler.', '缺少客户所在国家。', '缺少客戶所在國家。', 'بلد العميل ناقص.'),
  'customer-country-form': reason('customer', 'The customer’s country has to be two letters, such as DE.', 'Das Land des Kunden muss aus zwei Buchstaben bestehen, etwa DE.', 'Le pays du client doit être en deux lettres, comme DE.', 'Země zákazníka musí mít dvě písmena, třeba DE.', 'Kundens land skal være to bogstaver, f.eks. DE.', '客户所在国家必须是两个字母，例如 DE。', '客戶所在國家必須是兩個字母，例如 DE。', 'يجب أن يكون بلد العميل حرفين، مثل DE.'),
  'customer-vat-form': reason('customer', 'The customer’s VAT ID does not read as one, such as DE123456789.', 'Die USt-IdNr. des Kunden ist keine, richtig wäre etwa DE123456789.', 'Le n° de TVA du client n’en est pas un, comme DE123456789.', 'DIČ zákazníka nemá správný tvar, třeba DE123456789.', 'Kundens momsnummer har ikke den rette form, f.eks. DE123456789.', '客户的增值税号格式不正确，正确示例：DE123456789。', '客戶的增值稅號格式不正確，正確範例：DE123456789。', 'رقم ضريبة القيمة المضافة للعميل ليس بالشكل الصحيح، مثل DE123456789.'),
  'customer-vat-needed': reason('customer', 'The customer owes the VAT here, so the customer’s VAT ID is needed.', 'Hier schuldet der Kunde die Umsatzsteuer, deshalb braucht es die USt-IdNr. des Kunden.', 'Ici le client doit la TVA : il faut son n° de TVA.', 'DPH zde odvádí zákazník, je proto potřeba jeho DIČ.', 'Her skylder kunden momsen, så kundens momsnummer skal med.', '此处由客户缴纳增值税，因此需要客户的增值税号。', '此處由客戶繳納增值稅，因此需要客戶的增值稅號。', 'العميل هو من يدفع الضريبة هنا، لذا يلزم رقم ضريبة القيمة المضافة الخاص به.'),
  // Hints: they hold nothing back.
  'customer-name-letters': reason('customer', 'The PDF cannot show every letter of the customer’s name. It will read “{named}”. If the customer also writes the name in Latin letters, enter it that way.', 'Das PDF kann nicht jeden Buchstaben im Namen des Kunden darstellen. Dort steht dann „{named}“. Schreibt der Kunde seinen Namen auch in lateinischen Buchstaben, tragen Sie ihn so ein.', 'Le PDF ne peut pas afficher toutes les lettres du nom du client. On y lira « {named} ». Si le client écrit aussi son nom en lettres latines, saisissez-le ainsi.', 'PDF neumí zobrazit všechna písmena ve jménu zákazníka. Bude tam „{named}“. Pokud zákazník píše své jméno i latinkou, zadejte ho tak.', 'PDF’en kan ikke vise alle bogstaver i kundens navn. Der kommer til at stå “{named}”. Skriver kunden også sit navn med latinske bogstaver, så indtast det sådan.', 'PDF 无法显示客户名称中的所有文字，将显示为“{named}”。如果客户的名称也有拉丁字母写法，请按该写法填写。', 'PDF 無法顯示客戶名稱中的所有文字，將顯示為「{named}」。如果客戶的名稱也有拉丁字母寫法，請按該寫法填寫。', 'لا يستطيع ملف PDF عرض كل حروف اسم العميل، وسيظهر هكذا: "{named}". إذا كان العميل يكتب اسمه بحروف لاتينية أيضًا، فأدخله بها.'),
  'customer-address-letters': reason('customer', 'The PDF cannot show every letter of the customer’s address. It will read “{named}”. If the address can be written in Latin letters, enter it that way.', 'Das PDF kann nicht jeden Buchstaben in der Anschrift des Kunden darstellen. Dort steht dann „{named}“. Lässt sich die Anschrift in lateinischen Buchstaben schreiben, tragen Sie sie so ein.', 'Le PDF ne peut pas afficher toutes les lettres de l’adresse du client. On y lira « {named} ». Si l’adresse peut s’écrire en lettres latines, saisissez-la ainsi.', 'PDF neumí zobrazit všechna písmena v adrese zákazníka. Bude tam „{named}“. Pokud lze adresu napsat latinkou, zadejte ji tak.', 'PDF’en kan ikke vise alle bogstaver i kundens adresse. Der kommer til at stå “{named}”. Kan adressen skrives med latinske bogstaver, så indtast den sådan.', 'PDF 无法显示客户地址中的所有文字，将显示为“{named}”。如果地址可以用拉丁字母书写，请按该写法填写。', 'PDF 無法顯示客戶地址中的所有文字，將顯示為「{named}」。如果地址可以用拉丁字母書寫，請按該寫法填寫。', 'لا يستطيع ملف PDF عرض كل حروف عنوان العميل، وسيظهر هكذا: "{named}". إذا أمكنت كتابة العنوان بحروف لاتينية، فأدخله بها.'),
  // ── the invoice ────────────────────────────────────────────────────────────
  number: reason('invoice', 'The invoice has no number.', 'Die Rechnung hat keine Nummer.', 'La facture n’a pas de numéro.', 'Faktura nemá číslo.', 'Fakturaen har intet nummer.', '发票没有编号。', '發票沒有編號。', 'ليس للفاتورة رقم.'),
  issued: reason('invoice', 'The day the invoice was issued is missing.', 'Das Rechnungsdatum fehlt.', 'La date de la facture manque.', 'Chybí datum vystavení faktury.', 'Fakturadatoen mangler.', '缺少开票日期。', '缺少開票日期。', 'تاريخ إصدار الفاتورة ناقص.'),
  reference: reason('invoice', 'The number of the cancelled invoice is missing.', 'Die Nummer der stornierten Rechnung fehlt.', 'Le numéro de la facture annulée manque.', 'Chybí číslo stornované faktury.', 'Nummeret på den annullerede faktura mangler.', '缺少被作废发票的编号。', '缺少被作廢發票的編號。', 'رقم الفاتورة الملغاة ناقص.'),
  service: reason('invoice', 'The day or period of the work is missing.', 'Der Tag oder Zeitraum der Leistung fehlt.', 'La date ou la période de la prestation manque.', 'Chybí den nebo období plnění.', 'Dagen eller perioden for ydelsen mangler.', '缺少服务日期或期间。', '缺少服務日期或期間。', 'يوم العمل أو فترته ناقص.'),
  'service-order': reason('invoice', 'The period of the work ends before it begins.', 'Der Leistungszeitraum endet, bevor er beginnt.', 'La période de la prestation finit avant de commencer.', 'Období plnění končí dřív, než začíná.', 'Perioden for ydelsen slutter, før den begynder.', '服务期间的结束日期早于开始日期。', '服務期間的結束日期早於開始日期。', 'فترة العمل تنتهي قبل أن تبدأ.'),
  due: reason('invoice', 'The invoice does not say when it is due.', 'Die Rechnung sagt nicht, wann sie fällig ist.', 'La facture ne dit pas quand elle est due.', 'Faktura neuvádí splatnost.', 'Fakturaen siger ikke, hvornår den forfalder.', '发票没有写明到期日。', '發票沒有寫明到期日。', 'لا تذكر الفاتورة موعد استحقاقها.'),
  currency: reason('invoice', 'The currency has to be a three-letter code with two decimals at most, such as EUR.', 'Die Währung muss ein Code aus drei Buchstaben mit höchstens zwei Nachkommastellen sein, etwa EUR.', 'La devise doit être un code de trois lettres avec deux décimales au plus, comme EUR.', 'Měna musí být třípísmenný kód s nejvýše dvěma desetinnými místy, třeba EUR.', 'Valutaen skal være en kode på tre bogstaver med højst to decimaler, f.eks. EUR.', '货币必须是三字母代码且最多两位小数，例如 EUR。', '貨幣必須是三字母代碼且最多兩位小數，例如 EUR。', 'يجب أن تكون العملة رمزًا من ثلاثة أحرف وبمنزلتين عشريتين على الأكثر، مثل EUR.'),
  lines: reason('invoice', 'The invoice has no lines.', 'Die Rechnung hat keine Positionen.', 'La facture n’a aucune ligne.', 'Faktura nemá žádné položky.', 'Fakturaen har ingen linjer.', '发票没有明细行。', '發票沒有明細行。', 'ليس في الفاتورة بنود.'),
  'line-text': reason('invoice', 'A line does not say what it is for.', 'Eine Position sagt nicht, wofür sie ist.', 'Une ligne ne dit pas à quoi elle correspond.', 'Jedna položka neříká, zač je.', 'En linje siger ikke, hvad den er for.', '有一行没有说明内容。', '有一列沒有說明內容。', 'هناك بند لا يذكر ما هو.'),
  'line-unit': reason('invoice', 'An e-invoice has no code for this unit: {named}. Use one like hour, day, kg, litre or piece.', 'Für diese Einheit hat eine E-Rechnung keinen Code: {named}. Nehmen Sie eine wie Stunde, Tag, kg, Liter oder Stück.', 'Une facture électronique n’a pas de code pour cette unité : {named}. Prenez-en une comme heure, jour, kg, litre ou pièce.', 'Elektronická faktura tuto jednotku nezná: {named}. Použijte třeba hodinu, den, kg, litr nebo kus.', 'En e-faktura har ingen kode for denne enhed: {named}. Brug en som timer, dage, kg, liter eller styk.', '电子发票没有此单位的代码：{named}。请使用小时、天、千克、升或件等单位。', '電子發票沒有此單位的代碼：{named}。請使用小時、天、公斤、公升或件等單位。', 'لا رمز لهذه الوحدة في الفاتورة الإلكترونية: {named}. استخدم وحدة مثل ساعة أو يوم أو كيلوجرام أو لتر أو قطعة.'),
  'line-tax': reason('invoice', 'A line has neither a tax rate nor a reason for no tax: {named}.', 'Eine Position hat weder einen Steuersatz noch einen Grund für keine Steuer: {named}.', 'Une ligne n’a ni taux de taxe ni motif d’exonération : {named}.', 'Jedna položka nemá sazbu daně ani důvod, proč je bez daně: {named}.', 'En linje har hverken en momssats eller en grund til, at den er uden moms: {named}.', '有一行既没有税率，也没有免税原因：{named}。', '有一行既沒有稅率，也沒有免稅原因：{named}。', 'أحد البنود بلا نسبة ضريبة وبلا سبب لعدم فرضها: {named}.'),
  'line-sum': reason('invoice', 'The amount of a line does not follow from its quantity and rate.', 'Der Betrag einer Position ergibt sich nicht aus Menge und Einzelbetrag.', 'Le montant d’une ligne ne découle pas de sa quantité et de son tarif.', 'Částka jedné položky neodpovídá množství a sazbě.', 'Beløbet på en linje følger ikke af antal og sats.', '某行金额与其数量和单价不符。', '某列金額與其數量和單價不符。', 'مبلغ أحد البنود لا ينتج عن كميته وسعره.'),
  sum: reason('invoice', 'The lines do not add up to the subtotal.', 'Die Positionen ergeben nicht die Zwischensumme.', 'Les lignes ne donnent pas le sous-total.', 'Součet položek nedává mezisoučet.', 'Linjerne giver ikke subtotalen.', '各行相加与小计不符。', '各列相加與小計不符。', 'مجموع البنود لا يساوي المجموع الفرعي.'),
  total: reason('invoice', 'Subtotal and tax do not add up to the total.', 'Zwischensumme und Steuer ergeben nicht den Gesamtbetrag.', 'Le sous-total et la taxe ne donnent pas le total.', 'Mezisoučet a daň nedávají celkovou částku.', 'Subtotal og afgift giver ikke totalen.', '小计加税额与总额不符。', '小計加稅額與總額不符。', 'المجموع الفرعي والضريبة لا يساويان الإجمالي.'),
  tax: reason('invoice', 'The tax does not follow from its rate.', 'Die Steuer ergibt sich nicht aus dem Steuersatz.', 'La taxe ne découle pas de son taux.', 'Daň neodpovídá své sazbě.', 'Afgiften følger ikke af sin sats.', '税额与税率不符。', '稅額與稅率不符。', 'الضريبة لا تنتج عن نسبتها.'),
  'tax-reason': reason('invoice', 'No tax is charged, and the invoice does not say why.', 'Es wird keine Steuer berechnet, und die Rechnung sagt nicht, warum.', 'Aucune taxe n’est facturée, et la facture ne dit pas pourquoi.', 'Daň se neúčtuje a faktura neříká, proč.', 'Der opkræves ingen afgift, og fakturaen siger ikke hvorfor.', '未计税，且发票没有说明原因。', '未計稅，且發票沒有說明原因。', 'لا تُحتسب ضريبة، ولا تذكر الفاتورة السبب.'),
  'tax-small': reason('invoice', 'The settings say that your business charges no VAT, but this invoice does.', 'Laut Einstellungen berechnet Ihr Unternehmen keine Umsatzsteuer, diese Rechnung aber schon.', 'Selon les réglages, votre entreprise ne facture pas de TVA, mais cette facture en contient.', 'Podle nastavení vaše firma DPH neúčtuje, tato faktura ale ano.', 'Ifølge indstillingerne opkræver din virksomhed ikke moms, men det gør denne faktura.', '设置中注明您的企业不收增值税，但此发票计了税。', '設定中註明您的企業不收增值稅，但此發票計了稅。', 'تقول الإعدادات إن نشاطك لا يحتسب ضريبة القيمة المضافة، لكن هذه الفاتورة تحتسبها.'),
  'tax-abroad': reason('invoice', 'An e-invoice cannot say yet why this customer abroad is charged no tax.', 'Eine E-Rechnung kann noch nicht sagen, warum dieser Kunde im Ausland keine Steuer zahlt.', 'Une facture électronique ne peut pas encore dire pourquoi ce client à l’étranger ne paie pas de taxe.', 'Elektronická faktura zatím neumí říct, proč tento zahraniční zákazník daň neplatí.', 'En e-faktura kan endnu ikke sige, hvorfor denne kunde i udlandet ikke betaler afgift.', '电子发票目前还无法说明为何不对该境外客户计税。', '電子發票目前還無法說明為何不對該境外客戶計稅。', 'لا تستطيع الفاتورة الإلكترونية بعد أن تذكر سبب عدم احتساب ضريبة على هذا العميل في الخارج.'),
  negative: reason('invoice', 'The total is below zero. Money given back needs a credit note.', 'Der Gesamtbetrag liegt unter null. Eine Rückzahlung braucht eine Rechnungskorrektur.', 'Le total est inférieur à zéro. Un remboursement demande un avoir.', 'Celková částka je pod nulou. Na vrácené peníze je potřeba dobropis.', 'Totalen er under nul. Penge tilbage kræver en kreditnota.', '总额低于零。退款需要开具贷记单。', '總額低於零。退款需要開立貸記單。', 'الإجمالي أقل من صفر. المبلغ المُعاد يحتاج إلى إشعار دائن.'),
  // Nothing else is known to stop a draw; were there something, it is said before the invoice goes.
  undrawn: reason('invoice', 'The invoice cannot be drawn as it stands: {named}', 'Die Rechnung lässt sich so nicht erstellen: {named}', 'La facture ne peut pas être créée telle quelle : {named}', 'Fakturu takto nelze vytvořit: {named}', 'Fakturaen kan ikke laves, som den er: {named}', '发票目前无法生成：{named}', '發票目前無法產生：{named}', 'لا يمكن إنشاء الفاتورة بوضعها الحالي: {named}'),
  // Said last, once the invoice is issued and something on it is there but wrong.
  'issued-wrong': reason('invoice', 'An issued invoice keeps what it said: put this right, void the invoice and write a new one.', 'Eine ausgestellte Rechnung behält, was auf ihr stand: Berichtigen Sie das, stornieren Sie die Rechnung und schreiben Sie eine neue.', 'Une facture émise garde ce qu’elle disait : corrigez cela, annulez la facture et faites-en une nouvelle.', 'Vystavená faktura si ponechá, co na ní stálo: opravte to, stornujte ji a vystavte novou.', 'En udstedt faktura beholder det, der stod på den: ret det, annullér fakturaen, og skriv en ny.', '已开具的发票会保留当时的内容：请更正后作废此发票，再开一张新的。', '已開立的發票會保留當時的內容：請更正後作廢此發票，再開一張新的。', 'الفاتورة الصادرة تحتفظ بما ورد فيها: صحّح ذلك، ثم ألغِ الفاتورة وأنشئ فاتورة جديدة.'),
  // Not why one is held back: one was made, or owed, and is gone.
  'original-missing': reason('invoice', '{named} was issued while e-invoices were on, but its e-invoice is not here. This can happen when an older backup was put back. What opens now is newly drawn. If your customer already received an invoice, that one counts: take it from your sent mail.', '{named} wurde ausgestellt, als E-Rechnungen eingeschaltet waren, aber die E-Rechnung dazu ist nicht hier. Das kann passieren, wenn eine ältere Sicherung zurückgespielt wurde. Was sich jetzt öffnet, ist neu gezeichnet. Hat Ihr Kunde schon eine Rechnung erhalten, gilt diese: Nehmen Sie sie aus Ihren gesendeten E-Mails.', '{named} a été émise alors que les factures électroniques étaient activées, mais sa facture électronique n’est pas ici. Cela peut arriver après la restauration d’une sauvegarde plus ancienne. Ce qui s’ouvre maintenant vient d’être redessiné. Si votre client a déjà reçu une facture, c’est celle-là qui compte : reprenez-la dans vos e-mails envoyés.', '{named}: doklad byl vystaven, když byly elektronické faktury zapnuté, ale jeho elektronická faktura tu není. Může se to stát po obnovení starší zálohy. To, co se teď otevře, je nově vykreslené. Pokud zákazník už fakturu dostal, platí ta: najdete ji v odeslaných e-mailech.', '{named} blev udstedt, mens e-fakturaer var slået til, men dens e-faktura er her ikke. Det kan ske, når en ældre sikkerhedskopi er lagt tilbage. Det, der åbnes nu, er tegnet på ny. Har din kunde allerede fået en faktura, er det den, der gælder: find den i dine sendte e-mails.', '{named} 是在电子发票开启期间开具的，但这里没有它的电子发票。恢复较早的备份后可能会出现这种情况。现在打开的是重新生成的文件。如果客户已经收到发票，以那一张为准：请从已发送的邮件中取用。', '{named} 是在電子發票開啟期間開立的，但這裡沒有它的電子發票。還原較早的備份後可能會出現這種情況。現在開啟的是重新產生的檔案。如果客戶已經收到發票，以那一張為準：請從已寄出的郵件中取用。', 'صدر المستند {named} أثناء تشغيل الفواتير الإلكترونية، لكن فاتورته الإلكترونية غير موجودة هنا. قد يحدث هذا بعد استعادة نسخة احتياطية أقدم. ما يُفتح الآن مُنشأ من جديد. إذا كان عميلك قد استلم فاتورة من قبل، فهي المعتمدة: خذها من رسائلك المرسلة.'),
} as const;

export type ReasonCode = keyof typeof REASONS;
export const REASON_CODES = Object.keys(REASONS) as readonly ReasonCode[];

export function reasonOf(code: ReasonCode, named = ''): DocumentReason {
  const { about, text } = REASONS[code];
  const filled = Object.fromEntries(Object.entries(text).map(([tag, line]) => [tag, line.replace('{named}', () => named)])) as unknown as LocalizedText;
  return { code, about, text: filled };
}

/**
 * What was EMPTY when an invoice was issued, and can still be filled in: the
 * host reads it from the record then. Whatever else holds an issued invoice
 * back was there and is wrong, and stays as it was.
 */
const EMPTY: ReadonlySet<string> = new Set<ReasonCode>([
  'seller-name', 'seller-street', 'seller-postcode', 'seller-city', 'seller-tax', 'seller-vat-needed',
  'customer-name', 'customer-street', 'customer-postcode', 'customer-city', 'customer-country', 'customer-vat-needed',
  'number', 'issued', 'reference', 'service', 'due',
]);
/** The value a reason asks for, by the name the host knows it under. */
const ASKS: Readonly<Record<string, string>> = {
  'seller-name': 'business_name', 'seller-street': 'seller_street', 'seller-postcode': 'seller_postcode', 'seller-city': 'seller_city', 'seller-vat-needed': 'vat_id',
  'customer-name': 'customerName', 'customer-street': 'customerLines', 'customer-postcode': 'customerPostcode', 'customer-city': 'customerCity', 'customer-country': 'customerCountry', 'customer-vat-needed': 'customerVatId',
};
/** Whether filling something in still helps. Not where the host says that the value can't be taken any more. */
export const canBeFilled = (one: DocumentReason, parted: readonly string[]): boolean => EMPTY.has(one.code) && !parted.includes(ASKS[one.code] ?? '');

const OPENING = inEight(['No e-invoice yet.', 'Noch keine E-Rechnung.', 'Pas encore de facture électronique.', 'Elektronická faktura zatím není.', 'Endnu ingen e-faktura.', '尚无法生成电子发票。', '尚無法產生電子發票。', 'لا توجد فاتورة إلكترونية بعد.']);

/** The host takes at most so many reasons, and so many letters in one text; more of either, and it would read none. */
export const MOST = 20;
const LONGEST = 3600;

/** Every reason in one text, for a mail that failed or a notice; those that no longer fit come up once the first are mended. `opens`: it is an e-invoice that is not there yet. */
export function sayAll(all: readonly DocumentReason[], opens = true): LocalizedText {
  // The last sentence of an issued invoice is kept room for: it says what to do.
  let room = LONGEST - 200;
  const reasons = all.filter((entry) => entry.code === 'issued-wrong' || (room -= Math.max(...Object.values(entry.text).map((line) => line.length)) + 1) > 0);
  return Object.fromEntries(
    Object.keys(OPENING).map((tag) => [tag, [...(opens ? [OPENING] : []), ...reasons.map((entry) => entry.text)].map((text) => text[tag as keyof LocalizedText]).join(tag.startsWith('zh') ? '' : ' ')]),
  ) as unknown as LocalizedText;
}

/** The refusal of a paper that is no e-invoice: the reasons alone. */
export function heldPlain(reasons: readonly DocumentReason[]): DocumentError {
  const says = sayAll(reasons, false);
  return { code: 'HELD', detail: says['en-US'], says, reasons };
}

/** The refusal that says every reason, `last` always among them. */
export function held(all: readonly DocumentReason[], last: readonly DocumentReason[] = []): DocumentError {
  const reasons = [...all.slice(0, MOST - last.length), ...last];
  const says = sayAll(reasons);
  return { code: 'HELD', detail: says['en-US'], says, reasons };
}
