/** WHICH COLUMN IS WHICH: read off its heading where there is one, in the languages lists come in, else off what stands in it. Whoever brings the list has the last word. */
import type { Line } from './table.ts';

export type Field =
  | 'name'
  | 'firstName'
  | 'lastName'
  | 'company'
  | 'phone'
  | 'email'
  | 'line1'
  | 'houseNo'
  | 'line2'
  | 'postcode'
  | 'town'
  | 'postcodeTown'
  | 'whole'
  | 'country'
  | 'reference'
  | 'day'
  | 'time'
  | 'from'
  | 'to'
  | 'item'
  | 'quantity'
  | 'unit'
  | 'parcels'
  | 'amount'
  | 'currency'
  | 'note'
  | 'lat'
  | 'lng'
  | 'point'
  | 'language';

/** Several columns may be one note, one item or one second address line; of everything else there is one. */
export const MANY: ReadonlySet<Field> = new Set(['note', 'item', 'line2']);
/** What a list of addresses is read for. */
export const OF_ADDRESSES: ReadonlySet<Field> = new Set(['line1', 'houseNo', 'line2', 'postcode', 'town', 'postcodeTown', 'whole', 'country', 'note', 'lat', 'lng', 'point']);

/** A heading or a word, without its accents, signs and spaces. */
export const bare = (text: string): string =>
  text
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/[øö]/g, 'o')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]/gu, '');

