/**
 * The rows the add-on brings: its one row of settings, and seven reasons a
 * delivery fails, each named in eight languages, because the driver's phone
 * and the customer's mail say them in the reader's own.
 */
import type { Doc } from './build.ts';

interface Reason {
  code: string;
  again: boolean;
  needs_photo?: true;
  names: Record<string, string>;
}

export const REASONS: readonly Reason[] = [
  { code: 'nobody_there', again: true, names: { 'en-US': 'Nobody there', 'de-DE': 'Niemand da', 'fr-FR': 'Personne sur place', 'cs-CZ': 'Nikdo tam nebyl', 'da-DK': 'Der var ingen', 'zh-CN': '现场无人', 'zh-TW': '現場無人', 'ar-EG': 'لا يوجد أحد' } },
  { code: 'wrong_address', again: true, names: { 'en-US': 'Address is wrong', 'de-DE': 'Adresse stimmt nicht', 'fr-FR': 'Adresse incorrecte', 'cs-CZ': 'Adresa není správná', 'da-DK': 'Adressen er forkert', 'zh-CN': '地址有误', 'zh-TW': '地址有誤', 'ar-EG': 'العنوان غير صحيح' } },
  { code: 'refused', again: false, names: { 'en-US': 'Not accepted', 'de-DE': 'Annahme verweigert', 'fr-FR': 'Refusé', 'cs-CZ': 'Zásilka nepřijata', 'da-DK': 'Ikke modtaget', 'zh-CN': '拒收', 'zh-TW': '拒收', 'ar-EG': 'رُفض الاستلام' } },
  { code: 'damaged', again: false, needs_photo: true, names: { 'en-US': 'Damaged', 'de-DE': 'Beschädigt', 'fr-FR': 'Endommagé', 'cs-CZ': 'Poškozeno', 'da-DK': 'Beskadiget', 'zh-CN': '已损坏', 'zh-TW': '已損壞', 'ar-EG': 'تالف' } },
  { code: 'no_access', again: true, names: { 'en-US': 'Could not get in', 'de-DE': 'Kein Zugang', 'fr-FR': 'Accès impossible', 'cs-CZ': 'Nebylo možné vstoupit', 'da-DK': 'Kunne ikke komme ind', 'zh-CN': '无法进入', 'zh-TW': '無法進入', 'ar-EG': 'تعذّر الدخول' } },
  { code: 'out_of_time', again: true, names: { 'en-US': 'Could not reach in time', 'de-DE': 'Nicht rechtzeitig erreicht', 'fr-FR': 'Pas arrivé à temps', 'cs-CZ': 'Nestihli jsme to včas', 'da-DK': 'Nåede ikke frem i tide', 'zh-CN': '未能及时送达', 'zh-TW': '未能及時送達', 'ar-EG': 'لم نصل في الوقت المناسب' } },
  { code: 'called_back', again: false, names: { 'en-US': 'Called back by the shop', 'de-DE': 'Vom Betrieb zurückgeholt', 'fr-FR': 'Repris par l’entreprise', 'cs-CZ': 'Vzato zpět firmou', 'da-DK': 'Taget tilbage af butikken', 'zh-CN': '商店已收回', 'zh-TW': '商店已收回', 'ar-EG': 'استردّه المتجر' } },
];

export const seeds: Doc[] = [
  { table: 'settings', rows: [{ id: 1 }] },
  { table: 'fail_reasons', rows: REASONS.map((reason, at) => ({ '@label': `reason-${reason.code}`, code: reason.code, name: reason.names['en-US'], names: reason.names, again: reason.again, needs_photo: reason.needs_photo === true, position: (at + 1) * 10 })) },
];
