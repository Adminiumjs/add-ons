/**
 * The words only this add-on owns, in all eight locales: what the host's
 * chrome and manifest show about this add-on. The screens' copy lives in the
 * shared kit, with the name as `{carrier}`.
 */

/*
 * THE WORDS BELOW ARE WRITTEN FROM `translations/shared/<tag>.json`, where each
 * key is written without `addon.shipping-shippo.`. A word is changed there, and
 * `npm run build` (or `node ../../scripts/words/sync.mjs` in the package)
 * writes it here; a word changed here alone is put back by the next build,
 * and the repository's checks fail until the two agree. A new key goes in both.
 */
export const strings = {
  "en-US": {
    "addon.shipping-shippo.setting.apiKey": "API key",
    "addon.shipping-shippo.setting.apiKeyHelp": "Paste the API key from your Shippo account. A test key makes sample labels, and a live key buys real ones.",
    "addon.shipping-shippo.line": "Connects to Shippo. Buys shipping labels on your own account, and brings back each label and tracking number.",
    "addon.shipping-shippo.what": "Staff can compare your carriers' rates on an order, buy the label once and follow the parcel. The Shippo account, its key and its charges stay yours.",
    "addon.shipping-shippo.notAffiliated": "Adminium is not affiliated with this company.",
    "addon.shipping-shippo.perm.rates": "Fetch rates for a parcel you are sending",
    "addon.shipping-shippo.perm.shipments": "Buy labels for the orders you send",
    "addon.shipping-shippo.perm.labels": "Download those labels and read their tracking",
    "addon.shipping-shippo.disconnect.goes": "Orders can no longer get rates or buy labels through Shippo, and the saved key is deleted.",
    "addon.shipping-shippo.disconnect.stays": "Labels already bought keep their files and tracking numbers.",
  },

  "de-DE": {
    "addon.shipping-shippo.setting.apiKey": "API-Schlüssel",
    "addon.shipping-shippo.setting.apiKeyHelp": "Fügen Sie den API-Schlüssel Ihres Shippo-Kontos ein. Ein Testschlüssel erzeugt Musteretiketten, ein Live-Schlüssel kauft echte.",
    "addon.shipping-shippo.line": "Verbindet mit Shippo. Kauft Versandetiketten über Ihr eigenes Konto und bringt jedes Etikett samt Sendungsnummer zurück.",
    "addon.shipping-shippo.what": "Ihr Team vergleicht am Auftrag die Preise Ihrer Versanddienste, kauft das Etikett einmal und verfolgt das Paket. Das Shippo-Konto, sein Schlüssel und seine Kosten bleiben bei Ihnen.",
    "addon.shipping-shippo.notAffiliated": "Adminium steht in keiner Verbindung zu diesem Unternehmen.",
    "addon.shipping-shippo.perm.rates": "Preise für ein Paket abrufen, das Sie versenden",
    "addon.shipping-shippo.perm.shipments": "Etiketten für die Aufträge kaufen, die Sie versenden",
    "addon.shipping-shippo.perm.labels": "Diese Etiketten herunterladen und ihre Sendungsverfolgung lesen",
    "addon.shipping-shippo.disconnect.goes": "Aufträge können über Shippo keine Preise mehr abrufen und keine Etiketten mehr kaufen. Der gespeicherte Schlüssel wird gelöscht.",
    "addon.shipping-shippo.disconnect.stays": "Bereits gekaufte Etiketten behalten ihre Dateien und Sendungsnummern.",
  },

  "fr-FR": {
    "addon.shipping-shippo.setting.apiKey": "Clé API",
    "addon.shipping-shippo.setting.apiKeyHelp": "Collez la clé API de votre compte Shippo. Une clé de test crée des étiquettes d'exemple, une clé live achète de vraies étiquettes.",
    "addon.shipping-shippo.line": "Se connecte à Shippo. Achète des étiquettes d'expédition sur votre propre compte et rapporte chaque étiquette avec son numéro de suivi.",
    "addon.shipping-shippo.what": "Votre équipe compare les tarifs de vos transporteurs sur une commande, achète l'étiquette une seule fois et suit le colis. Le compte Shippo, sa clé et ses frais restent les vôtres.",
    "addon.shipping-shippo.notAffiliated": "Adminium n'est pas affilié à cette société.",
    "addon.shipping-shippo.perm.rates": "Obtenir les tarifs d'un colis que vous envoyez",
    "addon.shipping-shippo.perm.shipments": "Acheter des étiquettes pour les commandes que vous envoyez",
    "addon.shipping-shippo.perm.labels": "Télécharger ces étiquettes et lire leur suivi",
    "addon.shipping-shippo.disconnect.goes": "Les commandes ne peuvent plus obtenir de tarifs ni acheter d'étiquettes via Shippo, et la clé enregistrée est supprimée.",
    "addon.shipping-shippo.disconnect.stays": "Les étiquettes déjà achetées gardent leurs fichiers et leurs numéros de suivi.",
  },

  "cs-CZ": {
    "addon.shipping-shippo.setting.apiKey": "Klíč API",
    "addon.shipping-shippo.setting.apiKeyHelp": "Vložte klíč API ze svého účtu Shippo. Testovací klíč vytváří ukázkové štítky, ostrý klíč kupuje skutečné.",
    "addon.shipping-shippo.line": "Připojuje se k Shippo. Kupuje přepravní štítky na vašem vlastním účtu a vrací každý štítek s číslem pro sledování.",
    "addon.shipping-shippo.what": "Zaměstnanci u objednávky porovnají sazby vašich dopravců, koupí štítek jednou a sledují zásilku. Účet Shippo, jeho klíč i poplatky zůstávají vaše.",
    "addon.shipping-shippo.notAffiliated": "Adminium není nijak spojeno s touto společností.",
    "addon.shipping-shippo.perm.rates": "Zjistit sazby u zásilky, kterou posíláte",
    "addon.shipping-shippo.perm.shipments": "Kupovat štítky pro objednávky, které posíláte",
    "addon.shipping-shippo.perm.labels": "Stahovat tyto štítky a číst jejich sledování",
    "addon.shipping-shippo.disconnect.goes": "U objednávek už nepůjde přes Shippo zjišťovat sazby ani kupovat štítky a uložený klíč se smaže.",
    "addon.shipping-shippo.disconnect.stays": "Již koupené štítky si ponechají své soubory a čísla pro sledování.",
  },

  "da-DK": {
    "addon.shipping-shippo.setting.apiKey": "API-nøgle",
    "addon.shipping-shippo.setting.apiKeyHelp": "Indsæt API-nøglen fra jeres Shippo-konto. En testnøgle laver prøveetiketter, og en live-nøgle køber rigtige.",
    "addon.shipping-shippo.line": "Forbinder til Shippo. Køber forsendelsesetiketter på jeres egen konto og henter hver etiket med dens sporingsnummer.",
    "addon.shipping-shippo.what": "Personalet kan sammenligne jeres transportørers priser på en ordre, købe etiketten én gang og følge pakken. Shippo-kontoen, dens nøgle og dens gebyrer forbliver jeres.",
    "addon.shipping-shippo.notAffiliated": "Adminium er ikke tilknyttet dette selskab.",
    "addon.shipping-shippo.perm.rates": "Hente priser på en pakke, du sender",
    "addon.shipping-shippo.perm.shipments": "Købe etiketter til de ordrer, du sender",
    "addon.shipping-shippo.perm.labels": "Hente disse etiketter og læse deres sporing",
    "addon.shipping-shippo.disconnect.goes": "Ordrer kan ikke længere hente priser eller købe etiketter via Shippo, og den gemte nøgle slettes.",
    "addon.shipping-shippo.disconnect.stays": "Etiketter, der allerede er købt, beholder deres filer og sporingsnumre.",
  },

  "zh-CN": {
    "addon.shipping-shippo.setting.apiKey": "API 密钥",
    "addon.shipping-shippo.setting.apiKeyHelp": "粘贴你 Shippo 账户中的 API 密钥。测试密钥生成样本标签，正式密钥购买真实标签。",
    "addon.shipping-shippo.line": "连接到 Shippo。通过你自己的账户购买运单标签，并带回每张标签及其跟踪号。",
    "addon.shipping-shippo.what": "员工可以在订单上比较各承运商的运费，只购买一次标签并跟踪包裹。Shippo 账户、密钥和费用都归你所有。",
    "addon.shipping-shippo.notAffiliated": "Adminium 与该公司没有任何关联。",
    "addon.shipping-shippo.perm.rates": "查询你要寄出的包裹运费",
    "addon.shipping-shippo.perm.shipments": "为你要寄出的订单购买标签",
    "addon.shipping-shippo.perm.labels": "下载这些标签并读取其跟踪信息",
    "addon.shipping-shippo.disconnect.goes": "订单将无法再通过 Shippo 查询运费或购买标签，已保存的密钥会被删除。",
    "addon.shipping-shippo.disconnect.stays": "已购买的标签会保留其文件和跟踪号。",
  },

  "zh-TW": {
    "addon.shipping-shippo.setting.apiKey": "API 金鑰",
    "addon.shipping-shippo.setting.apiKeyHelp": "貼上你 Shippo 帳戶中的 API 金鑰。測試金鑰產生樣本標籤，正式金鑰購買真實標籤。",
    "addon.shipping-shippo.line": "連接到 Shippo。透過你自己的帳戶購買託運標籤，並帶回每張標籤及其追蹤號碼。",
    "addon.shipping-shippo.what": "員工可以在訂單上比較各貨運商的運費，只購買一次標籤並追蹤包裹。Shippo 帳戶、金鑰和費用都歸你所有。",
    "addon.shipping-shippo.notAffiliated": "Adminium 與該公司並無任何關聯。",
    "addon.shipping-shippo.perm.rates": "查詢你要寄出的包裹運費",
    "addon.shipping-shippo.perm.shipments": "為你要寄出的訂單購買標籤",
    "addon.shipping-shippo.perm.labels": "下載這些標籤並讀取其追蹤資訊",
    "addon.shipping-shippo.disconnect.goes": "訂單將無法再透過 Shippo 查詢運費或購買標籤，已儲存的金鑰會被刪除。",
    "addon.shipping-shippo.disconnect.stays": "已購買的標籤會保留其檔案和追蹤號碼。",
  },

  "ar-EG": {
    "addon.shipping-shippo.setting.apiKey": "مفتاح الـ API",
    "addon.shipping-shippo.setting.apiKeyHelp": "الصق مفتاح API من حساب Shippo الخاص بك. مفتاح الاختبار ينشئ ملصقات تجريبية، والمفتاح الفعلي يشتري ملصقات حقيقية.",
    "addon.shipping-shippo.line": "يتصل بـ Shippo. يشتري ملصقات الشحن من حسابك الخاص، ويعيد كل ملصق مع رقم تتبعه.",
    "addon.shipping-shippo.what": "يستطيع الموظفون مقارنة أسعار شركات الشحن على الطلب، وشراء الملصق مرة واحدة، ومتابعة الطرد. يظل حساب Shippo ومفتاحه ورسومه ملكًا لك.",
    "addon.shipping-shippo.notAffiliated": "لا توجد أي علاقة بين Adminium وهذه الشركة.",
    "addon.shipping-shippo.perm.rates": "جلب أسعار طرد أنت بصدد إرساله",
    "addon.shipping-shippo.perm.shipments": "شراء ملصقات للطلبات التي ترسلها",
    "addon.shipping-shippo.perm.labels": "تنزيل هذه الملصقات وقراءة بيانات تتبعها",
    "addon.shipping-shippo.disconnect.goes": "لن تتمكن الطلبات بعد الآن من جلب الأسعار أو شراء الملصقات عبر Shippo، وسيُحذف المفتاح المحفوظ.",
    "addon.shipping-shippo.disconnect.stays": "تحتفظ الملصقات التي تم شراؤها بملفاتها وأرقام تتبعها.",
  },
} as const;

export type LocaleTag = keyof typeof strings;
export type StringKey = keyof (typeof strings)["en-US"];