/** Headings by what they mean. Written as they are met; compared without accents and signs. */
const HEADINGS: Readonly<Record<Field, string>> = {
  name: 'name,customer,customer name,full name,recipient,receiver,recipient name,ship to,ship to name,deliver to,contact,contact name,attention,kunde,kundenname,empfänger,empfängername,name des empfängers,ansprechpartner,name vorname,vor- und nachname,vorname nachname,vorname und name,lieferempfänger,nom complet,client,nom du client,destinataire,nom du destinataire,modtager,kundenavn,navn,jméno a příjmení,zákazník,příjemce,jméno,nombre y apellidos,cliente,destinatario,klant,klantnaam,naam,ontvanger,odbiorca,klient,姓名,客户,客戶,收件人,收货人,收貨人,客户名称,客戶名稱,الاسم,العميل,المستلم,اسم العميل,اسم المستلم',
  firstName: 'first name,firstname,given name,forename,vorname,prénom,fornavn,křestní jméno,nombre,voornaam,imię,名,الاسم الأول',
  lastName: 'last name,lastname,surname,family name,nachname,familienname,zuname,nom,nom de famille,efternavn,příjmení,apellido,apellidos,achternaam,nazwisko,姓,اسم العائلة,اللقب',
  company: 'company,company name,organisation,organization,business,firm,firma,firmenname,unternehmen,entreprise,société,raison sociale,virksomhed,firmanavn,společnost,empresa,bedrijf,bedrijfsnaam,公司,公司名称,公司名稱,الشركة',
  phone: 'phone,phone number,telephone,tel,mobile,mobile phone,cell,cell phone,contact number,telefon,telefonnummer,telefonnr,tel nr,handy,handynummer,mobil,mobilnummer,mobiltelefon,rufnummer,téléphone,portable,numéro de téléphone,mobilni telefon,tlf,telefoon,telefoonnummer,teléfono,móvil,numer telefonu,电话,電話,手机,手機,联系电话,聯絡電話,الهاتف,رقم الهاتف,الجوال,الموبايل',
  email: 'email,e-mail,mail,email address,e-mail address,mail address,mailadresse,e-mail-adresse,emailadresse,courriel,adresse mail,adresse e-mail,adresse email,correo,correo electrónico,邮箱,電子郵件,电子邮件,البريد الإلكتروني,الايميل',
  line1: 'street,street address,street and number,street name,address,address 1,address1,address line 1,address line1,addr1,straße,strasse,str,straße und hausnummer,straße nr,straße hausnr,straße hausnummer,straße und nr,anschrift,adresse,adresse 1,adresszeile 1,lieferadresse,lieferanschrift,rue,adresse ligne 1,numéro et rue,voie,gade,gadenavn,vej,ulice,ulice a číslo,ulice a č p,adresa,calle,dirección,domicilio,straat,adres,ulica,地址,街道,详细地址,詳細地址,收货地址,收貨地址,العنوان,الشارع',
  houseNo: 'house number,house no,housenumber,number,no,nr,hausnummer,hausnr,haus nr,hnr,numéro,n°,husnummer,husnr,číslo popisné,č p,číslo domu,huisnummer,número,numer domu,门牌号,門牌號,رقم المنزل,رقم المبنى',
  line2: 'address 2,address2,address line 2,address line2,addr2,apartment,apt,suite,unit no,floor,building,adresszusatz,zusatz,adresse 2,adresszeile 2,etage,stockwerk,wohnung,c/o,complément,complément d adresse,adresse ligne 2,bâtiment,étage,sal,patro,byt,piso,toevoeging,楼层,樓層,门牌,الطابق,الشقة',
  postcode: 'postcode,post code,postal code,postalcode,zip,zip code,zipcode,zip postal code,plz,postleitzahl,code postal,cp,postnummer,postnr,psč,código postal,codigo postal,cap,kod pocztowy,邮编,郵編,邮政编码,郵遞區號,الرمز البريدي',
  town: 'town,city,place,locality,suburb,village,town city,ort,stadt,ortschaft,wohnort,gemeinde,ville,commune,localité,by,bynavn,město,obec,ciudad,población,localidad,plaats,woonplaats,stad,miasto,miejscowość,città,城市,市,المدينة',
  postcodeTown: 'plz ort,plz/ort,plz und ort,plz stadt,postcode town,postcode and town,postcode city,zip city,city zip,town postcode,ort plz,code postal ville,cp ville,postnr by,postnummer og by,psč město,psč obec,postcode plaats',
  whole: 'full address,complete address,delivery address full,ganze adresse,vollständige adresse,adresse komplett,komplette anschrift,adresse complète,fuld adresse,celá adresa,完整地址,العنوان الكامل',
  country: 'country,country code,country region,land,ländercode,länderkennzeichen,staat,pays,code pays,země,stát,país,kraj,国家,國家,الدولة,البلد',
  reference: 'reference,ref,ref no,order,order no,order nr,order id,orderid,order number,ordernumber,order name,number of order,invoice,invoice number,job,job number,delivery note,customer number,customer no,id,referenz,auftrag,auftragsnummer,auftragsnr,auftrag nr,bestellung,bestellnummer,bestellnr,bestell-nr,best nr,belegnummer,belegnr,beleg,lieferscheinnummer,lieferschein,lieferscheinnr,rechnungsnummer,rechnungsnr,vorgang,vorgangsnummer,kundennummer,kundennr,commande,n° commande,numéro de commande,no commande,référence,réf,facture,ordre,ordrenummer,ordrenr,bestilling,bestillingsnummer,objednávka,číslo objednávky,č objednávky,pedido,número de pedido,bestelnummer,zamówienie,numer zamówienia,订单,訂單,订单号,訂單編號,订单编号,单号,单據號,رقم الطلب,الطلب,المرجع',
  day: 'date,day,delivery date,delivery day,deliver on,delivered on,wanted on,wanted date,due date,due,ship date,shipping date,datum,tag,lieferdatum,liefertag,liefertermin,termin,wunschtermin,wunschdatum,lieferung am,liefern am,zustelldatum,date de livraison,jour,jour de livraison,livraison le,livrer le,dato,leveringsdato,leveringsdag,levering den,datum doručení,datum dodání,den dodání,den,fecha,fecha de entrega,bezorgdatum,leverdatum,data,data dostawy,日期,送货日期,送貨日期,配送日期,التاريخ,تاريخ التوصيل,يوم التوصيل',
  time: 'time,time window,window,time slot,slot,delivery time,delivery window,zeitfenster,lieferzeit,lieferfenster,uhrzeit,zeit,wunschzeit,lieferzeitfenster,créneau,créneau horaire,heure,heure de livraison,horaire,tidsrum,tid,leveringstid,čas,časové okno,čas doručení,franja horaria,hora,tijdvak,tijd,bezorgtijd,godzina,时间,時間,送货时间,送貨時間,时间段,時段,الوقت,وقت التوصيل,موعد التوصيل',
  from: 'from,time from,window from,earliest,not before,start,start time,von,zeit von,uhrzeit von,ab,frühestens,liefern ab,lieferzeit von,de,à partir de,heure début,début,fra,tid fra,od,čas od,desde,van,من',
  to: 'to,until,till,time to,window to,latest,not after,end,end time,bis,zeit bis,uhrzeit bis,spätestens,liefern bis,lieferzeit bis,à,jusqu à,heure fin,fin,til,tid til,do,čas do,hasta,tot,إلى',
  item: 'item,items,article,articles,goods,contents,content,description,sku name,lineitem name,line item,line item name,item name,artikel,artikelname,artikelbezeichnung,bezeichnung,ware,waren,inhalt,beschreibung,produit,produits,désignation,contenu,marchandise,vare,varer,varenavn,indhold,položka,zboží,obsah,název zboží,artículo,artículos,omschrijving,towar,商品,货品,貨品,品名,商品名称,商品名稱,المنتج,الصنف,المحتوى',
  quantity: 'quantity,qty,amount of items,pieces,pcs,lineitem quantity,line item quantity,item quantity,menge,anzahl,stück,stk,stückzahl,quantité,qté,nombre d articles,antal,množství,počet,počet kusů,ks,cantidad,cant,aantal,ilość,数量,數量,件数,الكمية,العدد',
  unit: 'unit,units,uom,einheit,mengeneinheit,me,unité,enhed,jednotka,unidad,eenheid,jednostka,单位,單位,الوحدة',
  parcels: 'parcels,packages,number of parcels,number of packages,boxes,colli,packstücke,pakete,anzahl pakete,paketanzahl,kisten,colis,nombre de colis,nb colis,kolli,pakker,antal pakker,balíky,počet balíků,bultos,pakketten,paczki,包裹数,包裹數,箱数,箱數,عدد الطرود,الطرود',
  amount:
    'open amount,amount open,amount due,due amount,outstanding,outstanding balance,balance due,balance,to collect,collect,cash on delivery,cod,cod amount,unpaid,offener betrag,offen,betrag offen,offene summe,restbetrag,nachnahme,nachnahmebetrag,zu zahlen,zu kassieren,noch zu zahlen,barzahlung,montant dû,reste à payer,à encaisser,contre remboursement,solde,at betale,udestående,efterkrav,dobírka,k úhradě,zbývá zaplatit,contra reembolso,pendiente de pago,te betalen,openstaand,rembours,pobranie,do zapłaty,代收,货到付款,貨到付款,待付金额,المبلغ المستحق,الدفع عند الاستلام',
  currency: 'currency,währung,devise,monnaie,valuta,měna,moneda,waluta,币种,幣別,货币,العملة',
  note: 'note,notes,comment,comments,remark,remarks,instructions,delivery note text,delivery instructions,driver note,note for the driver,customer note,special instructions,hinweis,hinweise,lieferhinweis,lieferhinweise,notiz,notizen,bemerkung,bemerkungen,kommentar,anmerkung,anmerkungen,zustellhinweis,abstellort,abstellgenehmigung,info,remarque,remarques,commentaire,commentaires,instructions de livraison,consigne,besked,bemærkning,leveringsnote,poznámka,poznámky,nota,notas,observaciones,opmerking,opmerkingen,uwagi,备注,備註,留言,说明,ملاحظات,ملاحظة,تعليمات',
  lat: 'lat,latitude,breite,breitengrad,geo lat,gps lat,zeměpisná šířka,latitud,breddegrad,纬度,緯度,خط العرض',
  lng: 'lng,lon,long,longitude,länge,längengrad,geo lng,geo lon,gps lng,gps lon,zeměpisná délka,longitud,længdegrad,经度,經度,خط الطول',
  point: 'coordinates,coords,gps,geo,location,lat lng,lat lon,koordinaten,standort,map link,coordonnées,koordinater,souřadnice,坐标,座標,الإحداثيات',
  language: 'language,sprache,langue,locale,sprog,jazyk,idioma,taal,语言,語言,اللغة',
};
const MEANS = new Map<string, Field>();
for (const [field, names] of Object.entries(HEADINGS) as [Field, string][]) for (const name of names.split(',')) if (bare(name) !== '' && !MEANS.has(bare(name))) MEANS.set(bare(name), field);

/** The words of the page that name a column. */
const FIELD = 'setup.field.';
/** More names for the columns: what the page itself calls them, in every language, so that a list made after its names is read without a question. A name that means something already keeps it. */
export function alsoCalled(words: Readonly<Record<string, string>>): void {
  for (const [field, name] of Object.entries(words).flatMap(([key, name]) => (key.startsWith(FIELD) ? [[key.slice(FIELD.length) as Field, name] as const] : []))) if (bare(name) !== '' && !MEANS.has(bare(name))) MEANS.set(bare(name), field);
}

/** A list from a shop has two addresses beside each other. The one the van drives to counts. */
const OF_DELIVERY = /^(shipping|delivery|deliver|shipto|ship|recipient|receiver|lieferung|liefer|lieferadresse|empfanger|versand|livraison|levering|doruceni|dodani|entrega|bezorg|aflever)/;
const OF_DELIVERY_AT_END = /(shipping|delivery|lieferung|versand|lieferadresse|livraison|levering|entrega)$/;
const OF_INVOICE = /^(bill[i]ng|billto|invoice|rechnungs?|rechnungsadresse|facturation|facturering|faktura|fakturacni|facturacion|factuur)|(bill[i]ng|rechnung|rechnungsadresse|facturation|faktura)$/;

interface Meant {
  field: Field;
  /** 3 said as the delivery's, 2 said plainly, 1 said of the invoice. */
  weight: number;
}
export function meantBy(heading: string): Meant | null {
  const name = bare(heading);
  if (name === '') return null;
  const plainly = MEANS.get(name);
  if (plainly !== undefined) return { field: plainly, weight: 2 };
  for (const [pattern, weight] of [
    [OF_DELIVERY, 3],
    [OF_DELIVERY_AT_END, 3],
    [OF_INVOICE, 1],
  ] as const) {
    const rest = name.replace(pattern, '');
    const field = rest === name || rest === '' ? undefined : (MEANS.get(rest) ?? MEANS.get(rest.replace(/^(address|adresse)/, '')));
    if (field !== undefined) return { field, weight };
  }
  // "Name*", "Phone (mobile)": without what stands in brackets.
  const short = heading.replace(/[([{].*$/, '');
  if (short !== heading && bare(short) !== name) {
    const inside = /[([{](.*?)[)\]}]/.exec(heading)?.[1] ?? '';
    const found = meantBy(short);
    if (found !== null) return OF_INVOICE.test(bare(inside)) ? { ...found, weight: 1 } : OF_DELIVERY.test(bare(inside)) ? { ...found, weight: 3 } : found;
  }
  return null;
}

/* ── what stands in a column ─────────────────────────────────────────── */

const MAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$/;
const POSTCODE = /^(?:[A-Z]{1,2}-)?(?:\d{4,5}|\d{3} ?\d{2}|\d{2}-\d{3}|\d{5}-\d{4}|[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}|\d{4} ?[A-Z]{2}|\d{6})$/i;
const POSTCODE_TOWN = /^(?:[A-Z]{1,2}-)?\d{4,5} +\p{L}[\p{L} .()/-]+$/u;
const DAY = /^(?:\p{L}{2,10}\.?,? +)?(?:\d{1,2}[./-]\d{1,2}[./-](?:\d{4}|\d{2})?|\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}\.? \p{L}{3,}\.? \d{4})(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?$/u;
const SPAN = /^\d{1,2}(?:[:.]\d{2})?(?: ?(?:Uhr|h|am|pm))? ?(?:-|–|—|bis|to|til|à|do|a) ?\d{1,2}(?:[:.]\d{2})?(?: ?(?:Uhr|h|am|pm))?$/i;
const STREET = /\p{L}{3,}.*\d+ ?[a-z]?$|^\d+[a-z]?,? +\p{L}{3,}/iu;
const PHONE = /^\+?[\d ()/.-]{7,20}$/;
const isPhone = (text: string): boolean => PHONE.test(text) && text.replace(/\D/g, '').length >= 7 && /^(?:\+|0)/.test(text);

/** What most of a column's cells look like, asked in this order. */
const LOOKS: readonly [Field, (text: string) => boolean][] = [
  ['email', (text) => MAIL.test(text)],
  ['day', (text) => DAY.test(text)],
  ['time', (text) => SPAN.test(text)],
  ['phone', isPhone],
  ['postcode', (text) => POSTCODE.test(text)],
  ['postcodeTown', (text) => POSTCODE_TOWN.test(text)],
  ['whole', (text) => /[,\n]/.test(text) && /\p{L}/u.test(text) && /(?:^|[\s,])\d{4,5}\s+\p{L}|\d[A-Z]{2}$|\p{L}+ \d{4,6}$/u.test(text)],
  ['line1', (text) => STREET.test(text) && text.length < 80],
];

const cellsIn = (lines: readonly Line[], column: number): string[] => lines.slice(0, 200).map((line) => (line.cells[column] ?? '').trim()).filter((cell) => cell !== '');
function looksLike(cells: readonly string[], taken: ReadonlySet<Field>): Field | null {
  if (cells.length === 0) return null;
  for (const [field, is] of LOOKS) if (!taken.has(field) && cells.filter(is).length >= cells.length * 0.7) return field;
  return null;
}

export type Mapping = readonly (Field | null)[];
export interface Headed {
  /** The line with the headings; null where the list has none. */
  heading: Line | null;
  body: readonly Line[];
  width: number;
  mapping: Mapping;
  /** Columns named by their looks, not by a heading: worth a glance. */
  guessed: ReadonlySet<number>;
}

const known = (line: Line): number => new Set(line.cells.map((cell) => (cell.length > 60 ? null : (meantBy(cell)?.field ?? null))).filter((field) => field !== null)).size;
/** A cell only a row of the list holds, never a heading. */
const isData = (cell: string): boolean => MAIL.test(cell.trim()) || DAY.test(cell.trim()) || /\d{4,}/.test(cell) || /\p{L}{3,} \d+[a-z]?$/iu.test(cell.trim());

/** The heading is the first of the top lines that names two things and holds none itself; above it stand titles and dates of the print. */
function headingAt(lines: readonly Line[]): number {
  let best = -1;
  let most = 0;
  lines.slice(0, 20).forEach((line, at) => {
    const names = known(line);
    const cells = line.cells.filter((cell) => cell.trim() !== '').length;
    const enough = names >= 2 || (names === 1 && cells === 1 && at === 0 && lines.length > 1);
    if (enough && names > most && line.cells.filter(isData).length <= cells / 4) [best, most] = [at, names];
  });
  return best;
}

/** Which column is what, with every field given once and the delivery's own before the plain and the invoice's. */
function mapped(heading: Line | null, body: readonly Line[], width: number): { mapping: Mapping; guessed: Set<number> } {
  const mapping: (Field | null)[] = Array.from({ length: width }, () => null);
  const guessed = new Set<number>();
  const meant = Array.from({ length: width }, (_, column) => meantBy(heading?.cells[column] ?? ''));
  const taken = new Set<Field>();
  for (const weight of [3, 2, 1])
    meant.forEach((one, column) => {
      if (one === null || one.weight !== weight) return;
      if (weight === 1 && one.field !== 'reference' && taken.has(one.field)) return;
      if (taken.has(one.field) && !(MANY.has(one.field) && weight > 1)) return;
      mapping[column] = one.field;
      taken.add(one.field);
    });

  const at = (field: Field): number => mapping.indexOf(field);
  const swap = (from: Field, to: Field | null): void => {
    const column = at(from);
    if (column < 0) return;
    mapping[column] = to;
    taken.delete(from);
    if (to !== null) taken.add(to);
  };
  const cells = (field: Field): string[] => (at(field) < 0 ? [] : cellsIn(body, at(field)));
  const most = (list: readonly string[], is: (text: string) => boolean): boolean => list.length > 0 && list.filter(is).length >= list.length * 0.7;

  // A shop that calls its order numbers "Name".
  const isNumber = (text: string): boolean => /^#?[A-Z]{0,4}[-#]?\d{2,}$/i.test(text);
  if (!taken.has('reference')) {
    const column = meant.findIndex((one, index) => one?.field === 'name' && one.weight === 2 && most(cellsIn(body, index), isNumber));
    if (column >= 0) {
      if (mapping[column] === 'name') swap('name', 'reference');
      mapping[column] = 'reference';
      taken.add('reference');
      const other = meant.findIndex((one, index) => one?.field === 'name' && mapping[index] === null);
      if (other >= 0 && !taken.has('name')) {
        mapping[other] = 'name';
        taken.add('name');
      }
    }
  }
  // "Address" with the postcode in it is the whole of it; "Town" with the postcode in front is both.
  if (!taken.has('town') && !taken.has('postcode') && !taken.has('postcodeTown') && most(cells('line1'), LOOKS.find(([field]) => field === 'whole')![1])) swap('line1', 'whole');
  if (!taken.has('postcode') && most(cells('town'), (text) => POSTCODE_TOWN.test(text))) swap('town', 'postcodeTown');
  if (!taken.has('town') && most(cells('postcode'), (text) => POSTCODE_TOWN.test(text))) swap('postcode', 'postcodeTown');
  // "Nom" and "Name" beside a first name are the last name.
  if (taken.has('firstName') && !taken.has('lastName')) swap('name', 'lastName');
  if (!taken.has('firstName') && !taken.has('name')) swap('lastName', 'name');
  // "No." beside a street that has its numbers already is the order's or the line's.
  if (taken.has('houseNo') && (!taken.has('line1') || most(cells('line1'), (text) => /\d/.test(text)))) swap('houseNo', !taken.has('reference') && new Set(cells('houseNo')).size > cells('houseNo').length * 0.6 && !most(cells('houseNo'), (text) => Number(text) < 1000) ? 'reference' : null);
  // "Items" that are only numbers are how many.
  if (most(cells('item'), (text) => /^\d{1,3}$/.test(text)) && !taken.has('quantity')) swap('item', 'quantity');
  if (most(cells('time'), (text) => DAY.test(text)) && !taken.has('day')) swap('time', 'day');

  for (let column = 0; column < width; column += 1) {
    if (mapping[column] !== null || (heading !== null && (heading.cells[column] ?? '').trim() !== '' && meant[column] !== null)) continue;
    const has = new Set(taken);
    if (taken.has('postcodeTown') || taken.has('whole')) for (const field of ['postcode', 'postcodeTown', 'whole'] as const) has.add(field);
    if (taken.has('whole')) has.add('line1');
    if (taken.has('postcode')) has.add('postcodeTown').add('whole');
    if (taken.has('line1')) has.add('whole');
    const field = looksLike(cellsIn(body, column), has);
    if (field === null) continue;
    mapping[column] = field;
    taken.add(field);
    guessed.add(column);
  }
  if (heading === null) wordsOnly(body, width, mapping, taken, guessed);
  return { mapping, guessed };
}

/** Without headings: the words right behind the postcode are the town, the first others the name. */
function wordsOnly(body: readonly Line[], width: number, mapping: (Field | null)[], taken: Set<Field>, guessed: Set<number>): void {
  const words = (column: number): boolean => {
    const cells = cellsIn(body, column);
    return cells.length > 0 && cells.filter((cell) => /^\p{L}[\p{L}\p{M} .,'’&()/-]*$/u.test(cell)).length >= cells.length * 0.7;
  };
  const give = (column: number, field: Field): void => {
    mapping[column] = field;
    taken.add(field);
    guessed.add(column);
  };
  const postcode = mapping.indexOf('postcode');
  for (const column of [postcode + 1, postcode - 1]) if (postcode >= 0 && !taken.has('town') && column >= 0 && column < width && mapping[column] === null && words(column)) give(column, 'town');
  for (let column = 0; column < width; column += 1) if (mapping[column] === null && !taken.has('name') && words(column) && new Set(cellsIn(body, column)).size > Math.min(3, cellsIn(body, column).length * 0.4)) give(column, 'name');
}

export function headed(lines: readonly Line[], withHeading?: boolean): Headed {
  const at = withHeading === false ? -1 : withHeading === true ? Math.max(0, headingAt(lines)) : headingAt(lines);
  const heading = at < 0 ? null : (lines[at] ?? null);
  const body = lines.slice(at + 1).filter((line) => heading === null || line.cells.join('\t') !== heading.cells.join('\t'));
  const width = Math.min(200, Math.max(heading?.cells.length ?? 0, ...body.slice(0, 500).map((line) => line.cells.length), 1));
  return { heading, body, width, ...mapped(heading, body, width) };
}

/** Somebody says what a column is. What was that before is nothing now. */
export const assigned = (mapping: Mapping, column: number, field: Field | null): Mapping => mapping.map((one, at) => (at === column ? field : field !== null && !MANY.has(field) && one === field ? null : one));

/** Orders or only addresses, read off what the columns are. */
export const kindOf = (mapping: Mapping): 'orders' | 'addresses' => (mapping.some((field) => field === 'reference' || field === 'day' || field === 'item' || field === 'quantity' || field === 'time' || field === 'from' || field === 'amount' || field === 'parcels') ? 'orders' : 'addresses');

/** A, B, … Z, AA: how a spreadsheet names a column without a heading. */
export const letterOf = (column: number): string => (column >= 26 ? letterOf(Math.floor(column / 26) - 1) : '') + String.fromCharCode(65 + (column % 26));
